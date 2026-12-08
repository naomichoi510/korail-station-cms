import type { Issue, IssueCode } from '../contract.ts'
import { normalizeIssues } from '../issues.ts'

export class Diagnostics {
  readonly schema: Issue[] = []
  readonly references: Issue[] = []

  add(code: IssueCode, path: string, recordId?: string, reference = false): void {
    const issue: Issue = { code, path, severity: 'error' }
    if (recordId !== undefined) issue.recordId = recordId
    ;(reference ? this.references : this.schema).push(issue)
  }

  sorted(): Issue[] {
    // 두 오류 종류는 모두 계약의 첫 구조/참조 단계에 속합니다.
    const issues = normalizeIssues([...this.schema, ...this.references])
    if (issues === null) throw new Error('internal-diagnostic-format')
    return issues
  }
}
