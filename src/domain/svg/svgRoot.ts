import type { ViewBox } from '../../contract';

/**
 * floorMap SVG 루트의 viewBox/width/height를 DATA_SCHEMA §5 규칙으로 읽습니다.
 * 표시용 좌표계 확인 전용이며, 위험 요소 검사·바이트 검사 등 import 경계의 보안 검사(D단계)를 대신하지 않습니다.
 */
export type SvgRootResult =
  | { ok: true; viewBox: ViewBox; width: number | null; height: number | null }
  | { ok: false; reason: SvgRootFailure };

export type SvgRootFailure = 'viewbox-missing' | 'viewbox-syntax' | 'viewbox-range' | 'size-pair' | 'size-unit' | 'size-range';

const NUMBER = String.raw`[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?`;
const SEP = String.raw`(?:\s+|\s*,\s*)`;
const VIEWBOX_RE = new RegExp(String.raw`^\s*(${NUMBER})${SEP}(${NUMBER})${SEP}(${NUMBER})${SEP}(${NUMBER})\s*$`);
const LENGTH_RE = new RegExp(String.raw`^\s*(${NUMBER})(?:px)?\s*$`);

export function parseViewBox(raw: string | null): ViewBox | Extract<SvgRootResult, { ok: false }> {
  if (raw === null) return { ok: false, reason: 'viewbox-missing' };
  const m = VIEWBOX_RE.exec(raw);
  if (!m) return { ok: false, reason: 'viewbox-syntax' };
  const [minX, minY, width, height] = m.slice(1, 5).map(Number) as [number, number, number, number];
  if (![minX, minY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    return { ok: false, reason: 'viewbox-range' };
  }
  return { minX, minY, width, height };
}

/** 루트 속성 값(문자열 또는 미선언 null)으로 판정합니다. */
export function readSvgRoot(attrs: { viewBox: string | null; width: string | null; height: string | null }): SvgRootResult {
  const vb = parseViewBox(attrs.viewBox);
  if ('ok' in vb) return vb;
  if (attrs.width === null && attrs.height === null) return { ok: true, viewBox: vb, width: null, height: null };
  if (attrs.width === null || attrs.height === null) return { ok: false, reason: 'size-pair' };
  const w = LENGTH_RE.exec(attrs.width);
  const h = LENGTH_RE.exec(attrs.height);
  if (!w || !h) return { ok: false, reason: 'size-unit' };
  const width = Number(w[1]);
  const height = Number(h[1]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, reason: 'size-range' };
  }
  return { ok: true, viewBox: vb, width, height };
}

export function sameViewBox(a: ViewBox | null, b: ViewBox | null): boolean {
  if (a === null || b === null) return false;
  return a.minX === b.minX && a.minY === b.minY && a.width === b.width && a.height === b.height;
}

/**
 * Asset의 width/height 메타데이터와 Floor.viewBox가 SVG 원본 루트와 정합하는지 확인합니다 (OPEN-03).
 */
export function floorMapMetadataMatches(
  root: SvgRootResult,
  assetSize: { width: number | null; height: number | null },
  floorViewBox: ViewBox | null,
): boolean {
  if (!root.ok) return false;
  if (!sameViewBox(root.viewBox, floorViewBox)) return false;
  if (root.width === null) return assetSize.width === null && assetSize.height === null;
  return assetSize.width === root.width && assetSize.height === root.height;
}
