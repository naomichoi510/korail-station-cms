import type { ReactNode } from 'react';
import './tokens.css';
import './components.css';
import { CategoryAdd, CategoryItem, NavItem, SubNav, TopBar } from './components/Navigation';
import { IconFlag, IconInfo, IconRoute, IconStar } from './icons';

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
  selectedCategoryId: string | null;
  onCategory: (id: string) => void;
  onAddFacilityCategory: () => void;
  saveLabel: string;
  saveError?: boolean;
  unsavedCount: number;
  onSave: () => void;
  onBackup: () => void;
  children: ReactNode;
}

/** 공통 레이아웃: Top Bar + Sub Nav(MENU · 기본정보 · 출입구 · 교통수단 · 편의시설 분류) + 콘텐츠 */
export function AdminShell(p: AdminShellProps) {
  return (
    <div className="adm adm-page">
      <TopBar saveLabel={p.saveLabel} saveError={p.saveError ?? false} unsavedCount={p.unsavedCount} onSave={p.onSave} onBackup={p.onBackup} />
      <div className="adm-body">
        <SubNav>
          <NavItem icon={<IconInfo />} label="기본정보" active={p.menu === 'home'} onClick={() => p.onMenu('home')} />
          {/* TODO(stage): 출입구·교통수단 하위 목록은 다음 단계에서 연결 */}
          <NavItem icon={<IconFlag />} label="출입구" active={p.menu === 'exits'} onClick={() => p.onMenu('exits')} />
          <NavItem icon={<IconRoute />} label="교통수단" active={p.menu === 'transport'} onClick={() => p.onMenu('transport')} />
          <NavItem icon={<IconStar />} label="편의시설 분류" expandable open={p.openMenus.has('facilities')} onClick={() => p.onMenu('facilities')} />
          {p.openMenus.has('facilities') && (
            <ul className="category-list">
              {p.facilityCategories.map((c) => (
                <CategoryItem key={c.id} name={c.name} count={c.count} selected={p.menu === 'facilities' && c.id === p.selectedCategoryId} onClick={() => p.onCategory(c.id)} />
              ))}
              <CategoryAdd label="분류 추가" onClick={p.onAddFacilityCategory} />
            </ul>
          )}
        </SubNav>
        <main className="adm-main">{p.children}</main>
      </div>
    </div>
  );
}
