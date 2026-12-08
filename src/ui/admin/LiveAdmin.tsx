import { useState, type ReactNode } from 'react';
import { updateStation } from '../../domain/editor/commands';
import type { CommandResult, StationWorkspace } from '../../domain/editor/state';
import { draftProblems } from '../../exchange/stationZip';
import { asciiCompare } from '../../lib/ascii';
import type { SaveStatus } from '../workspace/usePersistence';
import { CategoryItem, NavItem, PageTitle, SubNav, TopBar } from './components/Navigation';
import { RecordReviews } from './RecordReviews';
import { confirmFloorDeletion, LiveFloorDialog, LiveFloors, type FloorAction, type FloorDialog } from './LiveFloors';
import { LiveMap } from './LiveMap';
import { LiveMenuList, stationMenuGroups, stationMenus, type StationMenuGroup } from './LiveMenuList';
import { BilingualFields, LiveRecords } from './LiveRecords';
import { HomeScreen } from './screens/HomeScreen';
import { RouteEditScreen } from './screens/RouteEditScreen';
import { floorOfNode } from './data/facilityView';
import { IconEye22, IconFlag, IconInfo, IconLayers22, IconRoute, IconStar } from './icons';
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

type Panel = 'home' | 'floors' | 'map' | 'route' | 'records' | 'backup' | StationMenuGroup;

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
  const [menuSelection, setMenuSelection] = useState<string | null>(null);
  const [recordMenu, setRecordMenu] = useState<string | null>(null);
  const [floorDialog, setFloorDialog] = useState<FloorDialog | null>(null);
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
  const floor = data.floors.find(f => f.id === p.floorId);
  const canvas = Boolean(floor && (view === 'map' || (view === 'route' && p.mapUrl)));
  const group = stationMenuGroups.find(item => view === item.id);
  const entries = group ? stationMenus(data, group.id) : [];
  const draft = <p className="live-draft" data-testid="live-draft">초안 · 운영 미승인{liveStation && ` · ${station.id} · 계약 ${ws.draft.schemaVersion} · ${ws.draft.revision}`}</p>;

  function navigate(to: Panel) {
    setMenuSelection(null);
    setRecordMenu(null);
    setPanel(to);
  }
  function openRecords(id?: string) {
    setRecordMenu(id ?? null);
    setPanel('records');
  }
  function openFloor(id: string) {
    p.onFloorChange(id);
    navigate('map');
  }
  function manageFloor(id: string, action: FloorAction) {
    if (action === 'delete') confirmFloorDeletion(ws, id, apply);
    else setFloorDialog({ mode: action, floorId: id });
  }
  const addFloor = () => setFloorDialog({ mode: 'add' });

  return <div className={canvas ? 'adm adm-page live-admin live-admin--canvas' : 'adm adm-page live-admin'} data-testid="live-admin">
    <TopBar saveLabel={saveStatusLabel(p.status)} saveError={p.status.kind === 'error'} unsavedCount={p.dirtyCount}
      onSave={p.onSave} onBackup={() => navigate('backup')} onHome={() => navigate('home')} />
    {p.notice && <div className="live-announcements">{p.notice}</div>}
    <div className={canvas ? 'live-body live-body--canvas' : 'adm-body live-body'}>
      {!canvas && <SubNav label="관리자 화면">
        <NavItem icon={<IconInfo />} label="기본정보" active={view === 'home'} onClick={() => navigate('home')} />
        {stationMenuGroups.map(({ id, label, Icon }) => <div className="live-menu-group" key={id}>
          <NavItem icon={<Icon />} label={label} active={view === id} onClick={() => navigate(id)} disabled={!liveStation} />
          {view === id && entries.length > 0 && <ul className="category-list">
            {entries.map(entry => <CategoryItem key={entry.id} name={entry.name.ko || entry.id}
              count={entry.target.kind === 'destinations' ? entry.target.destinationIds.length : 0}
              reorderable={false} selected={entry.id === menuSelection} onClick={() => setMenuSelection(entry.id)} />)}
          </ul>}
        </div>)}
        <hr className="live-nav-divider" />
        <NavItem icon={<IconLayers22 width={16} height={16} />} label="층·지도" active={view === 'floors' || view === 'map'} onClick={() => navigate('floors')} disabled={!liveStation} />
        <NavItem icon={<IconRoute />} label="길안내 편집" active={view === 'route'} onClick={() => navigate('route')} disabled={!liveStation} />
        <NavItem icon={<IconFlag />} label="QR·목적지·메뉴" active={view === 'records'} onClick={() => openRecords()} disabled={!liveStation} />
        <NavItem icon={<IconStar />} label="백업·클라우드" active={view === 'backup'} onClick={() => navigate('backup')} disabled={!liveStation} />
        <NavItem icon={<IconEye22 width={16} height={16} />} label="호환 편집 열기" onClick={p.onCompatibility} disabled={!liveStation} />
        {draft}
      </SubNav>}
      <main className={canvas ? 'live-main live-main--canvas' : 'adm-main live-main'} key={`${station.id}:${view}`}>
      {view === 'home' && <HomeScreen stations={stations} stationId={liveStation ? station.id : ''} onStationChange={p.onSelect} onCreateStation={p.onCreate}
          onShortcut={to => { if (liveStation) navigate(to === 'map' ? 'floors' : 'route'); }}
          operatingInfo={liveStation ? [
            { label: '운영시간 한국어', value: station.operatingHours?.ko ?? '' },
            { label: '운영시간 영어', value: station.operatingHours?.en ?? '' },
          ] : []}
          onOperatingInfoChange={([ko = '', en = '']) => {
            if (liveStation) apply(updateStation(ws, { operatingHours: ko || en ? { ko, en } : null }));
          }}
          facilities={stationMenus(data, 'facilities').flatMap(entry => {
            if (entry.target.kind !== 'destinations') return [];
            const floors = new Set(entry.target.destinationIds.map(id =>
              floorOfNode(data, data.destinations.find(destination => destination.id === id)?.nodeId ?? null)).filter(Boolean));
            return [{ id: entry.id, categoryId: entry.categoryId, name: entry.name.ko, floor: [...floors].join(', ') || '—',
              hours: '—', closedDays: '—', status: null }];
          })}
          onOpenFacility={(_, id) => { setMenuSelection(id); setPanel('facilities'); }}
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
      {group && <LiveMenuList key={`${group.id}:${menuSelection ?? ''}`} group={group.id} entries={entries} data={data}
        selectedId={menuSelection} onEdit={openRecords} />}
      {view === 'floors' && <LiveFloors ws={ws} onOpen={openFloor} onManage={manageFloor} onAdd={addFloor} assetUrls={p.assetUrls} />}
      {view === 'map' && !floor && <LiveFloors ws={ws} onOpen={openFloor} onManage={manageFloor} onAdd={addFloor} assetUrls={p.assetUrls} />}
      {view === 'map' && floor && <LiveMap floor={floor} floors={data.floors} mapUrl={p.mapUrl} onSelect={p.onFloorChange}
        onAdd={addFloor} onManage={manageFloor} onBack={() => navigate('floors')} onRoute={() => navigate('route')} />}
      {view === 'route' && (floor && p.mapUrl ? <RouteEditScreen ws={ws} onWorkspace={p.onWorkspace} floorId={floor.id} workspace
        mapUrl={p.mapUrl} photoUrls={p.assetUrls} onFloorChange={p.onFloorChange}
        onAddFloor={addFloor}
        onFloorMenu={(id, action) => { if (action !== 'replace-plan') manageFloor(id, action); }}
        onNotice={p.onError} />
        : <div className="stack live-form live-controls"><p>길안내 편집에 사용할 층과 평면도를 먼저 등록하세요.</p>
          <button type="button" onClick={() => navigate('floors')}>층·지도 열기</button></div>)}
      {view === 'records' && <>
        <div className="adm-main-head"><PageTitle title="QR·목적지·메뉴" /></div>
        <LiveRecords ws={ws} apply={apply} menuId={recordMenu} />
      </>}
      {view === 'backup' && <>
        <div className="adm-main-head"><PageTitle title="백업·클라우드" /></div>
        <div className="live-columns live-backup live-controls">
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
        </div>
      </>}
      </main>
      {canvas && <div className="live-canvas-draft">{draft}</div>}
    </div>
    {floorDialog && <LiveFloorDialog key={station.id} ws={ws} action={floorDialog} onClose={() => setFloorDialog(null)}
      onFloorChange={id => { if (view !== 'route') p.onFloorChange(id); }} apply={apply} />}
  </div>;
}
