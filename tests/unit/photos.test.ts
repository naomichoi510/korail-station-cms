import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { addEdge, addFloorWithMap, addNode, createStation, saveDestination, updateNode } from '../../src/domain/editor/commands';
import { attachArrivalPhoto, attachEdgePhoto, detachEdgePhoto, setEdgeArrow, setEdgePhotoAlt, updateArrivalPhoto, type PhotoInput } from '../../src/domain/editor/photos';
import type { CommandResult, StationWorkspace } from '../../src/domain/editor/state';
import { inspectRasterFile, sniffRaster } from '../../src/exchange/rasterFile';

function must<T>(r: CommandResult<T>): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

function ws2(): StationWorkspace {
  let ws = must(createStation('DJN', { ko: '대전역', en: 'Daejeon' }));
  ws = must(addFloorWithMap(ws, 3, { ko: '3층', en: 'F3' }, { bytes: new Blob(['x']), contentHash: 'f'.repeat(64), byteLength: 1, viewBox: { minX: 0, minY: 0, width: 1400, height: 680 }, width: 1400, height: 680 }));
  const a = must(addNode(ws, 'DJN-F003', { x: 10, y: 10 }));
  const b = must(addNode(a.ws, 'DJN-F003', { x: 100, y: 10 }));
  return must(addEdge(b.ws, a.nodeId, b.nodeId, { kind: 'walkway', withReverse: true })).ws;
}

const photo = (hash: string, ext = 'jpg'): PhotoInput => ({
  bytes: new Blob([hash]),
  mimeType: ext === 'png' ? 'image/png' : 'image/jpeg',
  ext,
  width: 1080,
  height: 1920,
  contentHash: hash.padEnd(64, '0'),
  byteLength: hash.length,
});

describe('사진 파일 판별', () => {
  it('TEST PNG의 형식·크기를 헤더에서 읽는다', async () => {
    const bytes = new Uint8Array(readFileSync('contract/v1.1/assets/TEST-A101.png'));
    expect(sniffRaster(bytes)).toEqual({ mimeType: 'image/png', ext: 'png', width: 640, height: 480 });
    const r = await inspectRasterFile(Object.assign(new Blob([bytes]), { name: 'TEST-A101.png' }));
    expect(r.ok).toBe(true);
    const mock = JSON.parse(readFileSync('contract/v1.1/mockStation.json', 'utf8')) as { data: { assets: { id: string; contentHash: string }[] } };
    if (r.ok) expect(r.contentHash).toBe(mock.data.assets.find((a) => a.id === 'TEST-A101')!.contentHash);
  });

  it('JPEG SOF·WebP(VP8X) 헤더 크기', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x07, 0x80, 0x04, 0x38, 0x03, 0, 0, 0, 0]);
    expect(sniffRaster(jpeg)).toEqual({ mimeType: 'image/jpeg', ext: 'jpg', width: 1080, height: 1920 });
    const webp = new Uint8Array(30);
    webp.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
    webp.set([...'WEBPVP8X'].map((c) => c.charCodeAt(0)), 8);
    webp.set([0x37, 0x04, 0x00, 0x7f, 0x07, 0x00], 24); // 1080-1, 1920-1
    expect(sniffRaster(webp)).toEqual({ mimeType: 'image/webp', ext: 'webp', width: 1080, height: 1920 });
  });

  it('확장자와 실제 형식 불일치·이미지 아님·빈 파일은 거부', async () => {
    const png = new Uint8Array(readFileSync('contract/v1.1/assets/TEST-A101.png'));
    expect((await inspectRasterFile(Object.assign(new Blob([png]), { name: 'a.jpg' }))).ok).toBe(false);
    expect((await inspectRasterFile(Object.assign(new Blob(['<svg/>']), { name: 'a.png' }))).ok).toBe(false);
    expect((await inspectRasterFile(new Blob([]))).ok).toBe(false);
  });

  it('디코딩 크기가 헤더와 다르거나 디코딩 실패면 거부', async () => {
    const png = new Uint8Array(readFileSync('contract/v1.1/assets/TEST-A101.png'));
    expect((await inspectRasterFile(new Blob([png]), async () => ({ width: 1, height: 1 }))).ok).toBe(false);
    expect((await inspectRasterFile(new Blob([png]), async () => { throw new Error('x'); })).ok).toBe(false);
    expect((await inspectRasterFile(new Blob([png]), async () => ({ width: 640, height: 480 }))).ok).toBe(true);
  });
});

