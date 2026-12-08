/**
 * 출입구 화면용 모양(화면 전용).
 * TODO(contract): v1.1에는 출입구(exit)·주변 장소·출입구↔정류장/노드 관계가 없습니다.
 * 명세 제안 관계: 버스 = 정류장이 이 출입구에 속함(stop.exitId === exit.id), 주차장 = exit.nodeIds.includes(arrivalNodeId).
 * 지금은 정류장 노드 목록(stopNodeIds)과 출입구 쪽 노드 목록(nodeIds)으로 화면에서만 걸러 보여 줍니다.
 */
import type { ItemRow } from './itemRow';

export interface ExitView {
  id: string;
  name: string;
  /** 이 출입구에 속한 정류장(출구 노드) id */
  stopNodeIds: string[];
  /** 이 출입구 쪽 길안내 노드 id */
  nodeIds: string[];
}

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

export const busRowsForExit = (exit: ExitView, rows: ItemRow[]) => rows.filter((r) => typeof r.fields.stopNodeId === 'string' && exit.stopNodeIds.includes(r.fields.stopNodeId));
export const parkingRowsForExit = (exit: ExitView, rows: ItemRow[]) => rows.filter((r) => typeof r.fields.arrivalNodeId === 'string' && exit.nodeIds.includes(r.fields.arrivalNodeId));
