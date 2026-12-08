import { authenticate, type AdminIdentity } from '../../vendor/mobile-station/server/cloud/auth.ts';
import { assertRevisionTransition } from '../../vendor/mobile-station/server/cloud/revisions.ts';
import { inspectDraftArchive } from '../../vendor/mobile-station/server/cloud/inspection.ts';
import { immutable, movePointer, readBytes, readJson, type StationBucket } from '../../vendor/mobile-station/server/cloud/storage.ts';
import { CLOUD_PROTOCOL, CLOUD_ENGINE, CLOUD_MAX_BYTES, boundedBody, cloudRevision, jsonBytes, parsePointer, sha256, type CloudManifest, type CloudPointer } from '../../vendor/mobile-station/src/cloud/protocol.ts';
import { validatePublishedDataset } from '../../vendor/mobile-station/packages/station-core/src/validatePublishedDataset.ts';
import { controlAttestation, controlStatus, mediaAttestation, opaqueReference, publicReferencesOnly, record, validMediaWindow } from './proofs.ts';
import { releaseConfig, type ReleaseEnv } from './config.ts';

type Inspection = Awaited<ReturnType<typeof inspectDraftArchive>>;
type Stored = Awaited<ReturnType<typeof readJson>>;
type PublishedPointer = CloudPointer & { history: string[] };
type Dependencies = { authenticate?: typeof authenticate; now?: () => Date; localHarness?: boolean };

class Failure extends Error {
  constructor(public readonly status: number, code: string) { super(code); }
}

function requireThat(value: unknown, status: number, code: string): asserts value {
  if (!value) throw new Failure(status, code);
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function bodyJson(request: Request, maximum: number) {
  requireThat(request.headers.get('Content-Type') === 'application/json', 415, 'json-required');
  try {
    const input: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBody(request.body, maximum)));
    requireThat(record(input), 400, 'invalid-json');
    return input;
  } catch {
    throw new Failure(400, 'invalid-json');
  }
}

export const releaseRoot = (station: string) => `station-cloud/v1/real-station-release/${station}`;
const revisionPath = (base: string, revision: string) => `${base}/revisions/${revision}`;
const assetsOf = (inspected: Inspection) => inspected.draft.data.assets.map(({ id, path, revision, contentHash, byteLength, mimeType }) => ({ id, path, revision, contentHash, byteLength, mimeType }));

async function readPointer(bucket: StationBucket, base: string, station: string) {
  const stored = await readJson(bucket, `${base}/current.json`);
  const pointer = stored ? parsePointer(stored.value, station) : null;
  requireThat(!stored || pointer, 503, 'storage-integrity');
  return { stored, pointer };
}

function historyOf(stored: Stored): string[] {
  if (!stored) return [];
  const value = record(stored.value) ? stored.value.history : null;
  requireThat(Array.isArray(value) && value.every(cloudRevision), 503, 'storage-integrity');
  return value;
}

async function manifestAt(bucket: StationBucket, prefix: string, station: string, revision: string, kind: CloudManifest['kind']) {
  const stored = await readJson(bucket, `${prefix}/manifest.json`);
  if (!stored) return null;
  const value = stored.value;
  requireThat(record(value) && value.protocol === CLOUD_PROTOCOL && value.stationId === station && value.revision === revision &&
    value.kind === kind && cloudRevision(value.documentHash) && Array.isArray(value.assets), 503, 'storage-integrity');
  return value as unknown as CloudManifest;
}

async function draftAt(bucket: StationBucket, draftBase: string, station: string, revision: string) {
  const prefix = revisionPath(draftBase, revision);
  const manifest = await manifestAt(bucket, prefix, station, revision, 'draft');
  requireThat(manifest, 404, 'version-unavailable');
  const zip = await readBytes(bucket, `${prefix}/package.zip`);
  requireThat(zip && await sha256(zip.bytes) === manifest.archiveHash, 503, 'storage-integrity');
  const inspected = await inspectDraftArchive(zip.bytes);
  requireThat(inspected.revision === revision && inspected.draft.data.station.id === station, 503, 'storage-integrity');
  return inspected;
}

