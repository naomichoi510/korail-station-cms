import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Category, Destination, LocalizedText, NavigationEntry, NodeRole, QrLocation } from '../../contract';
import { deleteCategory, deleteDestination, deleteNavigationEntry, deleteQr, saveCategory, saveDestination, saveDestinationMenu, saveQr } from '../../domain/editor/commands';
import { missingLocalizedText, missingLocationText } from '../../domain/editor/requiredLocationText';
import { fail, type CommandResult, type Data, type StationWorkspace } from '../../domain/editor/state';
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

function DestinationForm({ ws, apply, destination, menus, onCreate }: RecordProps & {
  destination?: Destination; menus?: readonly NavigationEntry[]; onCreate?: (id: string) => void;
}) {
  return <RecordForm title={destination?.id ?? '새 목적지'} {...(destination ? { onDelete: () => apply(deleteDestination(ws, destination.id)) } : {})}
    onSave={(f) => {
      const saved = saveDestination(ws, destination?.id ?? null, {
        nodeId: field(f, 'node'), name: localized(f, 'name'), description: localized(f, 'description'),
        platformNumber: field(f, 'number') ? Number(field(f, 'number')) : null,
      });
      if (destination || !saved.ok) return apply(saved);
      // The domain command appends a newly issued destination. Attach it in the same workspace update.
      const id = saved.value.draft.data.destinations.at(-1)!.id;
      const menuId = field(f, 'menu');
      let next: CommandResult = saved;
      if (menuId) {
        const menu = menus?.find(entry => entry.id === menuId);
        if (!menu || menu.target.kind !== 'destinations') return apply(fail('연결할 목적지 메뉴를 다시 선택하세요.'));
        next = saveDestinationMenu(saved.value, {
          id: menu.id, categoryId: menu.categoryId, name: menu.name, legacyMobileDestinationId: menu.legacyMobileDestinationId,
          destinationIds: [...menu.target.destinationIds, id],
        }, true);
      }
      const applied = apply(next);
      if (applied) onCreate?.(id);
      return applied;
    }}>
    {destination && <>
      <label>목적지 ID<input readOnly value={destination.id} /></label>
      <RequiredInputNotice missing={missingLocationText(destination)} />
    </>}
    <NodeSelect data={ws.draft.data} role="destination" {...(destination ? { value: destination.nodeId } : {})} />
    <BilingualFields name="name" label="목적지 이름" {...(destination ? { value: destination.name } : {})} />
    <BilingualFields name="description" label="목적지 설명" {...(destination ? { value: destination.description } : {})} />
    <label>현장 승강장 번호 (해당 시)<input type="number" name="number" min="1" step="1" defaultValue={destination?.platformNumber ?? ''} /></label>
    {!destination && menus && <label>연결할 메뉴
      <select name="menu" defaultValue="">
        <option value="">나중에 연결</option>
        {menus.flatMap(entry => entry.target.kind === 'destinations' ? [
          <option key={entry.id} value={entry.id}>{entry.name.ko || entry.id} · {entry.id}</option>,
        ] : [])}
      </select>
    </label>}
  </RecordForm>;
}

function CategoryForm({ ws, apply, category, categoryId }: RecordProps & { category?: Category; categoryId?: string }) {
  return <RecordForm title={category?.id ?? '새 카테고리'} {...(category ? { onDelete: () => apply(deleteCategory(ws, category.id)) } : {})}
    onSave={(f) => apply(saveCategory(ws, category?.id ?? field(f, 'id'), localized(f, 'name'), Boolean(category)))}>
    {category && <RequiredInputNotice missing={missingLocalizedText(category.name, '카테고리 이름')} />}
    <label>카테고리 ID<input name="id" required maxLength={64} readOnly={Boolean(category || categoryId)} defaultValue={category?.id ?? categoryId} /></label>
    <BilingualFields name="name" label="카테고리 이름" {...(category ? { value: category.name } : {})} />
  </RecordForm>;
}

function MenuForm({ ws, apply, entry, highlighted = false, categoryId, onUnlink }: RecordProps & {
  entry?: NavigationEntry; highlighted?: boolean; categoryId?: string; onUnlink?: (ids: readonly string[]) => void;
}) {
  const data = ws.draft.data;
  const target = entry?.target;
  if (entry && target && target.kind !== 'destinations') return <p>{entry.name.ko || entry.id} · 기존 {target.kind} 메뉴</p>;
  const previouslyLinked = target?.kind === 'destinations' ? target.destinationIds : [];
  return <RecordForm title={entry?.id ?? '새 목적지 메뉴'} highlighted={highlighted} {...(entry ? { onDelete: () => {
    if (apply(deleteNavigationEntry(ws, entry.id))) onUnlink?.(previouslyLinked);
  } } : {})}
    onSave={(f) => {
      const destinationIds = f.getAll('destination').map(String);
      const applied = apply(saveDestinationMenu(ws, {
        id: entry?.id ?? field(f, 'id'), categoryId: field(f, 'category'), name: localized(f, 'name'),
        legacyMobileDestinationId: field(f, 'legacy') || null, destinationIds,
      }, Boolean(entry)));
      if (applied) onUnlink?.(previouslyLinked.filter(id => !destinationIds.includes(id)));
      return applied;
    }}>
    {entry && <RequiredInputNotice missing={[
      ...missingLocalizedText(entry.name, '메뉴 이름'),
      ...(entry.target.kind === 'destinations' && !entry.target.destinationIds.length ? ['연결할 목적지'] : []),
    ]} />}
    <label>메뉴 ID<input name="id" required maxLength={64} readOnly={Boolean(entry)} defaultValue={entry?.id} /></label>
    <label>카테고리<select name="category" required defaultValue={entry?.categoryId ?? categoryId ?? ''}><option value="">카테고리 선택</option>
      {data.categories.filter(c => entry || !categoryId || c.id === categoryId).map(c => <option key={c.id} value={c.id}>{c.name.ko || c.id} · {c.id}</option>)}
    </select></label>
    <BilingualFields name="name" label="메뉴 이름" {...(entry ? { value: entry.name } : {})} />
    <fieldset><legend>연결할 목적지</legend>
      {data.destinations.length === 0 && <p>등록된 목적지가 없습니다.</p>}
      {data.destinations.map(d => <label className="check" key={d.id}>
        <input type="checkbox" name="destination" value={d.id} defaultChecked={previouslyLinked.includes(d.id)} />
        {d.name.ko || d.id} · {d.id}
      </label>)}
    </fieldset>
    <label>기존 모바일 연결 ID (해당 시)<input name="legacy" maxLength={64} defaultValue={entry?.legacyMobileDestinationId ?? ''} /></label>
  </RecordForm>;
}

