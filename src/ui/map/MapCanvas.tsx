import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DirectedEdge, Point, StationNode, ViewBox } from '../../contract';
import {
  fitViewport,
  mapToScreen,
  panBy,
  quantizePoint,
  screenToMap,
  zoomAt,
  type Size,
  type Viewport,
} from '../../domain/coords/viewport';

export type EditMode = 'select' | 'addNode' | 'connect' | 'view';

export interface MapCanvasProps {
  viewBox: ViewBox;
  mapUrl: string | null;
  nodes: readonly StationNode[];
  edges: readonly DirectedEdge[];
  selectedNodeId: string | null;
  selectedEdgeId?: string | null;
  /** 구간 잇기 모드에서 첫 번째로 고른 지점 */
  pendingNodeId?: string | null;
  mode?: EditMode;
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge?: (edgeId: string | null) => void;
  /** 지도 빈 곳을 클릭(드래그 아님)했을 때 지도 좌표 */
  onBackgroundClick?: (mapPoint: Point) => void;
  onNodeMove?: (nodeId: string, mapPoint: Point) => void;
  onMidpointsChange?: (edgeId: string, midpoints: Point[]) => void;
  onCursorChange: (mapPoint: Point | null) => void;
  /** 사진 assetId → URL. 사진이 있는 구간에 카메라 표시와 미리보기를 보여 줍니다. */
  photoUrls?: ReadonlyMap<string, string>;
  /** 미리보기: 경로 구간 ID(순서대로). 주어지면 나머지 구간은 흐리게 표시합니다. */
  routeEdgeIds?: readonly string[];
  /** 층이 바뀔 때마다 다른 key를 주어 화면 상태(배율)를 초기화합니다. */
  resetKey: string;
}

const KEY_PAN_PX = 48;
const ZOOM_STEP = 1.25;

const EDGE_COLORS: Record<DirectedEdge['kind'], string> = {
  walkway: '#2f6fde',
  stairs: '#d64545',
  escalator: '#c27c0e',
  elevator: '#1a9a6c',
  ramp: '#7a4fd6',
  door: '#4b5563',
  other: '#6b7280',
};

/**
 * 평면도(SVG 이미지)와 편집 오버레이(SVG)를 겹쳐 표시합니다.
 * 원문 SVG는 <img>로만 표시하고 DOM에 주입하지 않습니다.
 * 확대/이동 상태(Viewport)는 화면 전용이며 저장 좌표에 영향을 주지 않습니다.
 */
