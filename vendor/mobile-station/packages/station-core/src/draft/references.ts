import type { Asset, AssetKind, StationDatasetContent, PhotoRef, Point, Reviewable, ViewBox } from '../../contract/v1.1/types.ts'
import type { PackageFile } from '../../contract/v1.1/routing.types.ts'
import { isStationObjectId, type StationObjectKind } from '../ids.ts'
import { Diagnostics } from './diagnostics.ts'
import { parseAssetPath } from './schema.ts'

interface Entry<T> { row: T; path: string }
type Index<T> = Map<string, Entry<T>>

function index<T extends { id: string }>(rows: T[], name: string, stationId: string, kind: StationObjectKind | undefined, d: Diagnostics): Index<T> {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(row.id, (counts.get(row.id) ?? 0) + 1)
  const result: Index<T> = new Map()
  rows.forEach((row, i) => {
    const path = `/data/${name}/${i}`
    if (counts.get(row.id) !== 1) d.add('id.duplicate', `${path}/id`, row.id)
    if (kind && !isStationObjectId(row.id, stationId, kind)) d.add('ref.station', `${path}/id`, row.id, true)
    if (counts.get(row.id) === 1 && (!kind || isStationObjectId(row.id, stationId, kind))) result.set(row.id, { row, path })
  })
  return result
}

function inside(point: Point, box: ViewBox): boolean {
  return point.x >= box.minX && point.y >= box.minY && point.x - box.minX <= box.width && point.y - box.minY <= box.height
}

