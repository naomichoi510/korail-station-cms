import type { FindRoute, RoutePath } from '../contract/v1.1/routing.types.ts'
import { freezeGraph } from './internal/freezeGraph.ts'
import { fail, issue, prepareSnapshot } from './routing/prepare.ts'
import { authorizeQuery, prepareQuery } from './routing/request.ts'
import { search } from './routing/dijkstra.ts'
import { toDistanceUnits } from './numbers.ts'

export const findRoute: FindRoute = (dataset, query, context) => {
  const prepared = prepareSnapshot(dataset)
  if (!prepared.ok) return prepared
  const { graph } = prepared.value
  const parsed = prepareQuery(dataset, graph, query, context)
  if (!parsed.ok) return parsed
  const { execution, qr, node, destination, profile } = parsed.value
  const access = authorizeQuery(dataset, graph, parsed.value)
  if (!access.ok) return access
  const result = search(graph, node.id, destination.nodeId, profile, access.value)
  if (result.kind === 'no-route') return fail('no-route', [issue('route.no-route', '/destinationId', destination.id)])
  if (result.kind === 'missing-cost') return fail('missing-cost', result.edges.map(row => issue('route.missing-cost', `/data/edges/${row.index}/distanceMeters`, row.edge.id)))
  if (result.kind === 'overflow' || result.kind === 'invalid-cost') return fail('invalid-schema', [issue(result.kind === 'overflow' ? 'value.range' : 'value.precision', `/data/edges/${result.edge.index}/distanceMeters/value`, result.edge.edge.id)])
  const metres = result.units / 1000
  if (toDistanceUnits(metres) !== result.units) return fail('invalid-schema', [issue('value.precision', '/data/edges')])
  const value: RoutePath = {
    stationId: dataset.data.station.id, engineVersion: execution.engineVersion,
    originQrId: qr?.id ?? null, originNodeId: node.id, destinationId: destination.id, profile,
    nodeIds: [node.id, ...result.edges.map(row => row.edge.toNodeId)], edgeIds: result.edges.map(row => row.edge.id),
    cost: { value: metres, unit: 'm' },
    ...(dataset.kind === 'draft' ? { publicationVersion: null, draftRevision: dataset.revision } : { publicationVersion: dataset.publicationVersion, draftRevision: null }),
  }
  freezeGraph(value)
  return { ok: true, value }
}
