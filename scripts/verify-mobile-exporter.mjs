import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const [mobileArg, zipDirectory] = process.argv.slice(2);
if (!mobileArg || !zipDirectory) throw Error('npm run test:exporter:mobile -- <모바일 저장소 절대 경로> <CMS 합성 ZIP 디렉터리>');
const mobile = resolve(mobileArg);
const { build } = createRequire(join(mobile, 'package.json'))('esbuild');

// 모바일 작업 파일을 읽기만 하며 브라우저 기본 ZIP/이미지 디코더와 엔진을 실행합니다.
const bundle = await build({
  stdin: { contents: "export { importCmsArchive } from './src/dev/cms/workspace.ts'", resolveDir: mobile },
  bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'cmsMobileValidation',
  define: { 'import.meta.env': JSON.stringify({ DEV: true, VITE_SERVICE_MODE: 'development-preview' }) },
});

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
try {
  // 빈 페이지는 브라우저 가로채기로 응답합니다. 서버, 등록용 IndexedDB, 운영 API를 사용하지 않습니다.
  const page = await browser.newPage();
  const isolated = 'http://127.0.0.1:49186/';
  await page.route('**/*', route => route.request().url() === isolated
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>합성 Exporter 인계 검증</title>' })
    : route.abort());
  await page.goto(isolated);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });

  for (const mode of ['complete', 'incomplete']) {
    const filename = join(zipDirectory, `LABX-${mode}.zip`);
    const bytes = await readFile(filename);
    const result = await page.evaluate(async ({ zip, mode }) => {
      const imported = await globalThis.cmsMobileValidation.importCmsArchive(Uint8Array.from(zip));
      if (!imported.ok) return { error: imported.error };
      const ws = imported.value;
      if (ws.dataset.data.station.id !== 'LABX' || ws.publicationReady !== false) throw Error('합성 초안만 검증합니다.');
      const platformA = 'LABX-PLATFORM-A';
      const platformB = 'LABX-PLATFORM-B';
      const concourse = 'LABX-CONCOURSE-A';
      const destination = number => `LABX-D00${number}`;
      const route = (qrId, destinationId) => ws.route({ qrId, destinationId, profile: 'shortest' });
      try {
        if (mode === 'incomplete') {
          const missingText = await route(platformB, destination(1));
          const missingPhoto = await route(concourse, destination(2));
          const missingEdge = await route(concourse, destination(4));
          const qrTextIssues = ws.validatorReport.issues.filter(issue =>
            issue.code === 'approval.text' && issue.recordId === platformB && issue.path.includes('/description/')).map(issue => issue.path);
          return { missingText: missingText.error?.code, missingPhoto: missingPhoto.error?.code, missingEdge: missingEdge.error?.code, qrTextIssues };
        }

        const cases = [];
        for (const qr of [platformA, concourse]) {
          for (let i = 1; i <= 4; i++) {
            const query = await route(qr, destination(i));
            if (!query.ok) throw Error(`${qr} → ${destination(i)}: ${query.error.code}`);
            const { model, geometry } = query.value;
            if (!geometry.ok) throw Error(geometry.error.code);
            const steps = await Promise.all(model.steps.map(async step => {
              const src = ws.resolveImagePath(step.imageUrl);
              if (!src) throw Error('현재 세션 사진 URL 없음');
              const img = new globalThis.Image();
              img.src = src;
              await img.decode();
              return { photo: img.naturalWidth > 0, arrow: step.arrow?.rotation, ko: step.instruction, en: step.translations?.en?.instruction };
            }));
            const { path } = model.source;
            cases.push({ qr, goal: destination(i), originNodeId: path.originNodeId, resolvedQr: path.originQrId,
              resolvedDestination: model.destination.id, targetNode: path.nodeIds.at(-1), edges: path.edgeIds,
              floorTransitions: [...new Set(geometry.value.flatMap(f => f.transitions.map(t => t.edgeId)))],
              guideEdges: model.source.guideSteps.map(step => step.edgeId), steps });
          }
        }
        const aliasEquivalent = await route(platformB, destination(1));
        const catalog = ws.locationCatalog();
        const located = catalog.resolve([concourse]);
        const facilities = ws.facilityCatalog();
        return { cases, platformB: aliasEquivalent.ok ? { node: aliasEquivalent.value.model.source.path.originNodeId,
          qr: aliasEquivalent.value.model.source.path.originQrId, edges: aliasEquivalent.value.model.source.path.edgeIds } : aliasEquivalent.error,
          relocation: { status: located.status, node: located.location?.nodeId, floor: located.location?.mapPosition?.floorId,
            sameDestination: cases[0].goal === cases[4].goal, revisedEdges: cases[4].edges },
          facilities: facilities?.points.map(point => [point.typeId, point.destinationId]),
        };
      } finally {
        ws.dispose();
      }
    }, { zip: Array.from(bytes), mode });

    assert.ok(!result.error, JSON.stringify(result.error));
    if (mode === 'complete') {
      assert.equal(result.cases.length, 8);
      for (const [index, entry] of result.cases.entries()) {
        const fromPlatform = index < 4;
        const target = index % 4 + 1;
        const lastEdge = `LABX-E00${target + 2}`;
        assert.equal(entry.originNodeId, fromPlatform ? 'LABX-N001' : 'LABX-N003');
        assert.equal(entry.resolvedQr, entry.qr);
        assert.equal(entry.resolvedDestination, entry.goal);
        assert.equal(entry.targetNode, `LABX-N00${target + 3}`);
        assert.deepEqual(entry.edges, fromPlatform ? ['LABX-E001', 'LABX-E002', lastEdge] : [lastEdge]);
        assert.deepEqual(entry.floorTransitions, fromPlatform ? ['LABX-E002'] : []);
        assert.deepEqual(entry.guideEdges, entry.edges);
        assert.equal(entry.steps.length, entry.edges.length);
        for (const step of entry.steps) {
          assert.equal(step.photo, true);
          assert.equal(step.arrow, 90);
          assert.match(step.ko, /^합성 안내 문장/);
          assert.match(step.en, /^Synthetic instruction/);
        }
        console.log(`${entry.qr} → ${entry.goal}: ${entry.edges.join(' → ')} · 안내 ${entry.steps.length}단계`);
      }
      assert.deepEqual(result.platformB, { node: 'LABX-N001', qr: 'LABX-PLATFORM-B', edges: result.cases[0].edges });
      assert.deepEqual(result.relocation, { status: 'valid', node: 'LABX-N003', floor: 'LABX-F002',
        sameDestination: true, revisedEdges: ['LABX-E003'] });
      assert.deepEqual(result.facilities, [['dining', 'LABX-D001'], ['luggage-lockers', 'LABX-D002'],
        ['luggage-lockers', 'LABX-D003'], ['luggage-lockers', 'LABX-D004']]);
      console.log('동일 노드의 두 QR, 목적지를 유지한 맞이방 재계산, 시설 유형 2개 확인');
    } else {
      assert.deepEqual(result, { missingText: 'missing-text', missingPhoto: 'guide-incomplete', missingEdge: 'no-route',
        qrTextIssues: ['/data/qrLocations/1/description/en', '/data/qrLocations/1/description/ko'] });
      console.log('두 번째 QR 설명 누락 · 사진 누락 · 방향성 구간 누락을 각각 검출');
    }
    console.log(`LABX-${mode}.zip SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`);
  }
} finally {
  await browser.close();
}
