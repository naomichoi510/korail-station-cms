import { useState, type ReactNode } from 'react';
import { updateStation } from '../../domain/editor/commands';
import type { CommandResult, StationWorkspace } from '../../domain/editor/state';
import { draftProblems } from '../../exchange/stationZip';
import { asciiCompare } from '../../lib/ascii';
import type { SaveStatus } from '../workspace/usePersistence';
import { TopBar } from './components/Navigation';
import { RecordReviews } from './RecordReviews';
import { LiveFloors } from './LiveFloors';
import { BilingualFields, LiveRecords } from './LiveRecords';
import { HomeScreen } from './screens/HomeScreen';
import { RouteEditScreen } from './screens/RouteEditScreen';
import './tokens.css';
import './components.css';
import './live.css';

export function saveStatusLabel(status: SaveStatus): string {
  switch (status.kind) {
    case 'loading': return '브라우저 초안을 불러오는 중입니다.';
    case 'saving': return '브라우저에 저장 중입니다.';
    case 'dirty': return '이 브라우저에 저장하지 않은 변경이 있습니다.';
    case 'saved': return status.at ? `이 브라우저에 저장됨 ${status.at.toLocaleTimeString('ko-KR')}` : '브라우저 초안 불러오기 완료';
    case 'error': return status.message;
  }
}

const panels = [
  ['home', '기본정보'], ['floors', '층·지도'], ['route', '길안내 편집'],
  ['records', 'QR·목적지·메뉴'], ['backup', '백업·클라우드'],
] as const;
type Panel = typeof panels[number][0];

interface Props {
  ws: StationWorkspace;
  stations: readonly StationWorkspace[];
  onSelect: (id: string) => void;
  onCreate: (id: string, ko: string, en: string) => string | null;
  onCompatibility: () => void;
  onWorkspace: (ws: StationWorkspace) => boolean;
  status: SaveStatus;
  dirtyCount: number;
  onSave: () => void;
  notice: ReactNode;
  onError: (text: string) => void;
  exchange: ReactNode;
  floorId: string | null;
  onFloorChange: (id: string) => void;
  mapUrl: string | null;
  assetUrls: ReadonlyMap<string, string>;
}

export function LiveAdmin(p: Props) {
  const [panel, setPanel] = useState<Panel>('home');
  const { ws } = p;
  const data = ws.draft.data;
  const station = data.station;
  const stations = p.stations.map(w => ({ id: w.draft.data.station.id, name: w.draft.data.station.name.ko || w.draft.data.station.id }))
    .filter(s => s.id !== 'TEST').sort((a, b) => asciiCompare(a.id, b.id));
  const liveStation = station.id !== 'TEST';
  const view = liveStation ? panel : 'home';
  function apply(r: CommandResult) {
    if (!r.ok) {
      p.onError(r.message + (r.references?.length ? ` (${r.references.join(', ')})` : ''));
      return false;
    }
    return p.onWorkspace(r.value);
  }
  return <div className={`adm adm-page live-admin ${view === 'route' ? 'live-admin--route' : ''}`} data-testid="live-admin">
    <TopBar saveLabel={saveStatusLabel(p.status)} saveError={p.status.kind === 'error'} unsavedCount={p.dirtyCount}
      onSave={p.onSave} onBackup={() => setPanel('backup')} onHome={() => setPanel('home')} />
    <nav className="live-nav" aria-label="관리자 화면">
      {panels.map(([id, label]) => <button key={id} type="button" aria-current={view === id ? 'page' : undefined}
        disabled={!liveStation && id !== 'home'} onClick={() => setPanel(id)}>{label}</button>)}
      <button type="button" onClick={p.onCompatibility} disabled={!liveStation}>호환 편집 열기</button>
    </nav>
    <p className="live-draft" data-testid="live-draft">초안 · 운영 미승인{liveStation && ` · ${station.id} · 계약 ${ws.draft.schemaVersion} · ${ws.draft.revision}`}</p>
    {p.notice}
    <main className="live-main" key={station.id}>
      {view === 'home' && <HomeScreen stations={stations} stationId={liveStation ? station.id : ''} onStationChange={p.onSelect} onCreateStation={p.onCreate}
          onShortcut={to => { if (liveStation) setPanel(to === 'map' ? 'floors' : 'route'); }}
          operatingInfo={liveStation ? [
            { label: '운영시간 한국어', value: station.operatingHours?.ko ?? '' },
            { label: '운영시간 영어', value: station.operatingHours?.en ?? '' },
          ] : []}
          onOperatingInfoChange={([ko = '', en = '']) => {
            if (liveStation) apply(updateStation(ws, { operatingHours: ko || en ? { ko, en } : null }));
          }}
          facilities={data.navigationEntries.filter(e => liveStation && e.categoryId === 'facilities' && e.target.kind === 'destinations').map(e => ({
            id: e.id, categoryId: e.categoryId, name: e.name.ko, floor: '—', hours: '—', closedDays: '—', status: null,
          }))}
          onOpenFacility={() => setPanel('records')}
          stationEditor={liveStation && <details className="live-station-edit">
            <summary className="link-button">역 이름 수정</summary>
            <form className="live-controls stack" aria-label="역 이름 수정" onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              apply(updateStation(ws, { name: { ko: String(f.get('nameKo') ?? ''), en: String(f.get('nameEn') ?? '') } }));
            }}>
              <BilingualFields name="name" label="역 이름" value={station.name} />
              <button type="submit">역 이름 적용</button>
            </form>
          </details>} />}
      {view === 'floors' && <LiveFloors ws={ws} floorId={p.floorId} onFloorChange={p.onFloorChange} apply={apply} assetUrls={p.assetUrls} />}
      {view === 'route' && (p.floorId && p.mapUrl ? <RouteEditScreen ws={ws} onWorkspace={p.onWorkspace} floorId={p.floorId}
        mapUrl={p.mapUrl} photoUrls={p.assetUrls} onFloorChange={p.onFloorChange}
        onAddFloor={() => setPanel('floors')}
        onFloorMenu={(id) => { p.onFloorChange(id); setPanel('floors'); }}
        onNotice={p.onError} />
        : <div className="stack live-form live-controls"><p>길안내 편집에 사용할 층과 평면도를 먼저 등록하세요.</p>
          <button type="button" onClick={() => setPanel('floors')}>층·지도 열기</button></div>)}
      {view === 'records' && <LiveRecords ws={ws} apply={apply} />}
      {view === 'backup' && <div className="live-columns live-controls">
        {p.exchange}
        <RecordReviews key={station.id} ws={ws} apply={apply} />
        <section className="stack" aria-label="초안 구조 검사">
          <h2>초안 구조 검사</h2>
          <p>경로 엔진 검증, 현장 확인 및 운영 게시는 별도입니다.</p>
          {(() => {
            const errors = draftProblems(ws.draft);
            return errors.length ? <ul>{errors.map((error, i) => <li key={i}>{error}</li>)}</ul> : <p>편집 구조 및 참조 오류가 없습니다.</p>;
          })()}
        </section>
      </div>}
    </main>
  </div>;
}
