import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmDeleteModal } from './ConfirmDelete';
import { CategoryNameInput, MenuItem } from './Navigation';

/** 받침 유무에 따라 을/를 */
const withObject = (w: string) => {
  const code = w.charCodeAt(w.length - 1) - 0xac00;
  return `${w}${code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를'}`;
};

export interface CategoryListItem {
  id: string;
  name: string;
  count: number;
}

interface CategoryListProps {
  /** 목록 이름(접근성) 겸 삭제 확인 문구의 단위 — 예: 출입구, 분류 */
  unit: string;
  items: CategoryListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
  /** 목록 아래 `+ 추가`, 새 이름 입력칸 */
  children?: ReactNode;
}

/**
 * 사이드바 하위 목록(출입구 · 교통수단 · 편의시설 분류 공통).
 * - 끌어서 순서 변경 (손잡이 ⋮⋮ 또는 항목 전체)
 * - 오른쪽 클릭 → 이름 변경 · 삭제 메뉴 (Figma `Menu Item`)
 * - 더블클릭 → 이름 바로 고치기
 * TODO(contract): v1.1에 Category 쓰기 명령·출입구 데이터가 없어 지금은 화면에서만 바뀝니다(저장 안 됨).
 */
export function CategoryList(p: CategoryListProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean } | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof MouseEvent && menuRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null);
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const drop = () => {
    if (dragId && dropAt && dragId !== dropAt.id) {
      const ids = p.items.map((i) => i.id).filter((id) => id !== dragId);
      const at = ids.indexOf(dropAt.id) + (dropAt.after ? 1 : 0);
      ids.splice(at, 0, dragId);
      p.onReorder(ids);
    }
    setDragId(null);
    setDropAt(null);
  };
  const target = deleting ? p.items.find((i) => i.id === deleting) : null;

  return (
    <>
      <ul className="category-list" aria-label={`${p.unit} 목록`}>
        {p.items.map((c) =>
          renaming === c.id ? (
            <CategoryNameInput
              key={c.id}
              initial={c.name}
              count={c.count}
              label={`${c.name} 새 이름`}
              onSubmit={(name) => {
                if (name !== c.name) p.onRename(c.id, name);
                setRenaming(null);
              }}
              onCancel={() => setRenaming(null)}
            />
          ) : (
            <li
              key={c.id}
              draggable
              className={`category-list__item${dragId === c.id ? ' category-list__item--dragging' : ''}${dropAt?.id === c.id && dragId !== c.id ? (dropAt.after ? ' category-list__item--drop-after' : ' category-list__item--drop-before') : ''}`}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', c.id);
                setDragId(c.id);
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                setDropAt({ id: c.id, after: e.clientY > r.top + r.height / 2 });
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop();
              }}
              onDragEnd={() => (setDragId(null), setDropAt(null))}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ id: c.id, x: e.clientX, y: e.clientY });
              }}
            >
              <button
                type="button"
                className={`category-item t-body-13-medium${p.selectedId === c.id ? ' category-item--selected' : ''}`}
                aria-current={p.selectedId === c.id ? 'page' : undefined}
                onClick={() => p.onSelect(c.id)}
                onDoubleClick={() => setRenaming(c.id)}
              >
                <span className="category-item__handle" aria-hidden="true">
                  ⋮⋮
                </span>
                <span className="category-item__name">{c.name}</span>
                <span className="category-item__count t-label-12-medium">{c.count}</span>
              </button>
            </li>
          ),
        )}
        {p.children}
      </ul>
      {menu && (
        <ul ref={menuRef} className="menu menu--context" role="menu" aria-label={`${p.items.find((i) => i.id === menu.id)?.name ?? ''} 메뉴`} style={{ left: menu.x, top: menu.y }}>
          <MenuItem title="이름 변경" onClick={() => (setRenaming(menu.id), setMenu(null))} />
          <MenuItem title="삭제" danger onClick={() => (setDeleting(menu.id), setMenu(null))} />
        </ul>
      )}
      {target && (
        <ConfirmDeleteModal
          title={`'${target.name}' ${withObject(p.unit)} 삭제할까요?`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            p.onDelete(target.id);
            setDeleting(null);
          }}
        />
      )}
    </>
  );
}
