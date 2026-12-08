import type { StationWorkspace } from '../domain/editor/state';
import { exportStationZip } from '../exchange/stationZip';
import { testAssetUrl } from '../data/testStation';
import { cloudRevision, boundedBody } from '../../vendor/mobile-station/src/cloud/protocol.ts';
const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;

export interface ReleaseStatus {
  canWrite: boolean;
  canPublish: boolean;
  publicationEnabled: boolean;
  publishedRevision: string | null;
  history: string[];
}
type ProofKind = 'media-review' | 'control-review';
export type CloudReview = { etag: string | null; review: Record<string, unknown> | null };
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

export interface SavedRevision { revision: string; updatedAt: string }
/** 출처는 빌드 설정으로만 지정합니다. Secret이나 서비스 모드를 UI로 받지 않습니다. */
export function createStationCloudClient(origin: string, fetcher: typeof fetch = fetch) {
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)))) throw Error('invalid-cloud-origin');
  async function request(station: string, action: string, init: RequestInit = {}) {
    if (!/^[A-Z][A-Z0-9]{0,15}$/.test(station) || !/^(current|draft|release|revisions\/[a-f0-9]{64}\/(validate|publication-requests|package|media-review|control-review|publish|rollback))$/.test(action)) throw Error('invalid-cloud-request');
    const response = await fetcher(`${origin}/api/admin/stations/${station}/${action}`, { ...init, credentials: 'include', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error(`cloud-http-${response.status}`);
    return response;
  }
  function pointer(input: unknown, station: string): SavedRevision {
    if (!input || typeof input !== 'object' || Reflect.get(input, 'protocol') !== 'station-cloud-v1' || Reflect.get(input, 'stationId') !== station
      || !/^[a-f0-9]{64}$/.test(String(Reflect.get(input, 'revision'))) || typeof Reflect.get(input, 'updatedAt') !== 'string') throw Error('invalid-cloud-response');
    return { revision: Reflect.get(input, 'revision') as string, updatedAt: Reflect.get(input, 'updatedAt') as string };
  }
  async function json(station: string, action: string, init?: RequestInit): Promise<unknown> {
    const result = await request(station, action, init);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBody(result.body, 5 * 1024 * 1024))) as unknown;
  }
  function post(method: 'PUT' | 'POST', body: unknown, options: Record<string, string> = {}): RequestInit {
    return { method, headers: { 'Content-Type': 'application/json', 'X-Station-Intent': 'cloud-save', ...options }, body: JSON.stringify(body) };
  }
  function readReview(raw: unknown): CloudReview {
    if (!object(raw) || (raw.etag !== null && (typeof raw.etag !== 'string' || !/^[A-Za-z0-9-]{1,128}$/.test(raw.etag))) ||
      (raw.review !== null && !object(raw.review))) throw Error('invalid-review');
    return { etag: raw.etag, review: raw.review };
  }
  return {
    async current(station: string): Promise<SavedRevision | null> {
      try { return pointer(await (await request(station, 'current')).json(), station); }
      catch (error) { if (error instanceof Error && error.message === 'cloud-http-404') return null; throw error; }
    },
    async downloadDraft(station: string, revision: string): Promise<Uint8Array> {
      const response = await request(station, `revisions/${revision}/package`);
      if (response.headers.get('content-type') !== 'application/zip' || !response.body) throw Error('invalid-cloud-archive');
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let length = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          length += value.byteLength;
          if (length > MAX_ARCHIVE_BYTES) throw Error('cloud-size-limit');
          chunks.push(value);
        }
      } finally {
        void reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
      const archive = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        archive.set(chunk, offset);
        offset += chunk.length;
      }
      return archive;
    },
    async save(ws: StationWorkspace, expected: string | null): Promise<SavedRevision> {
      if (expected !== null && !/^[a-f0-9]{64}$/.test(expected)) throw Error('invalid-revision');
      const station = ws.draft.data.station.id;
      if (ws.draft.data.assets.some(a => a.source !== 'synthetic' && a.usageApproval.status !== 'approved')) throw Error('media-rights-required');
      const archive = await exportStationZip(ws, async a => {
        const path = station === 'TEST' ? testAssetUrl(a.path) : null;
        if (!path) return null;
        const response = await fetcher(path); return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
      });
      if (archive.byteLength > MAX_ARCHIVE_BYTES) throw Error('cloud-size-limit');
      const response = await request(station, 'draft', { method: 'PUT', headers: { 'Content-Type': 'application/zip', 'X-Station-Intent': 'cloud-save', ...(expected ? { 'If-Match': `"${expected}"` } : { 'If-None-Match': '*' }) }, body: Uint8Array.from(archive) });
      const body: unknown = await response.json();
      return pointer(body && typeof body === 'object' ? Reflect.get(body, 'pointer') : null, station);
    },
    async release(station: string): Promise<ReleaseStatus> {
      const data = await json(station, 'release');
      if (!object(data) || typeof data.canWrite !== 'boolean' || typeof data.canPublish !== 'boolean' ||
        typeof data.publicationEnabled !== 'boolean' || (data.publishedRevision !== null && !cloudRevision(data.publishedRevision)) ||
        !Array.isArray(data.history) || !data.history.every(cloudRevision)) throw Error('invalid-release-status');
      return { canWrite: data.canWrite, canPublish: data.canPublish, publicationEnabled: data.publicationEnabled,
        publishedRevision: data.publishedRevision, history: data.history };
    },
    async validate(station: string, revision: string) {
      const result = await json(station, `revisions/${revision}/validate`, post('POST', {}));
      if (!object(result) || result.revision !== revision || !object(result.report) || !Array.isArray(result.report.issues)) {
        throw Error('invalid-validation-response');
      }
      const issues = result.report.issues.flatMap(issue =>
        object(issue) && typeof issue.code === 'string' && typeof issue.path === 'string' ? [`${issue.code} · ${issue.path}`] : []);
      return { ready: result.publicationReady === true, mediaReady: result.mediaReady === true, controlReady: result.controlReady === true, issues };
    },
    async review(station: string, revision: string, kind: ProofKind) {
      return readReview(await json(station, `revisions/${revision}/${kind}`));
    },
    async saveReview(station: string, revision: string, kind: ProofKind, expected: string | null, body: object) {
      const condition: Record<string, string> = expected === null ? { 'If-None-Match': '*' } : { 'If-Match': `"${expected}"` };
      return readReview(await json(station, `revisions/${revision}/${kind}`, post('PUT', body, condition)));
    },
    async publish(station: string, revision: string, expectedPublishedRevision: string | null, approvalRef: string, rollback: boolean) {
      const result = await json(station, `revisions/${revision}/${rollback ? 'rollback' : 'publish'}`,
        post('POST', { revision, expectedPublishedRevision, approvalRef, confirmOperationalApproval: true }));
      const saved = pointer(result, station);
      if (saved.revision !== revision) throw Error('invalid-publication-revision');
      return saved;
    },
    async requestPublication(station: string, revision: string) {
      return (await request(station, `revisions/${revision}/publication-requests`, { method: 'POST', headers: { 'X-Station-Intent': 'cloud-save' } })).json() as Promise<{ status: string; publicationReady: false }>;
    },
  };
}
