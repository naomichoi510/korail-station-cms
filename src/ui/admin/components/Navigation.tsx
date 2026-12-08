import type { ReactNode } from 'react';
import logoUrl from '../assets/korail-logo.svg';
import { IconCheckCircle14, IconChevronDown14, IconPlus14 } from '../icons';
import { Button } from './Button';

/** Figma `Save State` — "이 브라우저에 저장됨 HH:MM" */
export function SaveState({ label, error = false }: { label: string; error?: boolean }) {
  return (
    <span className={`save-state t-label-12-regular${error ? ' save-state--error' : ''}`} role="status">
      {!error && <IconCheckCircle14 />}
      {label}
    </span>
  );
}

/** Figma `Top Bar` — 로고 + 제목 / (저장 안 된 변경 N건) 저장 상태 · 저장 · 백업 */
export function TopBar({ saveLabel, saveError = false, unsavedCount, onSave, onBackup }: { saveLabel: string; saveError?: boolean; unsavedCount: number; onSave: () => void; onBackup: () => void }) {
  return (
    <header className="top-bar">
      <div className="top-bar__brand">
        <img src={logoUrl} alt="KORAIL" />
        <span className="top-bar__title">길안내 관리자 시스템</span>
      </div>
      <div className="top-bar__actions">
        {unsavedCount > 0 && (
          <span className="unsaved-badge t-label-12-bold">
            <span className="dot" />
            저장 안 된 변경 {unsavedCount}건
          </span>
        )}
        <SaveState label={saveLabel} error={saveError} />
        {/* 명세 순서는 백업 → 저장이지만 Figma 화면(558:7003)은 저장 → 백업 순서라 Figma를 따릅니다. */}
        <Button variant="primary" size="m" onClick={onSave} disabled={unsavedCount === 0} style={{ width: 103 }}>
          저장
        </Button>
        <Button variant="secondary" size="s" onClick={onBackup}>
          백업
        </Button>
      </div>
    </header>
  );
}

/** Figma `Nav Item` */
export function NavItem({ icon, label, open = false, active = false, expandable = false, onClick }: { icon: ReactNode; label: string; open?: boolean; active?: boolean; expandable?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`nav-item t-body-13-medium${open ? ' nav-item--open' : ''}${active ? ' nav-item--active' : ''}`} aria-expanded={expandable ? open : undefined} aria-current={active ? 'page' : undefined} onClick={onClick}>
      {icon}
      <span className="nav-item__label">{label}</span>
      {expandable && <IconChevronDown14 style={{ transform: open ? 'none' : 'rotate(-90deg)' }} />}
    </button>
  );
}

/** Figma `Category Item` — 끌기 손잡이 + 이름 + 개수 */
export function CategoryItem({ name, count, selected, onClick }: { name: string; count: number; selected: boolean; onClick: () => void }) {
  // TODO(spec): 드래그 순서 변경, ⋯ 메뉴(이름 변경·삭제), 더블클릭 이름 수정 — v1.1 Category에 쓰기 명령이 없어 화면만 둡니다.
  return (
    <li>
      <button type="button" className={`category-item t-body-13-medium${selected ? ' category-item--selected' : ''}`} aria-current={selected ? 'page' : undefined} onClick={onClick}>
        <span className="category-item__handle" aria-hidden="true">⋮⋮</span>
        <span className="category-item__name">{name}</span>
        <span className="category-item__count t-label-12-medium">{count}</span>
      </button>
    </li>
  );
}

export function CategoryAdd({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="category-add t-label-12-medium" onClick={onClick}>
        <IconPlus14 />
        {label}
      </button>
    </li>
  );
}

/** Figma `Sub Nav` — MENU + 메뉴 4개 */
export function SubNav({ children }: { children: ReactNode }) {
  return (
    <nav className="sub-nav" aria-label="메뉴">
      <p className="sub-nav__menu t-body-14-bold">MENU</p>
      {children}
    </nav>
  );
}

/** Figma `Page Title` — 제목 + 개수 배지 (+ 분류 ID) */
export function PageTitle({ title, count, code }: { title: string; count?: number; code?: string }) {
  return (
    <div className="page-title">
      <h1 className="t-heading-24-bold" style={{ margin: 0 }}>{title}</h1>
      {count !== undefined && <span className="page-title__count t-label-12-bold">{count}</span>}
      {code && <span className="page-title__code t-label-12-regular">{code}</span>}
    </div>
  );
}
