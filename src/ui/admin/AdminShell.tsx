import { useState, type ReactNode } from 'react';
import './tokens.css';
import './components.css';
import { CategoryList } from './components/CategoryList';
import { CategoryAdd, CategoryAddMenu, CategoryNameInput, MenuItem, NavItem, SubNav, TopBar } from './components/Navigation';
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
  /** 출입구 목록 (count = 연결된 버스·주차장 + 주변 가볼만한 곳 수) */
  exits: NavCategory[];
  onCreateExit: (name: string) => void;
  facilityCategories: NavCategory[];
  transportCategories: NavCategory[];
  selectedCategoryId: string | null;
  onCategory: (menu: AdminMenu, id: string) => void;
  onCreateFacilityCategory: (name: string) => void;
  /** 교통수단 분류 추가: 유형 고르기 → 이름 입력 → Enter */
  onCreateTransportCategory: (type: TransportType, name: string) => void;
  /** 세 목록 공통: 이름 변경 · 삭제 · 순서 변경 */
  onRenameCategory: (menu: AdminMenu, id: string, name: string) => void;
  onDeleteCategory: (menu: AdminMenu, id: string) => void;
  onReorderCategories: (menu: AdminMenu, ids: string[]) => void;
  saveLabel: string;
  saveError?: boolean;
  unsavedCount: number;
  onSave: () => void;
  onBackup: () => void;
  /** 로고를 누르면 기본정보로 */
  onHome?: () => void;
  /** 지도 편집 화면처럼 왼쪽 메뉴 없이 본문이 화면을 꽉 채울 때 (Figma 558:7599) */
  fullBleed?: boolean;
  children: ReactNode;
}

/** 공통 레이아웃: Top Bar + Sub Nav(MENU · 기본정보 · 출입구 · 교통수단 · 편의시설 분류) + 콘텐츠 */
export function AdminShell(p: AdminShellProps) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [adding, setAdding] = useState<TransportType | null>(null);
  const [addingExit, setAddingExit] = useState(false);
  const [addingFacility, setAddingFacility] = useState(false);
  const list = (m: AdminMenu, unit: string, items: NavCategory[], blockSelect: boolean, children: ReactNode) => (
    <CategoryList
      unit={unit}
      items={items}
      selectedId={p.menu === m && !blockSelect ? p.selectedCategoryId : null}
      onSelect={(id) => p.onCategory(m, id)}
      onRename={(id, name) => p.onRenameCategory(m, id, name)}
      onDelete={(id) => p.onDeleteCategory(m, id)}
      onReorder={(ids) => p.onReorderCategories(m, ids)}
    >
      {children}
    </CategoryList>
  );
  return (
    <div className="adm adm-page">
      <TopBar saveLabel={p.saveLabel} saveError={p.saveError ?? false} unsavedCount={p.unsavedCount} onSave={p.onSave} onBackup={p.onBackup} {...(p.onHome ? { onHome: p.onHome } : {})} />
      {p.fullBleed ? (
        <main className="adm-full">{p.children}</main>
      ) : (
        <div className="adm-body">
          <SubNav>
            <NavItem icon={<IconInfo />} label="기본정보" active={p.menu === 'home'} onClick={() => p.onMenu('home')} />
            {/* TODO(spec): Figma 558:7508은 출입구 목록을 '편의시설 분류' 아래에 그렸지만, 명세(사이드바 설명)대로 '출입구' 아래에 둠 — 미정 사항 확인 필요 */}
            <NavItem icon={<IconFlag />} label="출입구" expandable open={p.openMenus.has('exits')} onClick={() => p.onMenu('exits')} />
            {p.openMenus.has('exits') &&
              list(
                'exits',
                '출입구',
                p.exits,
                addingExit,
                <>
                  {addingExit && (
                    <CategoryNameInput
                      initial="새 출입구"
                      label="새 출입구 이름"
                      onSubmit={(name) => (p.onCreateExit(name), setAddingExit(false))}
                      onCancel={() => setAddingExit(false)}
                    />
                  )}
                  <CategoryAdd label="추가" onClick={() => setAddingExit(true)} />
                </>,
              )}
            <NavItem icon={<IconRoute />} label="교통수단" expandable open={p.openMenus.has('transport')} onClick={() => p.onMenu('transport')} />
            {p.openMenus.has('transport') &&
              list(
                'transport',
                '분류',
                p.transportCategories,
                !!adding,
                <>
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
                </>,
              )}
            <NavItem icon={<IconStar />} label="편의시설 분류" expandable open={p.openMenus.has('facilities')} onClick={() => p.onMenu('facilities')} />
            {p.openMenus.has('facilities') &&
              list(
                'facilities',
                '분류',
                p.facilityCategories,
                addingFacility,
                <>
                  {addingFacility && (
                    <CategoryNameInput
                      initial="새 분류"
                      onSubmit={(name) => (p.onCreateFacilityCategory(name), setAddingFacility(false))}
                      onCancel={() => setAddingFacility(false)}
                    />
                  )}
                  <CategoryAdd label="추가" onClick={() => setAddingFacility(true)} />
                </>,
              )}
          </SubNav>
          <main className="adm-main">{p.children}</main>
        </div>
      )}
    </div>
  );
}
