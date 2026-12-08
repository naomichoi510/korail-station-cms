/**
 * 디자인 확인용 미리보기 페이지 (개발 서버 /src/ui/admin/preview/index.html).
 * 실제 앱(src/app)과 저장소·테스트에 연결되지 않습니다. 아래 데이터는 Figma 화면의 예시 값이며 실제 역 자료가 아닙니다.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminShell, type AdminMenu } from '../AdminShell';
import { FacilitiesScreen } from '../screens/FacilitiesScreen';
import { TransportScreen, type TransportType } from '../screens/TransportScreen';
import type { ItemRow } from '../data/itemRow';
import type { DropdownOption } from '../components/Dropdown';

const NODES: (DropdownOption & { floor: string })[] = [
  { id: 'EX-N006', title: '동측출입구 N006', meta: '2층', floor: '2층' },
  { id: 'EX-N011', title: '서측출입구 N011', meta: '2층', floor: '2층' },
  { id: 'EX-N014', title: '남측출입구 N014', meta: '1층', floor: '1층' },
  { id: 'EX-N021', title: '3층 맞이방 N021', meta: '3층', floor: '3층' },
];
const EXITS: DropdownOption[] = [
  { id: 'EX-N030', title: '대전역 동광장', meta: '1층' },
  { id: 'EX-N031', title: '대전역 서광장', meta: '1층' },
  { id: 'EX-N032', title: '대전역 중앙시장 입구', meta: '1층' },
  { id: 'EX-N033', title: '대전역 3번 출구', meta: '1층' },
];
const item = (id: string, fields: ItemRow['fields'], photo: string | null, visible = true): ItemRow => ({ id, fields, photo: photo ? { name: photo, url: null } : null, visible });
const fac = (id: string, name: string, node: string, hours: string, photo: string | null, extra: Partial<ItemRow['fields']> = {}, visible = true) =>
  item(id, { name, arrivalNodeId: node, hours, closedDays: ['연중무휴'], status: 'open', ...extra } as ItemRow['fields'], photo, visible);

const TOILETS: ItemRow[] = [
  fac('T-01', '여객화장실(남)', 'EX-N006', '05:00 ~ 24:00', 'A-101_1층평면도.jpg'),
  fac('T-02', '여객화장실(여)', 'EX-N006', '05:00 ~ 24:00', 'toilet_2F_east_female.jpg'),
  fac('T-03', '장애인화장실', 'EX-N011', '05:00 ~ 24:00', null),
  fac('T-04', '여객화장실(남)', 'EX-N011', '07:00 ~ 22:00', null, { status: 'maintenance', closedDays: ['월'] }, false),
  fac('T-05', '여객화장실(여)', 'EX-N011', '07:00 ~ 22:00', 'IMG_20250312_화장실_남자_3층.png'),
  fac('T-06', '장애인화장실', 'EX-N014', '05:00 ~ 24:00', null),
  fac('T-07', '여객화장실(여)', 'EX-N014', '05:00 ~ 24:00', 'south_1F_female.jpg'),
  fac('T-08', '장애인화장실', 'EX-N014', '05:00 ~ 24:00', null, {}, false),
  fac('T-09', '가족화장실', 'EX-N021', '07:00 ~ 22:00', 'family_restroom_3F.jpg'),
  fac('T-10', '여객화장실(남)', 'EX-N021', '07:00 ~ 22:00', '3F_male.jpg'),
  ...Array.from({ length: 14 }, (_, i) => fac(`T-${11 + i}`, `화장실 예시 ${i + 1}`, 'EX-N021', '24시간', null)),
];
const bus = (id: string, routeNo: string, direction: string, node: string, stop: string, photo: string | null, visible = true) => item(id, { routeNo, direction, arrivalNodeId: node, stopNodeId: stop }, photo, visible);
const BUSES: ItemRow[] = [
  bus('B-01', '102', '유성온천역 방면', 'EX-N006', 'EX-N030', 'bus_102_east_stop.jpg'),
  bus('B-02', '106', '서대전역 방면', 'EX-N006', 'EX-N030', null),
  bus('B-03', '2', '정부청사 방면', 'EX-N011', 'EX-N031', 'west_plaza_stop.jpg'),
  bus('B-04', '311', '대전역 종점, 유성온천역 방면 환승 가능', 'EX-N011', 'EX-N031', null, false),
  bus('B-05', '급행1', '반석역 방면', 'EX-N006', 'EX-N030', 'express1_east.jpg'),
];
const SUBWAYS: ItemRow[] = [item('S-01', { line: '1호선', mainStation: '반석역 방면', arrivalNodeId: 'EX-N014', stopNodeId: 'EX-N033' }, null)];
const TAXIS: ItemRow[] = [
  item('X-01', { name: '동광장 택시 승강장', arrivalNodeId: 'EX-N006' }, 'taxi_east_plaza.jpg'),
  item('X-02', { name: '서광장 택시 승강장', arrivalNodeId: 'EX-N011' }, null),
];
const PARKINGS: ItemRow[] = [
  item('P-01', { name: '동광장 공영주차장', hours: '00:00 ~ 24:00', spaces: '320면', arrivalNodeId: 'EX-N006' }, 'parking_east_main.jpg'),
  item('P-02', { name: '동광장 제2주차장', hours: '06:00 ~ 23:00', spaces: '120면', arrivalNodeId: 'EX-N006' }, null),
  item('P-03', { name: '서광장 공영주차장', hours: '00:00 ~ 24:00', spaces: '410면', arrivalNodeId: 'EX-N011' }, 'parking_west_main.jpg'),
  item('P-04', { name: '서광장 환승주차장', hours: '05:00 ~ 01:00', spaces: '85면', arrivalNodeId: 'EX-N011' }, null, false),
];

interface Cat {
  id: string;
  menu: AdminMenu;
  name: string;
  type?: TransportType;
}
const INITIAL_CATS: Cat[] = [
  { id: 'DJN_001', menu: 'facilities', name: '식당' },
  { id: 'DJN_002', menu: 'facilities', name: '화장실' },
  { id: 'DJN_003', menu: 'facilities', name: '물품보관함' },
  { id: 'TR_SUBWAY', menu: 'transport', name: '지하철', type: 'subway' },
  { id: 'TR_BUS', menu: 'transport', name: '시내버스', type: 'bus' },
  { id: 'TR_TAXI', menu: 'transport', name: '택시', type: 'taxi' },
  { id: 'TR_PARKING', menu: 'transport', name: '주차장', type: 'parking' },
];
const INITIAL_ROWS: [string, ItemRow[]][] = [
  ['DJN_001', TOILETS.slice(0, 4)],
  ['DJN_002', TOILETS],
  ['DJN_003', TOILETS.slice(0, 1)],
  ['TR_SUBWAY', SUBWAYS],
  ['TR_BUS', BUSES],
  ['TR_TAXI', TAXIS],
  ['TR_PARKING', PARKINGS],
];
let catSeq = 0;

function Preview() {
  const [menu, setMenu] = useState<AdminMenu>('facilities');
  const [open, setOpen] = useState<Set<AdminMenu>>(new Set(['facilities']));
  const [cats, setCats] = useState(INITIAL_CATS);
  const [catId, setCatId] = useState('DJN_002');
  const [rowsBy, setRowsBy] = useState(() => new Map(INITIAL_ROWS));
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [savedAt, setSavedAt] = useState(new Date());
  const cat = cats.find((c) => c.id === catId) ?? cats[0]!;
  const hhmm = savedAt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const nav = (m: AdminMenu) => cats.filter((c) => c.menu === m).map((c) => ({ id: c.id, name: c.name, count: rowsBy.get(c.id)?.length ?? 0 }));
  const tableProps = {
    rows: rowsBy.get(cat.id) ?? [],
    onRowsChange: (rows: ItemRow[]) => setRowsBy(new Map(rowsBy).set(cat.id, rows)),
    changed,
    onChangedChange: setChanged,
    nodeOptions: NODES,
  };
  return (
    <AdminShell
      menu={menu}
      openMenus={open}
      onMenu={(m) => {
        if (m === 'facilities' || m === 'transport') {
          const next = new Set(open);
          if (next.has(m)) next.delete(m);
          else next.add(m);
          setOpen(next);
        } else setMenu(m);
      }}
      facilityCategories={nav('facilities')}
      transportCategories={nav('transport')}
      selectedCategoryId={catId}
      onCategory={(m, id) => (setCatId(id), setMenu(m))}
      onAddFacilityCategory={() => undefined}
      onCreateTransportCategory={(type, name) => {
        const id = `TR_NEW_${++catSeq}`;
        setCats([...cats, { id, menu: 'transport', name, type }]);
        setRowsBy(new Map(rowsBy).set(id, []));
        setCatId(id);
        setMenu('transport');
      }}
      saveLabel={`이 브라우저에 저장됨 ${hhmm}`}
      unsavedCount={changed.size}
      onSave={() => (setChanged(new Set()), setSavedAt(new Date()))}
      onBackup={() => undefined}
    >
      {menu === 'facilities' && cat.menu === 'facilities' ? (
        <FacilitiesScreen key={cat.id} categoryId={cat.id} categoryName={cat.name} floorOf={(id) => NODES.find((n) => n.id === id)?.floor ?? ''} {...tableProps} />
      ) : menu === 'transport' && cat.type ? (
        <TransportScreen key={cat.id} type={cat.type} categoryName={cat.name} exitNodeOptions={EXITS} {...tableProps} />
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
