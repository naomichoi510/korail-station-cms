import { describe, expect, it } from 'vitest';
import { createStation, renameNavigationEntry, reorderNavigationEntries, saveCategory, saveDestinationMenu } from '../../src/domain/editor/commands';
import type { CommandResult, StationWorkspace } from '../../src/domain/editor/state';

function value(result: CommandResult): StationWorkspace {
  if (!result.ok) throw Error(result.message);
  return result.value;
}

function workspace() {
  let ws = value(createStation('LAB', { ko: '합성역', en: 'Synthetic station' }));
  for (const id of ['exit', 'facilities']) ws = value(saveCategory(ws, id, { ko: id, en: id }, false));
  for (const [id, categoryId] of [
    ['city-bus', 'exit'], ['station-exits', 'exit'], ['parking', 'exit'], ['dining', 'facilities'],
  ] as const) {
    ws = value(saveDestinationMenu(ws, { id, categoryId, name: { ko: id, en: id }, legacyMobileDestinationId: null, destinationIds: [] }, false));
  }
  return ws;
}

describe('사이드바 순서와 이름 저장', () => {
  it('같은 카테고리의 선택된 슬롯만 바꾸고 다른 항목과 원본 작업공간을 유지합니다', () => {
    const ws = workspace();
    const original = ws.draft.data.navigationEntries;
    const result = value(reorderNavigationEntries(ws, 'exit', ['parking', 'city-bus']));
    expect(result.draft.data.navigationEntries.map(item => [item.id, item.order])).toEqual([
      ['city-bus', 3], ['station-exits', 2], ['parking', 1], ['dining', 1],
    ]);
    expect(result.draft.data.navigationEntries[1]).toBe(original[1]);
    expect(result.draft.data.navigationEntries[3]).toBe(original[3]);
    expect(original.map(item => item.order)).toEqual([1, 2, 3, 1]);
    expect(reorderNavigationEntries(ws, 'exit', ['city-bus', 'dining']).ok).toBe(false);
    expect(reorderNavigationEntries(ws, 'exit', ['city-bus', 'city-bus']).ok).toBe(false);
    expect(value(reorderNavigationEntries(ws, 'exit', ['city-bus', 'parking']))).toBe(ws);
  });

  it('이전 데이터의 동일 순서 값도 일관된 목록 순서로 저장합니다', () => {
    const ws = workspace();
    ws.draft.data.navigationEntries.forEach(item => { item.order = 0; });
    const result = value(reorderNavigationEntries(ws, 'exit', ['parking', 'city-bus']));
    expect(result.draft.data.navigationEntries.map(item => [item.id, item.order])).toEqual([
      ['city-bus', 2], ['station-exits', 3], ['parking', 1], ['dining', 0],
    ]);
  });

  it('이름 변경은 영문·콘텐츠·모바일 연결을 그대로 보존합니다', () => {
    const ws = workspace();
    const entry = ws.draft.data.navigationEntries[0]!;
    entry.target = { kind: 'content', text: { ko: '안내', en: 'Guide' } };
    entry.pendingDetail = { ko: '준비 중', en: 'Pending' };
    entry.legacyMobileDestinationId = 'exit-city-bus';
    const changed = value(renameNavigationEntry(ws, entry.id, ' 시내버스 ')).draft.data.navigationEntries[0];
    expect(changed).toEqual({ ...entry, name: { ko: '시내버스', en: 'city-bus' } });
    expect(renameNavigationEntry(ws, entry.id, ' ').ok).toBe(false);
  });
});
