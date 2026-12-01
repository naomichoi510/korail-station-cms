import type { SchemaVersion } from './types';
import type { ErrorCode, RouteQuery, RoutingContext } from './routing.types';

/** fixture용 부분 기대값이며 실제 Result의 대체 반환형이 아닙니다. */
export type RouteFixtureExpected =
  | { ok: true; edgeIds: string[]; cost: { value: number; unit: 'm' } }
  | { ok: false; code: ErrorCode };
export type RouteFixturePatch =
  | { edgeId: string; status: 'closed' }
  | { edgeId: string; distanceMeters: null }
  | { qrId: string; status: 'inactive' };
export interface RouteFixtureCase {
  id: string;
  query: RouteQuery;
  patch?: RouteFixturePatch;
  expected: RouteFixtureExpected;
}
export interface RouteFixtureFile {
  schemaVersion: SchemaVersion;
  expectationFormat: 'result-projection-v1';
  context: Extract<RoutingContext, { purpose: 'draft-preview' }>;
  cases: RouteFixtureCase[];
}
