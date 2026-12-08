import { describe, expect, it } from 'vitest';
import { addEdge, addFloorWithMap, addNode, createStation, editorConsistencyProblems, setFloorScale, type FloorMapInput } from '../../src/domain/editor/commands';
import { deleteFloor, renameFloor, replaceFloorMap } from '../../src/domain/editor/floors';
import type { CommandResult, StationWorkspace } from '../../src/domain/editor/state';

function must<T>(r: CommandResult<T>): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

const map = (hash: string, width = 1000, height = 600): FloorMapInput => ({
  bytes: new Blob([`<svg data-h="${hash}"/>`]),
  contentHash: hash.repeat(64).slice(0, 64),
  byteLength: 20,
  viewBox: { minX: 0, minY: 0, width, height },
  width,
  height,
});

function station(): StationWorkspace {
  const ws = must(createStation('TST', { ko: '시험역', en: 'Test' }));
  return must(addFloorWithMap(ws, 1, { ko: '1층', en: '1F' }, map('a')));
}

describe('renameFloor', () => {
  it('이름을 바꾸고 층 검증을 무효화한다', () => {
    const ws = station();
    const before = ws.draft.data.floors[0]!;
    const next = must(renameFloor(ws, 'TST-F001', { ko: ' 1층 맞이방 ', en: '1F Concourse' }));
    const f = next.draft.data.floors[0]!;
    expect(f.name).toEqual({ ko: '1층 맞이방', en: '1F Concourse' });
    expect(f.id).toBe('TST-F001');
    expect(f.revision).not.toBe(before.revision);
    expect(f.verification.status).toBe('unverified');
    expect(next.draft.revision).not.toBe(ws.draft.revision);
  });

  it('한국어 이름이 비면 막고, 같으면 그대로 돌려준다', () => {
    const ws = station();
    expect(renameFloor(ws, 'TST-F001', { ko: '  ', en: 'x' }).ok).toBe(false);
    expect(must(renameFloor(ws, 'TST-F001', { ko: '1층', en: '1F' }))).toBe(ws);
    expect(renameFloor(ws, 'TST-F009', { ko: 'a', en: '' }).ok).toBe(false);
  });
});

describe('replaceFloorMap', () => {
  it('새 Asset으로 바꾸고 이전 Asset과 파일을 지운다', () => {
    const ws = station();
    const next = must(replaceFloorMap(ws, 'TST-F001', map('b', 1200, 700)));
    const f = next.draft.data.floors[0]!;
    expect(f.mapAssetId).toBe('TST-A002');
    expect(f.viewBox).toEqual({ minX: 0, minY: 0, width: 1200, height: 700 });
    expect(next.draft.data.assets.map((a) => a.id)).toEqual(['TST-A002']);
    expect(next.files.has('assets/TST-A001.svg')).toBe(false);
    expect(next.files.has('assets/TST-A002.svg')).toBe(true);
    expect(f.verification.status).toBe('unverified');
    expect(editorConsistencyProblems(next.draft.data)).toEqual([]);
  });

  it('같은 파일이면 바꾸지 않는다', () => {
    const ws = station();
    expect(must(replaceFloorMap(ws, 'TST-F001', map('a')))).toBe(ws);
  });

  it('새 범위 밖의 지점·경로선이 있으면 막고 ID를 알려 준다', () => {
    let ws = station();
    const a = must(addNode(ws, 'TST-F001', { x: 100, y: 100 }));
    const b = must(addNode(a.ws, 'TST-F001', { x: 900, y: 500 }));
    ws = must(addEdge(b.ws, a.nodeId, b.nodeId, { kind: 'walkway', withReverse: false })).ws;
    const r = replaceFloorMap(ws, 'TST-F001', map('c', 500, 300));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.references).toEqual(['TST-N002', 'TST-E001']);
    // 범위 안의 좌표는 그대로 두고 축척과 기존 환산 거리는 비웁니다.
    ws = must(setFloorScale(ws, 'TST-F001', 0.1, '시험 근거'));
    const ok = must(replaceFloorMap(ws, 'TST-F001', map('d', 1000, 600)));
    expect(ok.draft.data.nodes.map((n) => n.point)).toEqual(ws.draft.data.nodes.map((n) => n.point));
    expect(ok.draft.data.floors[0]!.metersPerUnit).toBeNull();
    expect(ok.draft.data.floors[0]!.scaleEvidenceRef).toBeNull();
    expect(ok.draft.data.edges[0]!.distanceMeters).toBeNull();
    expect(ok.draft.data.nodes[0]!.revision).not.toBe(ws.draft.data.nodes[0]!.revision);
    expect(ok.draft.data.edges[0]!.revision).not.toBe(ws.draft.data.edges[0]!.revision);
  });

  it('삭제한 Asset ID는 재사용하지 않는다', () => {
    let ws = station();
    ws = must(replaceFloorMap(ws, 'TST-F001', map('b')));
    ws = must(replaceFloorMap(ws, 'TST-F001', map('c')));
    expect(ws.draft.data.floors[0]!.mapAssetId).toBe('TST-A003');
  });
});

describe('deleteFloor', () => {
  it('지점이 남아 있으면 막는다', () => {
    const ws = station();
    const a = must(addNode(ws, 'TST-F001', { x: 10, y: 10 }));
    const r = deleteFloor(a.ws, 'TST-F001');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.references).toEqual(['TST-N001']);
  });

  it('층과 지도 Asset·파일을 함께 지운다', () => {
    let ws = station();
    ws = must(addFloorWithMap(ws, 2, { ko: '2층', en: '2F' }, map('e')));
    const next = must(deleteFloor(ws, 'TST-F001'));
    expect(next.draft.data.floors.map((f) => f.id)).toEqual(['TST-F002']);
    expect(next.draft.data.assets.map((a) => a.id)).toEqual(['TST-A002']);
    expect(next.files.has('assets/TST-A001.svg')).toBe(false);
    expect(deleteFloor(next, 'TST-F001').ok).toBe(false);
  });
});
