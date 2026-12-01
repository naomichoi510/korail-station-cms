import { useMemo, useState } from 'react';
import type { Point } from '../contract';
import { loadTestDraftUnchecked, testAssetUrl } from '../data/testStation';
import { MapCanvas } from '../ui/map/MapCanvas';

const ASCII = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function App() {
  const draft = useMemo(() => loadTestDraftUnchecked(), []);
  const data = draft.data;
  const floors = useMemo(() => [...data.floors].sort((a, b) => a.order - b.order || ASCII(a.id, b.id)), [data.floors]);
  const [floorId, setFloorId] = useState<string | null>(floors[0]?.id ?? null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);

  const floor = floors.find((f) => f.id === floorId) ?? null;
  const floorNodes = data.nodes.filter((n) => n.floorId === floorId);
  const floorNodeIds = new Set(floorNodes.map((n) => n.id));
  const floorEdges = data.edges.filter((e) => floorNodeIds.has(e.fromNodeId) && floorNodeIds.has(e.toNodeId));
  const mapAsset = floor?.mapAssetId ? data.assets.find((a) => a.id === floor.mapAssetId) ?? null : null;
  const mapUrl = mapAsset?.kind === 'floorMap' ? testAssetUrl(mapAsset.path) : null;
  const selectedNode = data.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="app">
      <header className="app-header">
        <h1>역사 길안내 CMS</h1>
        <label className="station-select">
          역사
          <select value={data.station.id} disabled aria-describedby="station-note">
            <option value={data.station.id}>
              {data.station.id} · {data.station.name.ko}
            </option>
          </select>
        </label>
        <span id="station-note" className="badge badge-warn">
          TEST 합성 데이터 · 개발 전용 · 미검증
        </span>
        <span className="badge">계약 {draft.schemaVersion} · 초안 {draft.revision}</span>
      </header>

      <nav className="panel panel-left" aria-label="층 목록">
        <h2>층</h2>
        <ul className="floor-list">
          {floors.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                className={f.id === floorId ? 'floor-item active' : 'floor-item'}
                aria-pressed={f.id === floorId}
                onClick={() => {
                  setFloorId(f.id);
                  setSelectedNodeId(null);
                }}
              >
                <strong>{f.name.ko}</strong>
                <span className="muted">{f.id}</span>
                {!f.mapAssetId && <span className="badge badge-warn">평면도 없음</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <main className="map-area">
        {floor && floor.viewBox ? (
          <MapCanvas
            resetKey={floor.id}
            viewBox={floor.viewBox}
            mapUrl={mapUrl}
            nodes={floorNodes}
            edges={floorEdges}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onCursorChange={setCursor}
          />
        ) : (
          <p className="empty">층을 선택하세요. 좌표계(viewBox)가 없는 층은 지도 편집을 할 수 없습니다.</p>
        )}
      </main>

      <aside className="panel panel-right" aria-label="속성">
        <h2>선택한 지점</h2>
        {selectedNode ? (
          <dl className="props">
            <dt>ID</dt>
            <dd>{selectedNode.id}</dd>
            <dt>이름(한국어)</dt>
            <dd>{selectedNode.name.ko || <em className="muted">비어 있음</em>}</dd>
            <dt>이름(영어)</dt>
            <dd>{selectedNode.name.en || <em className="muted">비어 있음</em>}</dd>
            <dt>역할</dt>
            <dd>{selectedNode.roles.length ? selectedNode.roles.join(', ') : <em className="muted">없음</em>}</dd>
            <dt>좌표 (지도 단위)</dt>
            <dd>
              x {selectedNode.point.x}, y {selectedNode.point.y}
            </dd>
            <dt>검증</dt>
            <dd>{selectedNode.verification.status === 'verified' ? '검증됨' : '미검증'}</dd>
          </dl>
        ) : (
          <p className="muted">지도에서 지점을 클릭하세요. (A단계: 읽기 전용)</p>
        )}
      </aside>

      <footer className="statusbar">
        <span>
          커서: {cursor ? `x ${cursor.x}, y ${cursor.y}` : '—'}
          {floor?.viewBox && ` · 지도 범위 ${floor.viewBox.width}×${floor.viewBox.height}`}
        </span>
        <span className="muted">좌표는 평면도 viewBox 단위로 저장되며 확대/이동과 무관합니다.</span>
      </footer>
    </div>
  );
}
