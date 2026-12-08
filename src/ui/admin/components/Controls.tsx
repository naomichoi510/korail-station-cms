import { useEffect, useRef, type InputHTMLAttributes } from 'react';

/** Figma `Checkbox` — State Default·Checked (헤더는 일부 선택 시 indeterminate) */
export function Checkbox({ checked, indeterminate = false, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);
  return <input ref={ref} type="checkbox" className="checkbox" checked={checked} aria-label={label} onChange={(e) => onChange(e.target.checked)} />;
}

/** Figma `Toggle` — State On·Off, 32×18 */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />;
}

/** Figma `Status Badge` — Status Active(운영 중) · Inactive(점검 중·운영 종료) */
export function StatusBadge({ status, label }: { status: 'active' | 'inactive'; label: string }) {
  return (
    <span className={`status-badge status-badge--${status}`}>
      <span className="dot" />
      {label}
    </span>
  );
}

/** Figma `Filter Chip` — State Selected·Default, Label·Count */
export function FilterChip({ label, count, selected, onClick, tone = 'solid' }: { label: string; count?: number; selected: boolean; onClick: () => void; tone?: 'solid' | 'soft' }) {
  return (
    <button type="button" className={`filter-chip${tone === 'soft' ? ' filter-chip--soft' : ''}${selected ? ' filter-chip--selected' : ''}`} aria-pressed={selected} onClick={onClick}>
      <span className="filter-chip__label">{label}</span>
      {count !== undefined && <span className="filter-chip__count">{count}</span>}
    </button>
  );
}

/** Figma `Search Field` — Placeholder */
export function SearchField({ size = 'm', ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> & { size?: 'm' | 's' }) {
  return <input type="search" className={`search-field${size === 's' ? ' search-field--s' : ''}`} {...rest} />;
}

/** Figma `Input` — Size S·M × State Placeholder·Filled·Focus·ReadOnly */
export function Input({ size = 'm', className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { size?: 'm' | 's' }) {
  return <input className={`input input--${size}${className ? ` ${className}` : ''}`} {...rest} />;
}
