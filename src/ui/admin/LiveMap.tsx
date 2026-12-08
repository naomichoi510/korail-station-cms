import type { Floor } from '../../contract';
import { Button } from './components/Button';
import { FloorRows } from './components/FloorRows';
import { RouteMap } from './components/RouteMap';
import type { FloorAction } from './LiveFloors';
import { editorInsets } from './screens/RouteEditScreen';

const ignore = () => {};

export function LiveMap({ floor, floors, mapUrl, onSelect, onAdd, onManage, onBack, onRoute }: {
  floor: Floor; floors: readonly Floor[]; mapUrl: string | null; onSelect: (id: string) => void;
  onAdd: () => void; onManage: (id: string, action: FloorAction) => void; onBack: () => void; onRoute: () => void;
}) {
  return <section className="route-edit live-map" aria-label="지도 관리">
    {floor.viewBox && <RouteMap viewBox={floor.viewBox} mapUrl={mapUrl} label="층 평면도"
      mode="select" nodes={[]} edges={[]} selectedNodeId={null} selectedEdgeId={null} pendingNodeId={null}
      onSelectNode={ignore} onSelectEdge={ignore} onBackgroundClick={ignore} onNodeMove={ignore} onMidpointsChange={ignore}
      resetKey={floor.id} focus={null} insets={width => editorInsets(width, false)} />}
    {!floor.viewBox && <p className="route-map__missing">이 층에 등록된 SVG가 없습니다.</p>}
    <aside className="route-panel route-panel--explorer" aria-label="층별 지도 도구">
      <FloorRows workspace floors={floors.map(f => ({ id: f.id, name: f.name.ko || f.id }))} selectedId={floor.id}
        onSelect={onSelect} onAdd={onAdd} onMenu={(id, action) => { if (action !== 'replace-plan') onManage(id, action); }} />
      <div className="live-map-actions">
        <Button size="s" variant="secondary" onClick={onBack}>층 목록</Button>
        <Button size="s" onClick={onRoute}>길안내 편집</Button>
      </div>
    </aside>
  </section>;
}
