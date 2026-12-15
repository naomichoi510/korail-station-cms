import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { DirectedEdge, Point, StationNode, ViewBox } from '../../../contract';
import { fitViewport, mapToScreen, panBy, quantizePoint, screenToMap, zoomAt, type Size, type Viewport } from '../../../domain/coords/viewport';
import { edgeDone, nodeType, nodeTypeTitle, type NodeType } from '../data/routeView';

export type RouteMode = 'select' | 'addNode' | 'connect';

export interface RouteMapProps {
  viewBox: ViewBox;
  mapUrl: string | null;
  nodes: readonly StationNode[];
  edges: readonly DirectedEdge[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  /** 길 잇기에서 먼저 고른 지점 */
  pendingNodeId: string | null;
  mode: RouteMode;
  onSelectNode: (id: string | null) => void;
  onSelectEdge: (id: string | null) => void;
  onBackgroundClick: (p: Point) => void;
  onNodeMove: (id: string, p: Point) => void;
  onMidpointsChange: (edgeId: string, mids: Point[]) => void;
  /** 층이 바뀔 때 다른 값을 주면 화면 배율을 다시 맞춤 */
  resetKey: string;
  /** 목록에서 고른 지점·구간으로 지도 이동 (값이 바뀔 때마다) */
  focus: { point: Point; key: number } | null;
  /** 지도 위에 떠 있는 패널이 가리는 폭(px). 맞춤·이동 때 이 안쪽을 기준으로 함 */
  insets?: (width: number) => { left: number; right: number; top: number; bottom: number };
  label?: string;
  overlay?: (project: (point: Point) => Point, scale: number,
    locate: (point: Point) => Point) => ReactNode;
  onArtworkDrop?: (point: Point, tool: string) => void;
}

const ZOOM_STEP = 1.25;
const KEY_PAN_PX = 48;

/**
 * 길안내 편집 지도 (Figma `Node` · `Edge` 컴포넌트).
 * 확대·이동·좌표 변환은 기존 domain/coords/viewport 함수를 그대로 쓰고, 좌표는 quantizePoint로 저장 규칙에 맞춤.
 * 평면도는 <img>로만 보여 주고 SVG 원문을 DOM에 넣지 않음. 겹쳐 그리는 지점·구간은 화면 좌표로 그려 굵기가 배율과 무관함.
 * 기존 앱의 MapCanvas(src/ui/map)는 그대로 두고, 새 화면 모양만 이 파일에 따로 둠.
 */
export function RouteMap(p: RouteMapProps) {
  const { viewBox, mapUrl, nodes, edges, selectedNodeId, selectedEdgeId, pendingNodeId, mode, resetKey, focus } = p;
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [vp, setVp] = useState<Viewport | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [drag, setDrag] = useState<{ kind: 'node' | 'mid'; id: string; index: number; point: Point } | null>(null);
  const fitted = useRef<string | null>(null);
  const inset = p.insets?.(size?.width ?? 1440) ?? { left: 0, right: 0, top: 0, bottom: 0 };
  // 패널 사이 빈 곳에 맞춤: 기존 fitViewport를 줄인 크기로 부르고 panBy로 옮김
  const fitIn = (s: Size) => {
    const w = Math.max(120, s.width - inset.left - inset.right);
    const h = Math.max(120, s.height - inset.top - inset.bottom);
    return panBy(fitViewport(viewBox, { width: w, height: h }, 24), inset.left, inset.top);
  };
  const pan = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((en) => {
      const r = en[0]?.contentRect;
      if (r) setSize({ width: r.width, height: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size || !size.width || !size.height) return;
    const layout = `${resetKey}:${size.width}:${size.height}`;
    if (fitted.current === layout && vp) return;
    fitted.current = layout;
    // 화면 크기를 안 뒤에 한 번 맞춤 (MapCanvas와 같은 방식)

    setVp(fitIn(size));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, resetKey, viewBox, vp]);

  useEffect(() => {
    if (!focus || !size) return;
    // 목록에서 고른 항목이 화면 가운데 오도록 이동
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVp((v) => {
      if (!v) return v;
      const s = mapToScreen(focus.point, viewBox, v);
      return panBy(v, (size.width + inset.left - inset.right) / 2 - s.x, (size.height + inset.top - inset.bottom) / 2 - s.y);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  const local = useCallback((cx: number, cy: number): Point => {
    const r = ref.current?.getBoundingClientRect();
    return { x: cx - (r?.left ?? 0), y: cy - (r?.top ?? 0) };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const a = local(e.clientX, e.clientY);
      setVp((v) => (v ? zoomAt(v, a, Math.exp(-e.deltaY * 0.0015)) : v));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [local]);

  const center = (): Point => ({ x: ((size?.width ?? 0) + inset.left - inset.right) / 2, y: ((size?.height ?? 0) + inset.top - inset.bottom) / 2 });
  const zoom = (f: number) => setVp((v) => (v ? zoomAt(v, center(), f) : v));
  const fit = () => size && setVp(fitIn(size));
  const toMap = (e: { clientX: number; clientY: number }) => (vp ? quantizePoint(screenToMap(local(e.clientX, e.clientY), viewBox, vp)) : null);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (k === '+' || k === '=') zoom(ZOOM_STEP);
    else if (k === '-' || k === '_') zoom(1 / ZOOM_STEP);
    else if (k === '0') fit();
    else if (k === 'ArrowLeft') setVp((v) => (v ? panBy(v, KEY_PAN_PX, 0) : v));
    else if (k === 'ArrowRight') setVp((v) => (v ? panBy(v, -KEY_PAN_PX, 0) : v));
    else if (k === 'ArrowUp') setVp((v) => (v ? panBy(v, 0, KEY_PAN_PX) : v));
    else if (k === 'ArrowDown') setVp((v) => (v ? panBy(v, 0, -KEY_PAN_PX) : v));
    else return;
    e.preventDefault();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pan.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    setCursor(toMap(e));
    const d = pan.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    setVp((v) => (v ? panBy(v, dx, dy) : v));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = pan.current;
    pan.current = null;
    if (!d || d.moved) return;
    const pt = toMap(e);
    if (mode === 'addNode' && pt) p.onBackgroundClick(pt);
    else {
      p.onSelectNode(null);
      p.onSelectEdge(null);
    }
  };

  const startDrag = (e: React.PointerEvent, kind: 'node' | 'mid', id: string, index: number, point: Point) => {
    e.stopPropagation();
    if (mode !== 'select' || e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({ kind, id, index, point });
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    e.stopPropagation();
    const pt = toMap(e);
    if (pt) setDrag({ ...drag, point: pt });
  };
  const endDrag = (e: React.PointerEvent, original: Point) => {
    const d = drag;
    setDrag(null);
    if (!d) return;
    e.stopPropagation();
    if (d.point.x === original.x && d.point.y === original.y) return;
    if (d.kind === 'node') p.onNodeMove(d.id, d.point);
    else {
      const edge = edges.find((x) => x.id === d.id);
      if (edge) p.onMidpointsChange(d.id, edge.geometry.slice(1, -1).map((q, i) => (i === d.index ? d.point : q)));
    }
  };

  const nodePoint = (n: StationNode) => (drag?.kind === 'node' && drag.id === n.id ? drag.point : n.point);
  const edgePoints = (edge: DirectedEdge): Point[] =>
    edge.geometry.map((q, i) => {
      if (drag?.kind === 'node') {
        if (i === 0 && edge.fromNodeId === drag.id) return drag.point;
        if (i === edge.geometry.length - 1 && edge.toNodeId === drag.id) return drag.point;
      }
      if (drag?.kind === 'mid' && drag.id === edge.id && i === drag.index + 1) return drag.point;
      return q;
    });
  const scr = (q: Point) => (vp ? mapToScreen(q, viewBox, vp) : q);

  // 양방향 구간은 한 쌍을 한 번만 그림 (위 줄 →, 아래 줄 ←)
  const drawn = new Set<string>();
  const byId = new Map(edges.map((e) => [e.id, e]));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) : undefined;

  return (
    <div className="route-map">
      <div
        ref={ref}
        className={`route-map__canvas route-map__canvas--${mode}`}
        tabIndex={0}
        role="application"
        aria-label={`${p.label ?? '길안내 지도'}. 휠 또는 +, - 키로 확대·축소, 화살표 키로 이동, 0 키로 맞춤`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setCursor(null)}
        onDragOver={e => {
          if (p.onArtworkDrop && e.dataTransfer.types.includes('application/x-cms-map-tool')) e.preventDefault();
        }}
        onDrop={e => {
          const tool = e.dataTransfer.getData('application/x-cms-map-tool');
          if (!p.onArtworkDrop || !tool) return;
          e.preventDefault();
          const point = toMap(e);
          if (point) p.onArtworkDrop(point, tool);
        }}
      >
        {vp &&
          (mapUrl ? (
            <img
              className="route-map__image"
              src={mapUrl}
              alt=""
              draggable={false}
              style={{ width: viewBox.width, height: viewBox.height, transform: `translate(${vp.tx}px, ${vp.ty}px) scale(${vp.scale})` }}
            />
          ) : (
            <div className="route-map__missing">이 층에는 지도가 없어요.</div>
          ))}
        {vp && (
          <svg className="route-map__overlay" aria-hidden="true">
            {p.overlay?.(scr, vp.scale, point => quantizePoint(screenToMap(point, viewBox, vp)))}
            {edges.map((edge) => {
              if (edge.geometry.length < 2 || drawn.has(edge.id)) return null;
              const rev = edge.reverseEdgeId ? byId.get(edge.reverseEdgeId) : undefined;
              const pts = edgePoints(edge).map(scr);
              const sel = edge.id === selectedEdgeId || (rev !== undefined && rev.id === selectedEdgeId);
              drawn.add(edge.id);
              if (rev && rev.geometry.length >= 2) {
                drawn.add(rev.id);
                return (
                  <g key={edge.id} className={sel ? 'route-edge is-selected' : 'route-edge'}>
                    <EdgeLine pts={pts} offset={-2.6} id={edge.id} selected={edge.id === selectedEdgeId} incomplete={!edgeDone(edge)} onSelect={p.onSelectEdge} arrowAt={0.46} />
                    <EdgeLine pts={edgePoints(rev).map(scr)} offset={-2.6} id={rev.id} selected={rev.id === selectedEdgeId} incomplete={!edgeDone(rev)} onSelect={p.onSelectEdge} arrowAt={0.46} />
                  </g>
                );
              }
              return (
                <g key={edge.id} className={sel ? 'route-edge is-selected' : 'route-edge'}>
                  <EdgeLine pts={pts} offset={0} id={edge.id} selected={sel} incomplete={!edgeDone(edge)} onSelect={p.onSelectEdge} arrowAt={0.5} />
                </g>
              );
            })}
            {edges
              .filter((e) => e.id === selectedEdgeId && e.geometry.length > 2)
              .flatMap((edge) =>
                edge.geometry.slice(1, -1).map((q, i) => {
                  const s = scr(drag?.kind === 'mid' && drag.id === edge.id && drag.index === i ? drag.point : q);
                  return (
                    <rect
                      key={`${edge.id}-m${i}`}
                      className="route-mid"
                      x={s.x - 5}
                      y={s.y - 5}
                      width={10}
                      height={10}
                      rx={2}
                      onPointerDown={(e) => startDrag(e, 'mid', edge.id, i, q)}
                      onPointerMove={moveDrag}
                      onPointerUp={(e) => endDrag(e, q)}
                    />
                  );
                }),
              )}
            {nodes.map((n) => {
              const s = scr(nodePoint(n));
              const big = n.id === selectedNodeId || n.id === pendingNodeId;
              return (
                <g
                  key={n.id}
                  className="route-node"
                  data-node-id={n.id}
                  onPointerDown={(e) => startDrag(e, 'node', n.id, -1, n.point)}
                  onPointerMove={moveDrag}
                  onPointerUp={(e) => endDrag(e, n.point)}
                  onClick={(e) => {
                    e.stopPropagation();
                    p.onSelectNode(n.id);
                  }}
                >
                  {big && <circle className="route-node__halo" cx={s.x} cy={s.y} r={18} />}
                  <circle cx={s.x} cy={s.y} r={14} fill="transparent" />
                  <NodeShape type={nodeType(n)} x={s.x} y={s.y} big={big} />
                </g>
              );
            })}
          </svg>
        )}
        {vp && selectedNode && (
          <div className="route-map__tag" style={{ left: scr(nodePoint(selectedNode)).x, top: scr(nodePoint(selectedNode)).y - 26 }}>
            {(selectedNode.name.ko || selectedNode.id) + ' · ' + nodeTypeTitle(selectedNode)}
          </div>
        )}
      </div>
      <div className="route-map__bottom">
        {cursor && (
          <span className="route-map__coord t-label-12-medium">
            x {Math.round(cursor.x)} · y {Math.round(cursor.y)}
          </span>
        )}
        <div className="zoom-control" aria-label="지도 확대·축소">
          <button type="button" aria-label="축소" onClick={() => zoom(1 / ZOOM_STEP)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 7h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" className="zoom-control__value" aria-label="100% 배율로 보기" disabled={!vp}
            onClick={() => { if (vp) zoom(1 / vp.scale); }}>
            {vp ? `${Math.round(vp.scale * 100)}%` : ''}
          </button>
          <button type="button" aria-label="확대" onClick={() => zoom(ZOOM_STEP)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 7h8M7 3v8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <button type="button" className="zoom-fit" onClick={fit}>
          맞춤
        </button>
      </div>
    </div>
  );
}

/** Figma `Node` — 경유점 ● · 이동수단 ▲ · 목적지 ○ · QR ◆, 색은 Blue/500 하나 */
function NodeShape({ type, x, y, big }: { type: NodeType; x: number; y: number; big: boolean }) {
  const r = big ? 9 : 6;
  if (type === 'waypoint') return <circle className="route-node__shape is-solid" cx={x} cy={y} r={big ? 8 : 5} />;
  if (type === 'destination') return <circle className="route-node__shape" cx={x} cy={y} r={r} />;
  if (type === 'transfer') {
    const h = r * 1.15;
    return <path className="route-node__shape" d={`M${x} ${y - h}L${x + h} ${y + h * 0.75}L${x - h} ${y + h * 0.75}Z`} strokeLinejoin="round" />;
  }
  const d = r * 1.15;
  return <path className="route-node__shape" d={`M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`} strokeLinejoin="round" />;
}

/** Figma `Edge` — 단방향 선 1줄 + 가운데 화살표, 양방향은 3px 간격 2줄 */
function EdgeLine({ pts, offset, id, selected, incomplete, onSelect, arrowAt }: { pts: Point[]; offset: number; id: string; selected: boolean; incomplete: boolean; onSelect: (id: string) => void; arrowAt: number }) {
  const shifted = offsetLine(pts, offset);
  const line = shifted.map((q) => `${q.x},${q.y}`).join(' ');
  const a = along(shifted, arrowAt);
  return (
    <g data-edge-id={id}>
      <polyline
        points={line}
        className="route-edge__hit"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(id);
        }}
      />
      <polyline points={line} className={['route-edge__line', selected && 'is-selected', incomplete && 'is-incomplete'].filter(Boolean).join(' ')} />
      {a && <path className={incomplete ? 'route-edge__arrow is-incomplete' : 'route-edge__arrow'} d="M-4 -3.5L1 0L-4 3.5" transform={`translate(${a.x} ${a.y}) rotate(${a.angle})`} />}
    </g>
  );
}

function offsetLine(pts: Point[], d: number): Point[] {
  if (!d || pts.length < 2) return pts;
  return pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: q.x - ((b.y - a.y) / len) * d, y: q.y + ((b.x - a.x) / len) * d };
  });
}

function along(pts: Point[], t: number): { x: number; y: number; angle: number } | null {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  if (total < 16) return null;
  let target = total * t;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len >= target && len > 0) return { x: a.x + ((b.x - a.x) * target) / len, y: a.y + ((b.y - a.y) * target) / len, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    target -= len;
  }
  return null;
}
