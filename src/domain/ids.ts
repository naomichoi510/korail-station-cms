/** 계약 1.1 ID 규칙 (DATA_SCHEMA §1). 보정·정규화하지 않고 전체 일치로만 검사합니다. */
export type ObjectIdKind = 'F' | 'N' | 'E' | 'D' | 'A';

export const STATION_ID_RE = /^[A-Z][A-Z0-9]{0,15}$/;
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const QR_ID_RE = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;
const OBJECT_ID_RE = /^([A-Z][A-Z0-9]{0,15})-([FNEDA])([0-9]{1,12})$/;

/** 새 ID 숫자 자릿수 (CMS 발급 정책). 계약은 1~12자리를 허용합니다. */
export const ID_DIGITS = 3;

export function isStationId(id: string): boolean {
  return STATION_ID_RE.test(id);
}

export function isSlug(id: string): boolean {
  return id.length >= 1 && id.length <= 64 && SLUG_RE.test(id);
}

export function isQrId(id: string): boolean {
  return id.length >= 3 && id.length <= 64 && QR_ID_RE.test(id);
}

/** 객체 ID 문법과 역 접두를 검사합니다. */
export function isObjectId(id: string, kind: ObjectIdKind, stationId: string): boolean {
  if (id.length > 30) return false;
  const m = OBJECT_ID_RE.exec(id);
  return m !== null && m[1] === stationId && m[2] === kind;
}

export function objectIdNumber(id: string): number | null {
  const m = OBJECT_ID_RE.exec(id);
  return m ? Number(m[3]) : null;
}

export function formatObjectId(stationId: string, kind: ObjectIdKind, n: number): string {
  if (!Number.isSafeInteger(n) || n < 1 || n > 999_999_999_999) throw new Error('ID 숫자 범위를 벗어났습니다.');
  return `${stationId}-${kind}${String(n).padStart(ID_DIGITS, '0')}`;
}

/**
 * 다음 ID를 발급합니다. 삭제된 ID를 재사용하지 않도록 역별·종류별 최댓값 카운터(issuedMax)를 함께 씁니다.
 * 카운터는 envelope 밖 CMS 메타데이터에 저장합니다(계약 unknown-field 금지).
 */
export function nextObjectId(
  stationId: string,
  kind: ObjectIdKind,
  existingIds: Iterable<string>,
  issuedMax: number,
): { id: string; issuedMax: number } {
  let max = issuedMax;
  for (const id of existingIds) {
    const m = OBJECT_ID_RE.exec(id);
    if (m && m[1] === stationId && m[2] === kind) max = Math.max(max, Number(m[3]));
  }
  const n = max + 1;
  return { id: formatObjectId(stationId, kind, n), issuedMax: n };
}
