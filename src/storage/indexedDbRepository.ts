import type { DraftEnvelope, LocalizedText } from '../contract';
import type { EditorMeta, StationWorkspace } from '../domain/editor/state';

/**
 * StationRepository의 IndexedDB 구현.
 * - drafts: stationId → { draft, meta, savedAt }
 * - files:  [stationId, relativePath] → Blob
 * 저장은 두 store를 한 트랜잭션으로 묶어 원자적으로 처리합니다. 실패하면 이전 데이터가 그대로 남습니다.
 * 트랜잭션 안에서는 IDB 외 비동기 작업을 하지 않습니다(자동 커밋 방지).
 */
export const DB_NAME = 'korail-station-cms';
const DB_VERSION = 1;
const DRAFTS = 'drafts';
const FILES = 'files';

interface DraftRecord {
  stationId: string;
  draft: DraftEnvelope;
  meta: EditorMeta;
  savedAt: string;
}

interface FileRecord {
  stationId: string;
  path: string;
  blob: Blob;
}

export interface WorkspaceRepository {
  list(): Promise<{ id: string; name: LocalizedText; savedAt: string }[]>;
  load(stationId: string): Promise<StationWorkspace | null>;
  save(ws: StationWorkspace, expected?: StationWorkspace | null): Promise<void>;
  remove(stationId: string): Promise<void>;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('저장 트랜잭션이 취소되었습니다.'));
    tx.onerror = () => reject(tx.error);
  });
}

export function openRepository(factory: IDBFactory = indexedDB, dbName = DB_NAME): Promise<WorkspaceRepository> {
  return new Promise((resolve, reject) => {
    const open = factory.open(dbName, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS, { keyPath: 'stationId' });
      if (!db.objectStoreNames.contains(FILES)) {
        const s = db.createObjectStore(FILES, { keyPath: ['stationId', 'path'] });
        s.createIndex('byStation', 'stationId');
      }
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(makeRepository(open.result));
  });
}

function makeRepository(db: IDBDatabase): WorkspaceRepository {
  return {
    async list() {
      const tx = db.transaction(DRAFTS, 'readonly');
      const all = await req(tx.objectStore(DRAFTS).getAll() as IDBRequest<DraftRecord[]>);
      return all.map((r) => ({ id: r.stationId, name: r.draft.data.station.name, savedAt: r.savedAt }));
    },

    async load(stationId) {
      const tx = db.transaction([DRAFTS, FILES], 'readonly');
      const rec = await req(tx.objectStore(DRAFTS).get(stationId) as IDBRequest<DraftRecord | undefined>);
      if (!rec) return null;
      const fileRecs = await req(tx.objectStore(FILES).index('byStation').getAll(stationId) as IDBRequest<FileRecord[]>);
      return { draft: rec.draft, meta: rec.meta, files: new Map(fileRecs.map((f) => [f.path, f.blob])) };
    },

    async save(ws, expected) {
      const stationId = ws.draft.data.station.id;
      if (ws.draft.kind !== 'draft' || ws.draft.schemaVersion !== '1.1') throw new Error('1.1 draft만 저장할 수 있습니다.');
      const referenced = new Set(ws.draft.data.assets.map((a) => a.path));
      for (const p of ws.files.keys()) if (!referenced.has(p)) throw new Error(`참조되지 않는 파일: ${p}`);
      const tx = db.transaction([DRAFTS, FILES], 'readwrite');
      const finished = done(tx);
      try {
        const drafts = tx.objectStore(DRAFTS);
        if (expected !== undefined) {
          const current = await req(drafts.get(stationId) as IDBRequest<DraftRecord | undefined>);
          if (expected === null ? Boolean(current) : !current ||
            JSON.stringify(current.draft) !== JSON.stringify(expected.draft) ||
            JSON.stringify(current.meta) !== JSON.stringify(expected.meta)) {
            throw new Error('다른 탭에서 이 역사 초안을 변경했습니다. 현재 작업을 ZIP으로 백업한 뒤 최신 초안과 비교하세요.');
          }
        }
        const files = tx.objectStore(FILES);
        files.delete(IDBKeyRange.bound([stationId, ''], [stationId, '\uffff']));
        for (const [path, blob] of ws.files) files.put({ stationId, path, blob } satisfies FileRecord);
        drafts.put({ stationId, draft: ws.draft, meta: ws.meta, savedAt: new Date().toISOString() } satisfies DraftRecord);
      } catch (e) {
        // 요청 생성 중 오류(DataCloneError 등)는 트랜잭션을 자동 취소하지 않으므로 직접 취소해 이전 상태를 보존합니다.
        try { tx.abort(); } catch { /* 요청 실패로 이미 중단된 트랜잭션입니다. */ }
        await finished.catch(() => undefined);
        throw e;
      }
      await finished;
    },

    async remove(stationId) {
      const tx = db.transaction([DRAFTS, FILES], 'readwrite');
      const finished = done(tx);
      tx.objectStore(FILES).delete(IDBKeyRange.bound([stationId, ''], [stationId, '\uffff']));
      tx.objectStore(DRAFTS).delete(stationId);
      await finished;
    },
  };
}
