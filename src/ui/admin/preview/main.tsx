/**
 * 디자인 확인용 미리보기 페이지 (개발 서버 /src/ui/admin/preview/index.html).
 * 실제 앱(src/app)과 저장소·테스트에 연결되지 않습니다. 아래 데이터는 Figma 화면(558:7003)의 예시 값이며 실제 역 자료가 아닙니다.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminShell, type AdminMenu } from '../AdminShell';
import { FacilitiesScreen } from '../screens/FacilitiesScreen';
import type { FacilityRow } from '../data/facilityView';
import type { DropdownOption } from '../components/Dropdown';

const NODES: (DropdownOption & { floor: string })[] = [
  { id: 'EX-N006', title: '동측출입구 N006', meta: '2층', floor: '2층' },
  { id: 'EX-N011', title: '서측출입구 N011', meta: '2층', floor: '2층' },
  { id: 'EX-N014', title: '남측출입구 N014', meta: '1층', floor: '1층' },
  { id: 'EX-N021', title: '3층 맞이방 N021', meta: '3층', floor: '3층' },
];
const row = (id: string, name: string, node: string, hours: string, photo: string | null, extra: Partial<FacilityRow> = {}): FacilityRow => ({
  id, name, arrivalNodeId: node, hours, closedDays: ['연중무휴'], status: 'open', photo: photo ? { name: photo, url: null } : null, visible: true, ...extra,
});
const SAMPLE: FacilityRow[] = [
  row('T-01', '여객화장실(남)', 'EX-N006', '05:00 ~ 24:00', 'A-101_1층평면도.jpg'),
  row('T-02', '여객화장실(여)', 'EX-N006', '05:00 ~ 24:00', 'toilet_2F_east_female.jpg'),
  row('T-03', '장애인화장실', 'EX-N011', '05:00 ~ 24:00', null),
  row('T-04', '여객화장실(남)', 'EX-N011', '07:00 ~ 22:00', null, { status: 'maintenance', closedDays: ['월'], visible: false }),
  row('T-05', '여객화장실(여)', 'EX-N011', '07:00 ~ 22:00', 'IMG_20250312_화장실_남자_3층.png'),
  row('T-06', '장애인화장실', 'EX-N014', '05:00 ~ 24:00', null),
  row('T-07', '여객화장실(여)', 'EX-N014', '05:00 ~ 24:00', 'south_1F_female.jpg'),
  row('T-08', '장애인화장실', 'EX-N014', '05:00 ~ 24:00', null, { visible: false }),
  row('T-09', '가족화장실', 'EX-N021', '07:00 ~ 22:00', 'family_restroom_3F.jpg'),
  row('T-10', '여객화장실(남)', 'EX-N021', '07:00 ~ 22:00', '3F_male.jpg'),
  ...Array.from({ length: 14 }, (_, i) => row(`T-${11 + i}`, `화장실 예시 ${i + 1}`, 'EX-N021', '24시간', null)),
];
const CATEGORIES = [
  { id: 'DJN_001', name: '식당', rows: SAMPLE.slice(0, 4) },
  { id: 'DJN_002', name: '화장실', rows: SAMPLE },
  { id: 'DJN_003', name: '물품보관함', rows: SAMPLE.slice(0, 1) },
];

function Preview() {
  const [menu, setMenu] = useState<AdminMenu>('facilities');
  const [open, setOpen] = useState<Set<AdminMenu>>(new Set(['facilities']));
  const [catId, setCatId] = useState('DJN_002');
  const [rowsBy, setRowsBy] = useState(() => new Map(CATEGORIES.map((c) => [c.id, c.rows])));
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [savedAt, setSavedAt] = useState(new Date());
  const cat = CATEGORIES.find((c) => c.id === catId)!;
  const hhmm = savedAt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  return (
    <AdminShell
      menu={menu}
      openMenus={open}
      onMenu={(m) => {
        if (m === 'facilities') {
          const next = new Set(open);
          if (next.has(m)) next.delete(m);
          else next.add(m);
          setOpen(next);
        } else setMenu(m);
      }}
      facilityCategories={CATEGORIES.map((c) => ({ id: c.id, name: c.name, count: rowsBy.get(c.id)!.length }))}
      selectedCategoryId={catId}
      onCategory={(id) => (setCatId(id), setMenu('facilities'))}
      onAddFacilityCategory={() => undefined}
      saveLabel={`이 브라우저에 저장됨 ${hhmm}`}
      unsavedCount={changed.size}
      onSave={() => (setChanged(new Set()), setSavedAt(new Date()))}
      onBackup={() => undefined}
    >
      {menu === 'facilities' ? (
        <FacilitiesScreen
          key={catId}
          categoryId={cat.id}
          categoryName={cat.name}
          rows={rowsBy.get(cat.id)!}
          onRowsChange={(rows) => setRowsBy(new Map(rowsBy).set(cat.id, rows))}
          changed={changed}
          onChangedChange={setChanged}
          nodeOptions={NODES}
          floorOf={(id) => NODES.find((n) => n.id === id)?.floor ?? ''}
        />
      ) : (
        <p style={{ padding: 40 }}>다음 단계에서 만들 화면이에요.</p>
      )}
    </AdminShell>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