describe('구간 사진 연결', () => {
  it('새 guidePhoto Asset을 만들고 PhotoRef revision을 결합한다 (개발용·미검증·사용 승인 대기)', () => {
    const r = must(attachEdgePhoto(ws2(), 'DJN-E001', photo('aa')));
    const asset = r.ws.draft.data.assets.find((a) => a.id === r.assetId)!;
    expect(asset).toMatchObject({ kind: 'guidePhoto', mimeType: 'image/jpeg', path: `assets/${r.assetId}.jpg`, source: 'provided', developmentOnly: true, usageApproval: { status: 'pending', evidenceRef: null } });
    expect(asset.verification.status).toBe('unverified');
    const g = r.ws.draft.data.edges[0]!.guide;
    expect(g.photo).toEqual({ assetId: r.assetId, assetRevision: asset.revision, alt: { ko: '', en: '' } });
    expect(r.ws.files.get(asset.path)).toBeInstanceOf(Blob);
    // 반대 방향 구간에는 복제하지 않음
    expect(r.ws.draft.data.edges[1]!.guide.photo).toBeNull();
  });

  it('교체 시 새 Asset·이전 Asset 정리·guide 무효화·화살표 제거·alt 유지, 같은 바이트는 변화 없음', () => {
    let w = must(attachEdgePhoto(ws2(), 'DJN-E001', photo('aa'))).ws;
    w = must(setEdgePhotoAlt(w, 'DJN-E001', { ko: '편의점 앞 통로', en: 'Corridor by the store' }));
    w = must(setEdgeArrow(w, 'DJN-E001', { x: 0.5, y: 0.6, rotation: 370 }));
    expect(w.draft.data.edges[0]!.guide.arrow).toMatchObject({ rotation: 10 });
    const guideRev = w.draft.data.edges[0]!.guide.revision;
    const oldAsset = w.draft.data.edges[0]!.guide.photo!.assetId;
    expect(must(attachEdgePhoto(w, 'DJN-E001', photo('aa'))).ws).toBe(w);
    const r = must(attachEdgePhoto(w, 'DJN-E001', photo('bb', 'png')));
    const g = r.ws.draft.data.edges[0]!.guide;
    expect(r.replaced).toBe(true);
    expect(r.arrowRemoved).toBe(true);
    expect(g.arrow).toBeNull();
    expect(g.photo!.alt.ko).toBe('편의점 앞 통로');
    expect(g.revision).not.toBe(guideRev);
    expect(r.ws.draft.data.assets.some((a) => a.id === oldAsset)).toBe(false);
    expect([...r.ws.files.keys()].some((p) => p.includes(oldAsset))).toBe(false);
    expect(r.assetId).not.toBe(oldAsset); // 삭제된 Asset ID는 재사용하지 않음
  });

  it('사진 해제 시 Asset과 파일을 정리하고 평면도 Asset은 남긴다', () => {
    let w = must(attachEdgePhoto(ws2(), 'DJN-E001', photo('aa'))).ws;
    w = must(detachEdgePhoto(w, 'DJN-E001'));
    expect(w.draft.data.edges[0]!.guide.photo).toBeNull();
    expect(w.draft.data.assets.map((a) => a.kind)).toEqual(['floorMap']);
    expect([...w.files.keys()]).toEqual(['assets/DJN-A001.svg']);
  });

  it('화살표는 사진이 있어야 하고 0~1 범위만 허용', () => {
    const w = ws2();
    expect(setEdgeArrow(w, 'DJN-E001', { x: 0.5, y: 0.5, rotation: 0 }).ok).toBe(false);
    const p = must(attachEdgePhoto(w, 'DJN-E001', photo('aa'))).ws;
    expect(setEdgeArrow(p, 'DJN-E001', { x: 1.2, y: 0.5, rotation: 0 }).ok).toBe(false);
    const a = must(setEdgeArrow(p, 'DJN-E001', { x: 0.25, y: 0.75, rotation: -90 }));
    expect(a.draft.data.edges[0]!.guide.arrow).toEqual({ x: 0.25, y: 0.75, rotation: 270, photoRevision: p.draft.data.edges[0]!.guide.photo!.assetRevision });
  });
});

