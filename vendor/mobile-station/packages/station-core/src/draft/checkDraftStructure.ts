import type { Issue } from '../contract.ts'
import { inspectDraft } from './inspectDraft.ts'

/** 내부 단계 보고서입니다. 공식 ValidateDataset/ValidationReport/Validated 계약이 아닙니다. */
export function checkDraftStructure(input: unknown, files: unknown):
  | { ok: true; value: { scope: 'draft-structure'; structurallyValid: true; publicationReadiness: 'not-checked'; issues: Issue[] } }
  | { ok: false; error: { code: 'invalid-schema' | 'invalid-reference'; message: string; issues: [Issue, ...Issue[]] } } {
  const result = inspectDraft(input, files)
  if (!result.ok) return result
  return { ok: true, value: { scope: 'draft-structure', structurallyValid: true, publicationReadiness: 'not-checked', issues: [] } }
}
