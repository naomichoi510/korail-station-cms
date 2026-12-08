import type { DropdownOption } from '../components/Dropdown';
import type { ItemRow } from '../data/itemRow';
import { IconRoute } from '../icons';
import { CategoryTable, type ColumnDef } from './CategoryTable';

/** 교통수단 유형 — 분류를 만들 때 고르고, 만든 뒤에는 바꿀 수 없음 */
export type TransportType = 'bus' | 'subway' | 'taxi' | 'parking' | 'basic';

export const TRANSPORT_TYPES: { type: TransportType; title: string; description: string; unit: string; newName: string }[] = [
  { type: 'bus', title: '버스형', description: '시내, 시외, 공항, 시티투어버스', unit: '버스', newName: '새 버스' },
  { type: 'subway', title: '지하철형', description: '지하철, 도시철도', unit: '지하철', newName: '새 지하철' },
  { type: 'taxi', title: '택시형', description: '택시 승강장', unit: '택시 승강장', newName: '새 택시' },
  { type: 'parking', title: '주차장형', description: '공영, 민영 주차장', unit: '주차장', newName: '새 주차장' },
  { type: 'basic', title: '기본형', description: '그 외 교통수단', unit: '교통수단', newName: '새 교통수단' },
];

interface Layout {
  columns: (nodes: DropdownOption[], exitNodes: DropdownOption[]) => ColumnDef[];
  photoWidth: number;
  search: { placeholder: string; keys: string[] };
}

/** 유형별 칸 (Figma 558:7073 버스, 558:7093 지하철, 558:7134 택시, 558:7586 주차장). 폭은 Figma 칸 위치 기준. */
const LAYOUTS: Record<TransportType, Layout> = {
  bus: {
    columns: (nodes, exits) => [
      { key: 'routeNo', header: '버스 번호', width: 119, kind: 'text', bold: true },
      { key: 'direction', header: '방면', width: 281, kind: 'text' },
      { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 185, kind: 'node', options: nodes, searchPlaceholder: '노드 이름 · 번호 검색' },
      // 정류장 = 출구 지점. 정류장 전용 드롭다운 없이 노드 드롭다운에 출구 노드만 넣음 (명세 결정)
      { key: 'stopNodeId', header: '정류장', width: 205, kind: 'node', options: exits, searchPlaceholder: '정류장 이름 · 번호 검색' },
    ],
    photoWidth: 195,
    search: { placeholder: '버스 번호 · 정류장 검색', keys: ['routeNo', 'stopNodeId'] },
  },
  subway: {
    // TODO(spec): 지하철형 실제 칸(호선 · 방면 · 출구 번호 등) 미확정. 지금은 Figma 화면 그대로 "호선 · 주요 역 · 도착 지점 · 정류장"
    columns: (nodes, exits) => [
      { key: 'line', header: '호선', width: 119, kind: 'text', bold: true },
      { key: 'mainStation', header: '주요 역', width: 281, kind: 'text' },
      { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 185, kind: 'node', options: nodes, searchPlaceholder: '노드 이름 · 번호 검색' },
      { key: 'stopNodeId', header: '정류장', width: 205, kind: 'node', options: exits, searchPlaceholder: '정류장 이름 · 번호 검색' },
    ],
    photoWidth: 195,
    search: { placeholder: '호선 · 주요 역 검색', keys: ['line', 'mainStation'] },
  },
  taxi: {
    columns: (nodes) => [
      { key: 'name', header: '정류장', width: 276, kind: 'text', bold: true },
      { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 197, kind: 'node', options: nodes, searchPlaceholder: '노드 이름 · 번호 검색' },
    ],
    photoWidth: 195,
    search: { placeholder: '정류장 · 도착 지점 검색', keys: ['name', 'arrivalNodeId'] },
  },
  parking: {
    columns: (nodes) => [
      { key: 'name', header: '주차장', width: 267, kind: 'text', bold: true },
      { key: 'hours', header: '운영 시간', width: 167, kind: 'text' },
      { key: 'spaces', header: '주차 면수', width: 128, kind: 'text' },
      { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 198, kind: 'node', options: nodes, searchPlaceholder: '노드 이름 · 번호 검색' },
    ],
    photoWidth: 195,
    search: { placeholder: '주차장 이름 · 도착 지점 검색', keys: ['name', 'arrivalNodeId'] },
  },
  basic: {
    // TODO(spec): 기본형은 Figma 화면·Table Row 변형이 없음. 명세 제안 칸(이름 · 운영 시간 · 설명)으로 둠
    columns: (nodes) => [
      { key: 'name', header: '이름', width: 200, kind: 'text', bold: true },
      { key: 'hours', header: '운영 시간', width: 150, kind: 'text' },
      { key: 'description', header: '설명', width: 260, kind: 'text' },
      { key: 'arrivalNodeId', header: '길안내 도착 지점', width: 185, kind: 'node', options: nodes, searchPlaceholder: '노드 이름 · 번호 검색' },
    ],
    photoWidth: 195,
    search: { placeholder: '이름 · 도착 지점 검색', keys: ['name', 'arrivalNodeId'] },
  },
};

export interface TransportScreenProps {
  type: TransportType;
  categoryName: string;
  rows: ItemRow[];
  onRowsChange: (rows: ItemRow[]) => void;
  changed: ReadonlySet<string>;
  onChangedChange: (next: Set<string>) => void;
  nodeOptions: DropdownOption[];
  exitNodeOptions: DropdownOption[];
  highlightRowId?: string | null;
}

/** 교통수단 — 분류 유형에 따라 칸이 정해짐. 표 동작은 편의시설과 같음 */
export function TransportScreen(p: TransportScreenProps) {
  const layout = LAYOUTS[p.type];
  const meta = TRANSPORT_TYPES.find((t) => t.type === p.type)!;
  return (
    <CategoryTable
      title={p.categoryName}
      unit={meta.unit}
      addLabel="+ 추가"
      deleteLabel="– 삭제"
      searchPlaceholder={layout.search.placeholder}
      searchKeys={layout.search.keys}
      columns={layout.columns(p.nodeOptions, p.exitNodeOptions)}
      photoWidth={layout.photoWidth}
      rows={p.rows}
      onRowsChange={p.onRowsChange}
      changed={p.changed}
      onChangedChange={p.onChangedChange}
      emptyIcon={<IconRoute width={22} height={22} />}
      highlightRowId={p.highlightRowId ?? null}
    />
  );
}
