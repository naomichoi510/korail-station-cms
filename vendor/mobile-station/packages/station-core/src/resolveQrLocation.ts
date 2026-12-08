import type { ResolveQrLocation } from '../contract/v1.1/routing.types.ts'
import { arrayValues, checkAccess, fail, issue, lookupQr, parseExecution, prepareSnapshot } from './routing/prepare.ts'

/** ID/명시적 별칭을 해석할 뿐 실제 사용자 위치·방향을 확인하지 않습니다. */
export const resolveQrLocation: ResolveQrLocation = (dataset, originParams, context) => {
  const prepared = prepareSnapshot(dataset)
  if (!prepared.ok) return prepared
  const { graph } = prepared.value
  const ids = arrayValues(originParams)
  if (!ids || ids.length !== 1) return fail('invalid-query', [issue('query.origin-count')])
  const qr = lookupQr(graph, ids[0]), execution = parseExecution(context)
  if (!qr || !execution) return fail('invalid-query', [issue(qr ? 'query.invalid' : 'query.origin-unknown')])
  const access = checkAccess(dataset, graph, execution)
  if (!access.ok) return access
  if (qr.status !== 'active') return fail('inactive-origin', [issue('origin.inactive', '', qr.id)])
  const node = graph.nodes.get(qr.nodeId)
  if (!node) return fail('invalid-reference', [issue('ref.missing', '', qr.id)])
  return { ok: true, value: { qr, node } }
}
