import type {
  Approval, Arrow, Asset, Category, Destination, Direction, DirectedEdge, DraftEnvelope, EdgeGuide,
  DatasetEnvelope, PublishedEnvelope, Floor, LocalizedText, MeasuredValue, NavigationEntry, NavigationTarget, PhotoRef, Point,
  QrLocation, Reviewable, Station, StationDatasetContent, StationNode, Verification, ViewBox,
} from '../../contract/v1.1/types.ts'
import type { PackageFile } from '../../contract/v1.1/routing.types.ts'
import type { IssueCode } from '../contract.ts'
import { isContractDateTime, isPublishedAt } from '../dates.ts'
import { isQrId, isSlugId, isStationId, isStationObjectId, type StationObjectKind } from '../ids.ts'
import { isDistanceCost, isFiniteNumber, isNonNegativeInteger, isPositiveInteger, isPositiveNumber } from '../numbers.ts'
import { isSupportedSchemaVersion } from '../schema.ts'
import { Diagnostics } from './diagnostics.ts'

interface Context { diagnostics: Diagnostics; path: string; recordId?: string }
type Rule = (value: unknown, context: Context) => unknown
type Fields<T> = { [K in keyof T]-?: Rule }
const kinds: StationObjectKind[] = ['F', 'N', 'E', 'D', 'A']

function field(context: Context, name: string): Context {
  return { ...context, path: `${context.path}/${name}` }
}

function predicate(test: (value: unknown) => boolean, code: IssueCode = 'schema.type'): Rule {
  return (value, ctx) => {
    if (!test(value)) { ctx.diagnostics.add(code, ctx.path, ctx.recordId); return undefined }
    return value
  }
}
const text = predicate(value => typeof value === 'string')
const nonblank = predicate(value => typeof value === 'string' && value.trim().length > 0)
const boolean = predicate(value => typeof value === 'boolean')
const finite = predicate(isFiniteNumber, 'value.range')
const positive = predicate(isPositiveNumber, 'value.range')
const order = predicate(isNonNegativeInteger, 'value.range')
const rotation = predicate(value => isFiniteNumber(value) && value >= 0 && value < 360, 'value.range')
const normalized = predicate(value => isFiniteNumber(value) && value >= 0 && value <= 1, 'value.range')
const hash = predicate(value => typeof value === 'string' && /^[a-f0-9]{64}$/u.exec(value)?.[0] === value, 'file.hash')
const literal = (value: string, code: IssueCode = 'schema.type'): Rule => predicate(input => input === value, code)
const enumRule = (values: readonly string[], code: IssueCode = 'schema.type'): Rule => predicate(value => typeof value === 'string' && values.includes(value), code)
const nullable = (rule: Rule): Rule => (value, ctx) => value === null ? null : rule(value, ctx)

function object<T extends object>(fields: Fields<T>, idTest?: (value: unknown) => value is string): Rule {
  return (value, ctx) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      ctx.diagnostics.add('schema.type', ctx.path, ctx.recordId); return undefined
    }
    const descriptors = Object.getOwnPropertyDescriptors(value)
    const ownId: unknown = descriptors.id && 'value' in descriptors.id ? descriptors.id.value : undefined
    const local = idTest?.(ownId) ? { ...ctx, recordId: ownId } : ctx
    if (Reflect.ownKeys(descriptors).some(key => typeof key !== 'string' || !Object.hasOwn(fields, key))) {
      // 알 수 없는 키/값을 진단에 반사하지 않고 부모 경로만 사용합니다.
      local.diagnostics.add('schema.unknown-field', local.path, local.recordId)
    }
    const result: Record<string, unknown> = {}
    for (const key of Object.keys(fields) as (keyof T & string)[]) {
      const descriptor = descriptors[key]
      const next = field(local, key)
      if (!descriptor) next.diagnostics.add('schema.required', next.path, next.recordId)
      else if (!descriptor.enumerable || !('value' in descriptor)) next.diagnostics.add('schema.type', next.path, next.recordId)
      else result[key] = fields[key](descriptor.value, next)
    }
    return result
  }
}

