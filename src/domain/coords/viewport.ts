import type { Point, ViewBox } from '../../contract';

/**
 * 화면 표시 상태. 지도 좌표(viewBox 단위) → 화면 px 변환에만 쓰며 저장 데이터에 들어가지 않습니다.
 * screen = (map - viewBox.min) * scale + translate
 */
export interface Viewport {
  readonly scale: number;
  readonly tx: number;
  readonly ty: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const MIN_SCALE = 0.05;
export const MAX_SCALE = 40;

/** CMS 좌표 저장 정밀도(소수 자릿수). 계약에 규칙이 없어 CMS 정책으로 둡니다. */
export const COORD_DECIMALS = 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mapToScreen(p: Point, vb: ViewBox, v: Viewport): Point {
  return { x: (p.x - vb.minX) * v.scale + v.tx, y: (p.y - vb.minY) * v.scale + v.ty };
}

export function screenToMap(p: Point, vb: ViewBox, v: Viewport): Point {
  return { x: (p.x - v.tx) / v.scale + vb.minX, y: (p.y - v.ty) / v.scale + vb.minY };
}

/** 지도 전체가 컨테이너 안에 들어오도록 맞춥니다. */
export function fitViewport(vb: ViewBox, container: Size, padding = 24): Viewport {
  const availW = Math.max(1, container.width - padding * 2);
  const availH = Math.max(1, container.height - padding * 2);
  const scale = clamp(Math.min(availW / vb.width, availH / vb.height), MIN_SCALE, MAX_SCALE);
  return {
    scale,
    tx: (container.width - vb.width * scale) / 2,
    ty: (container.height - vb.height * scale) / 2,
  };
}

/** 화면의 기준점(커서 위치) 아래 지도 지점이 그대로 남도록 확대/축소합니다. */
export function zoomAt(v: Viewport, anchor: Point, factor: number): Viewport {
  if (!Number.isFinite(factor) || factor <= 0) return v;
  const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
  const k = scale / v.scale;
  return { scale, tx: anchor.x - (anchor.x - v.tx) * k, ty: anchor.y - (anchor.y - v.ty) * k };
}

export function panBy(v: Viewport, dx: number, dy: number): Viewport {
  return { scale: v.scale, tx: v.tx + dx, ty: v.ty + dy };
}

/** 저장할 지도 좌표를 CMS 정밀도로 맞춥니다. 화면 배율과 무관합니다. */
export function quantizePoint(p: Point): Point {
  const f = 10 ** COORD_DECIMALS;
  const q = (n: number) => {
    const r = Math.round(n * f) / f;
    return Object.is(r, -0) ? 0 : r;
  };
  return { x: q(p.x), y: q(p.y) };
}

export function isInsideViewBox(p: Point, vb: ViewBox): boolean {
  return (
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= vb.minX &&
    p.x <= vb.minX + vb.width &&
    p.y >= vb.minY &&
    p.y <= vb.minY + vb.height
  );
}
