import type { StationRoutePath } from './pilot.ts'
import type { BuildRouteGeometry, FloorGeometry } from '../contract/v1.1/routing.types.ts'
import { prepareGeometry } from './geometry/prepareGeometry.ts'
import { freezeGraph } from './internal/freezeGraph.ts'
import { checkVersions, fail } from './routing/prepare.ts'
import { checkOrigin, prepareQueryData } from './routing/request.ts'
import { checkRouteData, checkRouteTraversal, readRouteInput, routeQuery } from './routing/routeData.ts'

// 승인 반환 타입에서 내부 조립용 mutable 사본만 유도하며 별도 공개 계약을 만들지 않습니다.
type Mutable<T> = T extends object ? { -readonly [K in keyof T]: Mutable<T[K]> } : T
type FloorVisit = Mutable<FloorGeometry>

/** 순수 지도 데이터 소비입니다. 호출 환경 인증·최신 통제 검증을 대신하지 않습니다. */
export const buildRouteGeometry = (datasetInput: Parameters<BuildRouteGeometry>[0], routeInput: StationRoutePath): ReturnType<BuildRouteGeometry> => {
  const input = readRouteInput(datasetInput, routeInput)
  if (!input.ok) return input
  const { dataset, graph, route } = input.value
  const request = prepareQueryData(dataset, graph, routeQuery(route), dataset.kind === 'draft')
  if (!request.ok) return request
  const checked = checkRouteData(dataset, graph, route, request.value)
  if (!checked.ok) return checked
  const versions = checkVersions(dataset, route.publicationVersion, route)
  if (versions.length) return fail('version-unavailable', versions)
  const origin = checkOrigin(request.value)
  if (!origin.ok) return origin
  const { edges, missing } = checked.value
  // 여기서는 저장된 상태/profile만 검사합니다. 통제 Set이나 가짜 context를 만들지 않습니다.
  const traversal = checkRouteTraversal(edges, missing, route.profile)
  if (!traversal.ok) return traversal
  const nodes = route.nodeIds.map(id => graph.nodes.get(id)!)
  const prepared = prepareGeometry(dataset.data, nodes, edges)
  if (!prepared.ok) return prepared
  const frames = prepared.value
  function visit(floorId: string): FloorVisit {
    return { floorId, viewBox: { ...frames.get(floorId)! }, segments: [], transitions: [] }
  }
  let current = visit(nodes[0]!.floorId)
  const result: FloorVisit[] = [current]
  for (const [i, { edge }] of edges.entries()) {
    const from = nodes[i]!, to = nodes[i + 1]!
    if (from.floorId === to.floorId) {
      current.segments.push({ edgeId: edge.id, points: edge.geometry.map(point => ({ x: point.x, y: point.y })) })
    } else {
      current.transitions.push({ edgeId: edge.id, nodeId: from.id, otherFloorId: to.floorId, kind: edge.kind })
      current = visit(to.floorId)
      current.transitions.push({ edgeId: edge.id, nodeId: to.id, otherFloorId: from.floorId, kind: edge.kind })
      result.push(current)
    }
  }
  freezeGraph(result)
  return { ok: true, value: result }
}
