import type { DatasetEnvelope } from '../../contract/v1.1/types.ts'
import type { PackageFile } from '../../contract/v1.1/routing.types.ts'
import type { Issue } from '../contract.ts'
import { Diagnostics } from './diagnostics.ts'
import { parseDraft, parsePublished } from './schema.ts'
import { checkReferences } from './references.ts'

export type DraftStructureFailure = {
  ok: false
  error: { code: 'invalid-schema' | 'invalid-reference'; message: string; issues: [Issue, ...Issue[]] }
}

type Parser<T extends DatasetEnvelope> = (input: unknown, files: unknown, diagnostics: Diagnostics) => { envelope: T; files: PackageFile[] } | null

/** 종류별 envelope와 공통 본문을 검사하며 임의의 kind/revision을 주입하지 않습니다. */
function inspectEnvelope<T extends DatasetEnvelope>(input: unknown, files: unknown, parse: Parser<T>, message: string):
  | { ok: true; value: { envelope: T; files: PackageFile[] } }
  | DraftStructureFailure {
  const diagnostics = new Diagnostics()
  let parsed: ReturnType<Parser<T>> = null
  try {
    parsed = parse(input, files, diagnostics)
    if (parsed) checkReferences(parsed.envelope.data, parsed.files, diagnostics)
  } catch {
    // 원문·예외·스택을 외부로 노출하지 않습니다.
    diagnostics.add('schema.type', '')
  }
  const issues = diagnostics.sorted()
  const first = issues[0]
  if (first) return { ok: false, error: { code: diagnostics.schema.length ? 'invalid-schema' : 'invalid-reference', message, issues: [first, ...issues.slice(1)] } }
  if (!parsed) throw new Error('internal-draft-parse')
  return { ok: true, value: parsed }
}

/** 내부 파싱 사본만 반환합니다. Validated/snapshot 또는 게시 승인이 아닙니다. */
export function inspectDraft(input: unknown, files: unknown) {
  const result = inspectEnvelope(input, files, parseDraft, '초안 구조 또는 참조 정보가 올바르지 않습니다.')
  if (!result.ok) return result
  return { ok: true as const, value: { draft: result.value.envelope, files: result.value.files } }
}

export function inspectPublished(input: unknown, files: unknown) {
  const result = inspectEnvelope(input, files, parsePublished, '공개 데이터 구조 또는 참조 정보가 올바르지 않습니다.')
  if (!result.ok) return result
  return { ok: true as const, value: { published: result.value.envelope, files: result.value.files } }
}
