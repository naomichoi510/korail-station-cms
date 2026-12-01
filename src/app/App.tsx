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
import { usePersistence } from '../ui/workspace/usePersistence';
import { useAssetUrls } from '../ui/workspace/useAssetUrls';
import { PhotoPanel } from '../ui/panels/PhotoPanel';
import { attachEdgePhoto, detachEdgePhoto, planBulkPhotoLink, setEdgeArrow, setEdgePhotoAlt } from '../domain/editor/photos';
import { browserDecode, inspectRasterFile } from '../exchange/rasterFile';
import { guideMissing } from '../domain/guideStatus';
import { initialWorkspaces, putWorkspace, type WorkspacesState } from '../ui/workspace/workspaces';
import { BackupPanel, type PendingImport } from '../ui/panels/BackupPanel';
import { exportDiagnosticJson, exportStationZip, importStationZip } from '../exchange/stationZip';
import { downloadBytes, fileStamp } from '../ui/workspace/download';
import { loadRouteFixtures, previewFixtureCase, type PreviewStep } from '../preview/fixturePreview';
import { PreviewCaseList, PreviewResult } from '../ui/preview/PreviewPanels';

const ROUTE_FIXTURES = loadRouteFixtures();

type Notice = { kind: 'error' | 'info'; text: string; references?: string[] } | null;

