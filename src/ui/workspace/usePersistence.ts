import { useEffect, useRef, useState } from 'react';
import type { StationWorkspace } from '../../domain/editor/state';
import { openRepository, type WorkspaceRepository } from '../../storage/indexedDbRepository';
import type { WorkspacesState } from './workspaces';
import { buildDjnWorkspace, DJN_STATION_ID } from '../../data/djnStation';

export type SaveStatus =
  | { kind: 'loading' }
  | { kind: 'saved'; at: Date | null }
  | { kind: 'saving' }
  | { kind: 'error'; message: string };

const LAST_STATION_KEY = 'korail-station-cms:last-station';
const SAVE_DELAY_MS = 400;

/**
 * 저장소 연결: 시작할 때 저장된 역사를 모두 불러오고, 이후 바뀐 역사만 자동 저장합니다.
 * 화면 컴포넌트는 IndexedDB를 직접 다루지 않고 이 훅을 통해 repository만 사용합니다.
 */
export function usePersistence(state: WorkspacesState, setState: (f: (s: WorkspacesState) => WorkspacesState) => void): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>({ kind: 'loading' });
  const repoRef = useRef<WorkspaceRepository | null>(null);
  const savedRef = useRef(new Map<string, StationWorkspace>());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        void navigator.storage?.persist?.();
        const repo = await openRepository();
        const list = await repo.list();
        const loaded: StationWorkspace[] = [];
        for (const s of list) {
          const ws = await repo.load(s.id);
          if (ws) loaded.push(ws);
        }
        // 대전역 3층 지도 기본 탑재: DJN이 없거나 층이 비어 있을 때만 (기존 작업은 그대로)
        let seeded: StationWorkspace | null = null;
        try {
          seeded = await buildDjnWorkspace(loaded.find((w) => w.draft.data.station.id === DJN_STATION_ID) ?? null);
        } catch (e) {
          console.error(e);
        }
        if (cancelled) return;
        repoRef.current = repo;
        for (const ws of loaded) savedRef.current.set(ws.draft.data.station.id, ws);
        setState((cur) => {
          const stations = new Map(cur.stations);
          for (const ws of loaded) stations.set(ws.draft.data.station.id, ws);
          if (seeded) stations.set(DJN_STATION_ID, seeded);
          const last = localStorage.getItem(LAST_STATION_KEY);
          const fallback = stations.has(DJN_STATION_ID) ? DJN_STATION_ID : cur.currentId;
          return { stations, currentId: seeded ? DJN_STATION_ID : last && stations.has(last) ? last : fallback };
        });
        setStatus({ kind: 'saved', at: null });
        setReady(true);
      } catch (e) {
        if (!cancelled) setStatus({ kind: 'error', message: `브라우저 저장소를 열 수 없습니다: ${(e as Error).message}` });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setState]);

  useEffect(() => {
    if (ready) localStorage.setItem(LAST_STATION_KEY, state.currentId);
  }, [ready, state.currentId]);

  useEffect(() => {
    if (!ready || !repoRef.current) return;
    const changed = [...state.stations.values()].filter((ws) => savedRef.current.get(ws.draft.data.station.id) !== ws);
    if (!changed.length) return;
    const repo = repoRef.current;
    const timer = setTimeout(async () => {
      setStatus({ kind: 'saving' });
      try {
        for (const ws of changed) {
          await repo.save(ws);
          savedRef.current.set(ws.draft.data.station.id, ws);
        }
        setStatus({ kind: 'saved', at: new Date() });
      } catch (e) {
        setStatus({ kind: 'error', message: `저장 실패(이전 저장본은 그대로 남아 있습니다): ${(e as Error).message}` });
      }
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, state.stations]);

  return status;
}
