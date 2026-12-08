import { useMemo, useState, type ReactNode } from 'react';
import { Button, LinkButton } from '../components/Button';
import { Checkbox, FilterChip, SearchField, StatusBadge, Toggle } from '../components/Controls';
import { DayDropdown, formatDays, NodeDropdown, SimpleDropdown, type DropdownOption } from '../components/Dropdown';
import { PageTitle } from '../components/Navigation';
import { PhotoChip, PhotoUploadModal, Scrim } from '../components/Photo';
import { Pagination, TableCell, TableCellField, TableEmpty, TableRow, TableToolbar } from '../components/Table';
import { ITEM_STATUS_LABEL, type ItemRow, type ItemStatus, type ItemValue } from '../data/itemRow';

const PAGE_SIZE = 10;
const STATUS_OPTIONS: DropdownOption[] = (Object.keys(ITEM_STATUS_LABEL) as ItemStatus[]).map((k) => ({ id: k, title: ITEM_STATUS_LABEL[k] }));

/** 표 칸 정의. 모든 값 칸은 Figma `Table Cell Field`로 그립니다. */
export type ColumnDef =
  | { key: string; header: string; width: number; kind: 'text'; bold?: boolean; placeholder?: string }
  | { key: string; header: string; width: number; kind: 'node'; options: DropdownOption[]; searchPlaceholder: string }
  | { key: string; header: string; width: number; kind: 'readonly'; compute: (r: ItemRow) => string }
  | { key: string; header: string; width: number; kind: 'days' }
  | { key: string; header: string; width: number; kind: 'status' };

export interface CategoryTableProps {
  title: string;
  code?: string;
  /** 단위 이름 (예: 시설, 버스) — 빈 상태·삭제 문구에 씀 */
  unit: string;
  /** 툴바 버튼 문구 (Figma: 편의시설 "+ 시설 추가", 교통수단 "+ 추가") */
  addLabel: string;
  deleteLabel: string;
  searchPlaceholder: string;
  /** 검색 대상 칸 key */
  searchKeys: string[];
  columns: ColumnDef[];
  photoWidth: number;
  rows: ItemRow[];
  onRowsChange: (rows: ItemRow[]) => void;
  changed: ReadonlySet<string>;
  onChangedChange: (next: Set<string>) => void;
  emptyIcon: ReactNode;
  highlightRowId?: string | null;
}

let newRowSeq = 0;

