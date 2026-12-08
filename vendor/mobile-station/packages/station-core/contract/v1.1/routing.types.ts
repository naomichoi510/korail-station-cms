import type { DatasetEnvelope, DraftEnvelope, PublishedEnvelope, DirectedEdge, StationNode, QrLocation, LocalizedText, Point, ViewBox, RouteProfile, EdgeGuide, PhotoRef, Asset } from './types';
/** 공통 기술 계약 1.1의 선언입니다. 함수 구현은 포함하지 않습니다. */
export type ErrorCode = 'invalid-schema' | 'invalid-reference' | 'invalid-query' | 'inactive-origin' | 'not-approved' | 'version-unavailable' | 'no-route' | 'same-node' | 'missing-cost' | 'asset-unavailable' | 'guide-incomplete' | 'closure-status-unavailable';
export type IssueCode =
  | 'schema.version' | 'schema.envelope' | 'schema.required' | 'schema.type' | 'schema.unknown-field' | 'id.syntax' | 'id.duplicate' | 'value.range' | 'value.precision' | 'date.invalid' | 'media.mime' | 'media.dimensions' | 'media.svg' | 'file.path' | 'file.hash' | 'file.length' | 'geometry.invalid'
  | 'ref.missing' | 'ref.station' | 'ref.kind' | 'ref.reverse' | 'ref.revision'
  | 'query.invalid' | 'query.origin-count' | 'query.origin-unknown' | 'query.destination-unknown' | 'query.profile' | 'query.direct-node'
  | 'version.snapshot' | 'version.engine'
  | 'approval.trust' | 'approval.development' | 'approval.verification' | 'approval.usage' | 'approval.evidence' | 'approval.role' | 'approval.target-empty' | 'approval.text' | 'approval.cost'
  | 'closure.unavailable'
  | 'origin.inactive'
  | 'route.same-node'
  | 'route.missing-cost'
  | 'route.no-route'
  | 'asset.missing' | 'asset.revision' | 'asset.map'
  | 'guide.photo-missing' | 'guide.text-missing';
/** path는 JSON Pointer, code는 아래 안정적 목록입니다. 동일 단계에서는 code/path/recordId를 ASCII 순으로 정렬합니다. */
export type Issue = { code: IssueCode; severity: 'error' | 'warning'; path: string; recordId?: string };
export type Result<T> = { ok: true; value: T } | { ok: false; error: { code: ErrorCode; message: string; issues?: Issue[] } };
/** 실제 파일 검사 경계가 생성합니다. JSON의 자기 선언은 신뢰하지 않습니다. */
export interface PackageFile { path: string; contentHash: string; byteLength: number; mimeType: string }
export type ValidationReport = { issues: Issue[]; structurallyValid: boolean; publicationReady: boolean };
export type DeepReadonly<T> = T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
/** 실제 검증기가 입력과 분리하여 재귀적으로 동결한 snapshot에만 부여합니다. */
declare const validated: unique symbol;
export type Validated<T extends DatasetEnvelope = DatasetEnvelope> = DeepReadonly<T> & { readonly [validated]: true };
/** 검증 실패에는 하나 이상의 Issue가 필요합니다. 일반 Result는 유지합니다. */
export type ValidationResult<T extends DatasetEnvelope> =
  | { ok: true; value: { dataset: Validated<T>; report: ValidationReport & { structurallyValid: true } & (T extends PublishedEnvelope ? { publicationReady: true } : {}) } }
  | { ok: false; error: { code: ErrorCode; message: string; issues: [Issue, ...Issue[]] } };
export type OriginRef = { kind: 'qr'; qrId: string } | { kind: 'node'; nodeId: string };
export type RouteQuery = { stationId: string; publicationVersion: string | null; origin: OriginRef; destinationId: string; profile: RouteProfile };
/** 호출자가 신뢰된 실행 환경에서 구성. JSON/URL로부터 직접 생성하지 않음. */
export type RoutingContext =
  | { purpose: 'draft-preview'; engineVersion: string }
  | { purpose: 'operational'; engineVersion: string; publicationTrusted: true; closure: { status: 'fresh'; closedEdgeIds: readonly string[] } | { status: 'unavailable' } };
/** 초안/게시 버전 중 정확히 하나에 결합하며 cost.value의 표시 단위는 m입니다. */
export type RoutePath = DeepReadonly<{
  stationId: string; engineVersion: string;
  originQrId: string | null; originNodeId: string; destinationId: string; profile: RouteProfile;
  nodeIds: string[]; edgeIds: string[]; cost: { value: number; unit: 'm' };
} & (
  | { publicationVersion: null; draftRevision: string }
  | { publicationVersion: string; draftRevision: null }
)>;
export interface GuideStep { readonly id: string; readonly edgeId: string; readonly fromNodeId: string; readonly toNodeId: string; readonly guide: DeepReadonly<EdgeGuide & { photo: PhotoRef }> }
export type FloorGeometry = DeepReadonly<{ floorId: string; viewBox: ViewBox; segments: { edgeId: string; points: Point[] }[]; transitions: { edgeId: string; nodeId: string; otherFloorId: string; kind: DirectedEdge['kind'] }[] }>;
/** 두 purpose 모두 Draft만 받습니다. 구조 정상인 미준비 초안은 보고서로 반환합니다. */
export type ValidateDataset = (input: unknown, files: readonly PackageFile[], purpose: 'draft-import' | 'publication-check') => ValidationResult<DraftEnvelope>;
/** published 전용 소비 검증입니다. 성공도 발행자 신뢰/현재 운영 통제를 대신하지 않습니다. */
export type ValidatePublishedDataset = (input: unknown, files: readonly PackageFile[]) => ValidationResult<PublishedEnvelope>;
export type ResolveQrLocation = (dataset: Validated, originParams: readonly string[], context: RoutingContext) => Result<{ qr: DeepReadonly<QrLocation>; node: DeepReadonly<StationNode> }>;
export type FindRoute = (dataset: Validated, query: RouteQuery, context: RoutingContext) => Result<RoutePath>;
/** 필수 사진/문구 누락은 guide-incomplete, 참조 파일/버전 오류는 asset-unavailable. 미완성 성공 반환 금지. */
export type BuildGuideSteps = (dataset: Validated, route: RoutePath, context: RoutingContext) => Result<readonly GuideStep[]>;
/** 필요한 층 지도/좌표계가 없으면 asset-unavailable. 부분 성공 금지. 사진 안내 성공은 별개입니다. */
export type BuildRouteGeometry = (dataset: Validated, route: RoutePath) => Result<readonly FloorGeometry[]>;
/** alt는 PhotoRef만 제공합니다. URL allowlist와 blob 해제는 외부 경계 책임입니다. */
export type AssetResolver = (asset: DeepReadonly<Asset>, revision: string) => Promise<Result<{ url: string }>>;
export type StationRepository = {
  list(): Promise<{ id: string; name: LocalizedText }[]>;
  load(stationId: string): Promise<{ draft: DraftEnvelope; files: ReadonlyMap<string, Blob> } | null>;
  save(draft: DraftEnvelope, files: ReadonlyMap<string, Blob>): Promise<void>;
  remove(stationId: string): Promise<void>;
};
/** 반환 후에도 ValidatePublishedDataset과 발행자 신뢰 검사가 필요합니다. */
export type PublicationReader = (stationId: string, version: string) => Promise<PublishedEnvelope>;
