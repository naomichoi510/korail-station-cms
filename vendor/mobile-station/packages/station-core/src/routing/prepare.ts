import type { Destination, DirectedEdge, QrLocation, StationNode } from '../../contract/v1.1/types.ts'
import type { DeepReadonly, ErrorCode, Issue, IssueCode, RoutePath, Validated } from '../../contract/v1.1/routing.types.ts'
import { isValidatedSnapshot } from '../internal/validatedSnapshots.ts'
import { readFields } from '../fields.ts'
import { isEdgeId, isQrId } from '../ids.ts'
import { normalizeIssues } from '../issues.ts'

export type Node = DeepReadonly<StationNode>
export type Edge = DeepReadonly<DirectedEdge>
export type Qr = DeepReadonly<QrLocation>
export interface IndexedEdge { edge: Edge; index: number }
export interface Graph {
  nodes: Map<string, Node>
  destinations: Map<string, DeepReadonly<Destination>>
  qrNames: Map<string, Qr>
  edges: Map<string, IndexedEdge>
}
const graphs = new WeakMap<object, Graph>()

export function issue(code: IssueCode, path = '', recordId?: string): Issue {
  return { code, path, severity: 'error', ...(recordId === undefined ? {} : { recordId }) }
}
export function fail(code: ErrorCode, issues: Issue[]) {
  const sorted = normalizeIssues(issues), first = sorted?.[0]
  if (!first || !sorted) throw new Error('internal-routing-issues')
  return { ok: false as const, error: { code, message: '경로 요청에 필요한 조건을 충족하지 않습니다.', issues: [first, ...sorted.slice(1)] as [Issue, ...Issue[]] } }
}

/** getter·희소 배열·추가 필드를 채택하지 않는 호출 인자 사본입니다. */
export function arrayValues(value: unknown): unknown[] | null {
  try {
    if (!Array.isArray(value)) return null
    const descriptors = Object.getOwnPropertyDescriptors(value)
    const length: unknown = Object.getOwnPropertyDescriptor(value, 'length')?.value
    if (typeof length !== 'number' || !Number.isSafeInteger(length) || length < 0 || Reflect.ownKeys(descriptors).length !== length + 1) return null
    const result: unknown[] = []
    for (let i = 0; i < length; i++) {
      const row = descriptors[String(i)]
      if (!row || !row.enumerable || !('value' in row)) return null
      result.push(row.value)
    }
    return result
  } catch { return null }
}

export function prepareSnapshot(value: unknown) {
  if (!isValidatedSnapshot(value)) return fail('invalid-schema', [issue('schema.type')])
  let graph = graphs.get(value)
  if (!graph) {
    graph = { nodes: new Map(), destinations: new Map(), qrNames: new Map(), edges: new Map() }
    for (const node of value.data.nodes) graph.nodes.set(node.id, node)
    for (const destination of value.data.destinations) graph.destinations.set(destination.id, destination)
    for (const qr of value.data.qrLocations) for (const id of [qr.id, ...qr.legacyOriginIds]) graph.qrNames.set(id, qr)
    value.data.edges.forEach((edge, index) => graph!.edges.set(edge.id, { edge, index }))
    graphs.set(value, graph)
  }
  // 고유성·참조는 원래 validator 성공 시 확인했습니다.
  return { ok: true as const, value: { dataset: value, graph } }
}

export interface Execution {
  purpose: 'draft-preview' | 'operational'
  engineVersion: string
  trusted: unknown
  closure: unknown
}
export function parseExecution(input: unknown): Execution | null {
  const row = readFields(input, ['purpose', 'engineVersion'], ['publicationTrusted', 'closure'])
  if (!row || (row.purpose !== 'draft-preview' && row.purpose !== 'operational') || typeof row.engineVersion !== 'string' || !row.engineVersion.trim()) return null
  if (row.purpose === 'draft-preview' && (Object.hasOwn(row, 'publicationTrusted') || Object.hasOwn(row, 'closure'))) return null
  return { purpose: row.purpose, engineVersion: row.engineVersion, trusted: row.publicationTrusted, closure: row.closure }
}

/** 데이터 내부 버전 결합입니다. context가 없는 소비자는 실행 환경의 신뢰/최신 통제를 증명하지 않습니다. */
export function checkVersions(dataset: Validated, requestedVersion?: string | null, binding?: Pick<RoutePath, 'engineVersion' | 'draftRevision'>, context?: Execution): Issue[] {
  const versions: Issue[] = []
  const expected = dataset.kind === 'published' ? dataset.publicationVersion : null
  if (requestedVersion !== undefined && requestedVersion !== expected) versions.push(issue('version.snapshot', '/publicationVersion'))
  if (context?.purpose === 'draft-preview' && dataset.kind !== 'draft') versions.push(issue('version.snapshot'))
  if (dataset.kind === 'published' && context && context.engineVersion !== dataset.engineVersion) versions.push(issue('version.engine', '/engineVersion'))
  if (binding && context && binding.engineVersion !== context.engineVersion) versions.push(issue('version.engine', '/engineVersion'))
  if (binding && !context && dataset.kind === 'published' && binding.engineVersion !== dataset.engineVersion) versions.push(issue('version.engine', '/engineVersion'))
  if (binding && binding.draftRevision !== (dataset.kind === 'draft' ? dataset.revision : null)) versions.push(issue('version.snapshot', '/draftRevision'))
  return versions
}

/** 값 검사는 호출자 인증이 아닙니다. 신뢰된 서비스가 context를 구성해야 합니다. */
export function checkAccess(dataset: Validated, graph: Graph, context: Execution, requestedVersion?: string | null, binding?: Pick<RoutePath, 'engineVersion' | 'draftRevision'>) {
  const versions = checkVersions(dataset, requestedVersion, binding, context)
  if (versions.length) return fail('version-unavailable', versions)
  if (context.purpose === 'draft-preview') return { ok: true as const, value: new Set<string>() }
  if (dataset.kind !== 'published' || context.trusted !== true) return fail('not-approved', [issue('approval.trust')])
  // Published 전체 공개 조건은 등록된 snapshot의 validator 성공에 결합됩니다.
  const closure = readFields(context.closure, ['status'], ['closedEdgeIds'])
  if (!closure || closure.status !== 'fresh') return fail('closure-status-unavailable', [issue('closure.unavailable')])
  const ids = arrayValues(closure.closedEdgeIds)
  if (!ids || ids.some(id => !isEdgeId(id, dataset.data.station.id) || !graph.edges.has(id))) return fail('closure-status-unavailable', [issue('closure.unavailable')])
  return { ok: true as const, value: new Set(ids as string[]) }
}

export function lookupQr(graph: Graph, id: unknown): Qr | undefined {
  return isQrId(id) ? graph.qrNames.get(id) : undefined
}
