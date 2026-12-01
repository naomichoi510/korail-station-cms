import type { Floor, MeasuredValue, Point } from '../contract';

export function polylineLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** 0.001m 단위로 맞춘 값. 계약 비용 비교 단위와 같습니다. */
export function roundMeters(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * 같은 층 구간 geometry 길이 × 층 축척으로 거리를 계산합니다 (source=scaledMap).
 * 축척(metersPerUnit)과 근거(scaleEvidenceRef)가 모두 있어야 하며, 없으면 null입니다 (DATA_SCHEMA §5).
 * 층간 구간(geometry=[])은 좌표로 계산하지 않습니다.
 */
export function scaledDistance(geometry: readonly Point[], floor: Pick<Floor, 'metersPerUnit' | 'scaleEvidenceRef'>): MeasuredValue | null {
  if (geometry.length < 2) return null;
  const mpu = floor.metersPerUnit;
  const ref = floor.scaleEvidenceRef;
  if (mpu === null || !Number.isFinite(mpu) || mpu <= 0 || ref === null || ref.trim() === '') return null;
  const value = roundMeters(polylineLength(geometry) * mpu);
  if (!(value > 0) || value > Number.MAX_SAFE_INTEGER / 1000) return null;
  return { value, source: 'scaledMap', evidenceRef: ref };
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}
