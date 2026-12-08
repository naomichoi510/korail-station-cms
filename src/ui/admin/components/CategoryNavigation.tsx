import { useState } from 'react';
import { TRANSPORT_TYPES, type TransportType } from '../screens/TransportScreen';
import { CategoryList, type CategoryListItem } from './CategoryList';
import { CategoryAdd, CategoryAddMenu, CategoryNameInput, MenuItem } from './Navigation';

type Group = 'exits' | 'transport' | 'facilities';
type Props = {
  group: Group;
  items: CategoryListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string, type?: TransportType) => boolean | void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onReorder: (ids: string[]) => void;
};

/** 시안의 추가 방식과 하위 목록 조작을 데모·실제 관리자 화면에서 공유합니다. */
export function CategoryNavigation({ group, selectedId, onCreate, ...list }: Props) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [creating, setCreating] = useState<{ initial: string; type?: TransportType } | null>(null);
  const exits = group === 'exits';
  return <CategoryList {...list} unit={exits ? '출입구' : '분류'} selectedId={creating ? null : selectedId}>
    {creating && <CategoryNameInput initial={creating.initial} label={exits ? '새 출입구 이름' : '새 분류 이름'} submitOnBlur={false}
      onSubmit={name => {
        if (onCreate(name, creating.type) === false) return false;
        setCreating(null);
      }} onCancel={() => setCreating(null)} />}
    {group === 'transport' ? <CategoryAddMenu label="추가" open={typeMenuOpen} onOpenChange={setTypeMenuOpen}>
      {TRANSPORT_TYPES.map(type => <MenuItem key={type.type} title={type.title} description={type.description} onClick={() => {
        setTypeMenuOpen(false);
        setCreating({ initial: type.newName, type: type.type });
      }} />)}
    </CategoryAddMenu> : <CategoryAdd label="추가" onClick={() => setCreating({ initial: exits ? '새 출입구' : '새 분류' })} />}
  </CategoryList>;
}
