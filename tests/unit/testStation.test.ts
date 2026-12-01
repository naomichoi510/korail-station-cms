import { describe, expect, it } from 'vitest';
import mock from '../../contract/v1.1/mockStation.json';
import { readSvgRoot, floorMapMetadataMatches } from '../../src/domain/svg/svgRoot';
import { isInsideViewBox } from '../../src/domain/coords/viewport';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pkg = fileURLToPath(new URL('../../contract/v1.1/', import.meta.url));

describe('TEST 합성 초안과 평면도 정합성', () => {
  it('1.1 draft이며 모든 Reviewable이 개발 전용·미검증이다', () => {
    expect(mock.kind).toBe('draft');
    expect(mock.schemaVersion).toBe('1.1');
    const d = mock.data;
    const reviewables = [d.station, ...d.floors, ...d.nodes, ...d.edges, ...d.destinations, ...d.qrLocations, ...d.assets];
    for (const r of reviewables) {
      expect(r.developmentOnly).toBe(true);
      expect(r.verification.status).toBe('unverified');
    }
  });

  it('각 층 평면도 SVG 루트가 Floor.viewBox·Asset 크기와 일치하고 노드가 범위 안에 있다', () => {
    const d = mock.data;
    for (const floor of d.floors) {
      const asset = d.assets.find((a) => a.id === floor.mapAssetId);
      expect(asset?.kind).toBe('floorMap');
      const svg = readFileSync(pkg + asset!.path, 'utf8');
      const tag = /^<svg\b([^>]*)>/.exec(svg)?.[1] ?? '';
      const attr = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(tag)?.[1] ?? null;
      const root = readSvgRoot({ viewBox: attr('viewBox'), width: attr('width'), height: attr('height') });
      expect(floorMapMetadataMatches(root, { width: asset!.width, height: asset!.height }, floor.viewBox)).toBe(true);
      for (const node of d.nodes.filter((n) => n.floorId === floor.id)) {
        expect(isInsideViewBox(node.point, floor.viewBox!)).toBe(true);
      }
    }
  });
});