/** 편의시설·교통수단 공통 표 화면 — 칸 구성만 다르고 동작(클릭 수정·사진·토글·검색·필터·페이지)은 같습니다. */
export function CategoryTable(p: CategoryTableProps) {
  const { rows, columns, changed } = p;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ rowId: string; key: string } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [photoRowId, setPhotoRowId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const optionTitle = useMemo(() => {
    const m = new Map<string, Map<string, string>>();
    for (const c of columns) if (c.kind === 'node') m.set(c.key, new Map(c.options.map((o) => [o.id, o.title])));
    return m;
  }, [columns]);
  const display = (r: ItemRow, c: ColumnDef): string => {
    const v = r.fields[c.key] ?? null;
    if (c.kind === 'readonly') return c.compute(r);
    if (c.kind === 'node') return typeof v === 'string' ? (optionTitle.get(c.key)?.get(v) ?? v) : '';
    if (c.kind === 'days') return Array.isArray(v) ? formatDays(v) : '';
    if (c.kind === 'status') return typeof v === 'string' ? ITEM_STATUS_LABEL[v as ItemStatus] : '';
    return typeof v === 'string' ? v : '';
  };

  const counts = { all: rows.length, visible: rows.filter((r) => r.visible).length, hidden: rows.filter((r) => !r.visible).length };
  const q = query.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (filter === 'visible' && !r.visible) return false;
    if (filter === 'hidden' && r.visible) return false;
    if (!q) return true;
    return p.searchKeys.some((k) => {
      const c = columns.find((x) => x.key === k);
      return c ? display(r, c).toLowerCase().includes(q) : false;
    });
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const pageAllChecked = pageRows.length > 0 && pageRows.every((r) => checked.has(r.id));

  const update = (rowId: string, key: string, patch: Partial<Pick<ItemRow, 'photo' | 'visible'>> & { value?: ItemValue }) => {
    const before = rows.find((r) => r.id === rowId);
    if (!before) return;
    const { value, ...rest } = patch;
    const after: ItemRow = { ...before, ...rest, fields: 'value' in patch ? { ...before.fields, [key]: value ?? null } : before.fields };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    p.onRowsChange(rows.map((r) => (r.id === rowId ? after : r)));
    p.onChangedChange(new Set(changed).add(`${rowId}:${key}`));
  };
  const isEditing = (rowId: string, key: string) => editing?.rowId === rowId && editing.key === key;
  const stopEdit = () => setEditing(null);
  const setCheck = (ids: string[], v: boolean) => {
    const next = new Set(checked);
    for (const id of ids) {
      if (v) next.add(id);
      else next.delete(id);
    }
    setChecked(next);
  };
  const firstText = columns.find((c) => c.kind === 'text');

  const addRow = () => {
    // TODO(contract): 새 항목 ID 규칙이 v1.1에 없어 화면용 임시 ID를 씁니다.
    const id = `new-${++newRowSeq}`;
    p.onRowsChange([{ id, fields: {}, photo: null, visible: true }, ...rows]);
    if (firstText) p.onChangedChange(new Set(changed).add(`${id}:${firstText.key}`));
    setFilter('all');
    setQuery('');
    setPage(1);
    if (firstText) setEditing({ rowId: id, key: firstText.key });
  };
  const rowName = (r: ItemRow) => (firstText ? display(r, firstText) : '') || `새 ${p.unit}`;

  const cellFor = (r: ItemRow, c: ColumnDef) => {
    const common = { label: c.header, value: display(r, c), editing: isEditing(r.id, c.key), changed: changed.has(`${r.id}:${c.key}`), onStartEdit: () => setEditing({ rowId: r.id, key: c.key }), onCancel: stopEdit };
    switch (c.kind) {
      case 'text':
        return <TableCellField {...common} type="text" bold={c.bold ?? false} placeholder={c.placeholder ?? '—'} onCommit={(v) => (update(r.id, c.key, { value: v.trim() }), stopEdit())} />;
      case 'readonly':
        return <TableCellField label={c.header} value={display(r, c)} type="readonly" editing={false} />;
      case 'node':
        return (
          <TableCellField
            {...common}
            type="select"
            muted
            placeholder="선택"
            dropdown={<NodeDropdown options={c.options} selectedId={(r.fields[c.key] as string | null) ?? null} placeholder={c.searchPlaceholder} onSelect={(id) => (update(r.id, c.key, { value: id }), stopEdit())} />}
          />
        );
      case 'days':
        return <TableCellField {...common} type="select" muted placeholder="—" dropdown={<DayDropdown value={(r.fields[c.key] as string[] | null) ?? []} onChange={(v) => update(r.id, c.key, { value: v })} />} />;
      case 'status': {
        const s = (r.fields[c.key] as ItemStatus | null) ?? null;
        if (s && !isEditing(r.id, c.key))
          return (
            <button type="button" aria-label={`${c.header}: ${ITEM_STATUS_LABEL[s]}`} onClick={common.onStartEdit}>
              <StatusBadge status={s === 'open' ? 'active' : 'inactive'} label={ITEM_STATUS_LABEL[s]} />
            </button>
          );
        return <TableCellField {...common} type="select" placeholder="—" dropdown={<SimpleDropdown options={STATUS_OPTIONS} selectedId={s} onSelect={(id) => (update(r.id, c.key, { value: id }), stopEdit())} />} />;
      }
    }
  };

  const photoRow = rows.find((r) => r.id === photoRowId) ?? null;

  return (
    <>
      <div className="adm-main-head">
        <PageTitle title={p.title} count={rows.length} {...(p.code ? { code: p.code } : {})} />
      </div>
      <section className="content-panel" aria-label={`${p.title} 표`}>
        <TableToolbar
          left={
            <>
              <SearchField placeholder={p.searchPlaceholder} aria-label={p.searchPlaceholder} value={query} onChange={(e) => (setQuery(e.target.value), setPage(1))} />
              <FilterChip label="전체" count={counts.all} selected={filter === 'all'} onClick={() => (setFilter('all'), setPage(1))} />
              <FilterChip label="노출" count={counts.visible} selected={filter === 'visible'} onClick={() => (setFilter('visible'), setPage(1))} />
              <FilterChip label="미노출" count={counts.hidden} selected={filter === 'hidden'} onClick={() => (setFilter('hidden'), setPage(1))} />
            </>
          }
          actions={
            <>
              <LinkButton onClick={addRow}>{p.addLabel}</LinkButton>
              <LinkButton tone="danger" disabled={checked.size === 0} onClick={() => setConfirmDelete(true)}>
                {p.deleteLabel}
              </LinkButton>
            </>
          }
        />
        <div role="table" aria-label={p.title} className="content-panel__rows">
          <TableRow header>
            <TableCell kind="checkbox" header>
              <Checkbox label="현재 페이지 전체 선택" checked={pageAllChecked} indeterminate={pageRows.some((r) => checked.has(r.id))} onChange={(v) => setCheck(pageRows.map((r) => r.id), v)} />
            </TableCell>
            {columns.map((c) => (
              <TableCell key={c.key} width={c.width} header>
                {c.header}
              </TableCell>
            ))}
            <TableCell width={p.photoWidth} header>
              사진
            </TableCell>
            <TableCell kind="fill" header>
              웹 노출
            </TableCell>
          </TableRow>
          {pageRows.length === 0 && (
            <TableEmpty
              icon={p.emptyIcon}
              title={rows.length === 0 ? `아직 등록된 ${p.unit}가 없어요` : `찾는 ${p.unit}가 없어요`}
              description={rows.length === 0 ? `오른쪽 위 + 추가로 첫 번째 ${p.unit}를 넣어보세요` : '검색어나 필터를 바꿔 보세요'}
            />
          )}
          {pageRows.map((r) => (
            <TableRow key={r.id} label={rowName(r)} highlight={r.id === p.highlightRowId}>
              <TableCell kind="checkbox">
                <Checkbox label={`${rowName(r)} 선택`} checked={checked.has(r.id)} onChange={(v) => setCheck([r.id], v)} />
              </TableCell>
              {columns.map((c) => (
                <TableCell key={c.key} width={c.width}>
                  {cellFor(r, c)}
                </TableCell>
              ))}
              <TableCell width={p.photoWidth}>
                <PhotoChip label={rowName(r)} fileName={r.photo?.name ?? null} previewUrl={r.photo?.url ?? null} onClick={() => setPhotoRowId(r.id)} />
              </TableCell>
              <TableCell kind="fill">
                <Toggle label={`${rowName(r)} 웹 노출`} on={r.visible} onChange={(v) => update(r.id, 'visible', { visible: v })} />
              </TableCell>
            </TableRow>
          ))}
        </div>
        <Pagination page={curPage} pageCount={pageCount} onChange={setPage} />
      </section>

      {photoRow && (
        <PhotoUploadModal
          subtitle={`${rowName(photoRow)} · ${photoRow.id}`}
          onCancel={() => setPhotoRowId(null)}
          onApply={(file) => {
            // TODO(contract): 이 사진은 v1.1 자산에 연결할 자리가 없어 화면에서만 보여줍니다(저장 안 됨).
            update(photoRow.id, 'photo', { photo: { name: file.name, url: URL.createObjectURL(file) } });
            setPhotoRowId(null);
          }}
        />
      )}
      {confirmDelete && (
        <Scrim onClose={() => setConfirmDelete(false)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title" style={{ width: 400 }}>
            {/* TODO(spec): 일괄 삭제 확인 문구 미정 */}
            <h2 id="del-title" className="modal__title t-title-16-bold">
              {p.unit} {checked.size}개를 삭제할까요?
            </h2>
            <div className="modal__footer" style={{ justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                취소
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  p.onRowsChange(rows.filter((r) => !checked.has(r.id)));
                  setChecked(new Set());
                  setConfirmDelete(false);
                }}
              >
                삭제
              </Button>
            </div>
          </div>
        </Scrim>
      )}
    </>
  );
}
