import type { Data } from './state';

/** 연결이 해제된 후보 자산만 검사하고 다른 레코드에서 사용하는 파일은 보존합니다. */
export function dropOrphanAssets(data: Data, files: Map<string, Blob>, candidateIds: readonly string[]): Data {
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