async function storeDraft(bucket: StationBucket, base: string, station: string, inspected: Inspection, archive: Uint8Array, now: string) {
  const revision = inspected.revision;
  const prefix = revisionPath(base, revision);
  if (await manifestAt(bucket, prefix, station, revision, 'draft')) return;
  for (const asset of inspected.draft.data.assets) {
    await immutable(bucket, `${prefix}/${asset.path}`, inspected.contents.get(asset.path)!, asset.mimeType);
  }
  await immutable(bucket, `${prefix}/station.json`, inspected.bytes, 'application/json');
  const zipKey = `${prefix}/package.zip`;
  const written = await bucket.put(zipKey, archive, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/zip' } });
  const actual = written ? archive : (await readBytes(bucket, zipKey))?.bytes;
  requireThat(actual && (written || (await inspectDraftArchive(actual)).revision === revision), 503, 'storage-integrity');
  const manifest: CloudManifest = { protocol: CLOUD_PROTOCOL, kind: 'draft', stationId: station, revision,
    documentHash: revision, archiveHash: await sha256(actual), assets: assetsOf(inspected), savedAt: now };
  // 같은 snapshot의 동시 제출은 같은 데이터와 바이트입니다. 최초 manifest의 서버 시각을 보존합니다.
  await bucket.put(`${prefix}/manifest.json`, jsonBytes(manifest), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } });
}

async function buildPublication(bucket: StationBucket, prefix: string, station: string, revision: string, inspected: Inspection, now: string) {
  const documentKey = `${prefix}/station.json`;
  const candidate = { kind: 'published', schemaVersion: '1.1', publicationVersion: revision, publishedAt: now,
    contentHash: await sha256(jsonBytes(inspected.draft.data)), engineVersion: CLOUD_ENGINE, data: inspected.draft.data };
  requireThat(validatePublishedDataset(candidate, inspected.files).ok, 422, 'invalid-publication');
  for (const asset of inspected.draft.data.assets) {
    await immutable(bucket, `${prefix}/${asset.path}`, inspected.contents.get(asset.path)!, asset.mimeType);
  }
  const proposed = jsonBytes(candidate);
  const written = await bucket.put(documentKey, proposed, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } });
  const document = written ? proposed : (await readBytes(bucket, documentKey))?.bytes;
  requireThat(document, 503, 'storage-integrity');
  const published: unknown = JSON.parse(new TextDecoder().decode(document));
  const checked = validatePublishedDataset(published, inspected.files);
  requireThat(checked.ok && checked.value.dataset.publicationVersion === revision && checked.value.dataset.engineVersion === CLOUD_ENGINE &&
    checked.value.dataset.contentHash === candidate.contentHash &&
    await sha256(jsonBytes(checked.value.dataset.data)) === candidate.contentHash, 503, 'storage-integrity');
  const manifest: CloudManifest = { protocol: CLOUD_PROTOCOL, kind: 'published', stationId: station, revision,
    documentHash: await sha256(document), archiveHash: null, assets: assetsOf(inspected), savedAt: checked.value.dataset.publishedAt };
  await immutable(bucket, `${prefix}/manifest.json`, jsonBytes(manifest), 'application/json');
}

function expectedMatch(request: Request, current: string | null) {
  const match = request.headers.get('If-Match');
  const none = request.headers.get('If-None-Match');
  requireThat((match !== null) !== (none !== null), 428, 'revision-required');
  requireThat(current === null ? none === '*' : match === `"${current}"`, 409, 'revision-conflict');
}

