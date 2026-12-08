import { useRef, useState } from 'react';
import type { Floor, Point } from '../../contract';
import { isInsideViewBox, quantizePoint } from '../../domain/coords/viewport';
import { replaceFloorMap } from '../../domain/editor/floors';
import { floorMapHash, updatePrivateFloor, type FloorDrawing, type MapMark } from '../../domain/editor/privateData';
import { fail, ok, type CommandResult, type StationWorkspace } from '../../domain/editor/state';
import { MAP_BLOCKS, MAP_ICONS, MARK_BACKGROUND, MARK_COLOR, MAP_ICON_SIZE, mapIconUrl, markSize, writeMapArtwork } from '../../exchange/mapArtwork';
import { Button } from './components/Button';
import { FloorRows } from './components/FloorRows';
import { useLocalBlobUrl } from './components/FloorCalibration';
import { RouteMap } from './components/RouteMap';
import type { FloorAction } from './LiveFloors';
import { editorInsets } from './screens/RouteEditScreen';

const ignore = () => {};

export function LiveMap({ ws, floor, floors, mapUrl, onSelect, onAdd, onManage, onBack, onRoute, apply }: {
  ws: StationWorkspace; floor: Floor; floors: readonly Floor[]; mapUrl: string | null; onSelect: (id: string) => void;
  onAdd: () => void; onManage: (id: string, action: FloorAction) => void; onBack: () => void; onRoute: () => void;
  apply: (result: CommandResult) => boolean;
}) {
  const box = floor.viewBox;
  const hash = floorMapHash(ws, floor.id);
  const stored = ws.meta.privateEditor?.floors?.[floor.id]?.drawing;
  const drawing = stored?.mapHash === hash ? stored : undefined;
  const marks = drawing?.marks ?? [];
  const mapPath = ws.draft.data.assets.find(asset => asset.id === floor.mapAssetId)?.path;
  const base = drawing?.base ?? (mapPath ? ws.files.get(mapPath) : undefined);
  const baseUrl = useLocalBlobUrl(drawing?.base);
  const [tool, setTool] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ previous: MapMark[][]; next: MapMark[][] }>({ previous: [], next: [] });
  const active = marks.find(mark => mark.id === selected);
  const dragStart = useRef<{ id: string; at: Point; x: number; y: number } | null>(null);

  function save(next: MapMark[], record = true) {
    if (!hash || !box || next.some(mark => !isInsideViewBox(mark.point, box))) {
      return apply(fail('표시를 지도 범위 안에 놓으세요.'));
    }
    const saved = apply(ok(updatePrivateFloor(ws, floor.id, old => ({
      ...old, drawing: { ...drawing, mapHash: hash, marks: next },
    }))));
    if (saved && record) setHistory(current => ({ previous: [...current.previous.slice(-19), marks], next: [] }));
    return saved;
  }

  function place(point: Point, id: string) {
    const block = MAP_BLOCKS.find(item => item.id === id);
    const icon = MAP_ICONS.find(item => id === 'icon:' + item.id);
    if (!block && !icon) return;
    const mark: MapMark = {
      id: crypto.randomUUID(),
      kind: block ? (id === 'zone' || id === 'text' ? 'text' : 'block') : 'icon',
      point, label: block?.label ?? icon!.label, ...(icon ? { symbol: icon.id } : {}),
    };
    if (save([...marks, mark])) {
      setSelected(mark.id);
      setTool(null);
    }
  }

  function changeMark(id: string, patch: Partial<Pick<MapMark, 'label' | 'point'>>) {
    return save(marks.map(mark => mark.id === id ? { ...mark, ...patch } : mark));
  }

  async function applyToMap() {
    if (!base || !hash || busy || (!marks.length && !drawing?.base)) return;
    if (!window.confirm('표시를 공개용 지도 SVG에 반영할까요? 원본 평면도는 포함되지 않으며, 축척과 영향을 받는 안내 자료를 다시 확인해야 합니다.')) return;
    setBusy(true);
    try {
      const file = await writeMapArtwork(base, marks);
      const result = replaceFloorMap(ws, floor.id, file);
      if (!result.ok) { apply(result); return; }
      const next: FloorDrawing = { mapHash: file.contentHash, marks, base };
      if (apply(ok(updatePrivateFloor(result.value, floor.id, old => ({ ...old, drawing: next }))))) {
        setHistory({ previous: [], next: [] });
      }
    } catch (error) {
      apply(fail(error instanceof Error ? error.message : '지도 SVG를 만들지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  }

  function changeHistory(undo: boolean) {
    const source = undo ? history.previous : history.next;
    const snapshot = source.at(-1);
    if (!snapshot || !save(snapshot, false)) return;
    setHistory(undo ? { previous: source.slice(0, -1), next: [...history.next, marks] }
      : { previous: [...history.previous, marks], next: source.slice(0, -1) });
  }

  return <section className="route-edit live-map" aria-label="지도 관리">
    {box && <RouteMap viewBox={box} mapUrl={baseUrl ?? mapUrl} label="층 평면도"
      mode={tool || moving ? 'addNode' : 'select'} nodes={[]} edges={[]} selectedNodeId={null} selectedEdgeId={null} pendingNodeId={null}
      onSelectNode={ignore} onSelectEdge={ignore} onNodeMove={ignore} onMidpointsChange={ignore}
      onBackgroundClick={point => {
        if (busy) return;
        if (moving && active) { if (changeMark(active.id, { point })) setMoving(false); }
        else if (tool) place(point, tool);
      }}
      onArtworkDrop={(point, id) => { if (!busy) place(point, id); }}
      overlay={(project, scale, locate) => marks.map(mark => {
        const { x, y } = project(mark.point);
        const size = markSize(box) * scale;
        const current = mark.id === selected;
        const pointerPosition = (event: React.PointerEvent<SVGGElement>) => {
          const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
          return rect ? locate({ x: event.clientX - rect.left, y: event.clientY - rect.top }) : null;
        };
        return <g key={mark.id} className="map-design-mark" data-mark-id={mark.id} transform={`translate(${x},${y})`}
          onPointerDown={event => {
            if (busy || event.button !== 0) return;
            event.stopPropagation();
            const point = pointerPosition(event);
            if (!point) return;
            dragStart.current = { id: mark.id, at: point, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
            setSelected(mark.id);
            setTool(null);
            setMoving(false);
          }} onPointerUp={event => {
            event.stopPropagation();
            const started = dragStart.current;
            dragStart.current = null;
            const point = pointerPosition(event);
            if (point && started?.id === mark.id && Math.hypot(event.clientX - started.x, event.clientY - started.y) > 5) {
              changeMark(mark.id, { point: quantizePoint({ x: mark.point.x + point.x - started.at.x, y: mark.point.y + point.y - started.at.y }) });
            }
          }}>
          <rect x={-2.5 * size} y={-size} width={5 * size} height={2 * size} rx={size / 3}
            fill={mark.kind === 'block' ? MARK_BACKGROUND : 'transparent'} stroke={current || mark.kind === 'block' ? MARK_COLOR : 'none'} />
          {mark.kind === 'icon' && <><circle r={size} fill={MARK_COLOR} />
            <g transform={`translate(${-.575 * size},${-.575 * size}) scale(${1.15 * size / MAP_ICON_SIZE})`}>
              <image href={mapIconUrl(mark.symbol)} width={MAP_ICON_SIZE} height={MAP_ICON_SIZE} />
            </g>
          </>}
          <text y={mark.kind === 'icon' ? 1.65 * size : 0} textAnchor="middle" dominantBaseline="middle" fontSize={size} fill="#172435">{mark.label}</text>
        </g>;
      })}
      resetKey={floor.id} focus={null} insets={width => editorInsets(width, false)} />}
    {!box && <p className="route-map__missing">이 층에 등록된 SVG가 없습니다.</p>}
    <aside className="route-panel route-panel--explorer" aria-label="층별 지도 도구">
      <FloorRows workspace floors={floors.map(f => ({ id: f.id, name: f.name.ko || f.id }))} selectedId={floor.id}
        onSelect={onSelect} onAdd={onAdd} onMenu={onManage} />
      <div className="live-map-actions">
        <Button size="s" variant="secondary" onClick={onBack}>층 목록</Button>
        <Button size="s" onClick={onRoute}>길안내 편집</Button>
      </div>
      {box && <div className="map-design-tools live-controls">
        {stored && !drawing && <p>공개 SVG가 바뀌어 이전 표시를 새 좌표계에 자동으로 옮기지 않았습니다.</p>}
        <fieldset className="map-design-group"><legend>블록</legend>
          <div className="map-design-palette">
            {MAP_BLOCKS.map(item => (
              <button key={item.id} type="button" className="map-design-tile" aria-pressed={tool === item.id} draggable disabled={busy}
                onDragStart={e => e.dataTransfer.setData('application/x-cms-map-tool', item.id)}
                onClick={() => { setTool(tool === item.id ? null : item.id); setMoving(false); }}>
                <span className="map-design-sample" aria-hidden="true">{item.id.endsWith('block') ? '' : 'TEXT'}</span>{item.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="map-design-group"><legend>아이콘</legend>
          <div className="map-design-palette map-design-palette--icons">
            {MAP_ICONS.map(icon => {
              const id = `icon:${icon.id}`;
              return <button key={id} type="button" className="map-design-tile" aria-pressed={tool === id} draggable disabled={busy}
                onDragStart={e => e.dataTransfer.setData('application/x-cms-map-tool', id)}
                onClick={() => { setTool(tool === id ? null : id); setMoving(false); }}>
                <span className="map-design-icon"><img src={mapIconUrl(icon.id)} alt="" draggable={false} /></span>{icon.label}
              </button>;
            })}
          </div>
        </fieldset>
        {(tool || moving) && <p role="status">{moving ? '옮길 지점을 지도에서 고르세요.' : '표시를 놓을 지점을 지도에서 고르세요.'}</p>}
        <div className="row">
          <Button size="s" variant="secondary" disabled={busy || !history.previous.length} onClick={() => changeHistory(true)}>실행 취소</Button>
          <Button size="s" variant="secondary" disabled={busy || !history.next.length} onClick={() => changeHistory(false)}>다시 실행</Button>
        </div>
        {marks.length > 0 && <label>배치한 표시<select value={selected ?? ''} onChange={e => { setSelected(e.target.value || null); setMoving(false); }}>
          <option value="">표시 선택</option>
          {marks.map((mark, index) => <option key={mark.id} value={mark.id}>{index + 1}. {mark.label || '이름 없음'}</option>)}
        </select></label>}
        {active && <form key={active.id + ':' + active.label + ':' + active.point.x + ':' + active.point.y} className="stack" onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          changeMark(active.id, { label: String(data.get('label') ?? '').trim(),
            point: quantizePoint({ x: Number(data.get('x')), y: Number(data.get('y')) }) });
        }}>
          <label>표시 이름<input name="label" maxLength={40} defaultValue={active.label} required /></label>
          <div className="row">
            <label>X<input name="x" type="number" step="any" defaultValue={active.point.x} required /></label>
            <label>Y<input name="y" type="number" step="any" defaultValue={active.point.y} required /></label>
          </div>
          <div className="row">
            <Button size="s" htmlType="submit" disabled={busy}>표시 수정</Button>
            <Button size="s" variant="secondary" disabled={busy} onClick={() => { setMoving(true); setTool(null); }}>지도에서 이동</Button>
            <Button size="s" variant="danger-line" disabled={busy} onClick={() => {
              if (save(marks.filter(mark => mark.id !== active.id))) setSelected(null);
            }}>표시 삭제</Button>
          </div>
        </form>}
      </div>}
      {box && <div className="map-design-footer">
        <p>배치는 브라우저에 저장되며 적용한 SVG만 ZIP과 클라우드에 포함됩니다.</p>
        <Button size="s" disabled={busy || !base || (!marks.length && !drawing?.base)}
          onClick={() => void applyToMap()}>공개 지도 SVG에 반영</Button>
      </div>}
    </aside>
  </section>;
}
