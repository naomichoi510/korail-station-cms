/** v1.1 envelope를 변경하지 않는 HTTP/R2 교환 메타데이터입니다. */
export const CLOUD_PROTOCOL = 'station-cloud-v1' as const
export const CLOUD_ENGINE = 'station-core-1.1-cloud-1'
export const CLOUD_MAX_BYTES = 32 * 1024 * 1024
export interface CloudPointer { protocol: typeof CLOUD_PROTOCOL; stationId: string; revision: string; updatedAt: string }
export interface CloudAsset { id: string; path: string; revision: string; contentHash: string; byteLength: number; mimeType: string }
export interface CloudManifest { protocol: typeof CLOUD_PROTOCOL; kind: 'draft' | 'published'; stationId: string; revision: string;
  documentHash: string; archiveHash: string | null; assets: CloudAsset[]; savedAt: string; pilotUntil?: string }
export function cloudRevision(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(Reflect.get(value, k))).join(',') + '}'
}
export async function sha256(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes))), b => b.toString(16).padStart(2, '0')).join('')
}
export const jsonBytes = (value: unknown) => new TextEncoder().encode(canonical(value))
export async function boundedBody(body: ReadableStream<Uint8Array> | null, maximum: number, timeoutMs = 10_000): Promise<Uint8Array> {
  if (!body) throw Error('empty-body')
  const reader = body.getReader(), chunks: Uint8Array[] = []; let count = 0
  const timer = setTimeout(() => { void reader.cancel().catch(() => {}) }, timeoutMs), started = Date.now()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (Date.now() - started >= timeoutMs) throw Error('body-timeout')
      if (done) break
      count += value.byteLength; if (count > maximum) throw Error('body-limit'); chunks.push(value)
    }
    const result = new Uint8Array(count); let offset = 0
    for (const part of chunks) { result.set(part, offset); offset += part.byteLength }
    return result
  } finally { clearTimeout(timer); await reader.cancel().catch(() => {}) }
}
export function parsePointer(value: unknown, station: string): CloudPointer | null {
  if (!value || typeof value !== 'object') return null
  const p = value as Partial<CloudPointer>
  return p.protocol === CLOUD_PROTOCOL && p.stationId === station && cloudRevision(p.revision) && typeof p.updatedAt === 'string'
    ? { protocol: CLOUD_PROTOCOL, stationId: station, revision: p.revision, updatedAt: p.updatedAt } : null
}
