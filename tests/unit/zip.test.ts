// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- 테스트에서 station.json을 임의로 변조하기 위함 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { checkEntryPath, readZipSafely, DEFAULT_LIMITS } from '../../src/exchange/safeZip';
import { exportStationZip, importStationZip } from '../../src/exchange/stationZip';
import { createStation } from '../../src/domain/editor/commands';

const mockZip = () => new Uint8Array(readFileSync('contract/v1.1/mock-station.zip'));

/** mock-station.zip을 풀어 수정한 뒤 다시 묶습니다. */
function remix(edit: (files: Record<string, Uint8Array>) => void): Uint8Array {
  const files = unzipSync(mockZip());
  edit(files);
  return zipSync(files as Zippable);
}

function editJson(edit: (d: Record<string, any>) => void): Uint8Array {
  return remix((f) => {
    const d = JSON.parse(new TextDecoder().decode(f['station.json'])) as Record<string, any>;
    edit(d);
    f['station.json'] = strToU8(JSON.stringify(d));
  });
}

async function problemsOf(zip: Uint8Array): Promise<string[]> {
  const r = await importStationZip(zip);
  if (r.ok) throw new Error('가져오기가 실패해야 합니다');
  return r.problems;
}

describe('ZIP 가져오기 (TEST 샘플)', () => {
  it('mock-station.zip을 가져오면 TEST 역과 자산 15개가 들어온다', async () => {
    const r = await importStationZip(mockZip());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.summary.stationId).toBe('TEST');
    expect(r.summary.assets).toBe(15);
    expect(r.ws.files.size).toBe(15);
    expect(r.ws.draft.schemaVersion).toBe('1.1');
    // 원본과 바이트 동일
    const a101 = new Uint8Array(await r.ws.files.get('assets/TEST-A101.png')!.arrayBuffer());
    expect(a101).toEqual(new Uint8Array(readFileSync('contract/v1.1/assets/TEST-A101.png')));
    // 다음 발급 번호는 기존 최대 번호 다음
    expect(r.ws.meta.issuedMax.A).toBe(202);
  });

  it('내보내기 → 다시 가져오기 왕복 시 draft와 파일 바이트가 같다', async () => {
    const first = await importStationZip(mockZip());
    if (!first.ok) throw new Error(first.problems.join());
    const out = await exportStationZip(first.ws);
    expect(Object.keys(unzipSync(out)).sort()).toEqual(Object.keys(unzipSync(mockZip())).sort());
    const second = await importStationZip(out);
    if (!second.ok) throw new Error(second.problems.join());
    expect(second.ws.draft).toEqual(first.ws.draft);
    for (const [path, blob] of first.ws.files) {
      expect(new Uint8Array(await second.ws.files.get(path)!.arrayBuffer())).toEqual(new Uint8Array(await blob.arrayBuffer()));
    }
    // 같은 내용이면 같은 ZIP 바이트(결정적 내보내기)
    expect(await exportStationZip(second.ws)).toEqual(out);
  });

  it('파일이 없는 자산은 내보내지 않고 실패한다', async () => {
    const ws = createStation('DJN', { ko: '대전역', en: 'Daejeon' });
    if (!ws.ok) throw new Error();
    const first = await importStationZip(mockZip());
    if (!first.ok) throw new Error();
    const broken = { ...first.ws, files: new Map([...first.ws.files].filter(([p]) => p !== 'assets/TEST-A101.png')) };
    await expect(exportStationZip(broken)).rejects.toThrow('assets/TEST-A101.png');
    // resolve로 보충하면 성공
    const ok = await exportStationZip(broken, async (a) => new Uint8Array(readFileSync(`contract/v1.1/${a.path}`)));
    expect(ok.length).toBeGreaterThan(0);
  });

  it('디코딩 검사기를 주면 손상 이미지를 막는다', async () => {
    const r = await importStationZip(mockZip(), { decode: () => Promise.reject(new Error('bad')) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.some((p) => p.includes('디코딩'))).toBe(true);
  });
});

