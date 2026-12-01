/** 계약 정렬 규칙: ASCII(UTF-16 코드 단위) 사전식 비교. localeCompare를 쓰지 않습니다. */
export function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
