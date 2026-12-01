import { readSvgRoot, type SvgRootResult } from '../domain/svg/svgRoot';
import { sha256Hex } from '../lib/sha256';

export const MAX_SVG_BYTES = 5 * 1024 * 1024; // DATA_SCHEMA §8

/** 평면도에 허용하는 SVG 요소 (정적 도형·텍스트·그라데이션). */
const ALLOWED_ELEMENTS = new Set([
  'svg', 'g', 'defs', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'clipPath', 'mask', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'use', 'symbol',
]);

export type SvgInspection =
  | {
      ok: true;
      root: Extract<SvgRootResult, { ok: true }>;
      bytes: Uint8Array;
      contentHash: string;
      byteLength: number;
    }
  | { ok: false; problems: string[] };

/**
 * 평면도 SVG 파일 검사 (가져오기 경계). 원문을 DOM에 주입하지 않고 DOMParser로 읽기만 합니다.
 * - 크기 5MB, UTF-8 XML, 루트 svg, viewBox·크기 쌍 규칙
 * - script·foreignObject·image 등 비허용 요소, on* 이벤트 속성, 외부 참조(href·url())·DOCTYPE/ENTITY 거부
 * 범용 sanitizer가 아니며 ZIP 경계 검사는 exchange/safeZip.ts·stationZip.ts가 함께 맡습니다.
 */
export async function inspectSvgFile(file: Blob, parser: DOMParser = new DOMParser()): Promise<SvgInspection> {
  const problems: string[] = [];
  if (file.size > MAX_SVG_BYTES) return { ok: false, problems: ['파일이 5MB를 넘습니다.'] };
  if (file.size === 0) return { ok: false, problems: ['빈 파일입니다.'] };
  const bytes = new Uint8Array(await file.arrayBuffer());
  let source: string;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, problems: ['UTF-8 텍스트가 아닙니다.'] };
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) problems.push('DOCTYPE/ENTITY 선언은 허용하지 않습니다.');
  const doc = parser.parseFromString(source, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return { ok: false, problems: ['SVG(XML) 형식 오류입니다.'] };
  const rootEl = doc.documentElement;
  if (rootEl.localName !== 'svg' || rootEl.namespaceURI !== 'http://www.w3.org/2000/svg') {
    return { ok: false, problems: ['루트 요소가 SVG가 아닙니다.'] };
  }

  const walker = doc.createTreeWalker(rootEl, 1 /* NodeFilter.SHOW_ELEMENT */);
  for (let el: Node | null = rootEl; el; el = walker.nextNode()) {
    const e = el as Element;
    if (!ALLOWED_ELEMENTS.has(e.localName) || e.namespaceURI !== 'http://www.w3.org/2000/svg') {
      problems.push(`허용하지 않는 요소: <${e.localName}>`);
      continue;
    }
    for (const attr of Array.from(e.attributes)) {
      const name = attr.localName.toLowerCase();
      const value = attr.value;
      if (name.startsWith('on')) problems.push(`이벤트 속성: <${e.localName} ${attr.name}>`);
      if (name === 'href' && !value.trim().startsWith('#')) problems.push(`외부 참조: <${e.localName} ${attr.name}>`);
      const urls = value.match(/url\(\s*['"]?([^'")]*)/gi) ?? [];
      for (const u of urls) if (!/url\(\s*['"]?#/i.test(u)) problems.push(`외부 url() 참조: <${e.localName} ${attr.name}>`);
      if (name === 'style' && /@import|expression\(/i.test(value)) problems.push(`허용하지 않는 style: <${e.localName}>`);
    }
  }

  const root = readSvgRoot({
    viewBox: rootEl.getAttribute('viewBox'),
    width: rootEl.getAttribute('width'),
    height: rootEl.getAttribute('height'),
  });
  if (!root.ok) problems.push(ROOT_MESSAGES[root.reason]);
  if (problems.length || !root.ok) return { ok: false, problems: [...new Set(problems)] };
  return { ok: true, root, bytes, contentHash: await sha256Hex(bytes), byteLength: bytes.byteLength };
}

const ROOT_MESSAGES: Record<Extract<SvgRootResult, { ok: false }>['reason'], string> = {
  'viewbox-missing': '루트에 viewBox가 없습니다.',
  'viewbox-syntax': 'viewBox 형식이 잘못되었습니다.',
  'viewbox-range': 'viewBox 너비·높이는 0보다 커야 합니다.',
  'size-pair': 'width/height는 둘 다 선언하거나 둘 다 생략해야 합니다.',
  'size-unit': 'width/height는 단위 없음 또는 px만 허용합니다.',
  'size-range': 'width/height는 0보다 커야 합니다.',
};
