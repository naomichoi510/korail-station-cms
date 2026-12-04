import { useEffect, useRef, useState } from 'react';
import type { StationWorkspace } from '../domain/editor/state';
import { createStationCloudClient } from './client';
import type { SavedRevision } from './client';

/** 브라우저 자동 저장/ZIP 백업과 독립된 명시적 클라우드 저장입니다. */
export function CloudSyncPanel({ workspace }: { workspace: StationWorkspace }) {
  const origin = import.meta.env.VITE_STATION_API_ORIGIN as string | undefined;
  const [status, setStatus] = useState(origin ? 'loading' : 'disabled');
  const [saved, setSaved] = useState<SavedRevision | null>(null);
  const [savedWorkspace, setSavedWorkspace] = useState<StationWorkspace | null>(null);
  const generation = useRef<object>({});
  const station = workspace.draft.data.station.id;
  useEffect(() => {
    const request = (generation.current = {});
    if (origin) void Promise.resolve().then(() => createStationCloudClient(origin).current(station)).then(value => {
      if (request === generation.current) { setSaved(value); setStatus('ready'); }
    }).catch(() => { if (request === generation.current) setStatus('error'); });
    return () => { generation.current = {}; };
  }, [origin, station]);
  async function save() {
    if (!origin) return;
    const captured = workspace, request = (generation.current = {}); setStatus('saving');
    try {
      const result = await createStationCloudClient(origin).save(captured, saved?.revision ?? null);
      if (request !== generation.current) return;
      setSaved(result); setSavedWorkspace(captured); setStatus('saved');
    } catch (error) { if (request === generation.current) setStatus(error instanceof Error && error.message === 'cloud-http-409' ? 'conflict' : error instanceof Error && error.message === 'media-rights-required' ? 'rights' : 'error'); }
  }
  async function publication() {
    if (!origin || !saved) return;
    setStatus('requesting'); const request = (generation.current = {});
    try {
      const result = await createStationCloudClient(origin).requestPublication(station, saved.revision);
      if (request === generation.current) setStatus(result.status === 'blocked' ? 'blocked' : 'requested');
    } catch { if (request === generation.current) setStatus('error'); }
  }
  const busy = ['loading', 'saving', 'requesting'].includes(status);
  return <section className="stack" aria-label="클라우드 저장" data-testid="cloud-sync-panel">
    <h2>클라우드 저장</h2>
    <p className="muted small">브라우저 자동 저장·ZIP 백업은 유지됩니다. 클라우드 저장과 운영 공개 승인은 별개입니다.</p>
    <p role="status">{({ disabled: '클라우드 API가 설정되지 않았습니다.', loading: '서버 저장 상태를 확인하는 중입니다.', ready: '저장할 수 있습니다.', saving: '파일과 초안을 저장하는 중입니다.',
      saved: '클라우드에 저장했습니다. 운영 게시 미승인입니다.', conflict: '다른 편집자가 먼저 저장했습니다. 로컬 ZIP을 보존하고 서버 버전을 비교해 주세요. 자동 덮어쓰기는 하지 않습니다.',
      rights: '새 사진·지도의 사용 권한 승인이 필요해 업로드를 차단했습니다. 로컬 데이터와 이전 서버 버전은 유지됩니다. 실제 자료를 합성 자료로 자동 변경하지 않습니다.',
      error: '저장·인증 상태를 확인하지 못했습니다. 로컬 데이터와 이전 서버 버전은 유지됩니다.', requesting: '게시 검사를 요청하는 중입니다.', blocked: '게시 필수 조건을 충족하지 못했습니다. 저장된 초안은 유지됩니다.', requested: '게시 담당자의 별도 승인을 기다립니다.',
    } as Record<string, string>)[status]}</p>
    {saved && <p className="small" style={{ overflowWrap: 'anywhere' }} data-testid="saved-cloud-revision">저장 revision: {saved.revision}</p>}
    {savedWorkspace && savedWorkspace !== workspace && <p className="small">저장 후 추가 로컬 수정이 있습니다. 위 revision은 이전 snapshot입니다.</p>}
    <button type="button" onClick={() => void save()} disabled={!origin || busy || ['error', 'conflict', 'rights'].includes(status)}>클라우드에 저장</button>
    <button type="button" onClick={() => void publication()} disabled={!origin || !saved || busy || savedWorkspace !== workspace}>게시 검토 요청</button>
    <p className="small">실제 게시 버튼은 제공하지 않습니다. 인증된 게시 담당자와 서버 검증·운영 승인이 필요합니다.</p>
  </section>;
}
