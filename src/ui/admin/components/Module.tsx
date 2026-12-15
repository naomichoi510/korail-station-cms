import type { ReactNode } from 'react';
import { IconArrowRight18, IconClock20 } from '../icons';

/** Figma `Module Bar` — 바로가기 카드를 3칸 격자에 (간격 14). 경로 미리보기를 숨겨도 카드 폭은 그대로 */
export function ModuleBar({ children }: { children: ReactNode }) {
  return (
    <nav className="module-bar" aria-label="바로가기">
      {children}
    </nav>
  );
}

/** Figma `Module` — 아이콘 타일 + 제목 + 설명 + → (State Default·Pressed). 카드 전체가 클릭 영역 */
export function Module({ icon, title, description, pressed = false, disabled = false, disabledHint, onClick }: { icon: ReactNode; title: string; description: string; pressed?: boolean; disabled?: boolean; disabledHint?: string; onClick: () => void }) {
  return (
    <button type="button" className={`module${pressed ? ' module--pressed' : ''}${disabled ? ' module--disabled' : ''}`} aria-disabled={disabled || undefined} title={disabled ? disabledHint : undefined} onClick={disabled ? undefined : onClick}>
      <span className="module__tile">{icon}</span>
      <span className="module__texts">
        <span className="module__title t-title-16-bold">{title}</span>
        <span className="module__desc t-body-13-regular">{description}</span>
      </span>
      <IconArrowRight18 className="module__arrow" />
    </button>
  );
}

/** Figma `Info Card` — 회색 타일: 아이콘 + 항목 이름(Body/14 Medium) + 값(Title/16 SemiBold) */
export function InfoCard({
  label,
  value,
  icon = <IconClock20 />,
  editValue,
  unavailable = false,
  english,
  autoFocus = false,
  onEditChange,
  onEditKey,
  onDoubleClick,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
  /** 있으면 값 자리에 입력칸 (역 운영 정보 `수정` 중) */
  editValue?: string;
  unavailable?: boolean;
  english?: { value: string; onChange: (value: string) => void };
  autoFocus?: boolean;
  onEditChange?: (v: string) => void;
  onEditKey?: (key: string) => void;
  /** 값 더블클릭 → 그 카드 편집 시작 (시설 표와 같은 방식) */
  onDoubleClick?: () => void;
}) {
  const editing = editValue !== undefined;
  return (
    <div className={`info-card${editing ? ' info-card--editing' : ''}${onDoubleClick ? ' info-card--editable' : ''}`} onDoubleClick={onDoubleClick}
      title={onDoubleClick ? '더블클릭해서 고치기' : undefined}>
      <span className="info-card__icon">{icon}</span>
      <div className="info-card__texts">
        <p className="info-card__label t-body-14-medium">{label}</p>
        {editing ? (
          <input
            className="info-card__input t-title-16-semibold"
            aria-label={english ? `${label} 한국어` : label}
            value={editValue}
            placeholder="예: 05:00 - 24:00"
            autoFocus={autoFocus}
            onChange={(e) => onEditChange?.(e.target.value)}
            onKeyDown={(e) => { if (!e.nativeEvent.isComposing) onEditKey?.(e.key); }}
          />
        ) : (
          <p className={`info-card__value t-title-16-semibold${unavailable ? ' info-card__value--unavailable' : value ? '' : ' info-card__value--empty'}`}>{unavailable ? '등록 미지원' : value || '—'}</p>
        )}
        {english && <label className="info-card__translation">
          영어
          <input className="info-card__input t-title-16-semibold" aria-label={`${label} 영어`} lang="en"
            value={english.value} onChange={e => english.onChange(e.target.value)}
            onKeyDown={e => { if (!e.nativeEvent.isComposing) onEditKey?.(e.key); }} />
        </label>}
      </div>
    </div>
  );
}
