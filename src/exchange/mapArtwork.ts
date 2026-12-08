import type { ViewBox } from '../contract';
import { inspectSvgFile } from './svgFile';
import type { FloorMapInput } from '../domain/editor/commands';
import type { MapMark } from '../domain/editor/privateData';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const MARK_COLOR = '#1b69f1';
export const MARK_BACKGROUND = '#d6e4fc';
export const markSize = (box: ViewBox) => Math.min(box.width, box.height) / 25;

export const MAP_BLOCKS = [
  { id: 'shop', label: '매장' }, { id: 'operation', label: '운영시설' }, { id: 'facility', label: '시설 블록' },
  { id: 'operation-block', label: '운영시설 블록' }, { id: 'zone', label: '구역 글자' }, { id: 'text', label: '글자 입력' },
] as const;
export const MAP_ICONS = [
  { id: 'wc', label: '화장실' }, { id: 'nursing', label: '수유실' },
  { id: 'information', label: '안내' }, { id: 'pharmacy', label: '약국' },
  { id: 'elevator', label: '엘리베이터' }, { id: 'escalator', label: '에스컬레이터' },
  { id: 'stairs', label: '계단' }, { id: 'store', label: '편의점' },
  { id: 'cafe', label: '카페' }, { id: 'dining', label: '식당' },
  { id: 'train', label: '타는 곳' }, { id: 'exit', label: '출입구' },
  { id: 'accessible', label: '장애인' }, { id: 'ticket', label: '매표소' },
] as const;
const iconRaw = import.meta.glob<string>('../ui/admin/assets/map-icons/*.svg', { eager: true, query: '?raw', import: 'default' });
const iconUrls = import.meta.glob<string>('../ui/admin/assets/map-icons/*.svg', { eager: true, query: '?url', import: 'default' });
export const mapIconUrl = (id: string | undefined) => iconUrls[`../ui/admin/assets/map-icons/${id}.svg`];
export const MAP_ICON_SIZE = 13.7143;

/** 원본 도면이나 로컬 편집 기록을 읽지 않고 공개 SVG와 사용자가 고른 표시만 결합합니다. */
export async function writeMapArtwork(base: Blob, marks: readonly MapMark[]): Promise<FloorMapInput> {
  const parsed = await inspectSvgFile(base);
  if (!parsed.ok) throw Error(parsed.problems.join(' '));
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(parsed.bytes), 'image/svg+xml');
  const group = doc.createElementNS(SVG_NS, 'g');
  const unit = markSize(parsed.root.viewBox);
  const element = (tag: string, attrs: Record<string, number | string>) => {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    group.append(node);
    return node;
  };
  for (const mark of marks) {
    const { x, y } = mark.point;
    if (mark.kind === 'block') element('rect', {
      x: x - 2.5 * unit, y: y - unit, width: 5 * unit, height: 2 * unit, rx: unit / 3, fill: MARK_BACKGROUND, stroke: MARK_COLOR,
    });
    if (mark.kind === 'icon') {
      element('circle', { cx: x, cy: y, r: unit, fill: MARK_COLOR });
      const source = iconRaw[`../ui/admin/assets/map-icons/${mark.symbol}.svg`];
      if (!source) throw Error('등록된 지도 아이콘을 찾을 수 없습니다.');
      const icon = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
      const scale = 1.15 * unit / MAP_ICON_SIZE;
      const holder = element('g', { transform: `translate(${x - .575 * unit} ${y - .575 * unit}) scale(${scale})` });
      const clone = doc.importNode(icon, true);
      clone.querySelectorAll('[id]').forEach((node, index) => node.setAttribute('id', `cms-mark-${mark.id}-${index}`));
      holder.append(clone);
    }
    const label = element('text', {
      x, y: mark.kind === 'icon' ? y + 1.65 * unit : y, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
      'font-size': unit, fill: '#172435',
    });
    label.textContent = mark.label;
  }
  if (marks.length) doc.documentElement.append(group);
  const bytes = marks.length ? new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }) : base;
  const checked = await inspectSvgFile(bytes);
  if (!checked.ok) throw Error(checked.problems.join(' '));
  return { bytes, viewBox: checked.root.viewBox, width: checked.root.width, height: checked.root.height, contentHash: checked.contentHash, byteLength: checked.byteLength };
}
