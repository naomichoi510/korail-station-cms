export type CmsCode = 'zip-invalid' | 'zip-path' | 'zip-duplicate' | 'zip-format' | 'zip-limit' | 'zip-crc'
  | 'json-invalid' | 'file-missing' | 'file-integrity' | 'media-invalid' | 'svg-unsafe' | 'decode-failed'
  | 'crypto-unavailable' | 'import-cancelled' | 'session-missing' | 'query-invalid' | 'route-limit'
export type CmsFailure = { ok: false; error: { kind: 'cms-import'; code: CmsCode } }
export function cmsFailure(code: CmsCode): CmsFailure { return { ok: false, error: { kind: 'cms-import', code } } }
export const CMS_ZIP_LIMITS: Readonly<Record<'entries' | 'total' | 'archive' | 'json' | 'svg' | 'photo', number>> = Object.freeze({ entries: 1000, total: 200 * 1024 * 1024, archive: 200 * 1024 * 1024,
  json: 5 * 1024 * 1024, svg: 5 * 1024 * 1024, photo: 10 * 1024 * 1024 })
class Rejected extends Error { code: CmsCode; constructor(code: CmsCode) { super(code); this.code = code } }
function requireZip(condition: unknown, code: CmsCode = 'zip-invalid'): asserts condition { if (!condition) throw new Rejected(code) }
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1
  return value >>> 0
})
export function cmsCrc32(bytes: Uint8Array): number {
  let value = 0xffffffff
  for (const byte of bytes) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255]!
  return (value ^ 0xffffffff) >>> 0
}
function validPath(name: string): boolean {
  return name === 'assets/' || /^(?:station\.json|assets\/[A-Za-z0-9][A-Za-z0-9._-]{0,127})$/u.exec(name)?.[0] === name
}
function checkExtra(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset < bytes.length) {
    requireZip(offset + 4 <= bytes.length)
    const type = view.getUint16(offset, true), size = view.getUint16(offset + 2, true)
    requireZip(type !== 1 && type !== 0x9901, 'zip-format')
    offset += size + 4; requireZip(offset <= bytes.length)
  }
}
async function expand(bytes: Uint8Array, maximum: number, signal?: AbortSignal): Promise<Uint8Array> {
  let stream: ReadableStream<Uint8Array>
  try { stream = new Blob([Uint8Array.from(bytes)]).stream().pipeThrough(new DecompressionStream('deflate-raw')) }
  catch { throw new Rejected('zip-format') }
  const reader = stream.getReader(), chunks: Uint8Array[] = []; let length = 0
  const abort = () => { void reader.cancel().catch(() => {}) }
  signal?.addEventListener('abort', abort, { once: true })
  try {
    while (true) {
      signal?.throwIfAborted()
      const { done, value } = await reader.read()
      if (done) break
      length += value.length; requireZip(length <= maximum, 'zip-limit'); chunks.push(value)
    }
  } finally { signal?.removeEventListener('abort', abort); await reader.cancel().catch(() => {}) }
  const output = new Uint8Array(length); let offset = 0
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length }
  return output
}
/** CMS 0ab154f의 한도와 경로를 독립 구현합니다. 파일 시스템에 추출하거나 선언 크기를 신뢰하지 않습니다. */
export async function readCmsZip(input: Uint8Array, options: { signal?: AbortSignal; limits?: Partial<typeof CMS_ZIP_LIMITS> } = {}): Promise<
  { ok: true; value: ReadonlyMap<string, Uint8Array> } | CmsFailure> {
  try {
    const limit = (name: keyof typeof CMS_ZIP_LIMITS) => Math.min(CMS_ZIP_LIMITS[name], options.limits?.[name] ?? CMS_ZIP_LIMITS[name])
    requireZip(input.length <= limit('archive'), 'zip-limit')
    const bytes = input.slice(), view = new DataView(bytes.buffer); options.signal?.throwIfAborted()
    let end = -1
    for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at--) {
      if (view.getUint32(at, true) === 0x06054b50 && at + 22 + view.getUint16(at + 20, true) === bytes.length) { end = at; break }
    }
    requireZip(end >= 0)
    const count = view.getUint16(end + 10, true), centralSize = view.getUint32(end + 12, true), central = view.getUint32(end + 16, true)
    requireZip(view.getUint16(end + 4, true) === 0 && view.getUint16(end + 6, true) === 0 && view.getUint16(end + 8, true) === count, 'zip-format')
    requireZip(count !== 65535 && central !== 0xffffffff && centralSize !== 0xffffffff, 'zip-format')
    requireZip(count <= limit('entries'), 'zip-limit'); requireZip(central + centralSize === end)
    const entries: { name: string; method: number; start: number; compressed: number; size: number; crc: number; cap: number }[] = []
    const seen = new Set<string>(), ranges: [number, number][] = []
    let cursor = central, declared = 0
    for (let index = 0; index < count; index++) {
      requireZip(cursor + 46 <= end && view.getUint32(cursor, true) === 0x02014b50)
      const made = view.getUint16(cursor + 4, true), flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true)
      const needed = view.getUint16(cursor + 6, true)
      const crc = view.getUint32(cursor + 16, true), compressed = view.getUint32(cursor + 20, true), size = view.getUint32(cursor + 24, true)
      const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true)
      const attributes = view.getUint32(cursor + 38, true), local = view.getUint32(cursor + 42, true), next = cursor + 46 + nameLength + extraLength + commentLength
      requireZip(next <= end && view.getUint16(cursor + 34, true) === 0)
      requireZip((flags & ~0x80e) === 0 && [0, 8].includes(method) && ![compressed, size, local].includes(0xffffffff), 'zip-format')
      requireZip([10, 20].includes(needed) && (method !== 8 || needed === 20), 'zip-format')
      if (method === 0) requireZip(compressed === size)
      const unixKind = attributes >>> 16 & 0o170000
      requireZip(made >>> 8 !== 3 || [0, 0o100000, 0o040000].includes(unixKind), 'zip-format')
      const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength)
      const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(nameBytes)
      requireZip(validPath(name), 'zip-path'); requireZip(!seen.has(name.toLowerCase()), 'zip-duplicate'); seen.add(name.toLowerCase())
      checkExtra(bytes.subarray(cursor + 46 + nameLength, cursor + 46 + nameLength + extraLength))
      const cap = name === 'station.json' ? limit('json') : name.endsWith('.svg') ? limit('svg') : limit('photo')
      requireZip(size <= cap && (declared += size) <= limit('total'), 'zip-limit')
      requireZip(local + 30 <= central && view.getUint32(local, true) === 0x04034b50)
      requireZip(view.getUint16(local + 6, true) === flags && view.getUint16(local + 8, true) === method)
      requireZip(view.getUint16(local + 4, true) === needed, 'zip-format')
      const localName = view.getUint16(local + 26, true), localExtra = view.getUint16(local + 28, true), start = local + 30 + localName + localExtra
      requireZip(localName === nameLength && start + compressed <= central)
      requireZip(nameBytes.every((byte, at) => bytes[local + 30 + at] === byte))
      checkExtra(bytes.subarray(local + 30 + localName, start))
      let finish = start + compressed
      if (flags & 8) {
        requireZip(finish + 12 <= central)
        const descriptor = view.getUint32(finish, true) === 0x08074b50 ? finish + 4 : finish
        requireZip(descriptor + 12 <= central && view.getUint32(descriptor, true) === crc && view.getUint32(descriptor + 4, true) === compressed && view.getUint32(descriptor + 8, true) === size)
        finish = descriptor + 12
      } else requireZip(view.getUint32(local + 14, true) === crc && view.getUint32(local + 18, true) === compressed && view.getUint32(local + 22, true) === size)
      ranges.push([local, finish])
      if (name === 'assets/') requireZip(size === 0 && compressed === 0 && crc === 0)
      else entries.push({ name, method, start, compressed, size, crc, cap })
      cursor = next
    }
    requireZip(cursor === central + centralSize)
    ranges.sort((a, b) => a[0] - b[0]); requireZip(ranges.every((range, index) => index === 0 ? range[0] === 0 : ranges[index - 1]![1] === range[0]))
    requireZip(ranges.length > 0 && ranges[ranges.length - 1]![1] === central)
    const files = new Map<string, Uint8Array>(); let actual = 0
    for (const entry of entries) {
      options.signal?.throwIfAborted()
      const compressed = bytes.subarray(entry.start, entry.start + entry.compressed)
      const data = entry.method === 0 ? compressed.slice() : await expand(compressed, Math.min(entry.cap, limit('total') - actual), options.signal)
      actual += data.length; requireZip(data.length <= entry.cap && actual <= limit('total'), 'zip-limit')
      requireZip(data.length === entry.size && cmsCrc32(data) === entry.crc, 'zip-crc'); files.set(entry.name, data)
    }
    requireZip(files.has('station.json'), 'json-invalid')
    return { ok: true, value: files }
  } catch (error) { return cmsFailure(options.signal?.aborted ? 'import-cancelled' : error instanceof Rejected ? error.code : 'zip-invalid') }
}
