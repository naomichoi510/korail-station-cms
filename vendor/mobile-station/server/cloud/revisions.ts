import type { DeepReadonly, DraftEnvelope } from '../../packages/station-core/src/index.ts'
import { canonical } from '../../src/cloud/protocol.ts'
/** 구조 검사 후의 snapshot끼리 비교합니다. 상태 승인 기록은 내용 revision과 구분합니다. */
export function assertRevisionTransition(previous: unknown, next: DeepReadonly<DraftEnvelope>) {
  if (!previous || typeof previous !== 'object') throw Error('invalid-previous-snapshot')
  const oldData = Reflect.get(previous, 'data'); if (!oldData || typeof oldData !== 'object') throw Error('invalid-previous-snapshot')
  const ignored = new Set(['revision', 'verification', 'developmentOnly', 'usageApproval', 'guide', 'direction'])
  const content = (value: object) => Object.fromEntries(Object.entries(value).filter(([key]) => !ignored.has(key)))
  function check(old: unknown, row: unknown) {
    if (!old || !row || typeof old !== 'object' || typeof row !== 'object') return
    if (canonical(content(old)) !== canonical(content(row)) && Reflect.get(old, 'revision') === Reflect.get(row, 'revision')) throw Error('reused-record-revision')
  }
  check(Reflect.get(oldData, 'station'), next.data.station)
  for (const key of ['floors', 'nodes', 'edges', 'destinations', 'qrLocations', 'assets'] as const) {
    const oldRows: unknown = Reflect.get(oldData, key); if (!Array.isArray(oldRows)) throw Error('invalid-previous-snapshot')
    for (const row of next.data[key]) {
      const old: unknown = oldRows.find(candidate => candidate && typeof candidate === 'object' && Reflect.get(candidate, 'id') === row.id)
      check(old, row)
      if (key === 'edges' && old && typeof old === 'object') {
        const guide = Reflect.get(row, 'guide'), oldGuide: unknown = Reflect.get(old, 'guide'); check(oldGuide, guide)
        if (oldGuide && typeof oldGuide === 'object' && guide && typeof guide === 'object') check(Reflect.get(oldGuide, 'direction'), Reflect.get(guide, 'direction'))
      }
    }
  }
}
