import { describe, expect, it } from 'vitest';
import {
  fitViewport,
  isInsideViewBox,
  mapToScreen,
  panBy,
  quantizePoint,
  screenToMap,
  zoomAt,
  MAX_SCALE,
  MIN_SCALE,
  type Viewport,
} from '../../src/domain/coords/viewport';
import type { ViewBox } from '../../src/contract';

const DJN_3F: ViewBox = { minX: 0, minY: 0, width: 1400, height: 680 };
const SHIFTED: ViewBox = { minX: -10, minY: -5, width: 100, height: 50 };

function close(a: number, b: number) {
  expect(Math.abs(a - b)).toBeLessThan(1e-9);
}

describe('좌표 변환 (지도 viewBox ↔ 화면)', () => {
  it.each([DJN_3F, SHIFTED])('왕복 변환 시 지도 좌표가 보존된다 (%o)', (vb) => {
    const viewports: Viewport[] = [
      { scale: 1, tx: 0, ty: 0 },
      { scale: 0.37, tx: 120.5, ty: -33 },
      { scale: 12.25, tx: -5000, ty: 2000 },
    ];
    const points = [
      { x: vb.minX, y: vb.minY },
      { x: vb.minX + vb.width, y: vb.minY + vb.height },
      { x: vb.minX + vb.width * 0.3127, y: vb.minY + vb.height * 0.811 },
    ];
    for (const v of viewports) {
      for (const p of points) {
        const back = screenToMap(mapToScreen(p, vb, v), vb, v);
        close(back.x, p.x);
        close(back.y, p.y);
      }
    }
  });

  it('확대/축소 후에도 커서 아래 지도 지점이 고정된다', () => {
    let v: Viewport = { scale: 0.8, tx: 40, ty: 30 };
    const anchor = { x: 512, y: 300 };
    const before = screenToMap(anchor, DJN_3F, v);
    for (const f of [1.25, 1.25, 3, 0.5, 0.1, 7]) {
      v = zoomAt(v, anchor, f);
      const after = screenToMap(anchor, DJN_3F, v);
      close(after.x, before.x);
      close(after.y, before.y);
    }
  });

  it('배율은 한계값 안으로 제한되고 잘못된 배율은 무시된다', () => {
    const v = { scale: 1, tx: 0, ty: 0 };
    expect(zoomAt(v, { x: 0, y: 0 }, 1e9).scale).toBe(MAX_SCALE);
    expect(zoomAt(v, { x: 0, y: 0 }, 1e-9).scale).toBe(MIN_SCALE);
    expect(zoomAt(v, { x: 0, y: 0 }, Number.NaN)).toBe(v);
    expect(zoomAt(v, { x: 0, y: 0 }, -2)).toBe(v);
  });

  it('맞춤 시 지도 전체가 컨테이너 안에 들어가고 가운데 정렬된다', () => {
    const container = { width: 1200, height: 800 };
    const v = fitViewport(DJN_3F, container, 24);
    const tl = mapToScreen({ x: 0, y: 0 }, DJN_3F, v);
    const br = mapToScreen({ x: 1400, y: 680 }, DJN_3F, v);
    expect(tl.x).toBeGreaterThanOrEqual(24 - 1e-9);
    expect(br.x).toBeLessThanOrEqual(1200 - 24 + 1e-9);
    expect(tl.y).toBeGreaterThanOrEqual(0);
    expect(br.y).toBeLessThanOrEqual(800);
    close((tl.x + br.x) / 2, 600);
    close((tl.y + br.y) / 2, 400);
  });

  it('같은 화면 위치를 찍어도 확대/이동 상태와 무관하게 같은 지도 지점이 저장된다', () => {
    const target = { x: 412.34, y: 238.9 };
    const viewports: Viewport[] = [
      fitViewport(DJN_3F, { width: 1000, height: 700 }),
      zoomAt(fitViewport(DJN_3F, { width: 1000, height: 700 }), { x: 300, y: 300 }, 6),
      panBy({ scale: 2.5, tx: -400, ty: -100 }, 37, -12),
    ];
    for (const v of viewports) {
      const clicked = mapToScreen(target, DJN_3F, v);
      expect(quantizePoint(screenToMap(clicked, DJN_3F, v))).toEqual(target);
    }
  });

  it('저장 좌표 정밀도 정책: 소수 둘째 자리, -0 없음', () => {
    expect(quantizePoint({ x: 1.23456, y: -0.0001 })).toEqual({ x: 1.23, y: 0 });
    expect(Object.is(quantizePoint({ x: -0.001, y: 0 }).x, 0)).toBe(true);
  });

  it('viewBox 범위 검사', () => {
    expect(isInsideViewBox({ x: 0, y: 680 }, DJN_3F)).toBe(true);
    expect(isInsideViewBox({ x: 1400.01, y: 10 }, DJN_3F)).toBe(false);
    expect(isInsideViewBox({ x: -10, y: -5 }, SHIFTED)).toBe(true);
    expect(isInsideViewBox({ x: Number.NaN, y: 0 }, DJN_3F)).toBe(false);
  });
});
