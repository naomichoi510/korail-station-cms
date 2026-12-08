import type { RouteProfile } from '../../contract/v1.1/types.ts'
import type { IndexedEdge } from './prepare.ts'

/** 탐색과 안내 소비에 동일한 통행 조건을 적용합니다. */
export function storedAllowed(row: IndexedEdge, profile: RouteProfile): boolean {
  const edge = row.edge
  return edge.status === 'open'
    && (profile === 'shortest' || edge.kind !== 'stairs')
    && (profile !== 'stepFree' || (edge.kind !== 'escalator' && edge.stepFree === true))
}

/** 최신 통제는 context를 가진 호출에서만 추가합니다. */
export function allowed(row: IndexedEdge, profile: RouteProfile, closed: ReadonlySet<string>): boolean {
  return storedAllowed(row, profile) && !closed.has(row.edge.id)
}
