import { Button } from './Button';
import { Scrim } from './Photo';

/** 체크한 행 삭제 확인 — 편의시설·교통수단 표와 출입구 '주변 가볼만한 곳' 표가 같이 씀 */
export function ConfirmDeleteModal({ unit, count, title, onCancel, onConfirm }: { unit?: string; count?: number; title?: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Scrim onClose={onCancel}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title" style={{ width: 400 }}>
        {/* TODO(spec): 일괄 삭제 확인 문구 미정 */}
        <h2 id="del-title" className="modal__title t-title-16-bold">
          {title ?? `${unit ?? ''} ${count ?? 0}개를 삭제할까요?`}
        </h2>
        <div className="modal__footer" style={{ justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            삭제
          </Button>
        </div>
      </div>
    </Scrim>
  );
}