describe('ZIP 보안 검사', () => {
  it('경로 규칙', () => {
    expect(checkEntryPath('station.json')).toBeNull();
    expect(checkEntryPath('assets/TEST-A101.png')).toBeNull();
    expect(checkEntryPath('../station.json')).toMatch(/상위/);
    expect(checkEntryPath('assets/../../x.png')).toMatch(/상위/);
    expect(checkEntryPath('assets\\x.png')).toMatch(/역슬래시/);
    expect(checkEntryPath('/etc/passwd')).toMatch(/절대/);
    expect(checkEntryPath('C:/x.png')).toMatch(/절대/);
    expect(checkEntryPath('other/x.png')).toMatch(/허용/);
    expect(checkEntryPath('assets/sub/x.png')).toMatch(/허용/);
  });

  it('ZIP이 아니거나 잘린 파일은 거부한다', async () => {
    expect((await problemsOf(strToU8('hello'))).join()).toMatch(/ZIP/);
    const z = mockZip();
    expect(readZipSafely(z.subarray(0, z.length - 30)).ok).toBe(false);
  });

  it('데이터가 손상되면(CRC) 거부한다', () => {
    const z = mockZip();
    const bad = z.slice();
    // station.json 로컬 데이터 중간 바이트를 뒤집습니다
    bad[200] = bad[200]! ^ 0xff;
    expect(readZipSafely(bad).ok).toBe(false);
  });

  it('경로 탈출·역슬래시·중복(대소문자) 엔트리를 거부한다', async () => {
    expect((await problemsOf(remix((f) => (f['../evil.png'] = new Uint8Array([1]))))).join()).toMatch(/상위/);
    expect((await problemsOf(remix((f) => (f['assets\\evil.png'] = new Uint8Array([1]))))).join()).toMatch(/역슬래시/);
    expect((await problemsOf(remix((f) => (f['assets/test-a101.png'] = new Uint8Array([1]))))).join()).toMatch(/중복/);
  });

  it('심볼릭 링크 엔트리를 거부한다', async () => {
    const z = remix((f) => {
      (f as Zippable)['assets/TEST-A999.png'] = [strToU8('/etc/passwd'), { os: 3, attrs: (0o120777 << 16) >>> 0 }];
    });
    expect((await problemsOf(z)).join()).toMatch(/심볼릭/);
  });

  it('압축 폭탄(선언보다 큰 해제·한도 초과)을 거부한다', () => {
    const bomb = zipSync({ 'assets/TEST-A900.png': new Uint8Array(30 * 1024 * 1024) }); // 30MB 0 → 수십 KB
    expect(bomb.length).toBeLessThan(200 * 1024);
    const r = readZipSafely(bomb);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join()).toMatch(/너무 큽니다|한도/);
    // 선언 크기를 작게 속여도 실제 해제 바이트로 막습니다
    const lied = bomb.slice();
    const dv = new DataView(lied.buffer);
    for (let i = lied.length - 22; i >= 0; i--) {
      if (dv.getUint32(i, true) === 0x02014b50) {
        dv.setUint32(i + 24, 100, true);
        break;
      }
    }
    const r2 = readZipSafely(lied);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.problems.join()).toMatch(/한도|손상/);
  });

  it('엔트리 수·총량 한도를 지킨다', () => {
    const many: Zippable = {};
    for (let i = 0; i < 5; i++) many[`assets/TEST-A${i}.png`] = new Uint8Array([i]);
    expect(readZipSafely(zipSync(many), { ...DEFAULT_LIMITS, maxEntries: 4 }).ok).toBe(false);
    expect(readZipSafely(zipSync(many), { ...DEFAULT_LIMITS, maxTotalBytes: 3 }).ok).toBe(false);
  });

  it('station.json 외 루트 파일, 참조되지 않는 파일, 빠진 파일을 거부한다', async () => {
    expect((await problemsOf(remix((f) => (f['readme.txt'] = strToU8('x'))))).join()).toMatch(/허용/);
    expect((await problemsOf(remix((f) => (f['assets/TEST-A999.png'] = f['assets/TEST-A101.png']!)))).join()).toMatch(/참조되지 않는/);
    expect((await problemsOf(remix((f) => delete f['assets/TEST-A102.png']))).join()).toMatch(/파일 없음/);
    expect((await problemsOf(remix((f) => delete f['station.json']))).join()).toMatch(/station\.json/);
  });

  it('해시·형식이 다른 파일을 거부한다', async () => {
    expect((await problemsOf(remix((f) => (f['assets/TEST-A101.png'] = f['assets/TEST-A102.png']!)))).join()).toMatch(/해시|길이/);
    expect((await problemsOf(remix((f) => (f['assets/TEST-A101.png'] = strToU8('<svg/>'))))).join()).toMatch(/형식|해시/);
    // 평면도 SVG에 스크립트
    const evil = remix((f) => (f['assets/TEST-A001.svg'] = strToU8('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 600"><script>alert(1)</script></svg>')));
    expect((await problemsOf(evil)).join()).toMatch(/TEST-A001\.svg/);
  });
});

describe('station.json 검사', () => {
  it('1.0이나 버전 없는 데이터는 자동 변환 없이 거부한다', async () => {
    expect((await problemsOf(editJson((d) => (d.schemaVersion = '1.0')))).join()).toMatch(/1\.0은 자동 변환하지 않습니다/);
    expect((await problemsOf(editJson((d) => delete d.schemaVersion))).join()).toMatch(/1\.1만/);
  });

  it('게시본·정의되지 않은 필드·깨진 JSON을 거부한다', async () => {
    expect((await problemsOf(editJson((d) => (d.kind = 'published')))).join()).toMatch(/초안/);
    expect((await problemsOf(editJson((d) => (d.extra = 1)))).join()).toMatch(/최상위 필드/);
    expect((await problemsOf(editJson((d) => (d.data.safetyNotices = []))))).toContain('data에 정의되지 않은 필드가 있습니다.');
    expect((await problemsOf(remix((f) => (f['station.json'] = strToU8('{oops'))))).join()).toMatch(/JSON/);
  });

  it('ID 형식·참조 오류를 찾는다', async () => {
    expect((await problemsOf(editJson((d) => (d.data.nodes[0].id = 'DJN-N001')))).join()).toMatch(/역 접두/);
    expect((await problemsOf(editJson((d) => (d.data.nodes[1].id = d.data.nodes[0].id)))).join()).toMatch(/중복/);
    expect((await problemsOf(editJson((d) => (d.data.edges[0].fromNodeId = 'TEST-N999')))).join()).toMatch(/지점 참조/);
    expect((await problemsOf(editJson((d) => (d.data.edges.find((e: any) => e.guide.photo).guide.photo.assetRevision = 'zz')))).join()).toMatch(/revision/);
  });
});
