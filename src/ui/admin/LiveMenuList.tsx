import { useMemo, useState } from 'react';
import type { NavigationEntry } from '../../contract';
import type { Data } from '../../domain/editor/state';
import { asciiCompare } from '../../lib/ascii';
import { Button } from './components/Button';
import { PageTitle } from './components/Navigation';
import { Pagination, TableEmpty } from './components/Table';
import { IconFlag, IconRoute, IconStar } from './icons';

export const stationMenuGroups = [
  { id: 'exits', label: '출입구', Icon: IconFlag },
  { id: 'transport', label: '교통수단', Icon: IconRoute },
  { id: 'facilities', label: '편의시설 분류', Icon: IconStar },
] as const;
export type StationMenuGroup = typeof stationMenuGroups[number]['id'];

const transportIds = new Set(['taxi', 'taxi-stand', 'subway', 'intercity-bus', 'city-tour-bus', 'parking', 'car-sharing']);
const pageSize = 10;

export function stationMenus(data: Data, group: StationMenuGroup) {
  return data.navigationEntries.filter(entry => {
    if (group === 'facilities') return entry.categoryId === 'facilities';
    if (entry.categoryId !== 'exit') return false;
    if (group === 'transport') return transportIds.has(entry.id) || transportIds.has(entry.legacyMobileDestinationId ?? '');
    return entry.id === 'station-exits' || entry.legacyMobileDestinationId === 'station-exits';
  }).sort((a, b) => a.order - b.order || asciiCompare(a.id, b.id));
}

export function LiveMenuList({ group, entries, data, selectedId, onEdit }: {
  group: StationMenuGroup; entries: readonly NavigationEntry[]; data: Data; selectedId: string | null; onEdit: (id?: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const selected = entries.find(entry => entry.id === selectedId);
  const rows = useMemo(() => {
    const nodes = new Map(data.nodes.map(node => [node.id, node]));
    const floors = new Map(data.floors.map(floor => [floor.id, floor.name.ko || floor.id]));
    const destinations = new Map(data.destinations.map(destination => [destination.id, destination]));
    return (selected ? [selected] : entries).map(entry => {
      const points = entry.target.kind === 'destinations'
        ? entry.target.destinationIds.flatMap(id => {
            const destination = destinations.get(id);
            const node = destination && nodes.get(destination.nodeId);
            return node ? [{ name: `${node.name.ko || node.id} · ${node.id}`, floor: floors.get(node.floorId) ?? '' }] : [];
          })
        : [];
      return { entry, points, floors: [...new Set(points.map(point => point.floor).filter(Boolean))] };
    });
  }, [data, entries, selected]);
  const term = query.trim().toLowerCase();
  const found = rows.filter(({ entry, points }) => [entry.name.ko, entry.id, ...points.map(point => point.name)]
    .some(value => value.toLowerCase().includes(term)));
  const pageCount = Math.max(1, Math.ceil(found.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = found.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const { label, Icon } = stationMenuGroups.find(item => item.id === group)!;

  return <>
    <div className="adm-main-head"><PageTitle title={selected ? selected.name.ko || selected.id : label}
      count={found.length} {...(selected ? { code: selected.id } : {})} /></div>
    <section className="content-panel live-menu-panel" aria-label={label}>
      <div className="live-menu-toolbar">
        <input type="search" className="search-field" aria-label="메뉴·도착 지점 검색" placeholder="메뉴·도착 지점 검색"
          value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} />
        <Button size="s" variant="secondary" onClick={() => onEdit()}>메뉴 관리</Button>
      </div>
      <div className="live-menu-table">
        <table aria-label={`${label} 메뉴`}>
          <thead><tr><th scope="col">메뉴</th><th scope="col">길안내 도착 지점</th><th scope="col">층</th><th scope="col">관리</th></tr></thead>
          <tbody>{visibleRows.map(({ entry, points, floors }) => <tr key={entry.id} className={entry.id === selectedId ? 'is-selected' : undefined}>
            <th scope="row">{entry.name.ko || entry.id}<small>{entry.id}</small></th>
            <td>{points.map(point => point.name).join(', ') || '—'}</td>
            <td>{floors.join(', ') || '—'}</td>
            <td><Button size="s" variant="secondary" onClick={() => onEdit(entry.target.kind === 'destinations' ? entry.id : undefined)}>
              {entry.target.kind === 'destinations' ? '수정' : '메뉴 관리'}
            </Button></td>
          </tr>)}</tbody>
        </table>
        {!visibleRows.length && <TableEmpty icon={<Icon />} title={term ? '검색 결과가 없어요' : '등록된 메뉴가 없어요'}
          description={term ? '메뉴 이름이나 도착 지점 이름으로 검색해 보세요.' : 'QR·목적지·메뉴에서 실제 메뉴와 도착 지점을 등록할 수 있어요.'} />}
      </div>
      {pageCount > 1 && <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />}
    </section>
  </>;
}
