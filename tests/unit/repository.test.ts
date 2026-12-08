import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { openRepository } from '../../src/storage/indexedDbRepository';
import { addFloorWithMap, addNode, createStation } from '../../src/domain/editor/commands';
import type { CommandResult, StationWorkspace } from '../../src/domain/editor/state';

function must<T>(r: CommandResult<T>): T {
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

function station(id: string): StationWorkspace {
  const ws = must(createStation(id, { ko: id, en: id }));
  return must(addFloorWithMap(ws, 1, { ko: '1층', en: 'F1' }, { bytes: new Blob([`<svg ${id}/>`]), contentHash: 'a'.repeat(64), byteLength: 8, viewBox: { minX: 0, minY: 0, width: 10, height: 10 }, width: null, height: null }));
}

describe('IndexedDB 저장소', () => {
  it('draft·메타·Blob을 저장하고 다시 불러온다 (새로고침 복원)', async () => {
    const factory = new IDBFactory();
    const repo = await openRepository(factory, 'test1');
    const ws = must(addNode(station('DJN'), 'DJN-F001', { x: 1, y: 2 })).ws;
    await repo.save(ws);
    const repo2 = await openRepository(factory, 'test1'); // 새 연결 = 새로고침
    const back = await repo2.load('DJN');
    expect(back?.draft).toEqual(ws.draft);
    expect(back?.meta).toEqual(ws.meta);
    expect(await back!.files.get('assets/DJN-A001.svg')!.text()).toBe('<svg DJN/>');
    expect((await repo2.list()).map((s) => s.id)).toEqual(['DJN']);
  });

  it('역사별로 격리되고, 다시 저장하면 지워진 파일이 남지 않는다', async () => {
    const repo = await openRepository(new IDBFactory(), 'test2');
    await repo.save(station('DJN'));
    await repo.save(station('TEST'));
    const djn = station('DJN');
    const emptied: StationWorkspace = { ...djn, files: new Map(), draft: { ...djn.draft, data: { ...djn.draft.data, assets: [], floors: [] } } };
    await repo.save(emptied);
    expect((await repo.load('DJN'))!.files.size).toBe(0);
    expect((await repo.load('TEST'))!.files.size).toBe(1);
    await repo.remove('DJN');
    expect(await repo.load('DJN')).toBeNull();
    expect((await repo.list()).map((s) => s.id)).toEqual(['TEST']);
  });

  it('저장 실패 시 이전 데이터를 그대로 유지한다 (원자 저장)', async () => {
    const repo = await openRepository(new IDBFactory(), 'test3');
    const ws = station('DJN');
    await repo.save(ws);
    const broken = { ...ws, meta: { ...ws.meta, bad: () => 1 } as unknown as StationWorkspace['meta'] };
    await expect(repo.save(broken)).rejects.toBeTruthy();
    const back = await repo.load('DJN');
    expect(back?.draft).toEqual(ws.draft);
    expect(back?.files.size).toBe(1);
  });

  it('같은 초안을 연 두 탭에서 늦은 저장이 먼저 저장한 자료를 덮어쓰지 않습니다', async () => {
    const factory = new IDBFactory();
    const first = await openRepository(factory, 'test-tabs');
    const second = await openRepository(factory, 'test-tabs');
    const initial = station('SYN');
    await first.save(initial, null);
    const expected = (await second.load('SYN'))!;
    const winner = must(addNode(initial, 'SYN-F001', { x: 1, y: 1 })).ws;
    const stale = must(addNode(expected, 'SYN-F001', { x: 2, y: 2 })).ws;
    expect(winner.draft.revision).toBe(stale.draft.revision);
    await first.save(winner, initial);
    await expect(second.save(stale, expected)).rejects.toThrow('다른 탭에서');
    await expect(second.save(initial, null)).rejects.toThrow('다른 탭에서');
    expect((await first.load('SYN'))?.draft).toEqual(winner.draft);
  });

  it('참조되지 않는 파일이나 1.1이 아닌 draft는 저장하지 않는다', async () => {
    const repo = await openRepository(new IDBFactory(), 'test4');
    const ws = station('DJN');
    await expect(repo.save({ ...ws, files: new Map([...ws.files, ['assets/x.png', new Blob(['x'])]]) })).rejects.toThrow('참조되지 않는 파일');
    await expect(repo.save({ ...ws, draft: { ...ws.draft, schemaVersion: '1.0' as '1.1' } })).rejects.toThrow();
    expect(await repo.load('DJN')).toBeNull();
  });
});
