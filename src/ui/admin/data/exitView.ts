/**
 * 출입구 화면용 모양(화면 전용).
 * TODO(contract): v1.1에는 출입구(exit)·주변 장소·출입구↔정류장/노드 관계가 없습니다.
 * 명세 제안 관계: 버스 = 정류장이 이 출입구에 속함(stop.exitId === exit.id), 주차장 = exit.nodeIds.includes(arrivalNodeId).
 * 지금은 출입구 지점(nodeId)을 교통수단 드롭다운에서 고르면 그 행이 출입구 화면에 나오도록 화면에서만 연결합니다.
 */
import type { ItemRow } from './itemRow';

export interface ExitView {
  id: string;
  name: string;
  /** 이 출입구를 나타내는 지점 id — 교통수단 표의 정류장·길안내 도착 지점 드롭다운에 출입구 이름으로 나옴 */
  nodeId: string;
  /**
   * 이 출입구 쪽 다른 노드 id(예시 데이터용).
   * TODO(stage): 길안내 편집에서 노드를 추가하면 거기서 나오게 바꿀 예정. 지금은 더미.
   */
  nearNodeIds: string[];
}

/** 이 출입구에 속하는 지점 id 전체 */
export const exitNodeIds = (exit: ExitView) => [exit.nodeId, ...exit.nearNodeIds];

/** 주변 가볼만한 곳 행: fields = name · description · mapUrl */
export type NearbyPlaceRow = ItemRow;

/** 지도 링크 형식 검사 — http(s) 주소 또는 'map.naver.com/...'처럼 도메인으로 시작하는 주소 */
export function normalizeMapUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname.includes('.') || /\s/.test(v)) return null;
    return u.href;
  } catch {
    return null;
  }
}

const linked = (exit: ExitView, r: ItemRow, keys: string[]) => {
  const ids = exitNodeIds(exit);
  return keys.some((k) => typeof r.fields[k] === 'string' && ids.includes(r.fields[k]));
};
/** 버스: 정류장 또는 길안내 도착 지점이 이 출입구인 행 */
export const busRowsForExit = (exit: ExitView, rows: ItemRow[]) => rows.filter((r) => linked(exit, r, ['stopNodeId', 'arrivalNodeId']));
/** 주차장: 길안내 도착 지점이 이 출입구인 행 */
export const parkingRowsForExit = (exit: ExitView, rows: ItemRow[]) => rows.filter((r) => linked(exit, r, ['arrivalNodeId']));
