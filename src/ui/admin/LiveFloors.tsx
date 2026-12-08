import { useState } from 'react';
import type { Floor } from '../../contract';
import { addFloorWithMap, setFloorScale } from '../../domain/editor/commands';
import { deleteFloor, renameFloor, replaceFloorMap } from '../../domain/editor/floors';
import type { CommandResult, StationWorkspace } from '../../domain/editor/state';
import { inspectSvgFile } from '../../exchange/svgFile';
import { FloorPanel } from '../panels/FloorPanel';
import { BilingualFields } from './LiveRecords';
import { FloorListScreen } from './screens/FloorListScreen';

export function LiveFloors({ ws, floorId, onFloorChange, apply, assetUrls }: {
  ws: StationWorkspace; floorId: string | null; onFloorChange: (id: string) => void; apply: (r: CommandResult) => boolean;
  assetUrls: ReadonlyMap<string, string>;
}) {
  const data = ws.draft.data;
  const floor = data.floors.find(f => f.id === floorId);
  const image = (f: Floor) => f.mapAssetId ? (assetUrls.get(f.mapAssetId) ?? null) : null;
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState('');
  const [reading, setReading] = useState(false);

  async function replace(file: File, current: Floor) {
    setProblem('');
    setReading(true);
    try {
      const r = await inspectSvgFile(file);
      if (!r.ok) return setProblem(r.problems.join(' · '));
      apply(replaceFloorMap(ws, current.id, {
        bytes: new Blob([new Uint8Array(r.bytes)], { type: 'image/svg+xml' }),
        contentHash: r.contentHash, byteLength: r.byteLength,
        viewBox: r.root.viewBox, width: r.root.width, height: r.root.height,
      }));
    } catch {
      setProblem('평면도 파일을 읽을 수 없습니다.');
    } finally {
      setReading(false);
    }
  }

  return <>
    <FloorListScreen floors={data.floors.map(f => ({
      id: f.id, name: f.name.ko || f.id, previewUrl: image(f),
      svgName: data.assets.find(a => a.id === f.mapAssetId)?.path ?? '미등록',
      sourceName: '별도 보관', scaleText: f.metersPerUnit === null ? '미입력' : `1단위 = ${f.metersPerUnit} m`,
    }))} onOpen={(id) => { onFloorChange(id); setAdding(false); setProblem(''); }} onAdd={() => setAdding(true)} />
    <div className="live-columns live-controls">
      <FloorPanel floors={[]} currentFloorId={floorId} currentFloor={floor ?? null} showAddForm={adding} onCloseAdd={() => setAdding(false)} canEdit
        onSelect={onFloorChange}
        onAddFloor={(order, ko, en, map) => {
          const r = addFloorWithMap(ws, order, { ko, en }, map);
          if (!r.ok) return r.message;
          if (!apply(r)) return '작업공간이 바뀌었습니다. 다시 선택해 주세요.';
          const added = r.value.draft.data.floors.find(f => f.order === order);
          if (added) onFloorChange(added.id);
          return null;
        }}
        onSetScale={(id, meters, evidence) => {
          const r = setFloorScale(ws, id, meters, evidence);
          return r.ok ? (apply(r) ? null : '작업공간이 바뀌었습니다.') : r.message;
        }} />
      {floor && <section aria-label="선택한 층" key={floor.id} className="stack">
        {image(floor) && <img className="live-floor-picture" src={image(floor) ?? undefined} alt={`${floor.name.ko || floor.id} 평면도`} />}
        <form className="stack" aria-label="층 이름 수정" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          apply(renameFloor(ws, floor.id, { ko: String(f.get('nameKo') ?? ''), en: String(f.get('nameEn') ?? '') }));
        }}>
          <BilingualFields name="name" label="층 이름" value={floor.name} />
          <button type="submit">층 이름 적용</button>
        </form>
        <form className="stack" aria-label="평면도 교체" onSubmit={(e) => {
          e.preventDefault();
          const file = new FormData(e.currentTarget).get('map');
          if (file instanceof File) void replace(file, floor);
        }}>
          <label>교체할 SVG<input name="map" type="file" accept=".svg,image/svg+xml" required disabled={reading} /></label>
          <button type="submit" disabled={reading}>평면도 교체</button>
          {problem && <p role="alert">{problem}</p>}
        </form>
        <button type="button" className="btn-secondary" onClick={() => {
          if (window.confirm(`${floor.name.ko || floor.id} 평면도와 층을 삭제하시겠습니까?`)) apply(deleteFloor(ws, floor.id));
        }}>층 삭제</button>
      </section>}
    </div>
  </>;
}
