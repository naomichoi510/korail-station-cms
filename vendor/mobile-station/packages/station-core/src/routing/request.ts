import type { RouteProfile } from '../../contract/v1.1/types.ts'
import type { Validated, RoutePath } from '../../contract/v1.1/routing.types.ts'
import { readFields } from '../fields.ts'
import { isNodeId } from '../ids.ts'
import { checkAccess, fail, issue, lookupQr, parseExecution } from './prepare.ts'
import type { Graph } from './prepare.ts'
import type { Issue } from '../../contract/v1.1/routing.types.ts'

/** FindRoute와 표시 소비자가 같은 query/origin/profile 규칙을 사용합니다. */
export function prepareQueryData(dataset: Validated, graph: Graph, query: unknown, allowDirectNode: boolean) {
  const row = readFields(query, ['stationId', 'publicationVersion', 'origin', 'destinationId', 'profile'])
  const problems: Issue[] = []
  if (!row) return fail('invalid-query', [issue('query.invalid')])
  if (row.stationId !== dataset.data.station.id) problems.push(issue('query.invalid', '/stationId'))
  if (row.publicationVersion !== null && (typeof row.publicationVersion !== 'string' || !row.publicationVersion.trim())) problems.push(issue('query.invalid', '/publicationVersion'))
  const profile = row.profile
  if (profile !== 'shortest' && profile !== 'avoidStairs' && profile !== 'stepFree') problems.push(issue('query.profile', '/profile'))
  const destination = typeof row.destinationId === 'string' ? graph.destinations.get(row.destinationId) : undefined
  if (!destination) problems.push(issue('query.destination-unknown', '/destinationId'))
  const origin = readFields(row.origin, ['kind'], ['qrId', 'nodeId'])
  const qr = origin?.kind === 'qr' && readFields(row.origin, ['kind', 'qrId']) ? lookupQr(graph, origin.qrId) : undefined
  const direct = origin?.kind === 'node' && readFields(row.origin, ['kind', 'nodeId']) && isNodeId(origin.nodeId, dataset.data.station.id) ? graph.nodes.get(origin.nodeId) : undefined
  if (origin?.kind === 'node' && !allowDirectNode) problems.push(issue('query.direct-node', '/origin'))
  if (!qr && !direct) problems.push(issue('query.origin-unknown', '/origin'))
  if (problems.length) return fail('invalid-query', problems)
  if (!destination || (profile !== 'shortest' && profile !== 'avoidStairs' && profile !== 'stepFree')) return fail('invalid-query', [issue('query.invalid')])
  const node = direct ?? (qr && graph.nodes.get(qr.nodeId))
  if (!node) return fail('invalid-reference', [issue('ref.missing')])
  const checkedProfile: RouteProfile = profile
  return { ok: true as const, value: { publicationVersion: row.publicationVersion as string | null, profile: checkedProfile, destination, qr, node } }
}

export type QueryData = Extract<ReturnType<typeof prepareQueryData>, { ok: true }>['value']

/** context 검사를 생략하지 않고 Geometry의 정적 검사와 분리합니다. */
export function prepareQuery(dataset: Validated, graph: Graph, query: unknown, context: unknown) {
  const execution = parseExecution(context)
  if (!execution) return fail('invalid-query', [issue('query.invalid')])
  const result = prepareQueryData(dataset, graph, query, execution.purpose === 'draft-preview')
  if (!result.ok) return result
  return { ok: true as const, value: { ...result.value, execution } }
}
export type PreparedQuery = Extract<ReturnType<typeof prepareQuery>, { ok: true }>['value']
export function checkOrigin(request: QueryData) {
  const { qr, node, destination } = request
  if (qr && qr.status !== 'active') return fail('inactive-origin', [issue('origin.inactive', '/origin/qrId', qr.id)])
  if (node.id === destination.nodeId) return fail('same-node', [issue('route.same-node', '/destinationId', destination.id)])
  return { ok: true as const }
}
export function authorizeQuery(dataset: Validated, graph: Graph, request: PreparedQuery, binding?: Pick<RoutePath, 'engineVersion' | 'draftRevision'>) {
  const { execution, publicationVersion } = request
  const access = checkAccess(dataset, graph, execution, publicationVersion, binding)
  if (!access.ok) return access
  const origin = checkOrigin(request)
  return origin.ok ? access : origin
}
