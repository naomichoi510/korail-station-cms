/**
 * 편의시설 화면용 보기 모델. 데이터 규격 v1.1(계약 원본)은 바꾸지 않고, 있는 값만 읽어 화면 행으로 옮깁니다.
 *
 * v1.1에 없는 필드(운영 시간·휴무·상태·사진·웹 노출·분류 구분)는 화면에서만 다루며 저장되지 않습니다.
 * TODO(contract): 행의 hours·closedDays·status·photo·visible 값은 규격에 없어 저장·백업에 들어가지 않습니다.
 *                 개발자 보고서(규격 v1.1에 없는 필드) 참고.
 */
import type { StationDatasetContent } from '../../../contract';
import { asciiCompare } from '../../../lib/ascii';
import type { DropdownOption } from '../components/Dropdown';

import type { ItemRow } from './itemRow';

export interface FacilityCategoryView {
  id: string;
  name: string;
  rows: ItemRow[];
}

/** 정류장 드롭다운: 출구(목적지) 지점만. TODO(contract): v1.1에는 "출구" 구분이 없어 역할 destination인 노드를 씀 */
export function exitNodeOptions(data: StationDatasetContent): DropdownOption[] {
  const exits = new Set(data.nodes.filter((n) => n.roles.includes('destination')).map((n) => n.id));
  return nodeOptions(data).filter((o) => exits.has(o.id));
}

const shortId = (id: string) => id.slice(id.lastIndexOf('-') + 1);

/** 길안내 도착 지점 드롭다운 항목: "이름 N006" + 오른쪽에 층 */
export function nodeOptions(data: StationDatasetContent): DropdownOption[] {
  const floorName = new Map(data.floors.map((f) => [f.id, f.name.ko || f.id]));
  return [...data.nodes]
    .sort((a, b) => asciiCompare(a.id, b.id))
    .map((n) => {
      const meta = floorName.get(n.floorId);
      return { id: n.id, title: `${n.name.ko || '이름 없음'} ${shortId(n.id)}`, ...(meta ? { meta } : {}) };
    });
}

export function floorOfNode(data: StationDatasetContent, nodeId: string | null): string {
  if (!nodeId) return '';
  const node = data.nodes.find((n) => n.id === nodeId);
  const floor = node ? data.floors.find((f) => f.id === node.floorId) : null;
  return floor ? floor.name.ko || floor.id : '';
}

/**
 * v1.1 Category + NavigationEntry → 편의시설 분류·행.
 * TODO(contract): v1.1 Category에는 편의시설/교통수단 구분이 없어 모든 분류를 편의시설 분류로 보여줍니다.
 */
export function facilityCategories(data: StationDatasetContent): FacilityCategoryView[] {
  const destNode = new Map(data.destinations.map((d) => [d.id, d.nodeId]));
  return [...data.categories]
    .sort((a, b) => a.order - b.order || asciiCompare(a.id, b.id))
    .map((c) => ({
      id: c.id,
      name: c.name.ko || c.id,
      rows: data.navigationEntries
        .filter((e) => e.categoryId === c.id)
        .sort((a, b) => a.order - b.order || asciiCompare(a.id, b.id))
        .map((e) => ({
          id: e.id,
          fields: {
            name: e.name.ko,
            arrivalNodeId: e.target.kind === 'destinations' ? (destNode.get(e.target.destinationIds[0] ?? '') ?? null) : null,
          },
          photo: null,
          visible: true,
        })),
    }));
}