it('도착 사진을 별도로 저장하고 교체·해제 시 구간 사진과 기존 작업본을 보존합니다', () => {
  const ws = must(updateNode(ws2(), 'DJN-N001', { roles: ['destination'] }));
  const withDestination = must(saveDestination(ws, null, {
    nodeId: 'DJN-N001', name: { ko: '합성 목적지', en: 'Synthetic destination' },
    description: { ko: '', en: '' }, platformNumber: null,
  }));
  const withGuide = must(attachEdgePhoto(withDestination, 'DJN-E001', photo('aa'))).ws;
  const id = 'DJN-D001';
  const attached = must(attachArrivalPhoto(withGuide, id, photo('aa')));
  const arrivalId = attached.draft.data.destinations[0]!.arrivalPhoto!.assetId;
  expect(attached.draft.data.assets.find(asset => asset.id === arrivalId)).toMatchObject({
    kind: 'arrivalPhoto', source: 'provided', developmentOnly: true, usageApproval: { status: 'pending', evidenceRef: null },
  });
  expect(withGuide.draft.data.destinations[0]!.arrivalPhoto).toBeNull();
  expect(must(attachArrivalPhoto(attached, id, photo('aa')))).toBe(attached);
  const alt = { ko: '합성 안내 사진', en: 'Synthetic photo' };
  const changed = must(updateArrivalPhoto(attached, id, alt));
  const replaced = must(attachArrivalPhoto(changed, id, photo('bb', 'png')));
  expect(replaced.draft.data.destinations[0]!.arrivalPhoto?.alt).toEqual(alt);
  expect(replaced.files.has(`assets/${arrivalId}.jpg`)).toBe(false);
  const removed = must(updateArrivalPhoto(replaced, id, null));
  expect(removed.draft.data.destinations[0]!.arrivalPhoto).toBeNull();
  expect(removed.draft.data.assets.map(asset => asset.kind)).toEqual(['floorMap', 'guidePhoto']);
  expect(removed.draft.data.edges).toEqual(withGuide.draft.data.edges);
});

it('시험 교체는 단일 참조 ID를 유지하고 새 사용 승인을 요구하며 같은 프레임의 확인된 화살표만 갱신합니다', () => {
  const first = must(attachEdgePhoto(ws2(), 'DJN-E001', photo('aa')));
  let workspace = must(setEdgeArrow(first.ws, 'DJN-E001', { x: 0.25, y: 0.75, rotation: 20 }));
  workspace = { ...workspace, draft: { ...workspace.draft, data: { ...workspace.draft.data,
    assets: workspace.draft.data.assets.map(asset => asset.id === first.assetId
      ? { ...asset, usageApproval: { status: 'approved', evidenceRef: 'TEST-old-approval' } } : asset),
  } } };
  const kept = must(attachEdgePhoto(workspace, 'DJN-E001', photo('bb', 'png'), { retainId: true, keepArrow: true }));
  expect(kept.assetId).toBe(first.assetId);
  const asset = kept.ws.draft.data.assets.find(row => row.id === first.assetId)!;
  expect(asset).toMatchObject({ contentHash: photo('bb').contentHash, revision: `${first.assetId}-r2`,
    usageApproval: { status: 'pending', evidenceRef: null }, verification: { status: 'unverified' } });
  expect(kept.ws.draft.data.edges[0]!.guide.arrow).toEqual({ x: 0.25, y: 0.75, rotation: 20, photoRevision: asset.revision });
  expect(kept.ws.files.has(`assets/${first.assetId}.jpg`)).toBe(false);
  expect(workspace.files.has(`assets/${first.assetId}.jpg`)).toBe(true);
  const changedFrame = must(attachEdgePhoto(kept.ws, 'DJN-E001', { ...photo('cc'), width: 1920, height: 1080 },
    { retainId: true, keepArrow: true }));
  expect(changedFrame.ws.draft.data.edges[0]!.guide.arrow).toBeNull();

  const guide = workspace.draft.data.edges[0]!.guide;
  const shared: StationWorkspace = { ...workspace, draft: { ...workspace.draft, data: { ...workspace.draft.data,
    edges: workspace.draft.data.edges.map((edge, index) => index === 1 ? { ...edge, guide: { ...edge.guide, photo: guide.photo } } : edge),
  } } };
  const detached = must(attachEdgePhoto(shared, 'DJN-E001', photo('dd'), { retainId: true }));
  expect(detached.assetId).not.toBe(first.assetId);
  expect(detached.ws.draft.data.edges[1]!.guide.photo).toEqual(guide.photo);
  expect(detached.ws.files.has(`assets/${first.assetId}.jpg`)).toBe(true);
});
