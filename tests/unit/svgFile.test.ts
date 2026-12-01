// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inspectSvgFile } from '../../src/exchange/svgFile';

const svg = (body: string, attrs = 'viewBox="0 0 100 50" width="100" height="50"') =>
  new Blob([`<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`]);

describe('평면도 SVG 파일 검사', () => {
  it('정상 SVG는 해시·크기·viewBox를 돌려준다', async () => {
    const r = await inspectSvgFile(svg('<rect x="1" y="1" width="10" height="10" fill="url(#g)"/><linearGradient id="g"/>'));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.contentHash).toMatch(/^[0-9a-f]{64}$/);
      expect(r.root.viewBox).toEqual({ minX: 0, minY: 0, width: 100, height: 50 });
      expect(r.root.width).toBe(100);
    }
  });

  it.each([
    ['script', '<script>alert(1)</script>'],
    ['foreignObject', '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml"/></foreignObject>'],
    ['image', '<image href="https://example.com/a.png"/>'],
    ['이벤트 속성', '<rect onclick="x()" width="1" height="1"/>'],
    ['외부 use', '<use href="other.svg#a"/>'],
    ['외부 url()', '<rect fill="url(https://e.com/x)" width="1" height="1"/>'],
  ])('%s 포함 SVG는 거부한다', async (_n, body) => {
    const r = await inspectSvgFile(svg(body));
    expect(r.ok).toBe(false);
  });

  it('viewBox 없음·% 크기·DOCTYPE·XML 오류는 거부한다', async () => {
    expect((await inspectSvgFile(svg('', 'width="100" height="50"'))).ok).toBe(false);
    expect((await inspectSvgFile(svg('', 'viewBox="0 0 1 1" width="100%" height="50"'))).ok).toBe(false);
    expect((await inspectSvgFile(new Blob(['<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>']))).ok).toBe(false);
    expect((await inspectSvgFile(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">']))).ok).toBe(false);
  });

  it('TEST 평면도 2개는 통과하고 해시가 Asset.contentHash와 같다', async () => {
    const mock = JSON.parse(readFileSync('contract/v1.1/mockStation.json', 'utf8')) as {
      data: { assets: { kind: string; path: string; contentHash: string }[] };
    };
    for (const a of mock.data.assets.filter((x) => x.kind === 'floorMap')) {
      const r = await inspectSvgFile(new Blob([new Uint8Array(readFileSync(`contract/v1.1/${a.path}`))]));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.contentHash).toBe(a.contentHash);
    }
  });

  it('대전역 3층 평면도(로컬에 있을 때만)를 통과시킨다', async () => {
    let bytes: Buffer;
    try {
      bytes = readFileSync(process.env.DJN_3F_SVG ?? '/nonexistent');
    } catch {
      return;
    }
    const r = await inspectSvgFile(new Blob([new Uint8Array(bytes)]));
    expect(r.ok ? [] : r.problems).toEqual([]);
  });
});
