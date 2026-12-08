import { useState } from 'react';
import { recordReview, reviewRows } from '../../domain/editor/reviews';
import type { CommandResult, StationWorkspace } from '../../domain/editor/state';

export function RecordReviews({ ws, apply }: { ws: StationWorkspace; apply: (r: CommandResult) => boolean }) {
  const [selection, setSelection] = useState('');
  const rows = reviewRows(ws);
  const selected = rows.find(row => row.key === selection);
  const row = selected?.row;

  return <section className="stack" aria-label="자료 검증 기록">
    <h2>자료 검증 기록</h2>
    <p>실제 확인한 자료에만 기록하세요. 공개본에는 근거 코드가 포함됩니다. 개인 정보와 승인 원문은 별도 보관하세요.</p>
    <label>기록할 자료<select value={selection} onChange={e => setSelection(e.target.value)}>
      <option value="">선택</option>
      {rows.map(item => <option key={item.key} value={item.key}>{item.label} · {item.missing?.length ? '필수 문구 입력 필요' : item.row.verification.status === 'verified' ? '확인 기록 있음' : '미검증'}</option>)}
    </select></label>
    {selected?.missing?.length ? <p role="status">검증 전 입력 필요 · {selected.missing.join(' · ')}. QR·목적지·메뉴에서 수정하세요.</p>
      : selected && row && <form className="stack" key={`${selected.key}:${row.revision}`} onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      apply(recordReview(ws, selected.key, row.revision, {
        reference: String(form.get('reference') ?? ''), verifiedAt: String(form.get('verifiedAt') ?? ''),
        mediaApproval: String(form.get('assetApproval') ?? '') || null, eligible: form.get('eligible') === 'on',
      }));
    }}>
      <p>현재 자료 revision <code>{row.revision}</code></p>
      <label>현장 검증 근거 코드<input name="reference" required maxLength={96} defaultValue={row.verification.evidence?.reference} /></label>
      <label>실제 확인 일시 (ISO 8601, 시간대 포함)<input name="verifiedAt" required defaultValue={row.verification.evidence?.verifiedAt} /></label>
      {'usageApproval' in row && <label>자료 사용 승인 코드<input name="assetApproval" maxLength={96}
        defaultValue={row.usageApproval.evidenceRef ?? ''} /></label>}
      <label className="check"><input type="checkbox" name="eligible" defaultChecked={!row.developmentOnly} />이 자료를 운영 후보로 분류</label>
      <button type="submit">검증 기록을 로컬 초안에 적용</button>
    </form>}
  </section>;
}
