import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import type { Category, Destination, LocalizedText, NavigationEntry, NodeRole, QrLocation } from '../../contract';
import { deleteCategory, deleteDestination, deleteNavigationEntry, deleteQr, saveCategory, saveDestination, saveDestinationMenu, saveQr } from '../../domain/editor/commands';
import { missingLocalizedText, missingLocationText } from '../../domain/editor/requiredLocationText';
import type { CommandResult, Data, StationWorkspace } from '../../domain/editor/state';
import { Button } from './components/Button';

const field = (form: FormData, name: string) => String(form.get(name) ?? '');
const localized = (form: FormData, name: string): LocalizedText => ({ ko: field(form, name + 'Ko'), en: field(form, name + 'En') });
const optionalText = (value: LocalizedText) => value.ko || value.en ? value : null;

export function BilingualFields({ name, label, value }: { name: string; label: string; value?: LocalizedText }) {
  return <div className="live-fields">
    <label>{label} 한국어<input name={name + 'Ko'} defaultValue={value?.ko} /></label>
    <label>{label} 영어<input name={name + 'En'} defaultValue={value?.en} lang="en" /></label>
  </div>;
}

function RecordForm({ title, onSave, onDelete, highlighted = false, children }: {
  title: string; onSave: (data: FormData) => boolean; onDelete?: () => void; highlighted?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!highlighted) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (onSave(new FormData(form)) && !onDelete) form.reset();
  }
  return <form ref={ref} className={highlighted ? "stack live-form is-highlighted" : "stack live-form"} tabIndex={-1} aria-label={title} onSubmit={submit}>
    <h3>{title}</h3>
    {children}
    <div className="row">
      <button type="submit">{onDelete ? '수정 적용' : '등록'}</button>
      {onDelete && <button type="button" className="btn-secondary" onClick={() => {
        if (window.confirm(`${title} 항목을 삭제하시겠습니까?`)) onDelete();
      }}>삭제</button>}
    </div>
  </form>;
}

function RequiredInputNotice({ missing }: { missing: readonly string[] }) {
  return missing.length > 0 ? <p className="notice notice-info" role="status">
    게시 필수 입력 누락 · {missing.join(' · ')}. 초안으로 저장할 수 있습니다.
  </p> : null;
}

function NodeSelect({ data, role, value = '' }: { data: Data; role: Extract<NodeRole, 'qr' | 'destination'>; value?: string }) {
  const nodes = data.nodes.filter(n => n.roles.includes(role) || n.id === value);
  return <label>{role === 'qr' ? '출발 지점' : '도착 지점'}
    <select name="node" defaultValue={value} required>
      <option value="">지점 편집에서 역할을 지정한 뒤 선택하세요</option>
      {nodes.map(n => <option key={n.id} value={n.id}>{n.name.ko || n.id} · {data.floors.find(f => f.id === n.floorId)?.name.ko || n.floorId} · {n.id}</option>)}
    </select>
  </label>;
}

type RecordProps = { ws: StationWorkspace; apply: (result: CommandResult) => boolean };

function QrForm({ ws, apply, qr }: RecordProps & { qr?: QrLocation }) {
  return <RecordForm title={qr?.id ?? '새 QR'} {...(qr ? { onDelete: () => apply(deleteQr(ws, qr.id)) } : {})}
    onSave={(f) => apply(saveQr(ws, qr?.id ?? null, {
      id: field(f, 'id'), nodeId: field(f, 'node'), label: localized(f, 'label'), description: localized(f, 'description'),
      signName: optionalText(localized(f, 'sign')), status: field(f, 'status') === 'active' ? 'active' : 'inactive',
    }))}>
    {qr && <RequiredInputNotice missing={missingLocationText(qr)} />}
    <label>QR ID<input name="id" required maxLength={64} defaultValue={qr?.id} /></label>
    <NodeSelect data={ws.draft.data} role="qr" {...(qr ? { value: qr.nodeId } : {})} />
    <BilingualFields name="label" label="표시 이름" {...(qr ? { value: qr.label } : {})} />
    <BilingualFields name="description" label="위치 설명" {...(qr ? { value: qr.description } : {})} />
    <BilingualFields name="sign" label="현장 표지 이름" {...(qr?.signName ? { value: qr.signName } : {})} />
    <label>QR 상태<select name="status" defaultValue={qr?.status ?? 'inactive'}><option value="inactive">비활성</option><option value="active">활성 초안</option></select></label>
  </RecordForm>;
}

function DestinationForm({ ws, apply, destination }: RecordProps & { destination?: Destination }) {
  return <RecordForm title={destination?.id ?? '새 목적지'} {...(destination ? { onDelete: () => apply(deleteDestination(ws, destination.id)) } : {})}
    onSave={(f) => apply(saveDestination(ws, destination?.id ?? null, {
      nodeId: field(f, 'node'), name: localized(f, 'name'), description: localized(f, 'description'),
      platformNumber: field(f, 'number') ? Number(field(f, 'number')) : null,
    }))}>
    {destination && <RequiredInputNotice missing={missingLocationText(destination)} />}
    <NodeSelect data={ws.draft.data} role="destination" {...(destination ? { value: destination.nodeId } : {})} />
    <BilingualFields name="name" label="목적지 이름" {...(destination ? { value: destination.name } : {})} />
    <BilingualFields name="description" label="목적지 설명" {...(destination ? { value: destination.description } : {})} />
    <label>현장 승강장 번호 (해당 시)<input type="number" name="number" min="1" step="1" defaultValue={destination?.platformNumber ?? ''} /></label>
  </RecordForm>;
}

