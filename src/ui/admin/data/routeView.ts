import type { DirectedEdge, NodeRole, StationNode } from '../../../contract';

/**
 * 명세(길안내 편집)의 지점 유형 4종 ↔ 계약 v1.1 역할(roles) 대응.
 * 사용자 결정: 화면은 명세 4종, 데이터는 기존 roles 그대로.
 * - 경유점 = junction · 이동수단 = connector · 목적지 = destination · QR = qr
 * - landmark는 4종에 없어서 화면에서 바꾸지 않고 그대로 둠 (TODO(spec))
 */
export type NodeType = 'waypoint' | 'transfer' | 'destination' | 'qr';

export const NODE_TYPES: { type: NodeType; role: NodeRole; title: string; description: string }[] = [
  { type: 'waypoint', role: 'junction', title: '경유점', description: '구간을 잇는 점' },
  { type: 'transfer', role: 'connector', title: '이동수단', description: '엘리베이터, 에스컬레이터, 계단' },
  { type: 'destination', role: 'destination', title: '목적지', description: '출구, 편의시설, 매장' },
  { type: 'qr', role: 'qr', title: 'QR', description: 'QR 안내판 위치' },
];

const TYPED_ROLES: readonly NodeRole[] = NODE_TYPES.map((t) => t.role);

/** 화면에 보일 유형. 여러 역할이 있으면 QR > 이동수단 > 목적지 > 경유점 순으로 하나만 보여 줌 */
export function nodeType(node: Pick<StationNode, 'roles'>): NodeType {
  if (node.roles.includes('qr')) return 'qr';
  if (node.roles.includes('connector')) return 'transfer';
  if (node.roles.includes('destination')) return 'destination';
  return 'waypoint';
}

export function nodeTypeTitle(node: Pick<StationNode, 'roles'>): string {
  return NODE_TYPES.find((t) => t.type === nodeType(node))!.title;
}

/** 유형을 바꿀 때 넘길 roles: 4종 역할은 하나로 바꾸고 나머지(landmark)는 그대로 둠 */
export function rolesForType(current: readonly NodeRole[], type: NodeType): NodeRole[] {
  const role = NODE_TYPES.find((t) => t.type === type)!.role;
  return [role, ...current.filter((r) => !TYPED_ROLES.includes(r))];
}

/** 지점이 '완료'인지: 한국어 이름 + 나가는 구간마다 사진. TODO(spec): 정확한 기준은 미정 사항 */
export function nodePhotoCount(node: StationNode, edges: readonly DirectedEdge[]): { withPhoto: number; total: number } {
  const out = edges.filter((e) => e.fromNodeId === node.id);
  return { withPhoto: out.filter((e) => e.guide.photo !== null).length, total: out.length };
}
export function nodeDone(node: StationNode, edges: readonly DirectedEdge[]): boolean {
  const c = nodePhotoCount(node, edges);
  return node.name.ko.trim() !== '' && c.total > 0 && c.withPhoto === c.total;
}

/** 구간이 '완료'인지: 안내 사진 + 안내 문구(한·영). TODO(spec): 기존 guideMissing은 제목·촬영 요구까지 보므로 더 엄격함 */
export function edgeDone(edge: DirectedEdge): boolean {
  const g = edge.guide;
  return g.photo !== null && g.instruction.ko.trim() !== '' && g.instruction.en.trim() !== '';
}

export function formatMeters(edge: DirectedEdge): string {
  return edge.distanceMeters ? `${edge.distanceMeters.value.toFixed(1)}m` : '';
}
