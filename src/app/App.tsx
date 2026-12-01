import { useEffect, useState } from 'react';
import type { EdgeKind, Point } from '../contract';
import {
  addEdge,
  addFloorWithMap,
  addNode,
  createStation,
  deleteEdge,
  deleteNode,
  moveNode,
  setEdgeMidpoints,
  setFloorScale,
  updateEdge,
  updateEdgeGuideText,
  updateNode,
} from '../domain/editor/commands';
import type { CommandResult, StationWorkspace } from '../domain/editor/state';
import { asciiCompare } from '../lib/ascii';
import { testAssetUrl } from '../data/testStation';
import { MapCanvas, type EditMode } from '../ui/map/MapCanvas';
import { FloorPanel } from '../ui/panels/FloorPanel';
import { NodeEditor } from '../ui/panels/NodeEditor';
import { EdgeEditor, EDGE_KIND_LABELS } from '../ui/panels/EdgeEditor';
import { useObjectUrl } from '../ui/workspace/useObjectUrl';
import { initialWorkspaces, putWorkspace, type WorkspacesState } from '../ui/workspace/workspaces';

type Notice = { kind: 'error' | 'info'; text: string; references?: string[] } | null;

export function App() {
  const [state, setState] = useState<WorkspacesState>(initialWorkspaces);
  const ws = state.stations.get(state.currentId)!;
  const data = ws.draft.data;
  const isTest = data.station.id === 'TEST';

  const floors = [...data.floors].sort((a, b) => a.order - b.order || asciiCompare(a.id, b.id));
  const [chosenFloorId, setFloorId] = useState<string | null>(floors[0]?.id ?? null);
  const floorId = floors.some((f) => f.id === chosenFloorId) ? chosenFloorId : (floors[0]?.id ?? null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [pendingNodeId, setPendingNodeId] = useState<string | null>(null);
  const [mode, setMode] = useState<EditMode>('select');
  const [newEdgeKind, setNewEdgeKind] = useState<EdgeKind>('walkway');
  const [withReverse, setWithReverse] = useState(true);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [creatingStation, setCreatingStation] = useState(false);

  const floor = floors.find((f) => f.id === floorId) ?? null;
  const floorNodes = data.nodes.filter((n) => n.floorId === floorId);
  const floorNodeIds = new Set(floorNodes.map((n) => n.id));
  const floorEdges = data.edges.filter((e) => floorNodeIds.has(e.fromNodeId) && floorNodeIds.has(e.toNodeId));
  const interFloorEdges = data.edges.filter((e) => floorNodeIds.has(e.fromNodeId) !== floorNodeIds.has(e.toNodeId));
  const mapAsset = floor?.mapAssetId ? (data.assets.find((a) => a.id === floor.mapAssetId) ?? null) : null;
  const mapBlob = mapAsset ? ws.files.get(mapAsset.path) : undefined;
  const blobUrl = useObjectUrl(mapBlob);
  const mapUrl = blobUrl ?? (isTest && mapAsset ? testAssetUrl(mapAsset.path) : null);
  const selectedNode = data.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = data.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const nodeName = (id: string) => {
    const n = data.nodes.find((x) => x.id === id);
    return n?.name.ko ? `${n.name.ko} (${id})` : id;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      if (e.key === 'v' || e.key === 'V') setMode('select');
      if (e.key === 'n' || e.key === 'N') setMode('addNode');
      if (e.key === 'e' || e.key === 'E') setMode('connect');
      if (e.key === 'Escape') setPendingNodeId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function apply<T extends StationWorkspace | { ws: StationWorkspace }>(r: CommandResult<T>): T | null {
    if (!r.ok) {
      setNotice(r.references ? { kind: 'error', text: r.message, references: r.references } : { kind: 'error', text: r.message });
      return null;
    }
    const next = 'ws' in r.value ? r.value.ws : (r.value as StationWorkspace);
    setState((s) => putWorkspace(s, next));
    setNotice(null);
    return r.value;
  }

  const changeMode = (m: EditMode) => {
    setMode(m);
    setPendingNodeId(null);
  };

  const onNodeClick = (nodeId: string | null) => {
    if (mode === 'connect' && nodeId) {
      if (!pendingNodeId) {
        setPendingNodeId(nodeId);
        setNotice({ kind: 'info', text: `${nodeId}에서 시작합니다. 도착 지점을 클릭하세요.` });
        return;
      }
      const r = apply(addEdge(ws, pendingNodeId, nodeId, { kind: newEdgeKind, withReverse }));
      setPendingNodeId(r ? nodeId : pendingNodeId);
      if (r) {
        setSelectedEdgeId(r.edgeIds[0]!);
        setSelectedNodeId(null);
        setNotice({ kind: 'info', text: `구간 ${r.edgeIds.join(', ')}을(를) 만들었습니다. 이어서 다음 지점을 클릭하거나 Esc로 끝내세요.` });
      }
      return;
    }
    setSelectedNodeId(nodeId);
    if (nodeId) setSelectedEdgeId(null);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>역사 길안내 CMS</h1>
        <label className="station-select">
          역사
          <select
            value={state.currentId}
            onChange={(e) => {
              setState((s) => ({ ...s, currentId: e.target.value }));
              setFloorId(null);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
              setPendingNodeId(null);
            }}
          >
            {[...state.stations.values()].map((w) => (
              <option key={w.draft.data.station.id} value={w.draft.data.station.id}>
                {w.draft.data.station.id} · {w.draft.data.station.name.ko}
              </option>
            ))}
          </select>
        </label>
        {creatingStation ? (
          <form
            className="row"
            aria-label="새 역사"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const id = String(fd.get('id') ?? '');
              if (state.stations.has(id)) return setNotice({ kind: 'error', text: `${id} 역사가 이미 있습니다.` });
              const r = createStation(id, { ko: String(fd.get('ko') ?? ''), en: String(fd.get('en') ?? '') });
              if (!r.ok) return setNotice({ kind: 'error', text: r.message });
              setState((s) => putWorkspace(s, r.value, true));
              setFloorId(null);
              setCreatingStation(false);
              setNotice(null);
            }}
          >
            <input name="id" placeholder="역 ID (예: DJN)" required pattern="[A-Z][A-Z0-9]{0,15}" aria-label="역 ID" />
            <input name="ko" placeholder="이름(한국어)" aria-label="역 이름 한국어" />
            <input name="en" placeholder="Name (English)" aria-label="역 이름 영어" lang="en" />
            <button type="submit">만들기</button>
            <button type="button" className="btn-secondary" onClick={() => setCreatingStation(false)}>
              취소
            </button>
          </form>
        ) : (
          <button type="button" className="btn-secondary" onClick={() => setCreatingStation(true)}>
            + 새 역사
          </button>
        )}
        <span className="badge badge-warn">{isTest ? 'TEST 합성 데이터 · 개발 전용 · 미검증' : '초안 · 미검증 · 브라우저 메모리(저장 기능은 C단계)'}</span>
        <span className="badge">계약 {ws.draft.schemaVersion} · 초안 {ws.draft.revision}</span>
      </header>

      <nav className="panel panel-left" aria-label="층과 구간">
        <FloorPanel
          floors={floors}
          currentFloorId={floorId}
          canEdit
          onSelect={(id) => {
            setFloorId(id);
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            setPendingNodeId(null);
          }}
          onAddFloor={(n, ko, en, map) => {
            const r = addFloorWithMap(ws, n, { ko, en }, map);
            if (!r.ok) return r.message;
            setState((s) => putWorkspace(s, r.value));
            setFloorId(r.value.draft.data.floors.find((f) => f.order === n)?.id ?? null);
            return null;
          }}
          onSetScale={(id, mpu, ev) => {
            const r = setFloorScale(ws, id, mpu, ev);
            if (!r.ok) return r.message;
            setState((s) => putWorkspace(s, r.value));
            return null;
          }}
        />
        <section>
          <h2>구간 {floorEdges.length + interFloorEdges.length}개</h2>
          <ul className="edge-list">
            {[...floorEdges, ...interFloorEdges]
              .sort((a, b) => asciiCompare(a.id, b.id))
              .map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className={e.id === selectedEdgeId ? 'edge-item active' : 'edge-item'}
                    onClick={() => {
                      setSelectedEdgeId(e.id);
                      setSelectedNodeId(null);
                    }}
                  >
                    <span className="mono">{e.id}</span> {EDGE_KIND_LABELS[e.kind]}
                    <span className="muted small">
                      {nodeName(e.fromNodeId)} → {nodeName(e.toNodeId)}
                    </span>
                    {e.guide.photo === null && <span className="badge badge-warn">사진 없음</span>}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      </nav>

      <main className="map-area">
        <div className="mode-bar" role="toolbar" aria-label="편집 도구">
          {(
            [
              ['select', '선택·이동 (V)'],
              ['addNode', '지점 추가 (N)'],
              ['connect', '구간 잇기 (E)'],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'active' : ''} onClick={() => changeMode(m)}>
              {label}
            </button>
          ))}
          {mode === 'connect' && (
            <>
              <select value={newEdgeKind} onChange={(e) => setNewEdgeKind(e.target.value as EdgeKind)} aria-label="새 구간 종류">
                {(Object.keys(EDGE_KIND_LABELS) as EdgeKind[]).map((k) => (
                  <option key={k} value={k}>
                    {EDGE_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
              <label className="check">
                <input type="checkbox" checked={withReverse} onChange={(e) => setWithReverse(e.target.checked)} />
                반대 방향도 만들기
              </label>
            </>
          )}
        </div>
        {notice && (
          <div className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
            {notice.text}
            {notice.references && <span className="mono"> ({notice.references.join(', ')})</span>}
            <button type="button" className="link" onClick={() => setNotice(null)} aria-label="알림 닫기">
              ×
            </button>
          </div>
        )}
        {floor && floor.viewBox ? (
          <MapCanvas
            resetKey={`${data.station.id}:${floor.id}`}
            viewBox={floor.viewBox}
            mapUrl={mapUrl}
            nodes={floorNodes}
            edges={floorEdges}
            mode={mode}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            pendingNodeId={pendingNodeId}
            onSelectNode={onNodeClick}
            onSelectEdge={(id) => {
              setSelectedEdgeId(id);
              if (id) setSelectedNodeId(null);
            }}
            onBackgroundClick={(p) => {
              const r = apply(addNode(ws, floor.id, p));
              if (r) {
                setSelectedNodeId(r.nodeId);
                setSelectedEdgeId(null);
              }
            }}
            onNodeMove={(id, p) => apply(moveNode(ws, id, p))}
            onMidpointsChange={(id, mids) => apply(setEdgeMidpoints(ws, id, mids))}
            onCursorChange={setCursor}
          />
        ) : (
          <p className="empty">{floors.length === 0 ? '왼쪽에서 "평면도로 층 추가"로 평면도를 등록하세요.' : '층을 선택하세요.'}</p>
        )}
      </main>

      <aside className="panel panel-right" aria-label="속성">
        {selectedNode ? (
          <NodeEditor
            key={selectedNode.id}
            node={selectedNode}
            canEdit
            onName={(v) => apply(updateNode(ws, selectedNode.id, { name: v }))}
            onRoles={(roles) => apply(updateNode(ws, selectedNode.id, { roles }))}
            onMove={(p) => apply(moveNode(ws, selectedNode.id, p))}
            onDelete={() => {
              if (apply(deleteNode(ws, selectedNode.id))) setSelectedNodeId(null);
            }}
          />
        ) : selectedEdge ? (
          <EdgeEditor
            key={selectedEdge.id}
            edge={selectedEdge}
            nodeName={nodeName}
            canEdit
            onPatch={(p) => apply(updateEdge(ws, selectedEdge.id, p))}
            onGuide={(p) => apply(updateEdgeGuideText(ws, selectedEdge.id, p))}
            onMidpoints={(m) => apply(setEdgeMidpoints(ws, selectedEdge.id, m))}
            onSelectEdge={setSelectedEdgeId}
            onCreateReverse={() => {
              const r = apply(addEdge(ws, selectedEdge.toNodeId, selectedEdge.fromNodeId, { kind: selectedEdge.kind, withReverse: false }));
              if (r) setSelectedEdgeId(r.edgeIds[0]!);
            }}
            onDelete={() => {
              if (apply(deleteEdge(ws, selectedEdge.id))) setSelectedEdgeId(null);
            }}
          />
        ) : (
          <div className="stack muted">
            <h2>사용 방법</h2>
            <p>지점 추가(N): 지도 빈 곳을 클릭하면 지점이 생깁니다.</p>
            <p>구간 잇기(E): 출발 지점 → 도착 지점 순서로 클릭합니다. 계속 클릭하면 이어서 만들어집니다.</p>
            <p>선택·이동(V): 지점이나 구간을 클릭해 편집하고, 지점·중간점을 끌어 옮깁니다.</p>
          </div>
        )}
      </aside>

      <footer className="statusbar">
        <span>
          커서: {cursor ? `x ${cursor.x}, y ${cursor.y}` : '—'}
          {floor?.viewBox && ` · 지도 범위 ${floor.viewBox.width}×${floor.viewBox.height}`}
          {floor && ` · 지점 ${floorNodes.length} · 구간 ${floorEdges.length}`}
        </span>
        <span className="muted">좌표는 평면도 viewBox 단위로 저장되며 확대/이동과 무관합니다. 새로고침하면 편집 내용이 사라집니다(저장은 C단계).</span>
      </footer>
    </div>
  );
}