function array(rule: Rule): Rule {
  return (value, ctx) => {
    if (!Array.isArray(value)) { ctx.diagnostics.add('schema.type', ctx.path, ctx.recordId); return undefined }
    const descriptors = Object.getOwnPropertyDescriptors(value)
    const length: unknown = Object.getOwnPropertyDescriptor(value, 'length')?.value
    if (!isNonNegativeInteger(length)) { ctx.diagnostics.add('schema.type', ctx.path, ctx.recordId); return undefined }
    // 희소 배열의 거대한 length만큼 반복하며 진단/메모리를 소모하지 않습니다.
    const isIndex = (key: string | symbol): key is string => typeof key === 'string' && /^(0|[1-9][0-9]*)$/u.exec(key)?.[0] === key && Number(key) < length
    const keys = Reflect.ownKeys(descriptors)
    const indices = keys.filter(isIndex)
    if (keys.some(key => key !== 'length' && !isIndex(key))) ctx.diagnostics.add('schema.unknown-field', ctx.path, ctx.recordId)
    if (indices.length !== length) {
      let missing = 0
      for (const index of indices.map(Number).sort((a, b) => a - b)) {
        if (index !== missing) break
        missing++
      }
      ctx.diagnostics.add('schema.type', field(ctx, String(missing)).path, ctx.recordId)
      return undefined
    }
    const result: unknown[] = []
    for (let i = 0; i < length; i++) {
      const descriptor = descriptors[String(i)]
      const next = field(ctx, String(i))
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) next.diagnostics.add('schema.type', next.path, next.recordId)
      else result.push(rule(descriptor.value, next))
    }
    return result
  }
}

function branch(key: string, rules: Record<string, Rule>): Rule {
  return (value, ctx) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      ctx.diagnostics.add('schema.type', ctx.path, ctx.recordId); return undefined
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor) { ctx.diagnostics.add('schema.required', field(ctx, key).path, ctx.recordId); return undefined }
    const tag: unknown = 'value' in descriptor ? descriptor.value : undefined
    if (typeof tag !== 'string' || !Object.hasOwn(rules, tag)) {
      ctx.diagnostics.add('schema.type', field(ctx, key).path, ctx.recordId); return undefined
    }
    return rules[tag]?.(value, ctx)
  }
}

