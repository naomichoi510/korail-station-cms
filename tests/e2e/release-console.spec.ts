import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync, zipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import type { DraftEnvelope } from '../../src/contract';

test('동일 출처 관리자에서 revision 검토·통행 확인 후 명시적으로 게시합니다', async ({ page }) => {
  const sample = unzipSync(readFileSync('contract/v1.1/mock-station.zip'));
  const draft = JSON.parse(Buffer.from(sample['station.json']!).toString().replaceAll('TEST', 'DJN')) as DraftEnvelope;
  const files = Object.fromEntries(Object.entries(sample).map(([name, bytes]) => [name.replaceAll('TEST', 'DJN'), bytes]));
  const zip = Buffer.from(zipSync({ ...files, 'station.json': new TextEncoder().encode(JSON.stringify(draft)) }));
  const revision = createHash('sha256').update(zip).digest('hex');
  const pointer = { protocol: 'station-cloud-v1', stationId: 'DJN', revision, updatedAt: '2026-12-09T01:30:00.000Z' };
  let published = false;
  let passageChecked = false;
  await page.route('**/api/admin/stations/DJN/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/current')) return route.fulfill({ json: pointer });
    if (path.endsWith('/release')) return route.fulfill({ json: {
      canWrite: true, canPublish: true, publicationEnabled: true, publishedRevision: published ? revision : null, history: [],
    } });
    if (path.endsWith('/package')) return route.fulfill({ contentType: 'application/zip', body: zip });
    if (path.endsWith('/media-review')) {
      return route.fulfill({ json: { etag: 'media-check', review: { validUntil: '2026-12-09T03:00:00.000Z' } } });
    }
    if (path.endsWith('/control-review')) {
      if (request.method() === 'GET') return route.fulfill({ json: { etag: null, review: null } });
      expect(request.headers()['if-none-match']).toBe('*');
      expect(request.postDataJSON().edges).toEqual(draft.data.edges.map(edge => ({ id: edge.id, status: 'closed' })));
      passageChecked = true;
      return route.fulfill({ json: { etag: 'checked-control', review: { validUntil: '2026-12-09T03:00:00.000Z' } } });
    }
    if (path.endsWith('/validate')) return route.fulfill({ json: {
      revision, publicationReady: passageChecked, mediaReady: true, controlReady: passageChecked, report: { issues: [] },
    } });
    if (path.endsWith('/publish')) {
      const data = request.postDataJSON();
      expect(request.headers()['x-station-intent']).toBe('cloud-save');
      expect(data).toMatchObject({ revision, expectedPublishedRevision: null, confirmOperationalApproval: true, approvalRef: 'QA-PUBLISH' });
      published = true;
      return route.fulfill({ status: 201, json: pointer });
    }
    return route.fulfill({ status: 404 });
  });

  await page.goto('/');
  await page.getByRole('navigation', { name: '관리자 화면' }).getByRole('button', { name: '백업·클라우드' }).click();
  const panel = page.getByLabel('실제 역사 게시');
  await panel.getByRole('button', { name: '서버 초안과 공개 revision 확인' }).click();
  await panel.getByRole('button', { name: '서버 ZIP 검사 및 불러오기' }).click();
  await expect(panel).toContainText('ZIP SHA-256');
  const publish = panel.getByRole('button', { name: '선택한 revision 게시' });
  await expect(publish).toBeDisabled();
  await panel.getByText('현장 통행 확인', { exact: true }).click();
  const control = panel.locator('form').filter({ has: page.getByRole('button', { name: '통행 확인 기록 저장' }) });
  await control.getByLabel('현장 통행 확인 근거 코드').fill('QA-CONTROL');
  await control.getByLabel('실제 확인 일시 (UTC', { exact: false }).fill('2026-12-09T00:55:00.000Z');
  await control.getByLabel('통행 확인 만료 (UTC)').fill('2026-12-09T03:00:00.000Z');
  await expect(control.locator('select').first()).toHaveValue('');
  await control.getByRole('button', { name: '통행 확인 기록 저장' }).click();
  expect(passageChecked).toBe(false);
  for (const select of await control.locator('select').all()) await select.selectOption('closed');
  await control.getByRole('button', { name: '통행 확인 기록 저장' }).click();
  await expect(panel.getByRole('status')).toContainText('서버에 확인 기록을 저장');
  await panel.getByRole('button', { name: '게시 사전 검사' }).click();
  await expect(panel.getByLabel('게시 사전 검사 결과')).toContainText('통행 확인 유효');
  await panel.getByLabel('게시 승인 근거 코드').fill('QA-PUBLISH');
  await panel.getByLabel('선택한 revision의 운영 공개를 승인합니다.').check();
  await publish.click();
  await expect(panel.getByRole('status')).toContainText('게시 완료');
  expect(published).toBe(true);
});
