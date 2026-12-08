import { useEffect, useRef } from 'react';

/** 편집기 도구 패널의 층 한 줄 (Figma `Floor Row`) */
export interface EditorFloor {
  id: string;
  name: string;
  /** 예: DJN-F003 */
  code: string;
}

export type FloorMenuAction = 'edit' | 'replace-svg' | 'replace-plan' | 'delete';

export interface MapEditScreenProps {
  /** 편집기 주소. 쿼리에 embed=1을 붙여서 연다. */
  editorUrl?: string;
  /** 미리보기용: 편집기 HTML을 그대로 넣을 때 */
  editorSrcDoc?: string;
  floors: EditorFloor[];
  selectedId: string;
  /** 선택한 층의 지도 SVG 원문 (계약의 floor map bytes를 글자로 바꾼 것) */
  svgText: string | null;
  onSelectFloor: (floorId: string) => void;
  onAddFloor: () => void;
  onFloorMenu: (floorId: string, action: FloorMenuAction) => void;
  /**
   * 편집이 멈출 때마다 편집기가 보내는 SVG.
   * TODO(domain): 계약 v1.1에 '층 지도 교체' 명령이 없어 지금은 저장하지 않음 — 개발자 확인 필요
   */
  onChanged: (svgText: string) => void;
}

type FromEditor =
  | { type: 'wf:ready' }
  | { type: 'wf:select-floor'; floorId: string }
  | { type: 'wf:add-floor' }
  | { type: 'wf:floor-menu'; floorId: string; action: FloorMenuAction }
  | { type: 'wf:changed'; svgText: string };

const ACTIONS: readonly string[] = ['edit', 'replace-svg', 'replace-plan', 'delete'];

function parse(data: unknown): FromEditor | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case 'wf:ready':
    case 'wf:add-floor':
      return { type: m.type };
    case 'wf:select-floor':
      return typeof m.floorId === 'string' ? { type: m.type, floorId: m.floorId } : null;
    case 'wf:floor-menu':
      return typeof m.floorId === 'string' && typeof m.action === 'string' && ACTIONS.includes(m.action)
        ? {
            type: m.type,
            floorId: m.floorId,
            action: m.action as FloorMenuAction,
          }
        : null;
    case 'wf:changed':
      return typeof m.svgText === 'string' ? { type: m.type, svgText: m.svgText } : null;
    default:
      return null;
  }
}

/**
 * 지도 편집기 > 지도 편집 (Figma 558:7599). 화면 전체를 편집기(iframe)가 채우고,
 * 층 목록·블록·아이콘 패널은 편집기 쪽에서 그림. 축척은 이 화면에 보이지 않음(사용자 결정).
 * CMS ↔ 편집기는 postMessage만 쓰고, 보낸 쪽 창과 origin을 확인함.
 */
export function MapEditScreen(p: MapEditScreenProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const latest = useRef(p);
  useEffect(() => {
    latest.current = p;
  });

  const src = p.editorUrl ? withEmbed(p.editorUrl) : undefined;
  const origin = src ? new URL(src, window.location.href).origin : window.origin; // window.origin: file:// 미리보기에서도 실제 origin('null')과 같음
  const target = origin === 'null' ? '*' : origin; // file:// 미리보기

  const post = (m: object) => frame.current?.contentWindow?.postMessage(m, target);
  const sendFloors = () =>
    post({
      type: 'wf:floors',
      floors: latest.current.floors,
      selectedId: latest.current.selectedId,
    });
  const sendMap = () => {
    const s = latest.current.svgText;
    if (s !== null)
      post({
        type: 'wf:load',
        svgText: s,
        name: latest.current.floors.find((f) => f.id === latest.current.selectedId)?.name ?? '지도',
      });
  };

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== frame.current?.contentWindow || ev.origin !== origin) return;
      const m = parse(ev.data);
      if (!m) return;
      const q = latest.current;
      if (m.type === 'wf:ready') {
        ready.current = true;
        sendFloors();
        sendMap();
      } else if (m.type === 'wf:select-floor') q.onSelectFloor(m.floorId);
      else if (m.type === 'wf:add-floor') q.onAddFloor();
      else if (m.type === 'wf:floor-menu') q.onFloorMenu(m.floorId, m.action);
      else q.onChanged(m.svgText);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);

  const floorsKey = JSON.stringify(p.floors) + p.selectedId;
  useEffect(() => {
    if (ready.current) sendFloors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorsKey]);
  useEffect(() => {
    if (ready.current) sendMap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.selectedId, p.svgText]);

  return (
    <div className="map-edit">
      <iframe ref={frame} className="map-edit__frame" title="지도 편집기" {...(src !== undefined ? { src } : { srcDoc: p.editorSrcDoc ?? '' })} />
    </div>
  );
}

function withEmbed(url: string): string {
  const u = new URL(url, window.location.href);
  u.searchParams.set('embed', '1');
  u.searchParams.set('parentOrigin', window.origin);
  return u.toString();
}
