import { jsonBytes, sha256 } from '../../src/cloud/protocol.ts'
import type { CloudScope } from './deployment.ts'
/** Workers R2 binding의 실제 사용 범위입니다. 테스트 Map은 tests/cloud에만 있습니다. */
export interface StoredObject { etag: string; arrayBuffer(): Promise<ArrayBuffer> }
export interface StationBucket {
  get(key: string): Promise<StoredObject | null>
  put(key: string, value: Uint8Array, options: { onlyIf: { etagMatches?: string; etagDoesNotMatch?: string }; httpMetadata?: { contentType: string } }): Promise<{ etag: string } | null>
}
export const rootKey = (kind: 'draft' | 'published', station: string, scope: CloudScope) => `station-cloud/v1/${scope}/${kind}/${station}`
export async function readBytes(bucket: StationBucket, key: string): Promise<{ bytes: Uint8Array; etag: string } | null> {
  const object = await bucket.get(key)
  if (!object) return null
  return { bytes: new Uint8Array(await object.arrayBuffer()), etag: object.etag }
}
export async function readJson(bucket: StationBucket, key: string) {
  const value = await readBytes(bucket, key)
  return value ? { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(value.bytes)) as unknown, etag: value.etag } : null
}
export async function immutable(bucket: StationBucket, key: string, bytes: Uint8Array, mime: string) {
  const saved = await bucket.put(key, bytes, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: mime } })
  if (saved) return
  const existing = await readBytes(bucket, key)
  if (!existing || await sha256(existing.bytes) !== await sha256(bytes)) throw Error('immutable-conflict')
}
export async function movePointer(bucket: StationBucket, key: string, value: unknown, expectedEtag: string | null) {
  return bucket.put(key, jsonBytes(value), { onlyIf: expectedEtag ? { etagMatches: expectedEtag } : { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } })
}
