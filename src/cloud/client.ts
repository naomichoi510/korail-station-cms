import type { StationWorkspace } from '../domain/editor/state';
import { exportStationZip } from '../exchange/stationZip';
import { testAssetUrl } from '../data/testStation';
export interface SavedRevision { revision: string; updatedAt: string }
/** 출처는 빌드 설정으로만 지정합니다. Secret이나 서비스 모드를 UI로 받지 않습니다. */
export function createStationCloudClient(origin: string, fetcher: typeof fetch = fetch) {
  const url = new URL(origin);
  if (url.origin !== origin || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)))) throw Error('invalid-cloud-origin');
  async function request(station: string, action: string, init: RequestInit = {}) {
    if (!/^[A-Z][A-Z0-9]{0,15}$/.test(station) || !/^(current|draft|revisions\/[a-f0-9]{64}\/(validate|publication-requests))$/.test(action)) throw Error('invalid-cloud-request');
    const response = await fetcher(`${origin}/api/admin/stations/${station}/${action}`, { ...init, credentials: 'include', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error(`cloud-http-${response.status}`);
    return response;
  }
  function pointer(input: unknown, station: string): SavedRevision {
    if (!input || typeof input !== 'object' || Reflect.get(input, 'protocol') !== 'station-cloud-v1' || Reflect.get(input, 'stationId') !== station
      || !/^[a-f0-9]{64}$/.test(String(Reflect.get(input, 'revision'))) || typeof Reflect.get(input, 'updatedAt') !== 'string') throw Error('invalid-cloud-response');
    return { revision: Reflect.get(input, 'revision') as string, updatedAt: Reflect.get(input, 'updatedAt') as string };
  }
  return {
    async current(station: string): Promise<SavedRevision | null> {
      try { return pointer(await (await request(station, 'current')).json(), station); }
      catch (error) { if (error instanceof Error && error.message === 'cloud-http-404') return null; throw error; }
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
      if (archive.byteLength > 32 * 1024 * 1024) throw Error('cloud-size-limit');
      const response = await request(station, 'draft', { method: 'PUT', headers: { 'Content-Type': 'application/zip', 'X-Station-Intent': 'cloud-save', ...(expected ? { 'If-Match': `"${expected}"` } : { 'If-None-Match': '*' }) }, body: Uint8Array.from(archive) });
      const body: unknown = await response.json();
      return pointer(body && typeof body === 'object' ? Reflect.get(body, 'pointer') : null, station);
    },
    async requestPublication(station: string, revision: string) {
      return (await request(station, `revisions/${revision}/publication-requests`, { method: 'POST', headers: { 'X-Station-Intent': 'cloud-save' } })).json() as Promise<{ status: string; publicationReady: false }>;
    },
  };
}
