import type { RouteProfile } from '../../contract/v1.1/types.ts'
import { allowed } from './eligibility.ts'
import { toDistanceUnits } from '../numbers.ts'
import type { Graph, IndexedEdge } from './prepare.ts'

/** ASCII ID 배열의 전체 사전식 순서이며 공통 접두에서는 짧은 배열을 우선합니다. */
export function comparePaths(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i]! < b[i]!) return -1
    if (a[i]! > b[i]!) return 1
  }
  return a.length - b.length
}
interface Label { node: string; cost: bigint; previous: Label | null; via: IndexedEdge | null }
function path(label: Label): IndexedEdge[] {
  const result: IndexedEdge[] = []
  for (let current: Label | null = label; current?.via; current = current.previous) result.push(current.via)
  return result.reverse()
}
function compare(a: Label, b: Label): number {
  return a.cost < b.cost ? -1 : a.cost > b.cost ? 1 : comparePaths(path(a).map(row => row.edge.id), path(b).map(row => row.edge.id))
}
class Heap {
  private rows: Label[] = []
  push(value: Label): void {
    let i = this.rows.length; this.rows.push(value)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (compare(this.rows[parent]!, value) <= 0) break
      this.rows[i] = this.rows[parent]!; i = parent
    }
    this.rows[i] = value
  }
  pop(): Label | undefined {
    const first = this.rows[0], last = this.rows.pop()
    if (!last || this.rows.length === 0) return first
    let i = 0
    while (i * 2 + 1 < this.rows.length) {
      let child = i * 2 + 1
      if (child + 1 < this.rows.length && compare(this.rows[child + 1]!, this.rows[child]!) < 0) child++
      if (compare(last, this.rows[child]!) <= 0) break
      this.rows[i] = this.rows[child]!; i = child
    }
    this.rows[i] = last
    return first
  }
}
function reachable(adjacency: Map<string, string[]>, start: string): Set<string> {
  const seen = new Set([start]), pending = [start]
  for (let i = 0; i < pending.length; i++) for (const next of adjacency.get(pending[i]!) ?? []) if (!seen.has(next)) { seen.add(next); pending.push(next) }
  return seen
}

export function search(graph: Graph, origin: string, destination: string, profile: RouteProfile, closed: ReadonlySet<string>, pilot = false) {
  // 시험 경로는 실제 척도와 무관한 양수 점수로 비교합니다.
  const costOf = (row: IndexedEdge) => pilot
    ? (graph.nodes.get(row.edge.fromNodeId)?.floorId === graph.nodes.get(row.edge.toNodeId)?.floorId ? 1 : 2)
    : row.edge.distanceMeters === null ? null : toDistanceUnits(row.edge.distanceMeters.value)
  const adjacency = new Map<string, IndexedEdge[]>(), forward = new Map<string, string[]>(), backward = new Map<string, string[]>()
  for (const row of graph.edges.values()) if (allowed(row, profile, closed)) {
    const edge = row.edge
    const rows = adjacency.get(edge.fromNodeId) ?? []; rows.push(row); adjacency.set(edge.fromNodeId, rows)
    const next = forward.get(edge.fromNodeId) ?? []; next.push(edge.toNodeId); forward.set(edge.fromNodeId, next)
    const prev = backward.get(edge.toNodeId) ?? []; prev.push(edge.fromNodeId); backward.set(edge.toNodeId, prev)
  }
  const heap = new Heap(), best = new Map<string, Label>()
  const start: Label = { node: origin, cost: 0n, previous: null, via: null }
  heap.push(start); best.set(origin, start)
  while (true) {
    const current = heap.pop()
    if (!current) break
    if (best.get(current.node) !== current) continue
    if (current.node === destination) {
      const edges = path(current)
      if (current.cost > BigInt(Number.MAX_SAFE_INTEGER)) {
        let sum = 0n
        const edge = edges.find(row => { sum += BigInt(costOf(row)!); return sum > BigInt(Number.MAX_SAFE_INTEGER) })!
        return { kind: 'overflow' as const, edge }
      }
      return { kind: 'found' as const, edges, units: Number(current.cost) }
    }
    for (const row of adjacency.get(current.node) ?? []) {
      if (!pilot && row.edge.distanceMeters === null) continue
      const units = costOf(row)
      if (units === null) return { kind: 'invalid-cost' as const, edge: row }
      const candidate: Label = { node: row.edge.toNodeId, cost: current.cost + BigInt(units), previous: current, via: row }
      const old = best.get(candidate.node)
      if (!old || compare(candidate, old) < 0) { best.set(candidate.node, candidate); heap.push(candidate) }
    }
  }
  const from = reachable(forward, origin)
  if (!from.has(destination)) return { kind: 'no-route' as const }
  const to = reachable(backward, destination)
  const missing = [...graph.edges.values()].filter(row => allowed(row, profile, closed) && row.edge.distanceMeters === null && from.has(row.edge.fromNodeId) && to.has(row.edge.toNodeId))
  return { kind: 'missing-cost' as const, edges: missing }
}