function CategoryForm({ ws, apply, category }: RecordProps & { category?: Category }) {
  return <RecordForm title={category?.id ?? '새 카테고리'} {...(category ? { onDelete: () => apply(deleteCategory(ws, category.id)) } : {})}
    onSave={(f) => apply(saveCategory(ws, category?.id ?? field(f, 'id'), localized(f, 'name'), Boolean(category)))}>
    {category && <RequiredInputNotice missing={missingLocalizedText(category.name, '카테고리 이름')} />}
    <label>카테고리 ID<input name="id" required maxLength={64} readOnly={Boolean(category)} defaultValue={category?.id} /></label>
    <BilingualFields name="name" label="카테고리 이름" {...(category ? { value: category.name } : {})} />
  </RecordForm>;
}

function MenuForm({ ws, apply, entry, highlighted = false }: RecordProps & { entry?: NavigationEntry; highlighted?: boolean }) {
  const data = ws.draft.data;
  if (entry && entry.target.kind !== 'destinations') return <p>{entry.name.ko || entry.id} · 기존 {entry.target.kind} 메뉴</p>;
  return <RecordForm title={entry?.id ?? '새 목적지 메뉴'} highlighted={highlighted} {...(entry ? { onDelete: () => apply(deleteNavigationEntry(ws, entry.id)) } : {})}
    onSave={(f) => apply(saveDestinationMenu(ws, {
      id: entry?.id ?? field(f, 'id'), categoryId: field(f, 'category'), name: localized(f, 'name'),
      legacyMobileDestinationId: field(f, 'legacy') || null, destinationIds: f.getAll('destination').map(String),
    }, Boolean(entry)))}>
    {entry && <RequiredInputNotice missing={[
      ...missingLocalizedText(entry.name, '메뉴 이름'),
      ...(entry.target.kind === 'destinations' && !entry.target.destinationIds.length ? ['연결할 목적지'] : []),
    ]} />}
    <label>메뉴 ID<input name="id" required maxLength={64} readOnly={Boolean(entry)} defaultValue={entry?.id} /></label>
    <label>카테고리<select name="category" required defaultValue={entry?.categoryId ?? ''}><option value="">카테고리 선택</option>
      {data.categories.map(c => <option key={c.id} value={c.id}>{c.name.ko || c.id} · {c.id}</option>)}
    </select></label>
    <BilingualFields name="name" label="메뉴 이름" {...(entry ? { value: entry.name } : {})} />
    <fieldset><legend>연결할 목적지</legend>
      {data.destinations.length === 0 && <p>등록된 목적지가 없습니다.</p>}
      {data.destinations.map(d => <label className="check" key={d.id}>
        <input type="checkbox" name="destination" value={d.id} defaultChecked={entry?.target.kind === 'destinations' && entry.target.destinationIds.includes(d.id)} />
        {d.name.ko || d.id} · {d.id}
      </label>)}
    </fieldset>
    <label>기존 모바일 연결 ID (해당 시)<input name="legacy" maxLength={64} defaultValue={entry?.legacyMobileDestinationId ?? ''} /></label>
  </RecordForm>;
}

const recordSections = [
  ['live-qr', 'QR'], ['live-destinations', '목적지'], ['live-categories', '카테고리'], ['live-menus', '모바일 메뉴'],
] as const;

export function LiveRecords({ ws, apply, menuId }: RecordProps & { menuId: string | null }) {
  const data = ws.draft.data;
  const props = { ws, apply };
  const panel = useRef<HTMLDivElement>(null);
  return <div className="live-records-panel">
    <nav className="live-record-links" aria-label="기록 섹션">
      {recordSections.map(([id, label]) => <Button key={id} size="s" variant="secondary" onClick={() => {
        const section = panel.current?.querySelector<HTMLElement>(`#${id}`);
        section?.focus({ preventScroll: true });
        section?.scrollIntoView({ block: 'start' });
      }}>{label}</Button>)}
    </nav>
    <div className="live-records live-controls" ref={panel}>
    <section id="live-qr" aria-label="QR 관리" tabIndex={-1}><h2>QR</h2><p>같은 출발 지점에 서로 다른 QR ID를 등록할 수 있습니다. 게시하려면 각 QR의 한·영 이름과 위치 설명을 모두 입력하세요.</p>
      <QrForm {...props} />{data.qrLocations.map(q => <QrForm key={q.id} qr={q} {...props} />)}
    </section>
    <section id="live-destinations" aria-label="목적지 관리" tabIndex={-1}><h2>목적지</h2>
      <DestinationForm {...props} />{data.destinations.map(d => <DestinationForm key={d.id} destination={d} {...props} />)}
    </section>
    <section id="live-categories" aria-label="카테고리 관리" tabIndex={-1}><h2>카테고리</h2>
      <CategoryForm {...props} />{data.categories.map(c => <CategoryForm key={c.id} category={c} {...props} />)}
    </section>
    <section id="live-menus" aria-label="메뉴 관리" tabIndex={-1}><h2>모바일 메뉴</h2><p>시설 메뉴는 카테고리 ID facilities에 연결하고 메뉴 ID에 dining 또는 luggage-lockers를 사용합니다.</p>
      <MenuForm {...props} />{data.navigationEntries.map(e => <MenuForm key={e.id} entry={e} highlighted={e.id === menuId} {...props} />)}
    </section>
    </div>
  </div>;
}
