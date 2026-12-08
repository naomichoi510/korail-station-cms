/** 공통 기술 계약 1.1. 현장/자료 사용/운영 게시 승인은 별도입니다. */
export type SchemaVersion = '1.1';
export type LocalizedText = { ko: string; en: string };
export type Verification = { status: 'unverified'; evidence: null } | {
  status: 'verified'; evidence: { reference: string; verifiedAt: string; revision: string };
};
export type Approval = { status: 'pending' | 'rejected'; evidenceRef: null } | { status: 'approved'; evidenceRef: string };
/** revision은 검토 대상 내용 버전이며 파일 해시가 아닙니다. 상태 기록만으로 갱신하지 않습니다. */
export type Reviewable = { revision: string; developmentOnly: boolean; verification: Verification };
export type Point = { x: number; y: number };
export type ViewBox = { minX: number; minY: number; width: number; height: number };
export type NodeRole = 'junction' | 'landmark' | 'qr' | 'destination' | 'connector';
export type EdgeKind = 'walkway' | 'stairs' | 'escalator' | 'elevator' | 'ramp' | 'door' | 'other';
export type EdgeStatus = 'open' | 'closed' | 'unknown';
export type RouteProfile = 'shortest' | 'avoidStairs' | 'stepFree';
export type MeasuredValue = { value: number; source: 'survey' | 'scaledMap' | 'estimate' | 'synthetic'; evidenceRef: string | null };
export interface Station extends Reviewable {
  id: string; name: LocalizedText; operatingHours: LocalizedText | null;
}
export interface Category { id: string; name: LocalizedText; order: number }
export type NavigationTarget =
  /** 초안의 빈 목록은 허용하며 게시 후보에서는 하나 이상 필요합니다. */
  | { kind: 'destinations'; destinationIds: string[] }
  | { kind: 'tool'; toolId: 'platforms' | 'trains' }
  | { kind: 'content'; text: LocalizedText }
  | { kind: 'pending' };
export interface NavigationEntry {
  id: string; categoryId: string; name: LocalizedText; order: number;
  target: NavigationTarget; pendingDetail: LocalizedText | null;
  legacyMobileDestinationId: string | null;
}
export interface Floor extends Reviewable {
  id: string; name: LocalizedText; order: number; mapAssetId: string | null;
  viewBox: ViewBox | null; metersPerUnit: number | null; scaleEvidenceRef: string | null;
}
export interface StationNode extends Reviewable {
  id: string; floorId: string; name: LocalizedText; point: Point; /** 초안의 빈 배열은 허용하며 게시 역할 조건은 별도 검사합니다. */ roles: NodeRole[];
}
export interface Arrow { x: number; y: number; rotation: number; photoRevision: string }
export interface Direction extends Reviewable { rotation: number }
export interface PhotoRef { assetId: string; assetRevision: string; alt: LocalizedText }
export interface EdgeGuide extends Reviewable {
  title: LocalizedText; instruction: LocalizedText; requiredPhoto: string;
  landmark: LocalizedText | null; photo: PhotoRef | null; arrow: Arrow | null;
  direction: Direction | null; stepMap: PhotoRef | null;
}
export interface DirectedEdge extends Reviewable {
  id: string; fromNodeId: string; toNodeId: string; kind: EdgeKind; reverseEdgeId: string | null;
  geometry: Point[]; distanceMeters: MeasuredValue | null; estimatedSeconds: MeasuredValue | null;
  stepFree: boolean | null; wheelchairVerified: boolean; status: EdgeStatus; guide: EdgeGuide;
}
export interface Destination extends Reviewable {
  id: string; nodeId: string; name: LocalizedText; description: LocalizedText;
  platformNumber: number | null; arrivalPhoto: PhotoRef | null;
}
export interface QrLocation extends Reviewable {
  id: string; nodeId: string; label: LocalizedText; description: LocalizedText;
  facingDegrees: number | null; status: 'active' | 'inactive'; photo: PhotoRef | null;
  aliases: LocalizedText[]; legacyOriginIds: string[]; signName: LocalizedText | null; landmarks: LocalizedText[];
}
export type AssetKind = 'floorMap' | 'guidePhoto' | 'originPhoto' | 'arrivalPhoto' | 'stepMap';
/** 원본 바이트 contentHash와 검토 대상 revision을 분리합니다. */
export interface AssetMetadata extends Reviewable {
  id: string; path: string; contentHash: string; byteLength: number;
  source: 'synthetic' | 'field' | 'provided'; usageApproval: Approval;
}
/** SVG 크기는 둘 다 null 또는 둘 다 양수입니다. 원본 선언과 viewBox는 런타임에서 검사합니다. */
export type Asset = AssetMetadata & (
  | ({ kind: 'floorMap'; mimeType: 'image/svg+xml' } & (
      | { width: null; height: null }
      | { width: number; height: number }
    ))
  | { kind: Exclude<AssetKind, 'floorMap'>; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; width: number; height: number }
);
export interface StationDatasetContent {
  station: Station; categories: Category[]; navigationEntries: NavigationEntry[];
  floors: Floor[]; nodes: StationNode[]; edges: DirectedEdge[]; destinations: Destination[];
  qrLocations: QrLocation[]; assets: Asset[];
}
export interface DraftEnvelope {
  kind: 'draft'; schemaVersion: SchemaVersion; revision: string; data: StationDatasetContent;
}
export interface PublishedEnvelope {
  kind: 'published'; schemaVersion: SchemaVersion; publicationVersion: string; publishedAt: string;
  contentHash: string; engineVersion: string; data: StationDatasetContent;
}
export type DatasetEnvelope = DraftEnvelope | PublishedEnvelope;
