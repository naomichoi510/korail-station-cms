import { useState } from 'react';
import type { Destination, NavigationEntry } from '../../contract';
import { updatePrivateData, type FacilityOperations, type NearbyPlace, type TransportDetail } from '../../domain/editor/privateData';
import { fail, ok, type CommandResult, type StationWorkspace } from '../../domain/editor/state';
import { Button } from './components/Button';
import { DAY_OPTIONS } from './components/Dropdown';
import type { TransportType } from './screens/TransportScreen';

type Props = { ws: StationWorkspace; apply: (result: CommandResult) => boolean };
const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export function PrivateFacilityDetails({ ws, apply, destinations }: Props & { destinations: Destination[] }) {
  const stored = ws.meta.privateEditor?.facilities ?? {};
  if (!destinations.length) return null;
  function save(id: string, form: FormData) {
    const status = field(form, 'status');
    const next: FacilityOperations = {
      hours: field(form, 'hours'), closedDays: DAY_OPTIONS.filter(day => form.getAll('days').includes(day)),
      status: status === 'open' || status === 'maintenance' || status === 'closed' ? status : '',
    };
    apply(ok(updatePrivateData(ws, { facilities: { ...stored, [id]: next } })));
  }
  return <details className="private-operations" aria-label="시설 운영 기록"><summary>시설 운영 기록</summary>
    <p>이 브라우저의 관리자 기록입니다. ZIP·클라우드와 모바일 화면에 반영되지 않습니다.</p>
    {destinations.map(destination => {
      const detail = stored[destination.id];
      return <form key={`${destination.id}:${Boolean(detail)}`} className="stack live-form" aria-label={`${destination.id} 운영 기록`} onSubmit={e => {
        e.preventDefault();
        save(destination.id, new FormData(e.currentTarget));
      }}>
        <h3>{destination.name.ko || destination.id}</h3>
        <label>시설 운영시간<input name="hours" defaultValue={detail?.hours} maxLength={90} /></label>
        <fieldset><legend>휴무일</legend><div className="row">
          {DAY_OPTIONS.map(day => <label key={day} className="check"><input type="checkbox" name="days" value={day} defaultChecked={detail?.closedDays.includes(day)} />{day}</label>)}
        </div></fieldset>
        <label>운영 상태<select name="status" defaultValue={detail?.status ?? ''}>
          <option value="">미입력</option><option value="open">운영 중</option><option value="maintenance">점검 중</option><option value="closed">운영 종료</option>
        </select></label>
        <div className="row">
          <Button size="s" htmlType="submit">운영 기록 저장</Button>
          {detail && <Button size="s" variant="danger-line" onClick={() => {
            if (!window.confirm('이 브라우저의 시설 운영 기록을 삭제할까요?')) return;
            const next = { ...stored };
            delete next[destination.id];
            apply(ok(updatePrivateData(ws, { facilities: next })));
          }}>운영 기록 삭제</Button>}
        </div>
      </form>;
    })}
  </details>;
}

const LABELS: Record<TransportType, { record: string; direction: string; detail: string }> = {
  bus: { record: '정류장', direction: '방면 또는 정류장 이름', detail: '정류장 안내' },
  subway: { record: '지하철 정보', direction: '호선', detail: '주요 역 · 출구 안내' },
  taxi: { record: '택시 승강장', direction: '승강장 이름', detail: '이용 안내' },
  parking: { record: '주차장', direction: '주차장 이름', detail: '주차 안내' },
  basic: { record: '교통수단 정보', direction: '이름', detail: '이용 안내' },
};

