import type { Asset, DirectedEdge, Reviewable } from '../../contract';
import { isContractDateTime } from '../../../vendor/mobile-station/packages/station-core/src/dates.ts';
import { missingLocationText } from './requiredLocationText';
import { bumpRevision } from '../revision';
import { fail, ok, type CommandResult, type StationWorkspace } from './state';

export const referenceCode = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;

type ReviewRow = { key: string; label: string; row: Reviewable | Asset; missing?: readonly string[] };

export function reviewRows(ws: StationWorkspace): ReviewRow[] {
  const d = ws.draft.data;
  return [
    { key: 'station', label: `역사 ${d.station.id}`, row: d.station },
    ...d.floors.map(row => ({ key: `floor:${row.id}`, label: `층 ${row.id}`, row })),
    ...d.nodes.map(row => ({ key: `node:${row.id}`, label: `지점 ${row.id}`, row })),
    ...d.edges.flatMap(row => [
      { key: `edge:${row.id}`, label: `구간 ${row.id}`, row },
      { key: `guide:${row.id}`, label: `구간 안내 ${row.id}`, row: row.guide },
      ...(row.guide.direction ? [{ key: `direction:${row.id}`, label: `안내 방향 ${row.id}`, row: row.guide.direction }] : []),
    ]),
    ...d.destinations.map(row => ({ key: `destination:${row.id}`, label: `목적지 ${row.id}`, row, missing: missingLocationText(row) })),
    ...d.qrLocations.map(row => ({ key: `qr:${row.id}`, label: `QR ${row.id}`, row, missing: missingLocationText(row) })),
    ...d.assets.map(row => ({ key: `asset:${row.id}`, label: `지도·사진 ${row.id}`, row })),
  ];
}

export function recordReview(ws: StationWorkspace, key: string, expectedRevision: string, input: {
  reference: string; verifiedAt: string; eligible: boolean; mediaApproval: string | null;
}, now = new Date()): CommandResult {
  const selected = reviewRows(ws).find(r => r.key === key);
  const found = selected?.row;
  if (!found || found.revision !== expectedRevision) return fail('자료가 바뀌었습니다. 현재 revision을 확인하고 다시 기록하세요.');
  if (selected?.missing?.length) return fail(`필수 문구를 입력한 뒤 검증을 기록하세요. ${selected.missing.join(' · ')}`);
  if (ws.draft.data.station.id === 'TEST') return fail('TEST 자료에는 실제 승인 기록을 적용할 수 없습니다.');
  if (!referenceCode.test(input.reference) || !isContractDateTime(input.verifiedAt) || Date.parse(input.verifiedAt) > now.getTime()) {
    return fail('근거 식별 코드 및 실제 확인 일시를 입력하세요.');
  }
  if (input.mediaApproval !== null && (!referenceCode.test(input.mediaApproval) || !('source' in found) || found.source === 'synthetic')) {
    return fail('미디어 사용 승인에는 실제 지도·사진과 승인 식별 코드가 필요합니다.');
  }
  function updated<T extends Reviewable>(row: T): T {
    return { ...row, developmentOnly: !input.eligible, verification: {
      status: 'verified', evidence: { reference: input.reference, verifiedAt: input.verifiedAt, revision: row.revision },
    } };
  }
  const d = ws.draft.data;
  const updateWhen = <T extends Reviewable & { id: string }>(kind: string, row: T) => key === `${kind}:${row.id}` ? updated(row) : row;
  function updateEdge(edge: DirectedEdge): DirectedEdge {
    if (key === `guide:${edge.id}`) return { ...edge, guide: updated(edge.guide) };
    if (key === `direction:${edge.id}` && edge.guide.direction) {
      return { ...edge, guide: { ...edge.guide, direction: updated(edge.guide.direction) } };
    }
    return updateWhen('edge', edge);
  }
  function updateAsset(asset: Asset): Asset {
    if (key !== `asset:${asset.id}`) return asset;
    const revised = updated(asset);
    return input.mediaApproval === null ? revised : { ...revised, usageApproval: { status: 'approved', evidenceRef: input.mediaApproval } };
  }
  return ok({ ...ws, draft: { ...ws.draft, revision: bumpRevision(ws.draft.revision), data: {
    ...d, station: key === 'station' ? updated(d.station) : d.station,
    floors: d.floors.map(r => updateWhen('floor', r)), nodes: d.nodes.map(r => updateWhen('node', r)),
    edges: d.edges.map(updateEdge), destinations: d.destinations.map(r => updateWhen('destination', r)),
    qrLocations: d.qrLocations.map(r => updateWhen('qr', r)), assets: d.assets.map(updateAsset),
  } } });
}
