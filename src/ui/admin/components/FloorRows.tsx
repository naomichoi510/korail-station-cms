import { useEffect, useRef, useState } from 'react';
import { IconPlus14 } from '../icons';
import type { FloorMenuAction } from '../screens/MapEditScreen';

const MENU: { action: FloorMenuAction; label: string; danger?: boolean }[] = [
  { action: 'edit', label: '층 정보 수정' },
  { action: 'replace-svg', label: '지도 SVG 교체' },
  { action: 'replace-plan', label: '평면도 교체' },
  { action: 'delete', label: '층 삭제', danger: true },
];

/** Figma `Floor Row` 목록 + `+ 층 추가` + 층 메뉴(558:7713). 지도 편집기 도구 패널과 같은 모양 */
export function FloorRows({
  floors,
  selectedId,
  onSelect,
  onAdd,
  onMenu,
  workspace = false,
}: {
  floors: { id: string; name: string }[];
  selectedId: string;
  workspace?: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onMenu: (id: string, action: FloorMenuAction) => void;
}) {
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; trigger: HTMLButtonElement } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        menu.trigger.focus();
      } else if (menuRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    menuRef.current?.querySelector('button')?.focus();
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [menu]);
  return (
    <section className="floor-rows" aria-label="층">
      <div className="floor-rows__head">
        <h2 className="t-label-12-medium">층</h2>
        <button type="button" className="floor-rows__add t-label-12-medium" onClick={onAdd}>
          <IconPlus14 />층 추가
        </button>
      </div>
      <div className="floor-rows__list" role="group" aria-label="층 목록">
        {floors.map((f) => (
          <div key={f.id} className={f.id === selectedId ? 'floor-row is-selected' : 'floor-row'}>
            <button className="floor-row__select" type="button" aria-pressed={f.id === selectedId} onClick={() => onSelect(f.id)}>
              <span className="floor-row__name">{f.name}</span>
              <span className="floor-row__code t-label-12-regular">{f.id}</span>
            </button>
            <button
              type="button"
              className="floor-row__kebab"
              aria-label={`${f.name} 메뉴`} aria-haspopup="menu" aria-expanded={menu?.id === f.id}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setMenu(menu?.id === f.id ? null : { id: f.id, x: r.right + 6,
                  y: Math.min(r.top, window.innerHeight - (workspace ? 125 : 160)), trigger: e.currentTarget });
              }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="3" r="1.2" fill="currentColor" />
                <circle cx="7" cy="7" r="1.2" fill="currentColor" />
                <circle cx="7" cy="11" r="1.2" fill="currentColor" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      {menu && (
        <div ref={menuRef} className="menu menu--context" role="menu" style={{ left: menu.x, top: menu.y }}>
          {MENU.filter(m => !workspace || m.action !== 'replace-plan').map((m) => (
            <button
              key={m.action}
              type="button"
              role="menuitem"
              className={m.danger ? 'menu-item menu-item--danger' : 'menu-item'}
              onClick={() => {
                menu.trigger.focus();
                setMenu(null);
                onMenu(menu.id, m.action);
              }}
            >
              <span className="menu-item__title t-body-13-medium">{m.label}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