export function PrivateTransportDetails({ ws, apply, menuId, type, destinations, exits }: Props & {
  menuId: string; type: TransportType; destinations: Destination[]; exits: readonly NavigationEntry[];
}) {
  const all = ws.meta.privateEditor?.transport ?? [];
  const rows = all.filter(row => row.menuId === menuId);
  const labels = LABELS[type];
  const [adding, setAdding] = useState(false);
  function upsert(row: TransportDetail) {
    return apply(ok(updatePrivateData(ws, { transport: all.some(item => item.id === row.id)
      ? all.map(item => item.id === row.id ? row : item) : [...all, row] })));
  }
  function save(raw: FormData, existing?: TransportDetail) {
    const destinationId = field(raw, 'destination');
    const exitMenuId = field(raw, 'exit');
    const direction = field(raw, 'direction');
    const count = field(raw, 'capacity');
    const capacity = count ? Number(count) : null;
    if (!direction || !destinations.some(destination => destination.id === destinationId) ||
      (exitMenuId && !exits.some(exit => exit.id === exitMenuId))) return apply(fail('이름과 이 메뉴에 연결된 실제 도착 지점 및 출입구를 확인하세요.'));
    if (capacity !== null && (!Number.isSafeInteger(capacity) || capacity < 0)) return apply(fail('주차 면수는 0 이상의 정수로 입력하세요.'));
    if (upsert({ id: existing?.id ?? crypto.randomUUID(), menuId, destinationId, exitMenuId, direction,
      detail: field(raw, 'detail'), hours: field(raw, 'hours'), capacity, routes: existing?.routes ?? [] })) setAdding(false);
  }
  function recordForm(row?: TransportDetail) {
    const destinationMissing = !!row && !destinations.some(destination => destination.id === row.destinationId);
    const exitMissing = !!row?.exitMenuId && !exits.some(exit => exit.id === row.exitMenuId);
    return <form className="stack live-form" aria-label={row?.direction ?? `새 ${labels.record}`} onSubmit={e => {
      e.preventDefault();
      save(new FormData(e.currentTarget), row);
    }}>
      <label>{labels.direction}<input name="direction" required maxLength={90} defaultValue={row?.direction} /></label>
      <label>길안내 도착 지점<select name="destination" defaultValue={destinationMissing ? '' : row?.destinationId ?? ''} required>
        <option value="">{destinationMissing ? '기존 연결이 해제됨 · 다시 선택' : '선택'}</option>
        {destinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name.ko || destination.id}</option>)}
      </select></label>
      <label>연결 출입구<select name="exit" defaultValue={exitMissing ? '' : row?.exitMenuId ?? ''}>
        <option value="">{exitMissing ? '기존 출입구가 삭제됨 · 다시 선택' : '연결 없음'}</option>
        {exits.map(exit => <option key={exit.id} value={exit.id}>{exit.name.ko || exit.id}</option>)}
      </select></label>
      <label>{labels.detail}<input name="detail" defaultValue={row?.detail} maxLength={160} /></label>
      {type === 'parking' && <>
        <label>주차장 운영시간<input name="hours" defaultValue={row?.hours} maxLength={90} /></label>
        <label>주차 면수<input name="capacity" type="number" min="0" step="1" defaultValue={row?.capacity ?? ''} /></label>
      </>}
      <div className="row">
        <Button size="s" htmlType="submit">{labels.record} 저장</Button>
        {row && <Button size="s" variant="danger-line" onClick={() => {
          if (window.confirm(`${row.direction} 관리자 기록과 연결 노선을 삭제할까요?`)) apply(ok(updatePrivateData(ws, { transport: all.filter(item => item.id !== row.id) })));
        }}>기록 삭제</Button>}
      </div>
    </form>;
  }
  function saveRoute(row: TransportDetail, form: FormData, id?: string) {
    const number = field(form, 'number');
    if (!number) return;
    const route = { id: id ?? crypto.randomUUID(), number, via: field(form, 'via') };
    upsert({ ...row, routes: id ? row.routes.map(item => item.id === id ? route : item) : [...row.routes, route] });
  }
  return <section className="private-operations" aria-label="교통수단 상세 기록">
    <h2>{labels.record} 상세</h2>
    <p>이 브라우저의 관리자 기록입니다. ZIP·클라우드와 모바일 화면에 반영되지 않습니다.</p>
    <Button size="s" variant="secondary" disabled={!destinations.length} onClick={() => setAdding(value => !value)}>
      {adding ? '추가 취소' : `+ ${labels.record} 추가`}
    </Button>
    {!destinations.length && <p>연결할 실제 목적지를 먼저 등록하세요.</p>}
    {adding && recordForm()}
    {rows.map(row => <article key={row.id}>
      <h3>{row.direction}</h3>
      {recordForm(row)}
      {type === 'bus' && <section className="live-form" aria-label={`${row.direction} 운행 버스`}>
        <h4>운행 버스</h4>
        {row.routes.map(route => <form key={route.id} className="row" aria-label={`${route.number} 노선`} onSubmit={e => {
          e.preventDefault();
          saveRoute(row, new FormData(e.currentTarget), route.id);
        }}>
          <label>버스 번호<input name="number" required defaultValue={route.number} maxLength={50} /></label>
          <label>주요 경유지<input name="via" defaultValue={route.via} maxLength={140} /></label>
          <Button size="s" htmlType="submit">노선 수정</Button>
          <Button size="s" variant="danger-line" onClick={() => {
            if (window.confirm(`${route.number} 노선을 삭제할까요?`)) upsert({ ...row, routes: row.routes.filter(item => item.id !== route.id) });
          }}>노선 삭제</Button>
        </form>)}
        <form className="row" aria-label="새 노선" onSubmit={e => {
          e.preventDefault();
          saveRoute(row, new FormData(e.currentTarget));
          e.currentTarget.reset();
        }}>
          <label>버스 번호<input name="number" required maxLength={50} /></label>
          <label>주요 경유지<input name="via" maxLength={140} /></label>
          <Button size="s" htmlType="submit">노선 추가</Button>
        </form>
      </section>}
    </article>)}
  </section>;
}