async function serveResource(bucket: StationBucket, base: string, station: string, revision: string, admin: boolean, field: string, assetId?: string) {
  const prefix = revisionPath(base, revision);
  const manifest = await manifestAt(bucket, prefix, station, revision, admin ? 'draft' : 'published');
  requireThat(manifest, 404, 'version-unavailable');
  if (field === 'manifest') return response(manifest);
  const asset = assetId ? manifest.assets.find(a => a.id === assetId) : null;
  requireThat(!assetId || asset, 404, 'asset-unavailable');
  const file = await readBytes(bucket, `${prefix}/${asset?.path ?? (field === 'package' ? 'package.zip' : 'station.json')}`);
  requireThat(file && await sha256(file.bytes) === (asset?.contentHash ?? (field === 'package' ? manifest.archiveHash : manifest.documentHash)), 503, 'storage-integrity');
  return new Response(Uint8Array.from(file.bytes), { headers: {
    'Content-Type': asset?.mimeType ?? (field === 'package' ? 'application/zip' : 'application/json'),
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
    ...(asset?.mimeType === 'image/svg+xml' ? { 'Content-Disposition': 'attachment' } : {}),
  } });
}

/** CMS Pages 실역사 경계입니다. 기존 모바일 TEST staging과 R2 바인딩·경로를 공유하지 않습니다. */
export function createReleaseHandler(deps: Dependencies = {}) {
  return async ({ request, env }: { request: Request; env: ReleaseEnv }) => {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const admin = url.pathname.startsWith('/api/admin/');
    const config = releaseConfig(env, url, deps.localHarness);
    const cors = (result: Response) => {
      if (!admin && config?.publicOrigin && origin === config.publicOrigin) {
        result.headers.set('Access-Control-Allow-Origin', origin);
        result.headers.set('Access-Control-Allow-Credentials', 'true');
        result.headers.set('Vary', 'Origin');
      }
      return result;
    };
    try {
      requireThat(config, 503, 'release-unavailable');
      requireThat(!url.search && !url.hash && !/%|\\|\/\//.test(url.pathname), 400, 'invalid-request');
      const match = /^\/api\/(?:admin\/)?stations\/([A-Z][A-Z0-9]{0,15})\/(.+)$/.exec(url.pathname);
      const { bucket, stationId: station, maximum } = config;
      requireThat(match?.[1] === station, 404, 'station-not-registered');
      const action = match[2]!;
      const method = request.method;
      const now = (deps.now ?? (() => new Date()))().toISOString();
      const root = releaseRoot(station), draftBase = `${root}/draft`, publicBase = `${root}/published`;
      const operation = (kind: 'media' | 'control', revision: string) => `${root}/operations/${revision}/${kind}.json`;
      const currentMedia = async (revision: string, checkedAt = now) => validMediaWindow((await readJson(bucket, operation('media', revision)))?.value, revision, checkedAt);
      const currentControl = async (revision: string, checkedAt = now) => controlStatus((await readJson(bucket, operation('control', revision)))?.value, revision, checkedAt, maximum);
      let identity: AdminIdentity | null = null;
      if (admin) {
        identity = await (deps.authenticate ?? authenticate)(request, env, station);
        requireThat(identity, 401, 'admin-required');
        if (method !== 'GET') {
          requireThat(identity.canWrite, 403, 'write-not-authorized');
          requireThat(origin === url.origin && request.headers.get('X-Station-Intent') === 'cloud-save', 403, 'origin-denied');
        }
      } else requireThat(method === 'GET', 405, 'method-not-allowed');

      const base = admin ? draftBase : publicBase;
      if (method === 'GET' && action === 'current') {
        const { pointer } = await readPointer(bucket, base, station);
        requireThat(pointer && (admin || await currentMedia(pointer.revision)), 404, 'version-unavailable');
        return cors(response(pointer));
      }
      if (admin && method === 'GET' && action === 'release') {
        const { pointer, stored } = await readPointer(bucket, publicBase, station);
        return response({ canWrite: identity!.canWrite, canPublish: identity!.canPublish, publicationEnabled: env.STATION_PUBLISH_ENABLED === 'true',
          publishedRevision: pointer?.revision ?? null, history: historyOf(stored) });
      }
      if (admin && method === 'PUT' && action === 'draft') {
        requireThat(request.headers.get('Content-Type') === 'application/zip', 415, 'zip-required');
        const { pointer, stored } = await readPointer(bucket, draftBase, station);
        expectedMatch(request, pointer?.revision ?? null);
        let archive: Uint8Array;
        let inspected: Inspection;
        try { archive = await boundedBody(request.body, CLOUD_MAX_BYTES); inspected = await inspectDraftArchive(archive); }
        catch { throw new Failure(422, 'invalid-draft-or-assets'); }
        requireThat(inspected.draft.data.station.id === station && inspected.draft.data.assets.every(a => a.source !== 'synthetic'), 422, 'station-or-source-mismatch');
        if (pointer && pointer.revision !== inspected.revision) {
          const old = await readBytes(bucket, `${revisionPath(draftBase, pointer.revision)}/station.json`);
          requireThat(old && await sha256(old.bytes) === pointer.revision, 503, 'storage-integrity');
          try { assertRevisionTransition(JSON.parse(new TextDecoder().decode(old.bytes)), inspected.draft); }
          catch { throw new Failure(422, 'invalid-record-revision'); }
        }
        if (pointer?.revision === inspected.revision) return response({ pointer, publicationReady: false, technicalPublicationReady: inspected.report.publicationReady });
        await storeDraft(bucket, draftBase, station, inspected, archive, now);
        const next: CloudPointer = { protocol: CLOUD_PROTOCOL, stationId: station, revision: inspected.revision, updatedAt: now };
        requireThat(await movePointer(bucket, `${draftBase}/current.json`, next, stored?.etag ?? null), 409, 'revision-conflict');
        return response({ pointer: next, publicationReady: false, technicalPublicationReady: inspected.report.publicationReady }, 201);
      }

      const resource = /^revisions\/([a-f0-9]{64})\/(manifest|station|package|control|assets\/([A-Z][A-Z0-9-]+))$/.exec(action);
      if (method === 'GET' && resource) {
        const [, revision = '', field = '', assetId] = resource;
        if (!admin) {
          const { pointer, stored } = await readPointer(bucket, publicBase, station);
          requireThat(pointer && (pointer.revision === revision || historyOf(stored).includes(revision)) && await currentMedia(revision), 404, 'version-unavailable');
          requireThat(field !== 'package', 404, 'version-unavailable');
          if (field === 'control') return cors(response(await currentControl(revision)));
        } else if (field === 'control') return response({ status: 'unavailable' });
        return cors(await serveResource(bucket, base, station, revision, admin, field, assetId));
      }

      const commands = /^revisions\/([a-f0-9]{64})\/(media-review|control-review|validate|publication-requests|publish|rollback)$/.exec(action);
      requireThat(admin && commands, 404, 'not-found');
      const [, revision = '', command = ''] = commands;
      if (command === 'media-review' || command === 'control-review') {
        requireThat(identity!.canPublish, 403, 'publisher-required');
        const kind = command === 'media-review' ? 'media' : 'control';
        const key = operation(kind, revision);
        const saved = await readJson(bucket, key);
        if (method === 'GET') return response({ etag: saved?.etag ?? null, review: saved?.value ?? null });
        requireThat(method === 'PUT', 405, 'method-not-allowed');
        expectedMatch(request, saved?.etag ?? null);
        const inspected = await draftAt(bucket, draftBase, station, revision);
        const body = await bodyJson(request, kind === 'media' ? 8192 : 1024 * 1024);
        const attestation = body.revoke === true ?
          (opaqueReference(body.evidenceRef) && saved ? { revoked: true, evidenceRef: body.evidenceRef } : null) :
          kind === 'media' ? mediaAttestation(body, inspected.draft.data, now) : controlAttestation(body, inspected.draft.data, now, maximum);
        requireThat(attestation, 422, kind === 'media' ? 'invalid-media-review' : 'invalid-control-review');
        const entry = { ...attestation, revision, actor: identity!.subject, recordedAt: now };
        await immutable(bucket, `${root}/operations/${revision}/audit/${crypto.randomUUID()}.json`, jsonBytes({ kind, entry }), 'application/json');
        const written = await movePointer(bucket, key, entry, saved?.etag ?? null);
        requireThat(written, 409, 'revision-conflict');
        return response({ etag: written.etag, review: entry });
      }

      requireThat(method === 'POST', 405, 'method-not-allowed');
      const inspected = await draftAt(bucket, draftBase, station, revision);
      const mediaReady = await currentMedia(revision);
      const controlReady = (await currentControl(revision)).status === 'fresh';
      const ready = inspected.report.publicationReady && publicReferencesOnly(inspected.draft.data) && mediaReady && controlReady;
      if (command === 'validate') return response({ revision, publicationReady: ready, report: inspected.report, mediaReady, controlReady });
      if (command === 'publication-requests') {
        const status = ready ? 'awaiting-publisher-approval' : 'blocked';
        await immutable(bucket, `${root}/operations/${revision}/requests/${crypto.randomUUID()}.json`, jsonBytes({
          status, mediaReady, controlReady, actor: identity!.subject, requestedAt: now, report: inspected.report,
        }), 'application/json');
        return response({ revision, status, publicationReady: false }, 202);
      }

      requireThat(identity!.canPublish && env.STATION_PUBLISH_ENABLED === 'true', 403, 'publication-not-authorized');
      requireThat(ready, 409, 'publication-not-ready');
      const body = await bodyJson(request, 8192);
      requireThat(body.confirmOperationalApproval === true && body.revision === revision && opaqueReference(body.approvalRef), 400, 'approval-required');
      const { pointer, stored } = await readPointer(bucket, publicBase, station);
      requireThat(body.expectedPublishedRevision === (pointer?.revision ?? null), 409, 'publication-conflict');
      const history = historyOf(stored);
      const prefix = revisionPath(publicBase, revision);
      if (command === 'rollback') {
        requireThat(pointer && history.includes(revision) && revision !== pointer.revision, 409, 'rollback-version-unavailable');
        requireThat(await manifestAt(bucket, prefix, station, revision, 'published'), 503, 'storage-integrity');
      } else {
        requireThat((await readPointer(bucket, draftBase, station)).pointer?.revision === revision, 409, 'draft-no-longer-current');
      }
      // 복구도 기존 공개 자료를 다시 대조합니다. 부분 업로드가 실패하면 기존 current가 남습니다.
      await buildPublication(bucket, prefix, station, revision, inspected, now);
      const previous = [...new Set([...history, ...(pointer && pointer.revision !== revision ? [pointer.revision] : [])])].filter(id => id !== revision);
      requireThat(previous.length <= 512, 409, 'history-retention-limit');
      await immutable(bucket, `${root}/operations/${revision}/audit/${crypto.randomUUID()}.json`, jsonBytes({
        command, actor: identity!.subject, approvalRef: body.approvalRef, recordedAt: now, expected: pointer?.revision ?? null,
      }), 'application/json');
      const committedAt = (deps.now ?? (() => new Date()))().toISOString();
      requireThat(await currentMedia(revision, committedAt) && (await currentControl(revision, committedAt)).status === 'fresh',
        409, 'publication-not-ready');
      const next: PublishedPointer = { protocol: CLOUD_PROTOCOL, stationId: station, revision, updatedAt: committedAt, history: previous };
      requireThat(await movePointer(bucket, `${publicBase}/current.json`, next, stored?.etag ?? null), 409, 'publication-conflict');
      return response(next, 201);
    } catch (error) {
      return cors(response({ errorCode: error instanceof Failure ? error.message : 'storage-or-validation-failed' }, error instanceof Failure ? error.status : 503));
    }
  };
}