export function checkReferences(data: StationDatasetContent, files: PackageFile[], d: Diagnostics): void {
  const stationId = data.station.id
  const categories = index(data.categories, 'categories', stationId, undefined, d)
  index(data.navigationEntries, 'navigationEntries', stationId, undefined, d)
  const floors = index(data.floors, 'floors', stationId, 'F', d)
  const nodes = index(data.nodes, 'nodes', stationId, 'N', d)
  const edges = index(data.edges, 'edges', stationId, 'E', d)
  const destinations = index(data.destinations, 'destinations', stationId, 'D', d)
  const assets = index(data.assets, 'assets', stationId, 'A', d)
  index(data.qrLocations, 'qrLocations', stationId, undefined, d)

  function find<T>(target: Index<T>, id: string, path: string, recordId: string, kind?: StationObjectKind): Entry<T> | undefined {
    if (kind && id.split('-')[0] !== stationId) { d.add('ref.station', path, recordId, true); return undefined }
    if (kind && !isStationObjectId(id, stationId, kind)) { d.add('ref.kind', path, recordId, true); return undefined }
    const found = target.get(id)
    if (!found) d.add('ref.missing', path, recordId, true)
    return found
  }

  function review(value: Reviewable, path: string, recordId: string): void {
    if (value.verification.status === 'verified' && value.verification.evidence.revision !== value.revision) {
      d.add('ref.revision', `${path}/verification/evidence/revision`, recordId, true)
    }
  }

  function photo(value: PhotoRef | null, kind: AssetKind, path: string, recordId: string): void {
    if (value === null) return
    const asset = find(assets, value.assetId, `${path}/assetId`, recordId, 'A')?.row
    if (!asset) return
    if (asset.kind !== kind) d.add('ref.kind', `${path}/assetId`, recordId, true)
    if (value.assetRevision !== asset.revision) d.add('ref.revision', `${path}/assetRevision`, recordId, true)
  }

  review(data.station, '/data/station', stationId)
  data.floors.forEach((row, i) => {
    const path = `/data/floors/${i}`
    review(row, path, row.id)
    if (row.mapAssetId !== null) {
      const asset = find(assets, row.mapAssetId, `${path}/mapAssetId`, row.id, 'A')?.row
      if (asset && asset.kind !== 'floorMap') d.add('ref.kind', `${path}/mapAssetId`, row.id, true)
      if (row.viewBox === null) d.add('geometry.invalid', `${path}/viewBox`, row.id)
      // 원본 SVG viewBox/선언 크기는 이 metadata API만으로 확인할 수 없습니다.
    }
  })
  data.nodes.forEach((row, i) => {
    const path = `/data/nodes/${i}`
    review(row, path, row.id)
    const floor = find(floors, row.floorId, `${path}/floorId`, row.id, 'F')?.row
    if (floor?.viewBox && !inside(row.point, floor.viewBox)) d.add('geometry.invalid', `${path}/point`, row.id)
    if (new Set(row.roles).size !== row.roles.length) d.add('schema.type', `${path}/roles`, row.id)
  })
  data.destinations.forEach((row, i) => {
    const path = `/data/destinations/${i}`
    review(row, path, row.id)
    find(nodes, row.nodeId, `${path}/nodeId`, row.id, 'N')
    photo(row.arrivalPhoto, 'arrivalPhoto', `${path}/arrivalPhoto`, row.id)
  })
  data.navigationEntries.forEach((row, i) => {
    const path = `/data/navigationEntries/${i}`
    find(categories, row.categoryId, `${path}/categoryId`, row.id)
    if (row.target.kind === 'destinations') row.target.destinationIds.forEach((id, j) => find(destinations, id, `${path}/target/destinationIds/${j}`, row.id, 'D'))
  })
  const qrNames = new Map<string, { path: string; recordId: string }[]>()
  data.qrLocations.forEach((row, i) => {
    const path = `/data/qrLocations/${i}`
    review(row, path, row.id)
    find(nodes, row.nodeId, `${path}/nodeId`, row.id, 'N')
    photo(row.photo, 'originPhoto', `${path}/photo`, row.id)
    const names = [{ name: row.id, path: `${path}/id` }, ...row.legacyOriginIds.map((name, j) => ({ name, path: `${path}/legacyOriginIds/${j}` }))]
    for (const name of names) {
      const entries = qrNames.get(name.name) ?? []
      entries.push({ path: name.path, recordId: row.id }); qrNames.set(name.name, entries)
    }
  })
  for (const entries of qrNames.values()) if (entries.length > 1) for (const entry of entries) d.add('id.duplicate', entry.path, entry.recordId)

  data.edges.forEach((row, i) => {
    const path = `/data/edges/${i}`
    review(row, path, row.id)
    review(row.guide, `${path}/guide`, row.id)
    if (row.guide.direction) review(row.guide.direction, `${path}/guide/direction`, row.id)
    const from = find(nodes, row.fromNodeId, `${path}/fromNodeId`, row.id, 'N')?.row
    const to = find(nodes, row.toNodeId, `${path}/toNodeId`, row.id, 'N')?.row
    if (row.fromNodeId === row.toNodeId) d.add('geometry.invalid', `${path}/toNodeId`, row.id)
    // 층 참조 실패로 인해 같은 층/층간 구간을 임의로 추정하지 않습니다.
    if (from && to && floors.has(from.floorId) && floors.has(to.floorId)) {
      if (from.floorId === to.floorId) {
        const first = row.geometry[0], last = row.geometry[row.geometry.length - 1]
        if (row.geometry.length < 2 || !first || !last || first.x !== from.point.x || first.y !== from.point.y || last.x !== to.point.x || last.y !== to.point.y) {
          d.add('geometry.invalid', `${path}/geometry`, row.id)
        }
        const floor = floors.get(from.floorId)?.row
        const box = floor?.viewBox
        if (box) row.geometry.forEach((point, j) => {
          if (!inside(point, box)) d.add('geometry.invalid', `${path}/geometry/${j}`, row.id)
        })
      } else if (row.geometry.length !== 0 || !['stairs', 'escalator', 'elevator', 'ramp'].includes(row.kind)) {
        d.add('geometry.invalid', `${path}/geometry`, row.id)
      }
    }
    if (row.reverseEdgeId !== null) {
      const reverse = find(edges, row.reverseEdgeId, `${path}/reverseEdgeId`, row.id, 'E')?.row
      if (reverse && (reverse.fromNodeId !== row.toNodeId || reverse.toNodeId !== row.fromNodeId || reverse.reverseEdgeId !== row.id)) {
        d.add('ref.reverse', `${path}/reverseEdgeId`, row.id, true)
      }
    }
    photo(row.guide.photo, 'guidePhoto', `${path}/guide/photo`, row.id)
    photo(row.guide.stepMap, 'stepMap', `${path}/guide/stepMap`, row.id)
    if (row.guide.arrow) {
      if (!row.guide.photo) d.add('ref.missing', `${path}/guide/photo`, row.id, true)
      else if (row.guide.arrow.photoRevision !== row.guide.photo.assetRevision) d.add('ref.revision', `${path}/guide/arrow/photoRevision`, row.id, true)
    }
  })

  const fileCounts = new Map<string, number>()
  for (const file of files) fileCounts.set(file.path, (fileCounts.get(file.path) ?? 0) + 1)
  const catalogue = new Map<string, PackageFile>()
  for (const file of files) {
    if (fileCounts.get(file.path) !== 1) d.add('file.path', '')
    else catalogue.set(file.path, file)
    const parsed = parseAssetPath(file.path)
    if (parsed && parsed.id.split('-')[0] !== stationId) d.add('ref.station', '', undefined, true)
    if (parsed && !assets.has(parsed.id)) d.add('ref.missing', '', undefined, true)
  }
  const extensions: Record<Asset['mimeType'], string[]> = { 'image/svg+xml': ['svg'], 'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/webp': ['webp'] }
  data.assets.forEach((row, i) => {
    const path = `/data/assets/${i}`
    review(row, path, row.id)
    const parsed = parseAssetPath(row.path)
    if (parsed?.id !== row.id) d.add('file.path', `${path}/path`, row.id)
    if (parsed && !extensions[row.mimeType].includes(parsed.extension)) d.add('media.mime', `${path}/path`, row.id)
    const file = catalogue.get(row.path)
    if (!file) d.add('ref.missing', `${path}/path`, row.id, true)
    else {
      if (file.contentHash !== row.contentHash) d.add('file.hash', `${path}/contentHash`, row.id)
      if (file.byteLength !== row.byteLength) d.add('file.length', `${path}/byteLength`, row.id)
      if (file.mimeType !== row.mimeType) d.add('media.mime', `${path}/mimeType`, row.id)
    }
  })
}