export function PrivateExitSummary({ ws, exitId, apply }: Props & { exitId: string }) {
  const menus = ws.draft.data.navigationEntries;
  const rows = (ws.meta.privateEditor?.transport ?? []).filter(row => row.exitMenuId === exitId && menus.some(menu =>
    menu.id === row.menuId && menu.target.kind === 'destinations' && menu.target.destinationIds.includes(row.destinationId)));
  return <>{rows.length > 0 && <section className="private-operations" aria-label="연결한 교통수단">
    <h2>연결한 교통수단 {rows.length}</h2>
    <p>이 브라우저에 저장한 교통수단을 표시합니다. 상세 정보는 교통수단 분류에서 수정합니다.</p>
    <table><thead><tr><th>이름 또는 방면</th><th>교통수단</th><th>운행 버스</th><th>도착 지점</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><th scope="row">{row.direction}</th>
        <td>{menus.find(menu => menu.id === row.menuId)?.name.ko || row.menuId}</td>
        <td>{row.routes.map(route => route.number).join(' · ') || '—'}</td>
        <td>{ws.draft.data.destinations.find(destination => destination.id === row.destinationId)?.name.ko || row.destinationId}</td>
      </tr>)}</tbody>
    </table>
  </section>}
    <NearbyPlaces ws={ws} apply={apply} exitId={exitId} />
  </>;
}

function NearbyPlaces({ ws, apply, exitId }: Props & { exitId: string }) {
  const all = ws.meta.privateEditor?.nearbyPlaces ?? [];
  const places = all.filter(place => place.exitMenuId === exitId);
  const [adding, setAdding] = useState(false);
  function save(data: FormData, previous?: NearbyPlace) {
    const name = field(data, 'name');
    const mapUrl = field(data, 'map');
    let url: URL | undefined;
    try { url = new URL(mapUrl); } catch { /* 주소가 비어 있거나 URL 형식이 아닙니다. */ }
    if (!name || (mapUrl && (url?.protocol !== 'https:' || url.username || url.password))) {
      return apply(fail('장소 이름과 로그인 정보가 포함되지 않은 HTTPS 지도 주소를 확인하세요.'));
    }
    const place = { id: previous?.id ?? crypto.randomUUID(), exitMenuId: exitId, name, description: field(data, 'description'), mapUrl };
    if (apply(ok(updatePrivateData(ws, { nearbyPlaces: previous ? all.map(row => row.id === previous.id ? place : row) : [...all, place] })))) {
      setAdding(false);
    }
  }
  function form(place?: NearbyPlace) {
    return <form key={place?.id} className="stack live-form" aria-label={place?.name ?? '새 주변 장소'} onSubmit={event => {
      event.preventDefault();
      save(new FormData(event.currentTarget), place);
    }}>
      <label>장소 이름<input name="name" defaultValue={place?.name} required maxLength={90} /></label>
      <label>장소 설명<input name="description" defaultValue={place?.description} maxLength={200} /></label>
      <label>지도 링크<input name="map" type="url" defaultValue={place?.mapUrl} maxLength={300} /></label>
      <div className="row"><Button size="s" htmlType="submit">장소 저장</Button>
        {place && <Button size="s" variant="danger-line" onClick={() => {
          if (window.confirm(`${place.name} 관리자 기록을 삭제할까요?`)) {
            apply(ok(updatePrivateData(ws, { nearbyPlaces: all.filter(row => row.id !== place.id) })));
          }
        }}>장소 삭제</Button>}
      </div>
    </form>;
  }
  return <section className="private-operations" aria-label="주변 가볼 만한 곳">
    <h2>주변 가볼 만한 곳 {places.length}</h2>
    <p>이 브라우저의 관리자 기록입니다. ZIP·클라우드와 모바일 화면에 반영되지 않습니다.</p>
    <Button size="s" variant="secondary" onClick={() => setAdding(value => !value)}>{adding ? '추가 취소' : '+ 장소 추가'}</Button>
    {adding && form()}
    {places.map(place => form(place))}
  </section>;
}
