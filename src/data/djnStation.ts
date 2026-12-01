import djn3fSvg from './stations/djn-3f.svg?raw';
import { addFloorWithMap, createStation, setFloorScale } from '../domain/editor/commands';
import type { StationWorkspace } from '../domain/editor/state';
import { inspectSvgFile } from '../exchange/svgFile';

/**
 * 대전역(DJN) 기본 데이터: 사용자가 만든 3층 지도(Figma `Map / 대전역 3F`, 1400×680)와 축척.
 * 지점·구간·사진은 넣지 않습니다(관리자가 CMS에서 입력). 현장 검증 전이므로 모두 미검증·개발용입니다.
 */
export const DJN_STATION_ID = 'DJN';
export const DJN_3F_NUMBER = 3;
/** 1 지도 단위 ≈ 0.133m (승강장연결통로-1~6 간 116m ↔ 875단위). 경로 비교용 근삿값입니다. */
export const DJN_3F_METERS_PER_UNIT = 0.133;
export const DJN_3F_SCALE_EVIDENCE = 'A2103034-007 지상3층 평면도(A3 1:1000 환산), 승강장연결통로-1~6 간 116m 대조, 2026-12-01';

/**
 * 대전역 3층 지도를 붙인 작업본을 만듭니다.
 * - existing이 없으면 새 DJN 역사를 만듭니다.
 * - existing에 층이 하나도 없으면 그 역사에 3층 지도를 붙입니다.
 * - existing에 이미 층이 있으면 건드리지 않고 null을 돌려줍니다(사용자 작업 보존).
 */
export async function buildDjnWorkspace(existing: StationWorkspace | null, parser?: DOMParser): Promise<StationWorkspace | null> {
  if (existing && existing.draft.data.floors.length > 0) return null;
  let ws = existing;
  if (!ws) {
    const created = createStation(DJN_STATION_ID, { ko: '대전역', en: 'Daejeon' });
    if (!created.ok) throw new Error(created.message);
    ws = created.value;
  }
  const svg = await inspectSvgFile(new Blob([djn3fSvg], { type: 'image/svg+xml' }), parser);
  if (!svg.ok) throw new Error(`대전역 3층 지도 검사 실패: ${svg.problems.join(' ')}`);
  const withFloor = addFloorWithMap(ws, DJN_3F_NUMBER, { ko: '3층', en: '3F' }, {
    bytes: new Blob([svg.bytes as Uint8Array<ArrayBuffer>], { type: 'image/svg+xml' }),
    contentHash: svg.contentHash,
    byteLength: svg.byteLength,
    viewBox: svg.root.viewBox,
    width: svg.root.width,
    height: svg.root.height,
  });
  if (!withFloor.ok) throw new Error(withFloor.message);
  const floorId = withFloor.value.draft.data.floors.find((f) => f.order === DJN_3F_NUMBER)!.id;
  const scaled = setFloorScale(withFloor.value, floorId, DJN_3F_METERS_PER_UNIT, DJN_3F_SCALE_EVIDENCE);
  if (!scaled.ok) throw new Error(scaled.message);
  return scaled.value;
}
