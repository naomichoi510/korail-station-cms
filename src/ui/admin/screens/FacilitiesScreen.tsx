import { useMemo, useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { Checkbox, FilterChip, SearchField, StatusBadge, Toggle } from '../components/Controls';
import { DayDropdown, formatDays, NodeDropdown, SimpleDropdown, type DropdownOption } from '../components/Dropdown';
import { PageTitle } from '../components/Navigation';
import { PhotoChip, PhotoUploadModal, Scrim } from '../components/Photo';
import { Pagination, TableCell, TableCellField, TableEmpty, TableRow, TableToolbar } from '../components/Table';
import { FACILITY_STATUS_LABEL, type FacilityRow, type FacilityStatus } from '../data/facilityView';
import { IconStar } from '../icons';

const PAGE_SIZE = 10;
/** Figma 558:7003 칸 폭 (값 칸 기준. 헤더도 같은 폭으로 맞춰 글자 시작점을 칸과 일치시킵니다) */
const W = { name: 174, arrival: 163, floor: 54, hours: 124, closed: 150, status: 102, photo: 184 } as const;

type Field = 'name' | 'arrival' | 'hours' | 'closed' | 'status' | 'photo' | 'visible';
type Filter = 'all' | 'visible' | 'hidden';
const STATUS_OPTIONS: DropdownOption[] = (Object.keys(FACILITY_STATUS_LABEL) as FacilityStatus[]).map((k) => ({ id: k, title: FACILITY_STATUS_LABEL[k] }));

export interface FacilitiesScreenProps {
  categoryId: string;
  categoryName: string;
  rows: FacilityRow[];
  onRowsChange: (rows: FacilityRow[]) => void;
  /** 저장 전 변경 칸 (`${rowId}:${field}`) */
  changed: ReadonlySet<string>;
  onChangedChange: (next: Set<string>) => void;
  nodeOptions: DropdownOption[];
  floorOf: (nodeId: string | null) => string;
  highlightRowId?: string | null;
}

let newRowSeq = 0;

/** 편의시설 (Figma 558:7003) — 한 분류의 시설을 표로 보고 칸을 클릭해 바로 고칩니다. */
export function FacilitiesScreen({ categoryId, categoryName, rows, onRowsChange, changed, onChangedChange, nodeOptions, floorOf, highlightRowId = null }: FacilitiesScreenProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ rowId: string; field: Field } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [photoRowId, setPhotoRowId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nodeTitle = useMemo(() => new Map(nodeOptions.map((o) => [o.id, o.title])), [nodeOptions]);
  const counts = { all: rows.length, visible: rows.filter((r) => r.visible).length, hidden: rows.filter((r) => !r.visible).length };
  const filtered = rows.filter((r) => {
    if (filter === 'visible' && !r.visible) return false;
    if (filter === 'hidden' && r.visible) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || (r.arrivalNodeId ? (nodeTitle.get(r.arrivalNodeId) ?? r.arrivalNodeId).toLowerCase().includes(q) : false);
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const pageAllChecked = pageRows.length > 0 && pageRows.every((r) => checked.has(r.id));
  const pageSomeChecked = pageRows.some((r) => checked.has(r.id));

  const update = (rowId: string, field: Field, patch: Partial<FacilityRow>) => {
    const before = rows.find((r) => r.id === rowId);
    if (!before) return;
    const after = { ...before, ...patch };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    onRowsChange(rows.map((r) => (r.id === rowId ? after : r)));
    onChangedChange(new Set(changed).add(`${rowId}:${field}`));
  };
  const isEditing = (rowId: string, field: Field) => editing?.rowId === rowId && editing.field === field;
  const startEdit = (rowId: string, field: Field) => () => setEditing({ rowId, field });
  const stopEdit = () => setEditing(null);

  const addRow = () => {
    // TODO(contract): 새 시설 ID 규칙이 v1.1에 없어 화면용 임시 ID를 씁니다.
    const id = `${categoryId}-new-${++newRowSeq}`;
    onRowsChange([{ id, name: '', arrivalNodeId: null, hours: '', closedDays: [], status: null, photo: null, visible: true }, ...rows]);
    onChangedChange(new Set(changed).add(`${id}:name`));
    setFilter('all');
    setQuery('');
    setPage(1);
    setEditing({ rowId: id, field: 'name' });
  };
  const deleteChecked = () => {
    onRowsChange(rows.filter((r) => !checked.has(r.id)));
    setChecked(new Set());
    setConfirmDelete(false);
  };

  const photoRow = rows.find((r) => r.id === photoRowId) ?? null;

  return (
    <>
      <div className="adm-main-head">
        <PageTitle title={categoryName} count={rows.length} code={categoryId} />
      </div>
      <section className="content-panel" aria-label={`${categoryName} 시설 표`}>
        <TableToolbar
          left={
            <>
              <SearchField placeholder="시설명 · 도착 지점 검색" aria-label="시설명 · 도착 지점 검색" value={query} onChange={(e) => (setQuery(e.target.value), setPage(1))} />
              <FilterChip label="전체" count={counts.all} selected={filter === 'all'} onClick={() => (setFilter('all'), setPage(1))} />
              <FilterChip label="노출" count={counts.visible} selected={filter === 'visible'} onClick={() => (setFilter('visible'), setPage(1))} />
              <FilterChip label="미노출" count={counts.hidden} selected={filter === 'hidden'} onClick={() => (setFilter('hidden'), setPage(1))} />
            </>
          }
          actions={
            <>
              <LinkButton onClick={addRow}>+ 시설 추가</LinkButton>
              <LinkButton tone="danger" disabled={checked.size === 0} onClick={() => setConfirmDelete(true)}>
                – 시설 삭제
              </LinkButton>
            </>
          }
        />
        <div role="table" aria-label={categoryName} className="content-panel__rows">
          <TableRow header>
            <TableCell kind="checkbox" header>
              <Checkbox
                label="현재 페이지 전체 선택"
                checked={pageAllChecked}
                indeterminate={pageSomeChecked}
                onChange={(v) => {
                  const next = new Set(checked);
                  for (const r of pageRows) {
                    if (v) next.add(r.id);
                    else next.delete(r.id);
                  }
                  setChecked(next);
                }}
              />
            </TableCell>
            <TableCell width={W.name} header>시설</TableCell>
            <TableCell width={W.arrival} header>길안내 도착 지점</TableCell>
            <TableCell width={W.floor} header>층</TableCell>
            <TableCell width={W.hours} header>운영 시간</TableCell>
            <TableCell width={W.closed} header>휴무</TableCell>
            <TableCell width={W.status} header>상태</TableCell>
            <TableCell width={W.photo} header>사진</TableCell>
            <TableCell kind="fill" header>웹 노출</TableCell>
          </TableRow>
          {pageRows.length === 0 && (
            <TableEmpty
              icon={<IconStar size={22} />}
              title={rows.length === 0 ? '아직 등록된 시설이 없어요' : '찾는 시설이 없어요'}
              description={rows.length === 0 ? '오른쪽 위 + 시설 추가로 첫 번째 시설을 넣어보세요' : '검색어나 필터를 바꿔 보세요'}
            />
          )}
          {pageRows.map((r) => (
            <TableRow key={r.id} label={r.name || '새 시설'} highlight={r.id === highlightRowId}>
              <TableCell kind="checkbox">
                <Checkbox
                  label={`${r.name || '새 시설'} 선택`}
                  checked={checked.has(r.id)}
                  onChange={(v) => {
                    const next = new Set(checked);
                    if (v) next.add(r.id);
                    else next.delete(r.id);
                    setChecked(next);
                  }}
                />
              </TableCell>
              <TableCell width={W.name}>
                <TableCellField label="시설" type="text" bold value={r.name} placeholder="시설 이름" editing={isEditing(r.id, 'name')} changed={changed.has(`${r.id}:name`)} onStartEdit={startEdit(r.id, 'name')} onCancel={stopEdit} onCommit={(v) => (update(r.id, 'name', { name: v.trim() }), stopEdit())} />
              </TableCell>
              <TableCell width={W.arrival}>
                <TableCellField
                  label="길안내 도착 지점"
                  type="select"
                  muted
                  value={r.arrivalNodeId ? (nodeTitle.get(r.arrivalNodeId) ?? r.arrivalNodeId) : ''}
                  placeholder="선택"
                  editing={isEditing(r.id, 'arrival')}
                  changed={changed.has(`${r.id}:arrival`)}
                  onStartEdit={startEdit(r.id, 'arrival')}
                  onCancel={stopEdit}
                  dropdown={<NodeDropdown options={nodeOptions} selectedId={r.arrivalNodeId} placeholder="노드 이름 · 번호 검색" onSelect={(id) => (update(r.id, 'arrival', { arrivalNodeId: id }), stopEdit())} />}
                />
              </TableCell>
              <TableCell width={W.floor}>
                <TableCellField label="층" type="readonly" value={floorOf(r.arrivalNodeId)} editing={false} />
              </TableCell>
              <TableCell width={W.hours}>
                <TableCellField label="운영 시간" type="text" value={r.hours} placeholder="—" editing={isEditing(r.id, 'hours')} changed={changed.has(`${r.id}:hours`)} onStartEdit={startEdit(r.id, 'hours')} onCancel={stopEdit} onCommit={(v) => (update(r.id, 'hours', { hours: v.trim() }), stopEdit())} />
              </TableCell>
              <TableCell width={W.closed}>
                <TableCellField
                  label="휴무"
                  type="select"
                  muted
                  value={formatDays(r.closedDays)}
                  placeholder="—"
                  editing={isEditing(r.id, 'closed')}
                  changed={changed.has(`${r.id}:closed`)}
                  onStartEdit={startEdit(r.id, 'closed')}
                  onCancel={stopEdit}
                  dropdown={<DayDropdown value={r.closedDays} onChange={(v) => update(r.id, 'closed', { closedDays: v })} />}
                />
              </TableCell>
              <TableCell width={W.status}>
                {isEditing(r.id, 'status') || !r.status ? (
                  <TableCellField
                    label="상태"
                    type="select"
                    value={r.status ? FACILITY_STATUS_LABEL[r.status] : ''}
                    placeholder="—"
                    editing={isEditing(r.id, 'status')}
                    onStartEdit={startEdit(r.id, 'status')}
                    onCancel={stopEdit}
                    dropdown={<SimpleDropdown options={STATUS_OPTIONS} selectedId={r.status} onSelect={(id) => (update(r.id, 'status', { status: id as FacilityStatus }), stopEdit())} />}
                  />
                ) : (
                  <button type="button" aria-label={`상태: ${FACILITY_STATUS_LABEL[r.status]}`} onClick={startEdit(r.id, 'status')}>
                    <StatusBadge status={r.status === 'open' ? 'active' : 'inactive'} label={FACILITY_STATUS_LABEL[r.status]} />
                  </button>
                )}
              </TableCell>
              <TableCell width={W.photo}>
                <PhotoChip label={r.name} fileName={r.photo?.name ?? null} previewUrl={r.photo?.url ?? null} onClick={() => setPhotoRowId(r.id)} />
              </TableCell>
              <TableCell kind="fill">
                <Toggle label={`${r.name || '새 시설'} 웹 노출`} on={r.visible} onChange={(v) => update(r.id, 'visible', { visible: v })} />
              </TableCell>
            </TableRow>
          ))}
        </div>
        <Pagination page={curPage} pageCount={pageCount} onChange={setPage} />
      </section>

      {photoRow && (
        <PhotoUploadModal
          subtitle={`${photoRow.name || '새 시설'} · ${photoRow.id}`}
          onCancel={() => setPhotoRowId(null)}
          onApply={(file) => {
            // TODO(contract): 시설 사진은 v1.1 자산에 연결할 자리가 없어 화면에서만 보여줍니다(저장 안 됨).
            update(photoRow.id, 'photo', { photo: { name: file.name, url: URL.createObjectURL(file) } });
            setPhotoRowId(null);
          }}
        />
      )}
      {confirmDelete && (
        <Scrim onClose={() => setConfirmDelete(false)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title" style={{ width: 400 }}>
            {/* TODO(spec): 일괄 삭제 확인 문구 미정 */}
            <h2 id="del-title" className="modal__title t-title-16-bold">시설 {checked.size}개를 삭제할까요?</h2>
            <div className="modal__footer" style={{ justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                취소
              </Button>
              <Button variant="danger" onClick={deleteChecked}>
                삭제
              </Button>
            </div>
          </div>
        </Scrim>
      )}
    </>
  );
}
