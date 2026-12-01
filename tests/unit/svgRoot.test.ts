import { describe, expect, it } from 'vitest';
import fixtures from '../../contract/v1.1/validation/contract-fixtures.json';
import { floorMapMetadataMatches, readSvgRoot } from '../../src/domain/svg/svgRoot';
import type { ViewBox } from '../../src/contract';

type SvgCase = {
  svg: string;
  dimensions: { width: number | null; height: number | null };
  floorViewBox: ViewBox | null;
  valid: boolean;
};

/** 테스트 전용: fixture 문자열의 루트 속성만 추출합니다. */
function rootAttrs(svg: string) {
  const tag = /^<svg\b([^>]*)\/?>/.exec(svg)?.[1] ?? '';
  const attr = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
  return { viewBox: attr('viewBox'), width: attr('width'), height: attr('height') };
}

describe('floorMap SVG 루트 규칙 (계약 svgCases 대조)', () => {
  const cases = (fixtures as { svgCases: SvgCase[] }).svgCases;

  it('계약 fixture 사례 수', () => {
    expect(cases.length).toBe(18);
  });

  it.each(cases.map((c, i) => [i, c] as const))('사례 %i', (_i, c) => {
    const root = readSvgRoot(rootAttrs(c.svg));
    expect(floorMapMetadataMatches(root, c.dimensions, c.floorViewBox)).toBe(c.valid);
  });

  it('대전역 3층 평면도 루트 속성(viewBox 0 0 1400 680, 1400×680)은 규칙을 만족한다', () => {
    const root = readSvgRoot({ viewBox: '0 0 1400 680', width: '1400', height: '680' });
    expect(root).toEqual({ ok: true, viewBox: { minX: 0, minY: 0, width: 1400, height: 680 }, width: 1400, height: 680 });
    expect(floorMapMetadataMatches(root, { width: 1400, height: 680 }, { minX: 0, minY: 0, width: 1400, height: 680 })).toBe(true);
  });

  it('외부 레이아웃 의존 단위와 한쪽만 선언한 크기는 거부한다', () => {
    expect(readSvgRoot({ viewBox: '0 0 10 10', width: '10em', height: '10' })).toEqual({ ok: false, reason: 'size-unit' });
    expect(readSvgRoot({ viewBox: '0 0 10 10', width: 'calc(1px)', height: '10' })).toEqual({ ok: false, reason: 'size-unit' });
    expect(readSvgRoot({ viewBox: '0 0 10 10', width: '10', height: null })).toEqual({ ok: false, reason: 'size-pair' });
    expect(readSvgRoot({ viewBox: null, width: '10', height: '10' })).toEqual({ ok: false, reason: 'viewbox-missing' });
  });
});
