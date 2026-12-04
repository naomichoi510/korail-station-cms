// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { createStationCloudClient } from '../../src/cloud/client';
import { importStationZip } from '../../src/exchange/stationZip';
import { readFileSync } from 'node:fs';
const revision = 'a'.repeat(64);
const pointer = { protocol: 'station-cloud-v1', stationId: 'TEST', revision, updatedAt: '2026-12-03T00:00:00Z' };
describe('독립 클라우드 클라이언트', () => {
  it('빌드 설정 출처만 허용', () => {
    for (const origin of ['http://example.com', 'https://example.com/path', 'https://example.com?x=1']) expect(() => createStationCloudClient(origin)).toThrow();
  });
  it('404와 인증 실패를 구분하고 정상 revision만 수용', async () => {
    expect(await createStationCloudClient('http://127.0.0.1', async () => new Response('', { status: 404 })).current('TEST')).toBeNull();
    await expect(createStationCloudClient('http://127.0.0.1', async () => new Response('', { status: 401 })).current('TEST')).rejects.toThrow('401');
    expect(await createStationCloudClient('http://127.0.0.1', async () => new Response(JSON.stringify(pointer))).current('TEST')).toEqual({ revision, updatedAt: pointer.updatedAt });
  });
  it('기존 exporter 사용·CAS·인증 cookie 옵션·workspace 보존', async () => {
    const bytes = new Uint8Array(readFileSync('contract/v1.1/mock-station.zip'));
    const imported = await importStationZip(bytes, { parser: new DOMParser(), decode: async () => ({ width: 640, height: 480 }) });
    expect(imported.ok).toBe(true); if (!imported.ok) return;
    const before = JSON.stringify(imported.ws.draft); let calls = 0;
    const client = createStationCloudClient('http://127.0.0.1', async (_url, init) => {
      calls++; expect(init?.method).toBe('PUT'); expect(init?.credentials).toBe('include'); expect(new Headers(init?.headers).get('If-Match')).toBe(`"${revision}"`);
      expect(init?.body).toBeInstanceOf(Uint8Array); return new Response(JSON.stringify({ pointer }));
    });
    await client.save(imported.ws, revision); expect(calls).toBe(1); expect(JSON.stringify(imported.ws.draft)).toBe(before);
    await expect(createStationCloudClient('http://127.0.0.1', async () => new Response('', { status: 409 })).save(imported.ws, revision)).rejects.toThrow('409');
    expect(JSON.stringify(imported.ws.draft)).toBe(before);
  });
  it('새 사진의 provided/pending은 파일·API 전송 0회로 차단하며 상태를 보정하지 않는다', async () => {
    const bytes = new Uint8Array(readFileSync('contract/v1.1/mock-station.zip'));
    const imported = await importStationZip(bytes, { parser: new DOMParser(), decode: async () => ({ width: 640, height: 480 }) });
    expect(imported.ok).toBe(true); if (!imported.ok) return;
    const workspace = { ...imported.ws, draft: { ...imported.ws.draft, data: { ...imported.ws.draft.data,
      assets: imported.ws.draft.data.assets.map((asset, index) => index === 0 ? { ...asset, source: 'provided' as const, usageApproval: { status: 'pending' as const, evidenceRef: null } } : asset),
    } } };
    const before = JSON.stringify(workspace.draft); let calls = 0;
    const client = createStationCloudClient('http://127.0.0.1', async () => { calls++; return new Response('{}'); });
    await expect(client.save(workspace, revision)).rejects.toThrow('media-rights-required');
    expect(calls).toBe(0); expect(JSON.stringify(workspace.draft)).toBe(before);
  });
});
