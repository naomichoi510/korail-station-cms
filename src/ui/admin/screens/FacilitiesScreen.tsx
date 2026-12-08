import type { DropdownOption } from '../components/Dropdown';
import type { ItemRow } from '../data/itemRow';
import { IconStar } from '../icons';
import { CategoryTable, type ColumnDef } from './CategoryTable';

export interface FacilitiesScreenProps {
  categoryId: string;
  categoryName: string;
  rows: ItemRow[];
  onRowsChange: (rows: ItemRow[]) => void;
  changed: ReadonlySet<string>;
  onChangedChange: (next: Set<string>) => void;
  nodeOptions: DropdownOption[];
  floorOf: (nodeId: string | null) => string;
  highlightRowId?: string | null;
}

/** 편의시설 (Figma 558:7003). 칸 폭은 Figma 값 칸 기준. */
export function FacilitiesScreen(p: FacilitiesScreenProps) {
  const columns: ColumnDef[] = [
    { key: 'name', header: '시설', width: 174, kind: 'text', bold: true, placeholder: '시설 이름' },
    { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 163, kind: 'node', options: p.nodeOptions, searchPlaceholder: '노드 이름 · 번호 검색' },
    { key: 'floor', header: '층', width: 54, kind: 'readonly', compute: (r) => p.floorOf((r.fields.arrivalNodeId as string | null) ?? null) },
    { key: 'hours', header: '운영 시간', width: 124, kind: 'text' },
    { key: 'closedDays', header: '휴무', width: 150, kind: 'days' },
    { key: 'status', header: '상태', width: 102, kind: 'status' },
  ];
  return (
    <CategoryTable
      title={p.categoryName}
      code={p.categoryId}
      unit="시설"
      addLabel="+ 시설 추가"
      deleteLabel="– 시설 삭제"
      searchPlaceholder="시설명 · 도착 지점 검색"
      searchKeys={['name', 'arrivalNodeId']}
      columns={columns}
      photoWidth={184}
      rows={p.rows}
      onRowsChange={p.onRowsChange}
      changed={p.changed}
      onChangedChange={p.onChangedChange}
      emptyIcon={<IconStar width={22} height={22} />}
      highlightRowId={p.highlightRowId ?? null}
    />
  );
}
