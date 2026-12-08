import { useState, type ReactNode } from 'react';
import './tokens.css';
import './components.css';
import { CategoryAdd, CategoryAddMenu, CategoryItem, CategoryNameInput, MenuItem, NavItem, SubNav, TopBar } from './components/Navigation';
import { IconFlag, IconInfo, IconRoute, IconStar } from './icons';
import { TRANSPORT_TYPES, type TransportType } from './screens/TransportScreen';

export type AdminMenu = 'home' | 'exits' | 'transport' | 'facilities';

export interface NavCategory {
  id: string;
  name: string;
  count: number;
}

export interface AdminShellProps {
  menu: AdminMenu;
  openMenus: ReadonlySet<AdminMenu>;
  onMenu: (m: AdminMenu) => void;
  facilityCategories: NavCategory[];
  transportCategories: NavCategory[];
  selectedCategoryId: string | null;
  onCategory: (menu: AdminMenu, id: string) => void;
  onAddFacilityCategory: () => void;
  /** 교통수단 분류 추가: 유형 고르기 → 이름 입력 → Enter */
  onCreateTransportCategory: (type: TransportType, name: string) => void;
  saveLabel: string;
  saveError?: boolean;
  unsavedCount: number;
  onSave: () => void;
  onBackup: () => void;
  children: ReactNode;
}

/** 공통 레이아웃: Top Bar + Sub Nav(MENU · 기본정보 · 출입구 · 교통수단 · 편의시설 분류) + 콘텐츠 */
export function AdminShell(p: AdminShellProps) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [adding, setAdding] = useState<TransportType | null>(null);
  const selected = (m: AdminMenu, id: string) => p.menu === m && id === p.selectedCategoryId;
  return (
    <div className="adm adm-page">
      <TopBar saveLabel={p.saveLabel} saveError={p.saveError ?? false} unsavedCount={p.unsavedCount} onSave={p.onSave} onBackup={p.onBackup} />
      <div className="adm-body">
        <SubNav>
          <NavItem icon={<IconInfo />} label="기본정보" active={p.menu === 'home'} onClick={() => p.onMenu('home')} />
          {/* TODO(stage): 출입구 하위 목록은 출입구 단계에서 연결 */}
          <NavItem icon={<IconFlag />} label="출입구" active={p.menu === 'exits'} onClick={() => p.onMenu('exits')} />
          <NavItem icon={<IconRoute />} label="교통수단" expandable open={p.openMenus.has('transport')} onClick={() => p.onMenu('transport')} />
          {p.openMenus.has('transport') && (
            <ul className="category-list">
              {p.transportCategories.map((c) => (
                <CategoryItem key={c.id} name={c.name} count={c.count} selected={!adding && selected('transport', c.id)} onClick={() => p.onCategory('transport', c.id)} />
              ))}
              {adding && (
                <CategoryNameInput
                  initial={TRANSPORT_TYPES.find((t) => t.type === adding)!.newName}
                  onSubmit={(name) => {
                    p.onCreateTransportCategory(adding, name);
                    setAdding(null);
                  }}
                  onCancel={() => setAdding(null)}
                />
              )}
              <CategoryAddMenu label="추가" open={typeMenuOpen} onOpenChange={setTypeMenuOpen}>
                {TRANSPORT_TYPES.map((t) => (
                  <MenuItem
                    key={t.type}
                    title={t.title}
                    description={t.description}
                    onClick={() => {
                      setTypeMenuOpen(false);
                      setAdding(t.type);
                    }}
                  />
                ))}
              </CategoryAddMenu>
            </ul>
          )}
          <NavItem icon={<IconStar />} label="편의시설 분류" expandable open={p.openMenus.has('facilities')} onClick={() => p.onMenu('facilities')} />
          {p.openMenus.has('facilities') && (
            <ul className="category-list">
              {p.facilityCategories.map((c) => (
                <CategoryItem key={c.id} name={c.name} count={c.count} selected={selected('facilities', c.id)} onClick={() => p.onCategory('facilities', c.id)} />
              ))}
              {/* TODO(contract): 편의시설 분류 추가 — v1.1 Category 쓰기 명령 없음 */}
              <CategoryAdd label="추가" onClick={p.onAddFacilityCategory} />
            </ul>
          )}
        </SubNav>
        <main className="adm-main">{p.children}</main>
      </div>
    </div>
  );
}