function ownObjectId(kind: StationObjectKind): (value: unknown) => value is string {
  return (value): value is string => typeof value === 'string' && isStationObjectId(value, value.split('-')[0], kind)
}
const objectReference = predicate(value => kinds.some(kind => ownObjectId(kind)(value)), 'id.syntax')
const id = (kind: StationObjectKind): Rule => predicate(ownObjectId(kind), 'id.syntax')
const slug = predicate(isSlugId, 'id.syntax')
const qrId = predicate(isQrId, 'id.syntax')
const localized = object<LocalizedText>({ ko: text, en: text })
const point = object<Point>({ x: finite, y: finite })
const viewBox = object<ViewBox>({ minX: finite, minY: finite, width: positive, height: positive })
const verification = branch('status', {
  unverified: object<Extract<Verification, { status: 'unverified' }>>({ status: literal('unverified'), evidence: predicate(value => value === null) }),
  verified: object<Extract<Verification, { status: 'verified' }>>({ status: literal('verified'), evidence: object<Extract<Verification, { status: 'verified' }>['evidence']>({ reference: nonblank, verifiedAt: predicate(isContractDateTime, 'date.invalid'), revision: nonblank }) }),
})
const review = { revision: nonblank, developmentOnly: boolean, verification } satisfies Fields<Reviewable>
const approval = branch('status', {
  pending: object<Extract<Approval, { status: 'pending' | 'rejected' }>>({ status: literal('pending'), evidenceRef: predicate(value => value === null) }),
  rejected: object<Extract<Approval, { status: 'pending' | 'rejected' }>>({ status: literal('rejected'), evidenceRef: predicate(value => value === null) }),
  approved: object<Extract<Approval, { status: 'approved' }>>({ status: literal('approved'), evidenceRef: nonblank }),
})
const photo = object<PhotoRef>({ assetId: objectReference, assetRevision: nonblank, alt: localized })
const arrow = object<Arrow>({ x: normalized, y: normalized, rotation, photoRevision: nonblank })
const direction = object<Direction>({ ...review, rotation })
const guide = object<EdgeGuide>({ ...review, title: localized, instruction: localized, requiredPhoto: text, landmark: nullable(localized), photo: nullable(photo), arrow: nullable(arrow), direction: nullable(direction), stepMap: nullable(photo) })
const measurement = (distance: boolean): Rule => object<MeasuredValue>({ value: distance ? predicate(isDistanceCost, 'value.precision') : positive, source: enumRule(['survey', 'scaledMap', 'estimate', 'synthetic']), evidenceRef: nullable(text) })
const target = branch('kind', {
  destinations: object<Extract<NavigationTarget, { kind: 'destinations' }>>({ kind: literal('destinations'), destinationIds: array(objectReference) }),
  tool: object<Extract<NavigationTarget, { kind: 'tool' }>>({ kind: literal('tool'), toolId: enumRule(['platforms', 'trains']) }),
  content: object<Extract<NavigationTarget, { kind: 'content' }>>({ kind: literal('content'), text: localized }),
  pending: object<Extract<NavigationTarget, { kind: 'pending' }>>({ kind: literal('pending') }),
})
const assetBase = { ...review, id: id('A'), path: predicate(value => parseAssetPath(value) !== null, 'file.path'), contentHash: hash, byteLength: order, source: enumRule(['synthetic', 'field', 'provided']), usageApproval: approval }
const assetRules: Record<string, Rule> = {}
for (const kind of ['floorMap', 'guidePhoto', 'originPhoto', 'arrivalPhoto', 'stepMap'] as const) {
  const rule = object<Asset>({ ...assetBase, kind: literal(kind), mimeType: kind === 'floorMap' ? literal('image/svg+xml', 'media.mime') : enumRule(['image/png', 'image/jpeg', 'image/webp'], 'media.mime'), width: kind === 'floorMap' ? nullable(positive) : positive, height: kind === 'floorMap' ? nullable(positive) : positive }, ownObjectId('A'))
  assetRules[kind] = (value, ctx) => {
    const parsed = rule(value, ctx) as Record<string, unknown> | undefined
    if (kind === 'floorMap' && parsed && (parsed.width === null) !== (parsed.height === null)) ctx.diagnostics.add('media.dimensions', ctx.path, typeof parsed.id === 'string' ? parsed.id : undefined)
    return parsed
  }
}
const asset = branch('kind', assetRules)
const data = object<StationDatasetContent>({
  station: object<Station>({ ...review, id: predicate(isStationId, 'id.syntax'), name: localized, operatingHours: nullable(localized) }, isStationId),
  categories: array(object<Category>({ id: slug, name: localized, order }, isSlugId)),
  navigationEntries: array(object<NavigationEntry>({ id: slug, categoryId: slug, name: localized, order, target, pendingDetail: nullable(localized), legacyMobileDestinationId: nullable(slug) }, isSlugId)),
  floors: array(object<Floor>({ ...review, id: id('F'), name: localized, order, mapAssetId: nullable(objectReference), viewBox: nullable(viewBox), metersPerUnit: nullable(positive), scaleEvidenceRef: nullable(text) }, ownObjectId('F'))),
  nodes: array(object<StationNode>({ ...review, id: id('N'), floorId: objectReference, name: localized, point, roles: array(enumRule(['junction', 'landmark', 'qr', 'destination', 'connector'])) }, ownObjectId('N'))),
  edges: array(object<DirectedEdge>({ ...review, id: id('E'), fromNodeId: objectReference, toNodeId: objectReference, kind: enumRule(['walkway', 'stairs', 'escalator', 'elevator', 'ramp', 'door', 'other']), reverseEdgeId: nullable(objectReference), geometry: array(point), distanceMeters: nullable(measurement(true)), estimatedSeconds: nullable(measurement(false)), stepFree: nullable(boolean), wheelchairVerified: boolean, status: enumRule(['open', 'closed', 'unknown']), guide }, ownObjectId('E'))),
  destinations: array(object<Destination>({ ...review, id: id('D'), nodeId: objectReference, name: localized, description: localized, platformNumber: nullable(predicate(isPositiveInteger, 'value.range')), arrivalPhoto: nullable(photo) }, ownObjectId('D'))),
  qrLocations: array(object<QrLocation>({ ...review, id: qrId, nodeId: objectReference, label: localized, description: localized, facingDegrees: nullable(rotation), status: enumRule(['active', 'inactive']), photo: nullable(photo), aliases: array(localized), legacyOriginIds: array(qrId), signName: nullable(localized), landmarks: array(localized) }, isQrId)),
  assets: array(asset),
})
const draft = object<DraftEnvelope>({ kind: literal('draft', 'schema.envelope'), schemaVersion: predicate(isSupportedSchemaVersion, 'schema.version'), revision: nonblank, data })
const published = object<PublishedEnvelope>({
  kind: literal('published', 'schema.envelope'), schemaVersion: predicate(isSupportedSchemaVersion, 'schema.version'),
  publicationVersion: nonblank, publishedAt: predicate(isPublishedAt, 'date.invalid'),
  contentHash: hash, engineVersion: nonblank, data,
})
const catalogue = array(object<PackageFile>({ path: predicate(value => parseAssetPath(value) !== null, 'file.path'), contentHash: hash, byteLength: order, mimeType: nonblank }))

