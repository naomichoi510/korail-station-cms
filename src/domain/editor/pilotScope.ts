import type { StationWorkspace } from './state';
import { fail, ok, type CommandResult } from './state';
import { deleteDestination, deleteEdge, deleteNavigationEntry, deleteNode, deleteQr, saveDestinationMenu, nodeReferences, setFloorScale, setSurveyDistance } from './commands';
import { dropOrphanAssets } from './assets';
import { bumpRevision } from '../revision';
import { recordReview, referenceCode, reviewRows } from './reviews';

export type PilotScope = { qrIds: string[]; destinationIds: string[]; edgeIds: string[] };

export function pilotScope(source: StationWorkspace, selected: PilotScope): CommandResult {
  const data = source.draft.data;
  if (data.station.id !== 'DJN') return fail('DJN에서만 시험 작업본을 만들 수 있습니다.');
  const qrs = new Set(selected.qrIds), destinations = new Set(selected.destinationIds), edges = new Set(selected.edgeIds);
  if (!qrs.size || !destinations.size || !edges.size || qrs.size * destinations.size > 48) {
    return fail('QR과 목적지, 방향 구간을 고르세요. QR×목적지는 최대 48조합입니다.');
  }
  if ([...qrs].some(id => !data.qrLocations.some(q => q.id === id && q.status === 'active')) ||
    [...destinations].some(id => !data.destinations.some(d => d.id === id)) ||
    [...edges].some(id => !data.edges.some(e => e.id === id && e.status === 'open'))) {
    return fail('등록·활성 확인된 QR, 기존 목적지, 열린 방향 구간만 선택하세요.');
  }
  let result = ok(source);
  const apply = (command: (ws: StationWorkspace) => CommandResult) => {
    if (result.ok) result = command(result.value);
  };
  for (const entry of data.navigationEntries) {
    const ids = entry.target.kind === 'destinations' ? entry.target.destinationIds.filter(id => destinations.has(id)) : [];
    if (!ids.length) apply(ws => deleteNavigationEntry(ws, entry.id));
    else if (entry.target.kind === 'destinations' && ids.length !== entry.target.destinationIds.length) {
      apply(ws => saveDestinationMenu(ws, { id: entry.id, categoryId: entry.categoryId,
        name: entry.name, legacyMobileDestinationId: entry.legacyMobileDestinationId, destinationIds: ids }, true));
    }
  }
  for (const qr of data.qrLocations) if (!qrs.has(qr.id)) apply(ws => deleteQr(ws, qr.id));
  for (const destination of data.destinations) if (!destinations.has(destination.id)) apply(ws => deleteDestination(ws, destination.id));
  for (const edge of data.edges) if (!edges.has(edge.id)) apply(ws => deleteEdge(ws, edge.id));
  // 기존 상세 도면 문구는 공개 코드로 바꾸거나 유효한 실측이라고 간주하지 않습니다.
  // 시험 사본에서만 해당 층 척도와 연결된 비용을 해제합니다.
  for (const floor of data.floors) if (floor.scaleEvidenceRef && !referenceCode.test(floor.scaleEvidenceRef)) {
    apply(ws => setFloorScale(ws, floor.id, null, null));
  }
  for (const edge of data.edges) if (edges.has(edge.id) && edge.distanceMeters?.evidenceRef &&
      !referenceCode.test(edge.distanceMeters.evidenceRef)) {
    apply(ws => ws.draft.data.edges.find(row => row.id === edge.id)?.distanceMeters
      ? setSurveyDistance(ws, edge.id, null, '') : ok(ws));
  }
  for (const node of data.nodes) apply(ws => nodeReferences(ws.draft.data, node.id).length ? ok(ws) : deleteNode(ws, node.id));
  if (!result.ok) return result;
  const ws = result.value;
  const files = new Map(ws.files);
  const activeFloors = new Set(ws.draft.data.nodes.map(n => n.floorId));
  const scoped = { ...ws.draft.data, floors: ws.draft.data.floors.filter(f => activeFloors.has(f.id)) };
  return ok({ ...ws, files, draft: { ...ws.draft, revision: bumpRevision(ws.draft.revision), data: dropOrphanAssets(scoped, files, scoped.assets.map(a => a.id)) } });
}

/** 사용자가 각 행을 확인한 현재 시험 사본에만 실제 증빙을 적용합니다. */
export function reviewPilotScope(ws: StationWorkspace, keys: ReadonlySet<string>, evidence: {
  reference: string; verifiedAt: string; mediaApproval: string; mediaHashes: ReadonlyMap<string, string>;
}): CommandResult {
  if (ws.draft.data.station.id !== 'DJN' || keys.size === 0) return fail('실제로 확인한 행을 선택하세요.');
  let next = ws;
  const rows = new Map(reviewRows(ws).map(row => [row.key, row.row]));
  for (const key of keys) {
    const row = rows.get(key);
    if (!row) return fail('대상이 변경되었습니다. 시험 사본을 다시 준비하세요.');
    const media = 'contentHash' in row && row.usageApproval.status !== 'approved';
    if (media && (evidence.mediaHashes.get(key) !== row.contentHash || !evidence.mediaApproval.trim())) {
      return fail('신규 사진의 현재 해시와 실제 사용 승인 근거를 확인하세요.');
    }
    const applied = recordReview(next, key, row.revision, {
      reference: evidence.reference, verifiedAt: evidence.verifiedAt, eligible: true,
      mediaApproval: media ? evidence.mediaApproval : null,
    });
    if (!applied.ok) return applied;
    next = applied.value;
  }
  return ok(next);
}
