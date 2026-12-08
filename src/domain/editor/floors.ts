import type { Asset, Floor, LocalizedText, Reviewable } from '../../contract';
import { isInsideViewBox } from '../coords/viewport';
import { nextObjectId } from '../ids';
import { assetRevision, bumpRevision } from '../revision';
import { dropOrphanAssets } from './assets';
import type { FloorMapInput } from './commands';
import { fail, ok, type CommandResult, type Data, type StationWorkspace } from './state';
import { updatePrivateData } from './privateData';

/*
 * 층 정보 수정 · 지도 SVG 교체 · 층 삭제 (관리자 화면 층 메뉴용).
 * 기존 commands.ts는 바꾸지 않고, photos.ts처럼 같은 규칙(revision 갱신 + 검증 무효화, 쓰지 않는 Asset 정리)을 따로 둡니다.
 * 층 ID(<역>-F<n>)는 층 번호에서 만들어지므로 층 번호는 바꾸지 않습니다(지점 floorId까지 바뀌어야 해서).
 */

const unverified = { status: 'unverified', evidence: null } as const;

function invalidate<T extends Reviewable>(r: T): T {
  return { ...r, revision: bumpRevision(r.revision), verification: { ...unverified } };
}

function commit(ws: StationWorkspace, data: Data, meta = ws.meta, files = ws.files): StationWorkspace {
  return { draft: { ...ws.draft, revision: bumpRevision(ws.draft.revision), data }, files, meta };
}

/** 층 이름(한·영)을 바꿉니다. 한국어 이름은 비울 수 없습니다. */
export function renameFloor(ws: StationWorkspace, floorId: string, name: LocalizedText): CommandResult {
  const data = ws.draft.data;
  const floor = data.floors.find((f) => f.id === floorId);
  if (!floor) return fail('층을 찾을 수 없습니다.');
  const next = { ko: name.ko.trim(), en: name.en.trim() };
  if (next.ko === '') return fail('층 이름(한국어)을 입력해야 합니다.');
  if (next.ko === floor.name.ko && next.en === floor.name.en) return ok(ws);
  const nextFloor = invalidate({ ...floor, name: next });
  return ok(commit(ws, { ...data, floors: data.floors.map((f) => (f.id === floorId ? nextFloor : f)) }));
}

/**
 * 층 지도 SVG를 새 파일로 바꿉니다.
 * - 이 층의 지점·경로선 좌표는 바꾸지 않으므로, 새 viewBox 밖으로 나가는 좌표가 있으면 막고 그 ID를 알려 줍니다.
 * - 새 floorMap Asset을 발급하고(사용 승인 pending, 개발용, 미검증), 쓰지 않게 된 이전 Asset과 파일은 지웁니다.
 * - 축척과 지도 환산 거리를 비우고 영향받는 레코드의 검증을 무효화합니다.
 * - 같은 파일(해시 동일)이면 아무것도 바꾸지 않습니다.
 */
export function replaceFloorMap(ws: StationWorkspace, floorId: string, map: FloorMapInput): CommandResult {
  const data = ws.draft.data;
  const floor = data.floors.find((f) => f.id === floorId);
  if (!floor) return fail('층을 찾을 수 없습니다.');
  const current = floor.mapAssetId ? data.assets.find((a) => a.id === floor.mapAssetId) : undefined;
  if (current && current.contentHash === map.contentHash) return ok(ws);
  const nodeIds = new Set(data.nodes.filter((n) => n.floorId === floorId).map((n) => n.id));
  const outside = [
    ...data.nodes.filter((n) => nodeIds.has(n.id) && !isInsideViewBox(n.point, map.viewBox)).map((n) => n.id),
    ...data.edges.filter((e) => nodeIds.has(e.fromNodeId) && nodeIds.has(e.toNodeId) && e.geometry.some((p) => !isInsideViewBox(p, map.viewBox))).map((e) => e.id),
  ];
  if (outside.length) return fail('새 지도 범위(viewBox) 밖에 있는 지점·경로선이 있어 바꿀 수 없습니다. 먼저 옮기거나 지우세요.', outside);
  const r = nextObjectId(data.station.id, 'A', data.assets.map((a) => a.id), ws.meta.issuedMax.A);
  const meta = { ...ws.meta, issuedMax: { ...ws.meta.issuedMax, A: r.issuedMax } };
  const path = `assets/${r.id}.svg`;
  const size = map.width === null || map.height === null ? { width: null, height: null } : { width: map.width, height: map.height };
  const asset = {
    id: r.id,
    path,
    contentHash: map.contentHash,
    byteLength: map.byteLength,
    source: 'provided',
    usageApproval: { status: 'pending', evidenceRef: null },
    kind: 'floorMap',
    mimeType: 'image/svg+xml',
    ...size,
    revision: assetRevision(r.id),
    developmentOnly: true,
    verification: { ...unverified },
  } as Asset;
  const nextFloor: Floor = invalidate({ ...floor, mapAssetId: r.id, viewBox: { ...map.viewBox }, metersPerUnit: null, scaleEvidenceRef: null });
  const files = new Map(ws.files);
  files.set(path, map.bytes);
  const changedNode = (id: string) => nodeIds.has(id);
  const next = dropOrphanAssets({
    ...data,
    floors: data.floors.map(f => f.id === floorId ? nextFloor : f),
    nodes: data.nodes.map(n => changedNode(n.id) ? invalidate(n) : n),
    edges: data.edges.map(e => changedNode(e.fromNodeId) || changedNode(e.toNodeId) ? invalidate({
      ...e, distanceMeters: e.distanceMeters?.source === 'scaledMap' ? null : e.distanceMeters,
      guide: invalidate(e.guide),
    }) : e),
    qrLocations: data.qrLocations.map(q => changedNode(q.nodeId) ? invalidate(q) : q),
    destinations: data.destinations.map(d => changedNode(d.nodeId) ? invalidate(d) : d),
    assets: [...data.assets, asset],
  }, files, floor.mapAssetId ? [floor.mapAssetId] : []);
  return ok(commit(ws, next, meta, files));
}

/**
 * 층을 지웁니다. 이 층에 지점이 남아 있으면 막고 그 ID를 알려 줍니다(지점·구간은 기존 deleteEdge/deleteNode로 먼저 지움).
 * 층 지도 Asset과 파일도 쓰는 곳이 없으면 함께 지웁니다.
 */
export function deleteFloor(ws: StationWorkspace, floorId: string): CommandResult {
  const data = ws.draft.data;
  const floor = data.floors.find((f) => f.id === floorId);
  if (!floor) return fail('층을 찾을 수 없습니다.');
  const refs = data.nodes.filter((n) => n.floorId === floorId).map((n) => n.id);
  if (refs.length) return fail('이 층에 지점이 남아 있어 삭제할 수 없습니다. 먼저 지점을 지우세요.', refs);
  const files = new Map(ws.files);
  const next = dropOrphanAssets({ ...data, floors: data.floors.filter((f) => f.id !== floorId) }, files, floor.mapAssetId ? [floor.mapAssetId] : []);
  const removed = commit(ws, next, ws.meta, files);
  const floors = removed.meta.privateEditor?.floors;
  if (!floors?.[floorId]) return ok(removed);
  const remaining = { ...floors };
  delete remaining[floorId];
  return ok(updatePrivateData(removed, { floors: remaining }));
}