export function MapCanvas(props: MapCanvasProps) {
  const { viewBox, mapUrl, nodes, edges, selectedNodeId, onSelectNode, onCursorChange, resetKey } = props;
  const { selectedEdgeId = null, pendingNodeId = null, mode = 'select', onSelectEdge, onBackgroundClick, onNodeMove, onMidpointsChange } = props;
  const { photoUrls, routeEdgeIds } = props;
  const [hoverPhoto, setHoverPhoto] = useState<{ url: string; edgeId: string; x: number; y: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<{ kind: 'node' | 'mid'; id: string; index: number; point: Point } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const fittedKey = useRef<string | null>(null);
  const drag = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setSize({ width: r.width, height: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size || size.width === 0 || size.height === 0) return;
    if (fittedKey.current === resetKey && viewport) return;
    fittedKey.current = resetKey;
    setViewport(fitViewport(viewBox, size));
  }, [size, resetKey, viewBox, viewport]);

  const localPoint = useCallback((clientX: number, clientY: number): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }, []);

  // wheel은 기본 스크롤을 막아야 하므로 passive:false로 직접 등록합니다.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const anchor = localPoint(e.clientX, e.clientY);
      setViewport((v) => (v ? zoomAt(v, anchor, Math.exp(-e.deltaY * 0.0015)) : v));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [localPoint]);

  const center = (): Point => ({ x: (size?.width ?? 0) / 2, y: (size?.height ?? 0) / 2 });
  const zoomCenter = (factor: number) => setViewport((v) => (v ? zoomAt(v, center(), factor) : v));
  const fit = () => size && setViewport(fitViewport(viewBox, size));

  const onKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case '+':
      case '=':
        zoomCenter(ZOOM_STEP);
        break;
      case '-':
      case '_':
        zoomCenter(1 / ZOOM_STEP);
        break;
      case '0':
        fit();
        break;
      case 'ArrowLeft':
        setViewport((v) => (v ? panBy(v, KEY_PAN_PX, 0) : v));
        break;
      case 'ArrowRight':
        setViewport((v) => (v ? panBy(v, -KEY_PAN_PX, 0) : v));
        break;
      case 'ArrowUp':
        setViewport((v) => (v ? panBy(v, 0, KEY_PAN_PX) : v));
        break;
      case 'ArrowDown':
        setViewport((v) => (v ? panBy(v, 0, -KEY_PAN_PX) : v));
        break;
      case 'Escape':
        onSelectNode(null);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (viewport) {
      const p = screenToMap(localPoint(e.clientX, e.clientY), viewBox, viewport);
      onCursorChange(quantizePoint(p));
    }
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    setViewport((v) => (v ? panBy(v, dx, dy) : v));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved && viewport && (e.target === e.currentTarget || (e.target as Element).classList?.contains('map-overlay'))) {
      if (mode === 'addNode' && onBackgroundClick) {
        onBackgroundClick(quantizePoint(screenToMap(localPoint(e.clientX, e.clientY), viewBox, viewport)));
      } else {
        onSelectNode(null);
        onSelectEdge?.(null);
      }
    }
  };

  // 지점·중간점 드래그 (선택 모드)
  const startHandleDrag = (e: React.PointerEvent, kind: 'node' | 'mid', id: string, index: number, point: Point) => {
    e.stopPropagation();
    if (mode !== 'select' || e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragPreview({ kind, id, index, point });
  };
  const moveHandleDrag = (e: React.PointerEvent) => {
    if (!dragPreview || !viewport) return;
    e.stopPropagation();
    setDragPreview({ ...dragPreview, point: quantizePoint(screenToMap(localPoint(e.clientX, e.clientY), viewBox, viewport)) });
  };
  const endHandleDrag = (e: React.PointerEvent, original: Point) => {
    const d = dragPreview;
    setDragPreview(null);
    if (!d) return;
    e.stopPropagation();
    if (d.point.x === original.x && d.point.y === original.y) return;
    if (d.kind === 'node') onNodeMove?.(d.id, d.point);
    else {
      const edge = edges.find((x) => x.id === d.id);
      if (!edge) return;
      const mids = edge.geometry.slice(1, -1).map((p, i) => (i === d.index ? d.point : p));
      onMidpointsChange?.(d.id, mids);
    }
  };
  const nodePoint = (n: StationNode): Point => (dragPreview?.kind === 'node' && dragPreview.id === n.id ? dragPreview.point : n.point);
  const edgePoints = (edge: DirectedEdge): Point[] =>
    edge.geometry.map((p, i) => {
      if (dragPreview?.kind === 'node') {
        if (i === 0 && edge.fromNodeId === dragPreview.id) return dragPreview.point;
        if (i === edge.geometry.length - 1 && edge.toNodeId === dragPreview.id) return dragPreview.point;
      }
      if (dragPreview?.kind === 'mid' && dragPreview.id === edge.id && i === dragPreview.index + 1) return dragPreview.point;
      return p;
    });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="map-canvas-wrap">
      <div
        ref={containerRef}
        className={`map-canvas mode-${mode}`}
        tabIndex={0}
        role="application"
        aria-label="평면도 편집 영역. 휠 또는 +, - 키로 확대/축소, 화살표 키로 이동, 0 키로 맞춤"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => onCursorChange(null)}
      >
        {viewport && (
          <>
            {mapUrl ? (
              <img
                className="map-image"
                src={mapUrl}
                alt=""
                draggable={false}
                style={{
                  width: viewBox.width,
                  height: viewBox.height,
                  transform: `translate(${viewport.tx}px, ${viewport.ty}px) scale(${viewport.scale})`,
                }}
              />
            ) : (
              <div className="map-missing">이 층에는 평면도가 없습니다. 약도(Geometry)는 만들 수 없습니다.</div>
            )}
            <svg className="map-overlay" aria-hidden="true">
              <g transform={`translate(${viewport.tx} ${viewport.ty}) scale(${viewport.scale}) translate(${-viewBox.minX} ${-viewBox.minY})`}>
                {edges.map((edge) => {
                  if (edge.geometry.length < 2) return null;
                  const pts = edgePoints(edge).map((p) => `${p.x},${p.y}`).join(' ');
                  const selected = edge.id === selectedEdgeId;
                  const onRoute = routeEdgeIds?.includes(edge.id) ?? false;
                  const dim = routeEdgeIds !== undefined && !onRoute;
                  return (
                    <g key={edge.id} className={selected ? 'map-edge selected' : onRoute ? 'map-edge on-route' : 'map-edge'} opacity={dim ? 0.2 : 1} data-route-edge-id={onRoute ? edge.id : undefined}>
                      <polyline points={pts} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke"
                        data-edge-id={edge.id}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => mode === 'select' && onSelectEdge?.(edge.id)} />
                      <polyline points={pts} fill="none" stroke={EDGE_COLORS[edge.kind]}
                        strokeWidth={selected ? 7 : onRoute ? 5 : 3} strokeOpacity={selected || onRoute ? 1 : 0.75}
                        strokeDasharray={edge.status === 'open' ? undefined : '6 4'}
                        markerMid="none" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                    </g>
                  );
                })}
                {edges.map((edge) => {
                  if (!edge.guide.photo || edge.geometry.length < 2) return null;
                  const p = pointAlong(edgePoints(edge), 0.3);
                  const url = photoUrls?.get(edge.guide.photo.assetId);
                  const r = 8 / viewport.scale;
                  return (
                    <g
                      key={`cam-${edge.id}`}
                      className="map-photo-marker"
                      data-photo-edge-id={edge.id}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onSelectEdge?.(edge.id)}
                      onPointerEnter={() => {
                        if (!url) return;
                        const s = mapToScreen(p, viewBox, viewport);
                        setHoverPhoto({ url, edgeId: edge.id, x: s.x, y: s.y });
                      }}
                      onPointerLeave={() => setHoverPhoto(null)}
                    >
                      <circle cx={p.x} cy={p.y} r={r} fill="#111827" stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                      <rect x={p.x - r * 0.55} y={p.y - r * 0.35} width={r * 1.1} height={r * 0.75} rx={r * 0.15} fill="#fff" pointerEvents="none" />
                      <circle cx={p.x} cy={p.y + r * 0.02} r={r * 0.22} fill="#111827" pointerEvents="none" />
                    </g>
                  );
                })}
                {routeEdgeIds &&
                  edges.map((edge) => {
                    const i = routeEdgeIds.indexOf(edge.id);
                    if (i < 0 || edge.geometry.length < 2) return null;
                    const p = pointAlong(edgePoints(edge), 0.6);
                    const r = 10 / viewport.scale;
                    return (
                      <g key={`step-${edge.id}`} className="map-step-no" pointerEvents="none">
                        <circle cx={p.x} cy={p.y} r={r} fill="#2f6fde" stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                        <text x={p.x} y={p.y} fontSize={11 / viewport.scale} fill="#fff" textAnchor="middle" dominantBaseline="central" fontWeight={700}>
                          {i + 1}
                        </text>
                      </g>
                    );
                  })}
                {edges
                  .filter((edge) => edge.id === selectedEdgeId && edge.geometry.length > 2)
                  .flatMap((edge) =>
                    edge.geometry.slice(1, -1).map((p, i) => {
                      const shown = dragPreview?.kind === 'mid' && dragPreview.id === edge.id && dragPreview.index === i ? dragPreview.point : p;
                      return (
                        <rect key={`${edge.id}-m${i}`} className="map-midpoint"
                          x={shown.x - 5 / viewport.scale} y={shown.y - 5 / viewport.scale}
                          width={10 / viewport.scale} height={10 / viewport.scale}
                          fill="#fff" stroke="#111827" strokeWidth={2} vectorEffect="non-scaling-stroke"
                          onPointerDown={(e) => startHandleDrag(e, 'mid', edge.id, i, p)}
                          onPointerMove={moveHandleDrag}
                          onPointerUp={(e) => endHandleDrag(e, p)} />
                      );
                    }),
                  )}
                {nodes.map((node) => {
                  const selected = node.id === selectedNodeId || node.id === pendingNodeId;
                  const pt = nodePoint(node);
                  return (
                    <g key={node.id} className="map-node">
                      <circle
                        data-node-id={node.id}
                        cx={pt.x}
                        cy={pt.y}
                        r={(selected ? 9 : 7) / viewport.scale}
                        fill={node.id === pendingNodeId ? '#f59e0b' : selected ? '#1d4ed8' : '#ffffff'}
                        stroke="#1d4ed8"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                        onPointerDown={(e) => startHandleDrag(e, 'node', node.id, -1, node.point)}
                        onPointerMove={moveHandleDrag}
                        onPointerUp={(e) => endHandleDrag(e, node.point)}
                        onClick={() => onSelectNode(node.id)}
                      />
                      <text
                        x={pt.x + 10 / viewport.scale}
                        y={pt.y - 10 / viewport.scale}
                        fontSize={11 / viewport.scale}
                        className="map-node-label"
                      >
                        {node.name.ko ? `${node.name.ko} (${node.id})` : node.id}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
            {hoverPhoto && (
              <div className="map-photo-preview" style={{ left: hoverPhoto.x, top: hoverPhoto.y }} aria-hidden="true">
                <img src={hoverPhoto.url} alt="" />
                <span className="mono">{hoverPhoto.edgeId}</span>
              </div>
            )}
            {selectedNodeId && nodeById.get(selectedNodeId) && (
              <SelectedMarker point={mapToScreen(nodePoint(nodeById.get(selectedNodeId)!), viewBox, viewport)} />
            )}
          </>
        )}
      </div>
      <div className="map-toolbar" aria-label="지도 확대/축소">
        <button type="button" onClick={() => zoomCenter(ZOOM_STEP)} aria-label="확대">+</button>
        <button type="button" onClick={() => zoomCenter(1 / ZOOM_STEP)} aria-label="축소">−</button>
        <button type="button" onClick={fit}>맞춤</button>
        <span className="map-zoom">{viewport ? `${Math.round(viewport.scale * 100)}%` : ''}</span>
      </div>
    </div>
  );
}

function SelectedMarker({ point }: { point: Point }) {
  return <div className="map-selected-ring" style={{ left: point.x, top: point.y }} aria-hidden="true" />;
}

/** 경로선의 전체 길이 중 t(0~1) 지점. 방향별 표시가 겹치지 않도록 출발 쪽에 둡니다. */
function pointAlong(points: readonly Point[], t: number): Point {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  let target = total * t;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len >= target && len > 0) return { x: a.x + ((b.x - a.x) * target) / len, y: a.y + ((b.y - a.y) * target) / len };
    target -= len;
  }
  return points[0]!;
}
