import type { ValidationReport } from '../../contract/v1.1/routing.types.ts'
import { inspectDraft, type DraftStructureFailure } from '../draft/inspectDraft.ts'
import { collectPublicationIssues } from './collectPublicationIssues.ts'

/** 내부 정책 보고서입니다. 공식 ValidateDataset·불변 snapshot·게시 권한을 제공하지 않습니다. */
export function checkPublicationReadiness(input: unknown, files: unknown):
  | { ok: true; value: { scope: 'publication-readiness'; report: ValidationReport & { structurallyValid: true } } }
  | DraftStructureFailure {
  const result = inspectDraft(input, files)
  if (!result.ok) return result
  const issues = collectPublicationIssues(result.value.draft.data)
  return { ok: true, value: { scope: 'publication-readiness', report: {
    structurallyValid: true,
    publicationReady: !issues.some(issue => issue.severity === 'error'),
    issues,
  } } }
}
