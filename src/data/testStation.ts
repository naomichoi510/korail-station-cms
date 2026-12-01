import type { DraftEnvelope } from '../contract';
import mockStation from '../../contract/v1.1/mockStation.json';

/**
 * 계약 패키지의 TEST 합성 초안(개발 전용). 실제 역 데이터가 아닙니다.
 *
 * 주의: 공통 validator가 아직 없으므로 이 값은 검증된 snapshot(Validated)이 아닙니다.
 * 표시용 초안으로만 사용하고, schemaVersion만 확인합니다.
 */
export function loadTestDraftUnchecked(): DraftEnvelope {
  const raw: unknown = mockStation;
  if (
    typeof raw !== 'object' ||
    raw === null ||
    (raw as { kind?: unknown }).kind !== 'draft' ||
    (raw as { schemaVersion?: unknown }).schemaVersion !== '1.1'
  ) {
    throw new Error('TEST 초안이 1.1 draft가 아닙니다.');
  }
  return structuredClone(raw) as DraftEnvelope;
}

const assetUrls = import.meta.glob('../../contract/v1.1/assets/*', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** TEST 번들 자산의 URL. 실제 import 자산은 C/D단계에서 repository Blob + object URL로 대체합니다. */
export function testAssetUrl(relativePath: string): string | null {
  if (!/^assets\/[A-Z][A-Z0-9]{0,15}-A[0-9]{1,12}\.(svg|png|jpg|jpeg|webp)$/.test(relativePath)) return null;
  return assetUrls[`../../contract/v1.1/${relativePath}`] ?? null;
}
