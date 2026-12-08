import type { StationDatasetContent, Point, ViewBox } from '../../contract/v1.1/types.ts'
import type { DeepReadonly, Issue } from '../../contract/v1.1/routing.types.ts'
import { isPoint, isPositiveNumber, isViewBox } from '../numbers.ts'
import { fail, issue } from '../routing/prepare.ts'
import type { IndexedEdge, Node } from '../routing/prepare.ts'

function inside(point: Point, box: ViewBox): boolean {
  // max 좌표를 덧셈해 overflow시키지 않고 승인 validator와 같은 범위를 검사합니다.
  return point.x >= box.minX && point.y >= box.minY
    && point.x - box.minX <= box.width && point.y - box.minY <= box.height
}

/** 등록 snapshot의 메타데이터 검사입니다. SVG 바이트/선언 viewBox/로딩은 검사하지 않습니다. */
export function prepareGeometry(data: DeepReadonly<StationDatasetContent>, nodes: readonly Node[], edges: readonly IndexedEdge[]) {
  const floors = new Map(data.floors.map((floor, index) => [floor.id, { floor, index }]))
  const assets = new Map(data.assets.map(asset => [asset.id, asset]))
  const frames = new Map<string, DeepReadonly<ViewBox>>()
  const structural: Issue[] = [], refs: Issue[] = [], maps: Issue[] = []
  for (const node of nodes) {
    const entry = floors.get(node.floorId)
    if (!entry) { refs.push(issue('ref.missing', '/data/floors', node.id)); continue }
    const { floor, index } = entry, path = `/data/floors/${index}`
    const asset = floor.mapAssetId === null ? undefined : assets.get(floor.mapAssetId)
    const box = floor.viewBox
    const dimensions = asset && ((asset.width === null && asset.height === null)
      || (isPositiveNumber(asset.width) && isPositiveNumber(asset.height)))
    if (!asset || asset.kind !== 'floorMap' || asset.mimeType !== 'image/svg+xml' || !asset.path.endsWith('.svg') || !dimensions) {
      maps.push(issue('asset.map', `${path}/mapAssetId`, floor.id))
    }
    if (!isViewBox(box)) maps.push(issue('asset.map', `${path}/viewBox`, floor.id))
    else frames.set(floor.id, box)
    if (!isPoint(node.point) || (isViewBox(box) && !inside(node.point, box))) {
      structural.push(issue('geometry.invalid', '/data/nodes', node.id))
    }
  }
  const byNode = new Map(nodes.map(node => [node.id, node]))
  for (const { edge, index } of edges) {
    const from = byNode.get(edge.fromNodeId), to = byNode.get(edge.toNodeId), path = `/data/edges/${index}/geometry`
    if (!from || !to) { refs.push(issue('ref.missing', path, edge.id)); continue }
    if (from.floorId !== to.floorId) {
      if (edge.geometry.length !== 0 || !['stairs', 'escalator', 'elevator', 'ramp'].includes(edge.kind)) {
        structural.push(issue('geometry.invalid', path, edge.id))
      }
    } else {
      const first = edge.geometry[0], last = edge.geometry.at(-1), box = frames.get(from.floorId)
      if (edge.geometry.length < 2 || !first || !last
        || first.x !== from.point.x || first.y !== from.point.y || last.x !== to.point.x || last.y !== to.point.y) {
        structural.push(issue('geometry.invalid', path, edge.id))
      }
      for (const [j, point] of edge.geometry.entries()) if (!isPoint(point) || (box && !inside(point, box))) {
        structural.push(issue('geometry.invalid', `${path}/${j}`, edge.id))
      }
    }
  }
  if (structural.length) return fail('invalid-schema', structural)
  if (refs.length) return fail('invalid-reference', refs)
  if (maps.length) return fail('asset-unavailable', maps)
  return { ok: true as const, value: frames }
}
