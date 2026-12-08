import type { ReactNode } from 'react';
import { IconArrowRight18, IconClock20 } from '../icons';

/** Figma `Module Bar` — 바로가기 카드 3개를 가로로 (간격 14) */
export function ModuleBar({ children }: { children: ReactNode }) {
  return (
    <nav className="module-bar" aria-label="바로가기">
      {children}
    </nav>
  );
}

/** Figma `Module` — 아이콘 타일 + 제목 + 설명 + → (State Default·Pressed). 카드 전체가 클릭 영역 */
export function Module({ icon, title, description, pressed = false, onClick }: { icon: ReactNode; title: string; description: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`module${pressed ? ' module--pressed' : ''}`} onClick={onClick}>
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
export function InfoCard({ label, value, icon = <IconClock20 /> }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="info-card">
      <span className="info-card__icon">{icon}</span>
      <div className="info-card__texts">
        <p className="info-card__label t-body-14-medium">{label}</p>
        <p className={`info-card__value t-title-16-semibold${value ? '' : ' info-card__value--empty'}`}>{value || '—'}</p>
      </div>
    </div>
  );
}
