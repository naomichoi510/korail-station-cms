import type { Arrow, Asset, DirectedEdge, LocalizedText, PhotoRef } from '../../contract';
import { nextObjectId } from '../ids';
import { assetRevision, bumpRevision } from '../revision';
import { fail, ok, type CommandResult, type Data, type StationWorkspace } from './state';

export interface PhotoInput {
  bytes: Blob;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  ext: string;
  width: number;
  height: number;
  contentHash: string;
  byteLength: number;
}

const unverified = { status: 'unverified', evidence: null } as const;

function commit(ws: StationWorkspace, data: Data, meta = ws.meta, files = ws.files): StationWorkspace {
  return { draft: { ...ws.draft, revision: bumpRevision(ws.draft.revision), data }, files, meta };
}

/** 안내(guide) 내용 변경: guide revision 갱신 + 검증 무효화. 구간 자체 검증도 무효화합니다. */
function touchGuide(edge: DirectedEdge, guidePatch: Partial<DirectedEdge['guide']>): DirectedEdge {
  const guide = { ...edge.guide, ...guidePatch, revision: bumpRevision(edge.guide.revision), verification: { ...unverified } };
  return { ...edge, guide };
}

/** 어떤 사진 참조도 가리키지 않는 래스터 Asset과 그 파일을 정리합니다. */
function dropOrphanAssets(data: Data, files: Map<string, Blob>, candidateIds: readonly string[]): Data {
  const used = new Set<string>();
  for (const e of data.edges) {
    if (e.guide.photo) used.add(e.guide.photo.assetId);
    if (e.guide.stepMap) used.add(e.guide.stepMap.assetId);
  }
  for (const d of data.destinations) if (d.arrivalPhoto) used.add(d.arrivalPhoto.assetId);
  for (const q of data.qrLocations) if (q.photo) used.add(q.photo.assetId);
  for (const f of data.floors) if (f.mapAssetId) used.add(f.mapAssetId);
  const drop = new Set(candidateIds.filter((id) => !used.has(id)));
  if (!drop.size) return data;
  for (const a of data.assets) if (drop.has(a.id)) files.delete(a.path);
  return { ...data, assets: data.assets.filter((a) => !drop.has(a.id)) };
}

/**
 * 구간 안내 사진을 연결하거나 교체합니다.
 * - 새 사진은 새 guidePhoto Asset(source=provided, 사용 승인 pending, 개발용, 미검증)으로 등록합니다.
 * - 교체 시 guide revision 갱신·검증 무효화, 화살표는 이전 사진 기준이므로 제거, alt는 유지(다시 확인 필요).
 * - 같은 바이트(해시 동일)면 아무것도 바꾸지 않습니다.
 */
export function attachEdgePhoto(ws: StationWorkspace, edgeId: string, photo: PhotoInput): CommandResult<{ ws: StationWorkspace; assetId: string; replaced: boolean; arrowRemoved: boolean }> {
  const data = ws.draft.data;
  const edge = data.edges.find((e) => e.id === edgeId);
  if (!edge) return fail('구간을 찾을 수 없습니다.');
  const current = edge.guide.photo ? data.assets.find((a) => a.id === edge.guide.photo!.assetId) : undefined;
  if (current && current.contentHash === photo.contentHash) return ok({ ws, assetId: current.id, replaced: false, arrowRemoved: false });

  const stationId = data.station.id;
  const issued = nextObjectId(stationId, 'A', data.assets.map((a) => a.id), ws.meta.issuedMax.A);
  const assetId = issued.id;
  const asset: Asset = {
    id: assetId,
    path: `assets/${assetId}.${photo.ext}`,
    contentHash: photo.contentHash,
    byteLength: photo.byteLength,
    source: 'provided',
    usageApproval: { status: 'pending', evidenceRef: null },
    kind: 'guidePhoto',
    mimeType: photo.mimeType,
    width: photo.width,
    height: photo.height,
    revision: assetRevision(assetId),
    developmentOnly: true,
    verification: { ...unverified },
  };
  const ref: PhotoRef = { assetId, assetRevision: asset.revision, alt: edge.guide.photo?.alt ?? { ko: '', en: '' } };
  const arrowRemoved = edge.guide.arrow !== null;
  const nextEdge = touchGuide(edge, { photo: ref, arrow: null });
  const files = new Map(ws.files);
  files.set(asset.path, photo.bytes);
  let next: Data = { ...data, assets: [...data.assets, asset], edges: data.edges.map((e) => (e.id === edgeId ? nextEdge : e)) };
  if (current) next = dropOrphanAssets(next, files, [current.id]);
  const meta = { ...ws.meta, issuedMax: { ...ws.meta.issuedMax, A: issued.issuedMax } };
  return ok({ ws: commit(ws, next, meta, files), assetId, replaced: current !== undefined, arrowRemoved });
}

