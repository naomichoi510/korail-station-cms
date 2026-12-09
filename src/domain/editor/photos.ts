import type { Arrow, Asset, DirectedEdge, LocalizedText, PhotoRef } from '../../contract';
import { dropOrphanAssets } from './assets';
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

function newPhotoAsset(ws: StationWorkspace, photo: PhotoInput, kind: 'guidePhoto' | 'arrivalPhoto', previous?: Asset) {
  const data = ws.draft.data;
  const stationId = data.station.id;
  const issued = nextObjectId(stationId, 'A', data.assets.map((a) => a.id), ws.meta.issuedMax.A);
  const assetId = previous?.id ?? issued.id;
  const asset: Asset = {
    id: assetId,
    path: `assets/${assetId}.${photo.ext}`,
    contentHash: photo.contentHash,
    byteLength: photo.byteLength,
    source: 'provided',
    usageApproval: { status: 'pending', evidenceRef: null },
    kind,
    mimeType: photo.mimeType,
    width: photo.width,
    height: photo.height,
    revision: previous ? bumpRevision(previous.revision) : assetRevision(assetId),
    developmentOnly: true,
    verification: { ...unverified },
  };
  const files = new Map(ws.files);
  if (previous) files.delete(previous.path);
  files.set(asset.path, photo.bytes);
  const meta = previous ? ws.meta : { ...ws.meta, issuedMax: { ...ws.meta.issuedMax, A: issued.issuedMax } };
  return { asset, files, meta };
}

function retainedPhoto(data: Data, existing: Asset | undefined, retainId: boolean | undefined) {
  if (!retainId || !existing) return undefined;
  const id = existing.id;
  const count = data.edges.reduce((n, e) => n + Number(e.guide.photo?.assetId === id) + Number(e.guide.stepMap?.assetId === id), 0)
    + data.destinations.filter(d => d.arrivalPhoto?.assetId === id).length
    + data.qrLocations.filter(q => q.photo?.assetId === id).length
    + data.floors.filter(f => f.mapAssetId === id).length;
  return count === 1 ? existing : undefined;
}

function updatedPhotoAssets(data: Data, asset: Asset, retained?: Asset) {
  return retained ? data.assets.map(a => a.id === retained.id ? asset : a) : [...data.assets, asset];
}

/**
 * 구간 안내 사진을 연결하거나 교체합니다.
 * - 새 사진은 새 guidePhoto Asset(source=provided, 사용 승인 pending, 개발용, 미검증)으로 등록합니다.
 * - 교체 시 guide revision 갱신·검증 무효화, 화살표는 이전 사진 기준이므로 제거, alt는 유지(다시 확인 필요).
 * - 같은 바이트(해시 동일)면 아무것도 바꾸지 않습니다.
 */
export function attachEdgePhoto(ws: StationWorkspace, edgeId: string, photo: PhotoInput, options: { retainId?: boolean; keepArrow?: boolean } = {}): CommandResult<{ ws: StationWorkspace; assetId: string; replaced: boolean; arrowRemoved: boolean }> {
  const data = ws.draft.data;
  const edge = data.edges.find((e) => e.id === edgeId);
  if (!edge) return fail('구간을 찾을 수 없습니다.');
  const current = edge.guide.photo ? data.assets.find((a) => a.id === edge.guide.photo!.assetId) : undefined;
  if (current && current.contentHash === photo.contentHash) return ok({ ws, assetId: current.id, replaced: false, arrowRemoved: false });

  const retained = retainedPhoto(data, current, options.retainId);
  const { asset, files, meta } = newPhotoAsset(ws, photo, 'guidePhoto', retained);
  const assetId = asset.id;
  const ref: PhotoRef = { assetId, assetRevision: asset.revision, alt: edge.guide.photo?.alt ?? { ko: '', en: '' } };
  const existingArrow = edge.guide.arrow;
  const sameFrame = current?.width && current.height &&
    Math.abs((photo.width * current.height) / (photo.height * current.width) - 1) <= 0.01;
  const arrow = options.keepArrow && sameFrame && existingArrow
    ? { ...existingArrow, photoRevision: asset.revision } : null;
  const arrowRemoved = existingArrow !== null && arrow === null;
  const nextEdge = touchGuide(edge, { photo: ref, arrow });
  let next: Data = { ...data, assets: updatedPhotoAssets(data, asset, retained), edges: data.edges.map((e) => (e.id === edgeId ? nextEdge : e)) };
  if (current && !retained) next = dropOrphanAssets(next, files, [current.id]);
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

/** 목적지 도착 사진은 구간 사진과 구분하며 저장 시 기존 목적지 검증을 무효화합니다. */
export function attachArrivalPhoto(ws: StationWorkspace, destinationId: string, photo: PhotoInput, retainId = false): CommandResult {
  const data = ws.draft.data;
  const destination = data.destinations.find(item => item.id === destinationId);
  if (!destination) return fail('목적지를 찾을 수 없습니다.');
  const previous = destination.arrivalPhoto;
  if (previous && data.assets.find(asset => asset.id === previous.assetId)?.contentHash === photo.contentHash) return ok(ws);
  const retained = retainedPhoto(data, data.assets.find(a => a.id === previous?.assetId), retainId);
  const { asset, files, meta } = newPhotoAsset(ws, photo, 'arrivalPhoto', retained);
  const ref = { assetId: asset.id, assetRevision: asset.revision, alt: previous?.alt ?? { ko: '', en: '' } };
  const destinations = data.destinations.map(item => item === destination ? {
    ...item, arrivalPhoto: ref, revision: bumpRevision(item.revision), verification: { ...unverified },
  } : item);
  const next = { ...data, destinations, assets: [...data.assets, asset] };
  return ok(commit(ws, previous ? dropOrphanAssets(next, files, [previous.assetId]) : next, meta, files));
}

export function updateArrivalPhoto(ws: StationWorkspace, destinationId: string, alt: LocalizedText | null): CommandResult {
  const data = ws.draft.data;
  const destination = data.destinations.find(item => item.id === destinationId);
  const photo = destination?.arrivalPhoto;
  if (!photo) return fail('사진이 연결된 목적지가 아닙니다.');
  if (alt && photo.alt.ko === alt.ko && photo.alt.en === alt.en) return ok(ws);
  const destinations = data.destinations.map(item => item === destination ? {
    ...item, arrivalPhoto: alt ? { ...photo, alt } : null, revision: bumpRevision(item.revision), verification: { ...unverified },
  } : item);
  const files = new Map(ws.files);
  const next = { ...data, destinations };
  return ok(commit(ws, alt ? next : dropOrphanAssets(next, files, [photo.assetId]), ws.meta, files));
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
