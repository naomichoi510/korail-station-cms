import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { IconChevronDown12, IconChevronLeft16, IconChevronRight16 } from '../icons';
import { useTruncationTooltip } from './Tooltip';

/** Figma `Table Toolbar` — 검색 · 필터 칩 · (오른쪽) + 추가 · – 삭제 */
export function TableToolbar({ left, actions }: { left: ReactNode; actions: ReactNode }) {
  return (
    <div className="table-toolbar">
      {left}
      <span className="table-toolbar__spacer" />
      <div className="table-toolbar__actions">{actions}</div>
    </div>
  );
}

/** Figma `Table Row` — State Header·Default(·Hover·Editing은 칸 상태로 표현) */
export function TableRow({ header = false, compact = false, highlight = false, variant, children, onClick, label }: { header?: boolean; compact?: boolean; highlight?: boolean; variant?: 'store'; children: ReactNode; onClick?: () => void; label?: string }) {
  const cls = `table-row ${header ? 'table-row--header' : 'table-row--default'}${compact ? ' table-row--compact' : ''}${highlight ? ' table-row--highlight' : ''}${variant ? ` table-row--${variant}` : ''}`;
  return (
    <div className={cls} role="row" aria-label={label} onClick={onClick} tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? event => {
        if (event.currentTarget !== event.target || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        onClick();
      } : undefined} style={onClick ? { cursor: 'pointer' } : undefined}>
      {children}
    </div>
  );
}

export function TableCell({ width, kind, children, header = false }: { width?: number; kind?: 'checkbox' | 'fill'; children?: ReactNode; header?: boolean }) {
  // 폭은 Figma 값을 기준(basis)으로 두고, 창이 좁으면 비율대로 줄어듭니다(가로 스크롤 없음).
  const style: CSSProperties | undefined = width ? { flex: `0 1 ${width}px` } : undefined;
  return (
    <div className={`table-cell${kind ? ` table-cell--${kind}` : ''}`} style={style} role={header ? 'columnheader' : 'cell'}>
      {children}
    </div>
  );
}

export type CellFieldType = 'text' | 'select' | 'readonly';

interface TableCellFieldProps {
  label: string;
  value: string;
  type: CellFieldType;
  editing: boolean;
  changed?: boolean;
  bold?: boolean;
  muted?: boolean;
  placeholder?: string;
  onStartEdit?: () => void;
  /** 글자 칸: Enter 또는 칸 바깥 클릭으로 반영 */
  onCommit?: (value: string) => void;
  /** Esc 또는 선택 칸 닫기 */
  onCancel?: () => void;
  /** 선택 칸: 편집 중일 때 칸 바로 아래 뜨는 드롭다운 */
  dropdown?: ReactNode;
  /** 값 검사 실패(예: 지도 링크 형식) — 빨간 테두리 */
  invalid?: boolean;
}

/**
 * Figma `Table Cell Field` — Type Text·Select × State Default·Focused·Changed.
 * 한 번 클릭하면 그 칸만 편집(한 번에 한 칸). 값은 항상 한 줄, 넘치면 말줄임 + hover 툴팁.
 */
export function TableCellField({ label, value, type, editing, changed = false, bold = false, muted = false, placeholder, onStartEdit, onCommit, onCancel, dropdown, invalid = false }: TableCellFieldProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const shown = value || placeholder || '';
  const tip = useTruncationTooltip(value, editing || !value);

  // 선택 칸: 칸 바깥 클릭으로 닫기
  useEffect(() => {
    if (!editing || type !== 'select') return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) onCancel?.();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [editing, type, onCancel]);

  const cls = [
    'cell-field',
    bold && 'cell-field--bold',
    muted && 'cell-field--muted',
    !value && 'cell-field--placeholder',
    type === 'readonly' && 'cell-field--readonly',
    editing && 'cell-field--focused',
    invalid && 'cell-field--invalid',
  ]
    .filter(Boolean)
    .join(' ');

  if (editing && type === 'text') {
    return (
      <div className={cls} ref={boxRef}>
        <CellTextInput label={label} initial={value} onCommit={(v) => onCommit?.(v)} onCancel={() => onCancel?.()} />
      </div>
    );
  }

  const content = (
    <>
      {changed && !editing && <span className="dot" aria-label="저장 전 변경" />}
      <span className="cell-field__value" data-truncate>
        {shown}
      </span>
      {type === 'select' && <IconChevronDown12 className="cell-field__chevron" />}
    </>
  );

  if (type === 'readonly') {
    return (
      <div className={cls} aria-label={label} {...tip.handlers}>
        {content}
        {tip.node}
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%' }} ref={boxRef} onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}>
      <button type="button" className={cls} aria-label={`${label}: ${value || '없음'}`} aria-haspopup={type === 'select' ? 'listbox' : undefined} aria-expanded={type === 'select' ? editing : undefined} onClick={() => (editing ? onCancel?.() : onStartEdit?.())} {...tip.handlers}>
        {content}
      </button>
      {tip.node}
      {editing && dropdown}
    </div>
  );
}

/** 편집 시작할 때 값으로 초기화되는 입력칸 (편집마다 새로 마운트) */
function CellTextInput({ label, initial, onCommit, onCancel }: { label: string; initial: string; onCommit: (v: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial);
  const done = useRef(false);
  const finish = (fn: () => void) => {
    if (done.current) return;
    done.current = true;
    fn();
  };
  return (
    <input
      className="cell-field__input"
      aria-label={label}
      value={draft}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(() => onCommit(draft))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(() => onCommit(draft));
        if (e.key === 'Escape') finish(onCancel);
      }}
    />
  );
}

/** Figma `Pagination` + `Page Button` — 한 페이지 10개 고정, 번호만 */
export function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (p: number) => void }) {
  const pages = Array.from({ length: Math.max(1, pageCount) }, (_, i) => i + 1);
  return (
    <nav className="pagination" aria-label="페이지">
      <button type="button" className="page-button" disabled={page <= 1} aria-label="이전 페이지" onClick={() => onChange(page - 1)}>
        <IconChevronLeft16 />
      </button>
      {pages.map((p) => (
        <button key={p} type="button" className={`page-button${p === page ? ' page-button--current' : ''}`} aria-current={p === page ? 'page' : undefined} onClick={() => onChange(p)}>
          {p}
        </button>
      ))}
      <button type="button" className="page-button" disabled={page >= pages.length} aria-label="다음 페이지" onClick={() => onChange(page + 1)}>
        <IconChevronRight16 />
      </button>
    </nav>
  );
}

/** 빈 상태: 아이콘 + "아직 등록된 OO가 없어요" + 안내 */
export function TableEmpty({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <div className="table-empty">
      <div className="table-empty__icon">{icon}</div>
      <p className="table-empty__title t-body-13-bold">{title}</p>
      <p className="table-empty__desc t-label-12-regular">{description}</p>
    </div>
  );
}