export function parseAssetPath(value: unknown): { id: string; extension: string } | null {
  if (typeof value !== 'string') return null
  const match = /^assets\/([A-Z][A-Z0-9]{0,15}-A[0-9]{1,12})\.(svg|png|jpg|jpeg|webp)$/u.exec(value)
  return match?.[0] === value && match[1] && match[2] ? { id: match[1], extension: match[2] } : null
}

/** 원문을 직접 참조하지 않는 내부 파싱 사본입니다. 검증 브랜드/snapshot은 아닙니다. */
function parseEnvelope<T extends DatasetEnvelope>(input: unknown, files: unknown, diagnostics: Diagnostics, rule: Rule): { envelope: T; files: PackageFile[] } | null {
  const parsed = rule(input, { diagnostics, path: '' })
  // 별도 catalogue 인자 오류는 envelope 루트에 보고하며 외부 파일명/값을 출력하지 않습니다.
  const fileDiagnostics = new Diagnostics()
  const parsedFiles = catalogue(files, { diagnostics: fileDiagnostics, path: '' })
  for (const issue of fileDiagnostics.schema) diagnostics.add(issue.code, '')
  if (diagnostics.schema.length > 0) return null
  // 모든 필수 필드/union을 승인 타입의 Fields<T> 표로 검사한 뒤에만 내부 타입을 좁힙니다.
  return { envelope: parsed as T, files: parsedFiles as PackageFile[] }
}

export function parseDraft(input: unknown, files: unknown, diagnostics: Diagnostics) {
  return parseEnvelope<DraftEnvelope>(input, files, diagnostics, draft)
}

export function parsePublished(input: unknown, files: unknown, diagnostics: Diagnostics) {
  return parseEnvelope<PublishedEnvelope>(input, files, diagnostics, published)
}
