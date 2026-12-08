const datePattern = /^(?!0000)[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]{1,3})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$/u

/** Date 생성/자동 보정 없이 계약의 형식과 실제 달력만 검사합니다. */
export function isContractDateTime(value: unknown): value is string {
  if (typeof value !== 'string' || datePattern.exec(value)?.[0] !== value || value.endsWith('-00:00')) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const maxDay = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return maxDay !== undefined && day <= maxDay
}

/** UTC Z 표기 검사일 뿐, 신뢰된 서버 발급/게시 승인을 증명하지 않습니다. */
export function isPublishedAt(value: unknown): value is string {
  return isContractDateTime(value) && value.endsWith('Z')
}
