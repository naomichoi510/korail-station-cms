import type { Issue, IssueCode } from './contract.ts'
import { readFields } from './fields.ts'
import { isQrId, isSlugId, isStationId } from './ids.ts'

/** 승인 IssueCode의 런타임 목록입니다. 타입과 fixture 양쪽으로 누락을 검사합니다. */
const codes: Record<IssueCode, true> = {
  'schema.version': true, 'schema.envelope': true, 'schema.required': true, 'schema.type': true, 'schema.unknown-field': true,
  'id.syntax': true, 'id.duplicate': true, 'value.range': true, 'value.precision': true, 'date.invalid': true,
  'media.mime': true, 'media.dimensions': true, 'media.svg': true, 'file.path': true, 'file.hash': true, 'file.length': true, 'geometry.invalid': true,
  'ref.missing': true, 'ref.station': true, 'ref.kind': true, 'ref.reverse': true, 'ref.revision': true,
  'query.invalid': true, 'query.origin-count': true, 'query.origin-unknown': true, 'query.destination-unknown': true, 'query.profile': true, 'query.direct-node': true,
  'version.snapshot': true, 'version.engine': true,
  'approval.trust': true, 'approval.development': true, 'approval.verification': true, 'approval.usage': true, 'approval.evidence': true,
  'approval.role': true, 'approval.target-empty': true, 'approval.text': true, 'approval.cost': true,
  'closure.unavailable': true, 'origin.inactive': true, 'route.same-node': true, 'route.missing-cost': true, 'route.no-route': true,
  'asset.missing': true, 'asset.revision': true, 'asset.map': true, 'guide.photo-missing': true, 'guide.text-missing': true,
}
const knownCodes = new Set<string>(Object.keys(codes))

export function isIssueCode(value: unknown): value is IssueCode {
  return typeof value === 'string' && knownCodes.has(value)
}

/** 계약의 진단 경로는 ASCII JSON Pointer입니다. 대상 필드의 존재는 검사하지 않습니다. */
export function isJsonPointer(value: unknown): value is string {
  if (typeof value !== 'string') return false
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) > 0x7f) return false
  }
  return /^(?:\/(?:[^~/]|~[01])*)*$/u.exec(value)?.[0] === value
}

function parseIssue(value: unknown): Issue | null {
  const fields = readFields(value, ['code', 'path', 'severity'], ['recordId'])
  if (!fields || !isIssueCode(fields.code) || !isJsonPointer(fields.path)
    || (fields.severity !== 'error' && fields.severity !== 'warning')) return null
  const issue: Issue = { code: fields.code, path: fields.path, severity: fields.severity }
  if (Object.hasOwn(fields, 'recordId')) {
    const id = fields.recordId
    // 종류/역/존재 검증은 진단을 생성하는 상위 validator가 담당합니다.
    if (!isStationId(id) && !isSlugId(id) && !isQrId(id)) return null
    issue.recordId = id
  }
  return issue
}

function compareAscii(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function compareIssue(a: Issue, b: Issue): number {
  return compareAscii(a.code, b.code) || compareAscii(a.path, b.path)
    || compareAscii(a.recordId ?? '', b.recordId ?? '')
}

/** 동일 단계의 진단을 복사·정렬·중복 제거합니다. 잘못된 항목이 하나라도 있으면 null입니다. */
export function normalizeIssues(input: unknown): Issue[] | null {
  if (!Array.isArray(input)) return null
  const parsed: Issue[] = []
  for (const value of input) {
    const issue = parseIssue(value)
    if (!issue) return null
    parsed.push(issue)
  }
  parsed.sort(compareIssue)
  const result: Issue[] = []
  for (const issue of parsed) {
    const previous = result[result.length - 1]
    if (previous && compareIssue(previous, issue) === 0) {
      if (issue.severity === 'error') previous.severity = 'error'
    } else {
      result.push(issue)
    }
  }
  return result
}