export function detachEdgePhoto(ws: StationWorkspace, edgeId: string): CommandResult {
  const data = ws.draft.data;
  const edge = data.edges.find((e) => e.id === edgeId);
  if (!edge) return fail('구간을 찾을 수 없습니다.');
  if (!edge.guide.photo) return ok(ws);
  const files = new Map(ws.files);
  let next: Data = { ...data, edges: data.edges.map((e) => (e.id === edgeId ? touchGuide(e, { photo: null, arrow: null }) : e)) };
  next = dropOrphanAssets(next, files, [edge.guide.photo.assetId]);
  return ok(commit(ws, next, ws.meta, files));
}

/** 사진 대체텍스트(한영). PhotoRef.alt가 유일한 원본이며 자동으로 만들지 않습니다. */
export function setEdgePhotoAlt(ws: StationWorkspace, edgeId: string, alt: LocalizedText): CommandResult {
  const data = ws.draft.data;
  const edge = data.edges.find((e) => e.id === edgeId);
  if (!edge?.guide.photo) return fail('사진이 연결된 구간이 아닙니다.');
  const cur = edge.guide.photo.alt;
  if (cur.ko === alt.ko && cur.en === alt.en) return ok(ws);
  const nextEdge = touchGuide(edge, { photo: { ...edge.guide.photo, alt: { ko: alt.ko, en: alt.en } } });
  return ok(commit(ws, { ...data, edges: data.edges.map((e) => (e.id === edgeId ? nextEdge : e)) }));
}

/** 사진 위 화살표: x/y는 0~1, rotation은 0 이상 360 미만(위 0°, 시계 방향). 현재 사진 revision에 결합합니다. */
export function setEdgeArrow(ws: StationWorkspace, edgeId: string, arrow: { x: number; y: number; rotation: number } | null): CommandResult {
  const data = ws.draft.data;
  const edge = data.edges.find((e) => e.id === edgeId);
  if (!edge) return fail('구간을 찾을 수 없습니다.');
  let next: Arrow | null = null;
  if (arrow) {
    if (!edge.guide.photo) return fail('화살표는 사진이 있어야 넣을 수 있습니다.');
    const { x, y } = arrow;
    if (![x, y, arrow.rotation].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1) return fail('화살표 위치는 사진 안이어야 합니다.');
    const rotation = ((Math.round(arrow.rotation) % 360) + 360) % 360;
    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    next = { x: r3(x), y: r3(y), rotation, photoRevision: edge.guide.photo.assetRevision };
  }
  const cur = edge.guide.arrow;
  if (cur === next || (cur && next && cur.x === next.x && cur.y === next.y && cur.rotation === next.rotation && cur.photoRevision === next.photoRevision)) return ok(ws);
  const nextEdge = touchGuide(edge, { arrow: next });
  return ok(commit(ws, { ...data, edges: data.edges.map((e) => (e.id === edgeId ? nextEdge : e)) }));
}

export type BulkMatch = { fileName: string; edgeId: string };
export type BulkPlan = { matches: BulkMatch[]; unmatched: string[]; duplicates: string[] };

/**
 * 파일 이름으로 구간을 찾습니다. 허용 형식(확장자 제외, 대문자 그대로 비교·보정 없음):
 *  1) 구간 ID:            DJN-E001.jpg
 *  2) 출발-도착 지점 ID:   DJN-N001-N002.jpg  (= DJN-N001 → DJN-N002 방향 구간)
 *  3) 전체 지점 ID 쌍:     DJN-N001_DJN-N002.jpg
 * 같은 구간에 파일이 둘 이상이면 모두 제외하고 duplicates로 알립니다.
 */
export function planBulkPhotoLink(data: Data, fileNames: readonly string[]): BulkPlan {
  const sid = data.station.id;
  const byId = new Map(data.edges.map((e) => [e.id, e]));
  const byPair = new Map(data.edges.map((e) => [`${e.fromNodeId}>${e.toNodeId}`, e]));
  const found: BulkMatch[] = [];
  const unmatched: string[] = [];
  for (const name of fileNames) {
    const stem = name.replace(/\.[A-Za-z0-9]+$/, '');
    let edge = byId.get(stem);
    if (!edge) {
      const m = new RegExp(`^(${sid}-N[0-9]{1,12})-(N[0-9]{1,12})$`).exec(stem);
      if (m) edge = byPair.get(`${m[1]}>${sid}-${m[2]}`);
    }
    if (!edge) {
      const m = /^([A-Z][A-Z0-9]*-N[0-9]{1,12})_([A-Z][A-Z0-9]*-N[0-9]{1,12})$/.exec(stem);
      if (m) edge = byPair.get(`${m[1]}>${m[2]}`);
    }
    if (edge) found.push({ fileName: name, edgeId: edge.id });
    else unmatched.push(name);
  }
  const counts = new Map<string, number>();
  for (const f of found) counts.set(f.edgeId, (counts.get(f.edgeId) ?? 0) + 1);
  const duplicates = found.filter((f) => counts.get(f.edgeId)! > 1).map((f) => f.fileName);
  return { matches: found.filter((f) => counts.get(f.edgeId) === 1), unmatched, duplicates };
}