export function App() {
  const [state, setState] = useState<WorkspacesState>(initialWorkspaces);
  const saveStatus = usePersistence(state, setState);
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
  const photoAsset = selectedEdge?.guide.photo ? (data.assets.find((a) => a.id === selectedEdge.guide.photo!.assetId) ?? null) : null;
  const assetUrls = useAssetUrls(ws);
  const photoUrl = photoAsset ? (assetUrls.get(photoAsset.id) ?? null) : null;
  const [bulkReport, setBulkReport] = useState<string[] | null>(null);
  const [screen, setScreen] = useState<'edit' | 'preview'>('edit');
  const [previewCaseId, setPreviewCaseId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const previewing = screen === 'preview';
  const previewCase = isTest ? (ROUTE_FIXTURES.cases.find((c) => c.id === previewCaseId) ?? null) : null;
  const previewResult = previewCase ? previewFixtureCase(data, previewCase) : null;
  const routeEdgeIds = previewing && previewResult?.kind === 'route' ? previewResult.steps.map((s) => s.edge.id) : null;
  const floorName = (id: string) => {
    const f = data.floors.find((x) => x.id === id);
    return f ? (f.name.ko || f.id) : id;
  };

  function selectPreviewCase(id: string) {
    setPreviewCaseId(id);
    setActiveStep(null);
    const c = ROUTE_FIXTURES.cases.find((x) => x.id === id);
    const r = c ? previewFixtureCase(data, c) : null;
    if (r?.kind === 'route') setFloorId(r.floorIds[0] ?? null);
  }
  function selectPreviewStep(step: PreviewStep) {
    setActiveStep(step.index);
    setFloorId(step.floorId);
  }
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ ws: StationWorkspace; info: PendingImport } | null>(null);
  const [importProblems, setImportProblems] = useState<string[] | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  async function exportZip() {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      // TEST 번들 자산은 저장소에 Blob이 없을 수 있어 앱에 포함된 원본에서 읽습니다.
      const zip = await exportStationZip(ws, async (a) => {
        const url = isTest ? testAssetUrl(a.path) : null;
        if (!url) return null;
        const res = await fetch(url);
        return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
      });
      const sid = data.station.id;
      downloadBytes(zip, `${sid}-${ws.draft.revision}-${fileStamp()}.zip`, 'application/zip');
      setBackupMessage(`${sid} ZIP 백업을 내려받았습니다 (파일 ${data.assets.length}개).`);
    } catch (e) {
      setBackupMessage(null);
      setImportProblems(null);
      setNotice({ kind: 'error', text: `ZIP 백업 실패: ${(e as Error).message}` });
    } finally {
      setBackupBusy(false);
    }
  }

  async function pickImportZip(file: File) {
    setBackupBusy(true);
    setPendingImport(null);
    setImportProblems(null);
    setBackupMessage(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const r = await importStationZip(bytes, { parser: new DOMParser(), decode: browserDecode });
      if (!r.ok) return setImportProblems(r.problems);
      const st = r.ws.draft.data.station;
      setPendingImport({ ws: r.ws, info: { ...r.summary, stationName: st.name.ko, overwrites: state.stations.has(st.id) } });
    } catch (e) {
      setImportProblems([`파일을 읽을 수 없습니다: ${(e as Error).message}`]);
    } finally {
      setBackupBusy(false);
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    const next = pendingImport.ws;
    setState((s) => putWorkspace(s, next, true));
    setFloorId(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setPendingNodeId(null);
    setPendingImport(null);
    setNotice(null);
    setBackupMessage(`${next.draft.data.station.id} 역사를 가져왔습니다. 이 브라우저에 저장합니다.`);
  }

  async function pickPhoto(edgeId: string, file: File) {
    const r = await inspectRasterFile(file, browserDecode);
    if (!r.ok) return setNotice({ kind: 'error', text: `${file.name}: ${r.problems.join(' ')}` });
    const res = attachEdgePhoto(ws, edgeId, { bytes: new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: r.mimeType }), mimeType: r.mimeType, ext: r.ext, width: r.width, height: r.height, contentHash: r.contentHash, byteLength: r.byteLength });
    if (!res.ok) return setNotice({ kind: 'error', text: res.message });
    setState((s) => putWorkspace(s, res.value.ws));
    setNotice(res.value.arrowRemoved ? { kind: 'info', text: '사진을 바꿔서 화살표를 지웠습니다. 새 사진에 다시 넣어 주세요.' } : null);
  }

  async function bulkLink(files: File[]) {
    const plan = planBulkPhotoLink(data, files.map((f) => f.name));
    const report: string[] = [];
    let cur = ws;
    let linked = 0;
    for (const m of plan.matches) {
      const file = files.find((f) => f.name === m.fileName)!;
      const r = await inspectRasterFile(file, browserDecode);
      if (!r.ok) {
        report.push(`${m.fileName}: ${r.problems.join(' ')}`);
        continue;
      }
      const res = attachEdgePhoto(cur, m.edgeId, { bytes: new Blob([r.bytes as Uint8Array<ArrayBuffer>], { type: r.mimeType }), mimeType: r.mimeType, ext: r.ext, width: r.width, height: r.height, contentHash: r.contentHash, byteLength: r.byteLength });
      if (!res.ok) {
        report.push(`${m.fileName}: ${res.message}`);
        continue;
      }
      cur = res.value.ws;
      linked++;
    }
    if (cur !== ws) setState((s) => putWorkspace(s, cur));
    for (const f of plan.duplicates) report.push(`${f}: 같은 구간에 파일이 여러 개라 건너뜀`);
    for (const f of plan.unmatched) report.push(`${f}: 이름에 맞는 구간 없음`);
    setBulkReport([`${linked}개 연결`, ...report]);
  }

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
        <div className="view-toggle" role="group" aria-label="화면">
          <button type="button" className={previewing ? '' : 'active'} aria-pressed={!previewing} onClick={() => setScreen('edit')}>
            편집
          </button>
          <button
            type="button"
            className={previewing ? 'active' : ''}
            aria-pressed={previewing}
            onClick={() => {
              setScreen('preview');
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
              setPendingNodeId(null);
            }}
          >
            경로 미리보기
          </button>
        </div>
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
        <span className="badge badge-warn">{isTest ? 'TEST 합성 데이터 · 개발 전용 · 미검증' : '초안 · 미검증 · 개발용'}</span>
        <span className={saveStatus.kind === 'error' ? 'save-state save-error' : 'save-state muted'} role="status">
          {saveStatus.kind === 'loading' && '불러오는 중…'}
          {saveStatus.kind === 'saving' && '저장 중…'}
          {saveStatus.kind === 'saved' && (saveStatus.at ? `이 브라우저에 저장됨 ${saveStatus.at.toLocaleTimeString('ko-KR')}` : '이 브라우저에 저장됨')}
          {saveStatus.kind === 'error' && saveStatus.message}
        </span>
        <span className="badge">계약 {ws.draft.schemaVersion} · 초안 {ws.draft.revision}</span>
      </header>

      <nav className="panel panel-left" aria-label="층과 구간">
        {previewing ? (
          isTest ? (
            <PreviewCaseList data={data} cases={ROUTE_FIXTURES.cases} selectedId={previewCaseId} onSelect={selectPreviewCase} />
          ) : (
            <section className="stack">
              <h2>경로 미리보기</h2>
              <p className="muted small">
                {data.station.id} 역사의 경로 미리보기는 공통 경로 엔진(FindRoute·BuildGuideSteps)이 제공된 뒤에 연결합니다. CMS는 자체 경로 탐색을 만들지 않습니다. 지금은 TEST 역사의 합성 fixture로만 미리보기 화면을 확인할 수 있습니다.
              </p>
            </section>
          )
        ) : (
          <>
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
        <BackupPanel
          stationId={data.station.id}
          busy={backupBusy}
          pending={pendingImport?.info ?? null}
          problems={importProblems}
          message={backupMessage}
          onExportZip={() => void exportZip()}
          onExportJson={() => {
            downloadBytes(exportDiagnosticJson(ws), `${data.station.id}-${ws.draft.revision}-diagnostic.json`, 'application/json');
            setBackupMessage('진단용 JSON을 내려받았습니다. 사진·지도 파일이 없어 가져오기에는 쓸 수 없습니다.');
          }}
          onPickZip={(f) => void pickImportZip(f)}
          onConfirmImport={confirmImport}
          onCancelImport={() => setPendingImport(null)}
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
                    {e.guide.photo && assetUrls.get(e.guide.photo.assetId) && <img className="edge-thumb" src={assetUrls.get(e.guide.photo.assetId)} alt="" />}
                    <span className="mono">{e.id}</span> {EDGE_KIND_LABELS[e.kind]}
                    <span className="muted small">
                      {nodeName(e.fromNodeId)} → {nodeName(e.toNodeId)}
                    </span>
                    {e.guide.photo === null ? (
                      <span className="badge badge-warn">사진 없음</span>
                    ) : guideMissing(e).length > 0 ? (
                      <span className="badge badge-warn">미완성</span>
                    ) : (
                      <span className="badge">안내 입력됨</span>
                    )}
                  </button>
                </li>
              ))}
          </ul>
        </section>
        {data.edges.length > 0 && (
          <section className="stack">
            <h2>사진 일괄 연결</h2>
            <p className="muted small">파일 이름을 구간 ID(DJN-E001.jpg) 또는 출발-도착 지점(DJN-N001-N002.jpg)으로 맞추면 해당 방향 구간에 연결됩니다.</p>
            <label className="file-btn">
              사진 여러 장 선택
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const fs = [...(e.target.files ?? [])];
                  e.target.value = '';
                  if (fs.length) void bulkLink(fs);
                }}
              />
            </label>
            {bulkReport && (
              <ul className="bulk-report" role="status" aria-label="일괄 연결 결과">
                {bulkReport.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </section>
        )}
          </>
        )}
      </nav>

      <main className="map-area">
        {previewing && routeEdgeIds && previewResult?.kind === 'route' && (
          <div className="mode-bar" role="toolbar" aria-label="경로 층">
            {previewResult.floorIds.map((id) => (
              <button key={id} type="button" aria-pressed={id === floorId} className={id === floorId ? 'active' : ''} onClick={() => setFloorId(id)}>
                {floorName(id)}
              </button>
            ))}
          </div>
        )}
        {!previewing && (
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
        )}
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
            photoUrls={assetUrls}
            mode={previewing ? 'view' : mode}
            {...(routeEdgeIds ? { routeEdgeIds } : {})}
            selectedNodeId={previewing ? null : selectedNodeId}
            selectedEdgeId={previewing && previewResult?.kind === 'route' ? (previewResult.steps.find((s) => s.index === activeStep)?.edge.id ?? null) : selectedEdgeId}
            pendingNodeId={pendingNodeId}
            onSelectNode={onNodeClick}
            onSelectEdge={(id) => {
              if (previewing) {
                const st = previewResult?.kind === 'route' ? previewResult.steps.find((s) => s.edge.id === id) : undefined;
                if (st) selectPreviewStep(st);
                return;
              }
              setSelectedEdgeId(id);
              if (id) setSelectedNodeId(null);
            }}
            onBackgroundClick={(p) => {
              if (previewing) return;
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
        {previewing ? (
          isTest ? (
            <PreviewResult data={data} kase={previewCase} result={previewResult} floorName={floorName} photoUrls={assetUrls} activeStep={activeStep} onSelectStep={selectPreviewStep} />
          ) : (
            <p className="muted">공통 경로 엔진 제공 전에는 실제 역사 경로를 미리 볼 수 없습니다.</p>
          )
        ) : selectedNode ? (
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
            edges={{
              outgoing: data.edges.filter((e) => e.fromNodeId === selectedNode.id),
              incoming: data.edges.filter((e) => e.toNodeId === selectedNode.id),
            }}
            photoUrls={assetUrls}
            nodeName={nodeName}
            onSelectEdge={(id) => {
              setSelectedEdgeId(id);
              setSelectedNodeId(null);
            }}
            onPickPhoto={(edgeId, f) => void pickPhoto(edgeId, f)}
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
            missing={guideMissing(selectedEdge)}
            photoPanel={
              <PhotoPanel
                key={selectedEdge.id}
                edge={selectedEdge}
                photoUrl={photoUrl}
                onPick={(f) => void pickPhoto(selectedEdge.id, f)}
                onRemove={() => apply(detachEdgePhoto(ws, selectedEdge.id))}
                onAlt={(alt) => apply(setEdgePhotoAlt(ws, selectedEdge.id, alt))}
                onArrow={(a) => apply(setEdgeArrow(ws, selectedEdge.id, a))}
              />
            }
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
        <span className="muted">좌표는 평면도 viewBox 단위로 저장되며 확대/이동과 무관합니다. 편집 내용은 이 브라우저에 자동 저장됩니다. 브라우저 저장소는 백업이 아니므로 왼쪽 「백업·가져오기」에서 ZIP 백업을 함께 쓰세요.</span>
      </footer>
    </div>
  );
}
