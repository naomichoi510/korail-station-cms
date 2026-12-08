import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { StationWorkspace } from '../../domain/editor/state';
import { openRepository, type WorkspaceRepository } from '../../storage/indexedDbRepository';
import type { WorkspacesState } from './workspaces';
import { buildDjnWorkspace, DJN_STATION_ID } from '../../data/djnStation';
import { draftProblems } from '../../exchange/stationZip';

export type SaveStatus =
  | { kind: 'loading' | 'dirty' | 'saving' }
  | { kind: 'saved'; at: Date | null }
  | { kind: 'error'; message: string };

const LAST_STATION_KEY = 'korail-station-cms:last-station';
const SAVE_DELAY_MS = 400;

export function usePersistence(state: WorkspacesState, setState: (f: (s: WorkspacesState) => WorkspacesState) => void, compatibility: boolean) {
  const [status, setStatus] = useState<SaveStatus>({ kind: 'loading' });
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<ReadonlyMap<string, StationWorkspace>>(new Map());
  const repoRef = useRef<WorkspaceRepository | null>(null);
  const savedRef = useRef(new Map<string, StationWorkspace>());
  const latest = useRef(state.stations);
  const failedSnapshot = useRef<WorkspacesState['stations'] | null>(null);
  const pendingSave = useRef<Promise<void> | null>(null);

  useLayoutEffect(() => { latest.current = state.stations; }, [state.stations]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        void navigator.storage?.persist?.().catch(() => undefined);
        const repo = await openRepository();
        const loaded = new Map<string, StationWorkspace>();
        for (const s of await repo.list()) {
          const ws = await repo.load(s.id);
          if (ws) loaded.set(s.id, ws);
        }
        const preinstalled = loaded.has(DJN_STATION_ID) ? null : await buildDjnWorkspace(null).catch(() => null);
        if (cancelled) return;
        repoRef.current = repo;
        savedRef.current = new Map(loaded);
        setSaved(loaded);
        let last = '';
        try { last = localStorage.getItem(LAST_STATION_KEY) ?? ''; } catch { /* 최근 선택을 읽지 못해도 초안을 복원합니다. */ }
        setState((cur) => {
          const stations = new Map([...cur.stations, ...loaded]);
          if (preinstalled) stations.set(DJN_STATION_ID, preinstalled);
          const defaultStation = stations.has(DJN_STATION_ID) ? DJN_STATION_ID : cur.currentId;
          const selectable = stations.has(last) && (compatibility || last !== 'TEST');
          return { stations, currentId: selectable ? last : defaultStation };
        });
        setStatus({ kind: 'saved', at: null });
        setReady(true);
      } catch {
        if (!cancelled) setStatus({ kind: 'error', message: '브라우저 저장소를 열 수 없습니다. 기존 초안의 덮어쓰기를 막기 위해 편집을 중지했습니다.' });
      }
    })();
    return () => { cancelled = true; };
  }, [setState, compatibility]);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(LAST_STATION_KEY, state.currentId); } catch { /* 선택 기록 실패와 초안 저장은 별개입니다. */ }
  }, [ready, state.currentId]);

  const saveNow = useCallback(() => {
    const repo = repoRef.current;
    if (!repo || pendingSave.current) return;
    const snapshot = latest.current;
    const changed = [...snapshot.values()].filter((ws) => savedRef.current.get(ws.draft.data.station.id) !== ws &&
      (compatibility || ws.draft.data.station.id !== 'TEST'));
    if (!changed.length) return;
    setStatus({ kind: 'saving' });
    pendingSave.current = (async () => {
      try {
        for (const ws of changed) {
          const problems = draftProblems(ws.draft);
          if (problems.length) throw new Error(problems.slice(0, 3).join(' · '));
          await repo.save(ws, savedRef.current.get(ws.draft.data.station.id) ?? null);
          savedRef.current.set(ws.draft.data.station.id, ws);
        }
        failedSnapshot.current = null;
        setStatus({ kind: 'saved', at: new Date() });
      } catch (error) {
        failedSnapshot.current = snapshot;
        setStatus({ kind: 'error', message: `저장 실패. 저장하지 못한 초안은 이 화면에 남아 있습니다. ${error instanceof Error ? error.message : ''}` });
      } finally {
        pendingSave.current = null;
        setSaved(new Map(savedRef.current));
      }
    })();
  }, [compatibility]);

  const dirtyCount = ready ? [...state.stations].filter(([id, ws]) => (compatibility || id !== 'TEST') && saved.get(id) !== ws).length : 0;
  useEffect(() => {
    if (!dirtyCount) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = ''; }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyCount]);

  useEffect(() => {
    if (!ready || !dirtyCount || status.kind === 'saving' || failedSnapshot.current === state.stations) return;
    const timer = setTimeout(saveNow, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, dirtyCount, status.kind, state.stations, saveNow]);

  const visibleStatus: SaveStatus = status.kind === 'saved' && dirtyCount ? { kind: 'dirty' } : status;
  return { status: visibleStatus, dirtyCount, ready, saveNow };
}
