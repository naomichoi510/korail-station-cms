import type { ViewBox } from '../../../packages/station-core/contract/v1.1/types.ts'
import { cmsFailure } from './zip.ts'
import type { CmsFailure } from './zip.ts'

export interface MediaInfo { mimeType: string; width: number | null; height: number | null; viewBox: ViewBox | null; elements: number }
export const CMS_PIXEL_LIMIT = 16_777_216
const SVG_NS = 'http://www.w3.org/2000/svg'
const elements = new Set(['svg', 'g', 'defs', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'clipPath', 'mask', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'use', 'symbol'])
const numberText = '[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?'
const viewPattern = new RegExp(`^\\s*(${numberText})(?:\\s+|\\s*,\\s*)(${numberText})(?:\\s+|\\s*,\\s*)(${numberText})(?:\\s+|\\s*,\\s*)(${numberText})\\s*$`)
const sizePattern = new RegExp(`^\\s*(${numberText})(?:px)?\\s*$`)

/** CMS와 같은 정적 SVG 요소 범위이며 namespace·CSS 우회도 차단합니다. DOM에는 삽입하지 않습니다. */
export function inspectCmsSvg(bytes: Uint8Array, parser: DOMParser = new DOMParser()): { ok: true; value: MediaInfo } | CmsFailure {
  try {
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source)) return cmsFailure('svg-unsafe')
    const document = parser.parseFromString(source, 'image/svg+xml'), root = document.documentElement
    if (document.getElementsByTagName('parsererror').length || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) return cmsFailure('svg-unsafe')
    const pending: [Element, number][] = [[root, 0]]; let count = 0
    while (pending.length) {
      const [element, depth] = pending.pop()!
      if (++count > 50_000 || depth > 128 || !elements.has(element.localName) || element.namespaceURI !== SVG_NS) return cmsFailure('svg-unsafe')
      for (const attribute of element.attributes) {
        const name = attribute.localName.toLowerCase(), value = attribute.value
        if (attribute.namespaceURI === 'http://www.w3.org/2000/xmlns/') {
          if (![SVG_NS, 'http://www.w3.org/1999/xlink'].includes(value)) return cmsFailure('svg-unsafe')
          continue
        }
        if (attribute.namespaceURI && !['http://www.w3.org/1999/xlink', 'http://www.w3.org/XML/1998/namespace'].includes(attribute.namespaceURI)) return cmsFailure('svg-unsafe')
        if (name.startsWith('on') || name === 'base' || value.includes('\\') || /\/\*|\*\/|@|expression\s*\(|javascript\s*:/i.test(value)) return cmsFailure('svg-unsafe')
        if (name === 'href' && !/^#[A-Za-z_][A-Za-z0-9_.:-]*$/u.test(value.trim())) return cmsFailure('svg-unsafe')
        const localReferencesRemoved = value.replace(/url\(\s*(['"]?)#[A-Za-z_][A-Za-z0-9_.:-]*\1\s*\)/gi, '')
        if (/url\s*\(|(?:https?|data|file):|\/\//i.test(localReferencesRemoved)) return cmsFailure('svg-unsafe')
      }
      for (const child of element.children) pending.push([child, depth + 1])
    }
    const raw = root.getAttribute('viewBox'), match = raw === null ? null : viewPattern.exec(raw)
    if (!match) return cmsFailure('media-invalid')
    const values = match.slice(1).map(Number), [minX, minY, width, height] = values as [number, number, number, number]
    if (!values.every(Number.isFinite) || width <= 0 || height <= 0) return cmsFailure('media-invalid')
    const w = root.getAttribute('width'), h = root.getAttribute('height')
    let actualWidth: number | null = null, actualHeight: number | null = null
    if (w !== null || h !== null) {
      const wm = w === null ? null : sizePattern.exec(w), hm = h === null ? null : sizePattern.exec(h)
      if (!wm || !hm) return cmsFailure('media-invalid')
      actualWidth = Number(wm[1]); actualHeight = Number(hm[1])
      if (![actualWidth, actualHeight].every(n => Number.isFinite(n) && n! > 0)) return cmsFailure('media-invalid')
    }
    return { ok: true, value: { mimeType: 'image/svg+xml', width: actualWidth, height: actualHeight,
      viewBox: { minX, minY, width, height }, elements: count } }
  } catch { return cmsFailure('svg-unsafe') }
}
/** 실제 헤더의 픽셀 수를 디코딩 전에 제한합니다. 헤더 검사만으로 디코딩 성공을 선언하지 않습니다. */
export function sniffCmsRaster(bytes: Uint8Array): MediaInfo | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), text = (start: number, length: number) => new TextDecoder().decode(bytes.subarray(start, start + length))
  const info = (mimeType: string, width: number, height: number): MediaInfo | null => Number.isInteger(width) && Number.isInteger(height)
    && width > 0 && height > 0 && width <= 16384 && height <= 16384 && width * height <= CMS_PIXEL_LIMIT
    ? { mimeType, width, height, viewBox: null, elements: 0 } : null
  if (bytes.length >= 33 && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)
    && v.getUint32(8) === 13 && text(12, 4) === 'IHDR') return info('image/png', v.getUint32(16), v.getUint32(20))
  if (bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 255) return null
      const marker = bytes[offset + 1]!
      if (marker === 255) { offset++; continue }
      if ([216, 1, 208, 209, 210, 211, 212, 213, 214, 215].includes(marker)) { offset += 2; continue }
      const length = v.getUint16(offset + 2)
      if (length < 2 || offset + 2 + length > bytes.length) return null
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        return length >= 8 ? info('image/jpeg', v.getUint16(offset + 7), v.getUint16(offset + 5)) : null
      }
      if (marker === 218 || marker === 217) return null
      offset += length + 2
    }
  }
  if (bytes.length >= 30 && text(0, 4) === 'RIFF' && v.getUint32(4, true) + 8 === bytes.length && text(8, 4) === 'WEBP') {
    const kind = text(12, 4), u24 = (at: number) => bytes[at]! + bytes[at + 1]! * 256 + bytes[at + 2]! * 65536
    if (kind === 'VP8X') return info('image/webp', u24(24) + 1, u24(27) + 1)
    if (kind === 'VP8L' && bytes[20] === 47) {
      const bits = v.getUint32(21, true); return info('image/webp', (bits & 16383) + 1, (bits >>> 14 & 16383) + 1)
    }
    if (kind === 'VP8 ' && bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42) return info('image/webp', v.getUint16(26, true) & 16383, v.getUint16(28, true) & 16383)
  }
  return null
}
export async function decodeCmsRaster(bytes: Uint8Array, mimeType: string): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: mimeType }), { imageOrientation: 'none' })
  try { return { width: bitmap.width, height: bitmap.height } } finally { bitmap.close() }
}