const recordSections = [
  ['live-destinations', '목적지'], ['live-categories', '카테고리'], ['live-menus', '모바일 메뉴'],
] as const;

export function LiveQrRecords(props: RecordProps) {
  return <div className="live-records-panel">
    <div className="live-records live-controls">
      <section aria-label="QR 목록">
        <h2>QR 목록 ({props.ws.draft.data.qrLocations.length})</h2>
        <p>길안내에서 지점에 QR 역할을 지정한 뒤 여기서 실제 QR ID를 등록하세요. 한 지점에 여러 QR ID를 연결할 수 있습니다.</p>
        <QrForm {...props} />
        {props.ws.draft.data.qrLocations.map(qr => <QrForm key={qr.id} qr={qr} {...props} />)}
      </section>
    </div>
  </div>;
}

export function LiveLinkedRecords({ ws, apply, menuId, scope }: RecordProps & {
  menuId?: string | null;
  scope?: { categoryId: string; entries: readonly NavigationEntry[]; hint: string };
}) {
  const data = ws.draft.data;
  const props = { ws, apply };
  const panel = useRef<HTMLDivElement>(null);
  const [recent, setRecent] = useState<readonly string[]>([]);
  function keepAvailable(ids: readonly string[]) {
    if (ids.length) setRecent(current => [...new Set([...current, ...ids])]);
  }
  const entries = scope?.entries ?? data.navigationEntries;
  const connected = new Set(entries.flatMap(entry => entry.target.kind === 'destinations' ? entry.target.destinationIds : []));
  const destinations = scope ? data.destinations.filter(d => connected.has(d.id) || recent.includes(d.id)) : data.destinations;
  const categories = scope ? data.categories.filter(category => category.id === scope.categoryId) : data.categories;

  return <div className="live-records-panel">
    <nav className="live-record-links" aria-label="기록 섹션">
      {recordSections.map(([id, label]) => <Button key={id} size="s" variant="secondary" onClick={() => {
        const section = panel.current?.querySelector<HTMLElement>(`#${id}`);
        section?.focus({ preventScroll: true });
        section?.scrollIntoView({ block: 'start' });
      }}>{label}</Button>)}
    </nav>
    <div className="live-records live-controls" ref={panel}>
      <section id="live-destinations" aria-label="목적지 관리" tabIndex={-1}>
        <h2>목적지</h2>
        {scope && <p>이 화면의 메뉴에 연결된 목적지를 편집합니다. 연결되지 않은 목적지는 백업·클라우드의 전체 목록에서 확인할 수 있습니다.</p>}
        <DestinationForm {...props} {...(scope ? { menus: entries, onCreate: (id: string) => keepAvailable([id]) } : {})} />
        {destinations.map(destination => <DestinationForm key={destination.id} destination={destination} {...props} />)}
      </section>
      <section id="live-categories" aria-label="카테고리 관리" tabIndex={-1}>
        <h2>카테고리</h2>
        {(!scope || categories.length === 0) && <CategoryForm {...props} {...(scope ? { categoryId: scope.categoryId } : {})} />}
        {categories.map(category => <CategoryForm key={category.id} category={category} {...props} />)}
      </section>
      <section id="live-menus" aria-label="메뉴 관리" tabIndex={-1}>
        <h2>모바일 메뉴</h2>
        {scope && <p>{scope.hint}</p>}
        {!scope && <p>연결되지 않았거나 분류가 일치하지 않는 항목도 이 목록에서 확인할 수 있습니다.</p>}
        {scope && categories.length === 0 ? <p>카테고리를 먼저 등록하세요.</p> :
          <MenuForm {...props} {...(scope ? { categoryId: scope.categoryId } : {})} />}
        {entries.map(entry => <MenuForm key={entry.id} entry={entry} highlighted={entry.id === menuId} {...props}
          {...(scope ? { categoryId: scope.categoryId, onUnlink: keepAvailable } : {})} />)}
      </section>
    </div>
  </div>;
}
