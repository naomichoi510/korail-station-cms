import { DJN_PILOT_ENGINE, type StationRoutePath } from './pilot.ts'
import type { FindRoute, Result } from '../contract/v1.1/routing.types.ts'
import { freezeGraph } from './internal/freezeGraph.ts'
import { fail, issue, prepareSnapshot } from './routing/prepare.ts'
import { authorizeQuery, prepareQuery } from './routing/request.ts'
import { search } from './routing/dijkstra.ts'
import { toDistanceUnits } from './numbers.ts'

function findStationRoute(dataset: Parameters<FindRoute>[0], query: Parameters<FindRoute>[1],
  context: Parameters<FindRoute>[2], pilot: boolean): Result<StationRoutePath> {
  const prepared = prepareSnapshot(dataset)
  if (!prepared.ok) return prepared
  const { graph } = prepared.value
  const isPilot = dataset.kind === 'published' && dataset.engineVersion === DJN_PILOT_ENGINE
  if (pilot !== isPilot || (pilot && (dataset.data.station.id !== 'DJN' || context?.purpose !== 'operational'))) {
    return fail('not-approved', [issue('approval.trust')])
  }
  const parsed = prepareQuery(dataset, graph, query, context)
  if (!parsed.ok) return parsed
  const { execution, qr, node, destination, profile } = parsed.value
  const access = authorizeQuery(dataset, graph, parsed.value)
  if (!access.ok) return access
  const result = search(graph, node.id, destination.nodeId, profile, access.value, pilot)
  if (result.kind === 'no-route') return fail('no-route', [issue('route.no-route', '/destinationId', destination.id)])
  if (result.kind === 'missing-cost') return fail('missing-cost', result.edges.map(row => issue('route.missing-cost', `/data/edges/${row.index}/distanceMeters`, row.edge.id)))
  if (result.kind === 'overflow' || result.kind === 'invalid-cost') return fail('invalid-schema', [issue(result.kind === 'overflow' ? 'value.range' : 'value.precision', `/data/edges/${result.edge.index}/distanceMeters/value`, result.edge.edge.id)])
  const metres = result.units / 1000
  if (!pilot && toDistanceUnits(metres) !== result.units) return fail('invalid-schema', [issue('value.precision', '/data/edges')])
  const common = {
    stationId: dataset.data.station.id, engineVersion: execution.engineVersion,
    originQrId: qr?.id ?? null, originNodeId: node.id, destinationId: destination.id, profile,
    nodeIds: [node.id, ...result.edges.map(row => row.edge.toNodeId)], edgeIds: result.edges.map(row => row.edge.id),
  }
  const value: StationRoutePath = pilot && dataset.kind === 'published'
    ? { ...common, publicationVersion: dataset.publicationVersion, draftRevision: null, cost: null }
    : { ...common, cost: { value: metres, unit: 'm' },
      ...(dataset.kind === 'draft' ? { publicationVersion: null, draftRevision: dataset.revision }
        : { publicationVersion: dataset.publicationVersion, draftRevision: null }) }
  freezeGraph(value)
  return { ok: true, value }
}

export const findRoute: FindRoute = (dataset, query, context) => {
  const result = findStationRoute(dataset, query, context, false)
  if (!result.ok) return result
  if (result.value.cost === null) return fail('invalid-query', [issue('query.invalid')])
  return { ok: true, value: result.value }
}

export const findDjnPilotRoute = (dataset: Parameters<FindRoute>[0], query: Parameters<FindRoute>[1], context: Parameters<FindRoute>[2]) =>
  findStationRoute(dataset, query, context, true)
