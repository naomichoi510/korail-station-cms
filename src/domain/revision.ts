/**
 * revision 갱신 규칙 (CMS 정책, 계약에 형식 규칙 없음): 끝의 숫자를 1 올립니다.
 * 'r1' → 'r2', 'DJN-A001-r3' → 'DJN-A001-r4'. 끝이 숫자가 아니면 '-r2'를 붙입니다.
 * 같은 내용의 상태 기록만으로는 호출하지 않습니다.
 */
export function bumpRevision(revision: string): string {
  const m = /^(.*?)(\d+)$/.exec(revision);
  if (!m) return `${revision}-r2`;
  const next = (BigInt(m[2]!) + 1n).toString();
  return `${m[1]}${next}`;
}

export const INITIAL_REVISION = 'r1';

export function assetRevision(assetId: string, n = 1): string {
  return `${assetId}-r${n}`;
}
