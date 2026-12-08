import { authorizeQuery, prepareQuery } from './request.ts'
import { checkRouteData, checkRouteTraversal, readRouteInput, routeQuery } from './routeData.ts'

/** context 의존 승인을 유지하며 경로를 재탐색·재정렬·보정하지 않습니다. */
export function consumeRoute(datasetInput: unknown, routeInput: unknown, context: unknown) {
  const prepared = readRouteInput(datasetInput, routeInput)
  if (!prepared.ok) return prepared
  const { dataset, graph, route } = prepared.value
  const parsed = prepareQuery(dataset, graph, routeQuery(route), context)
  if (!parsed.ok) return parsed
  const checked = checkRouteData(dataset, graph, route, parsed.value)
  if (!checked.ok) return checked
  const access = authorizeQuery(dataset, graph, parsed.value, route)
  if (!access.ok) return access
  const { edges, missing } = checked.value
  const traversal = checkRouteTraversal(edges, missing, route.profile, access.value)
  return traversal.ok ? checked : traversal
}
