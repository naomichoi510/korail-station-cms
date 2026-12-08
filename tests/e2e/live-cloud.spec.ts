import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { openTestStation } from './helpers';

const endpoint = 'http://127.0.0.1:49185/**';
const buffer = readFileSync('contract/v1.1/mock-station.zip');
const revision = createHash('sha256').update(unzipSync(new Uint8Array(buffer))['station.json']!).digest('hex');
const pointer = { protocol: 'station-cloud-v1', stationId: 'TEST', updatedAt: '2026-12-09T00:00:00Z', revision };

test('서버 revision ZIP 복원 준비·비교·충돌 보호 및 인증 실패를 로컬 응답으로 검사합니다', async ({ page }) => {
  let put = 0;
  let readPackage = 0;
  let rejectRead = false;
  let conflict = true;
  await page.route(endpoint, async route => {
    const request = route.request();
    const headers = { 'Access-Control-Allow-Origin': request.headers().origin ?? '', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, If-Match, X-Station-Intent' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (request.url().endsWith('/TEST/current')) {
      return route.fulfill({ status: rejectRead ? 401 : 200, json: pointer, headers });
    }
    if (request.url().endsWith(`/TEST/revisions/${revision}/package`)) {
      readPackage++;
      return route.fulfill({ status: 200, body: buffer, contentType: 'application/zip', headers });
    }
    if (request.url().endsWith('/TEST/draft') && request.method() === 'PUT') {
      put++;
      expect(request.headers()['if-match']).toBe(`"${revision}"`);
      expect(request.headers()['x-station-intent']).toBe('cloud-save');
      return conflict ? route.fulfill({ status: 409, json: { error: 'revision-conflict' }, headers }) :
        route.fulfill({ status: 201, json: { pointer }, headers });
    }
    if (request.url().endsWith('/publication-requests')) return route.fulfill({ status: 200, json: { status: 'blocked', publicationReady: false }, headers });
    return route.fulfill({ status: 403, headers });
  });
  await openTestStation(page);
  const cloud = page.getByTestId('cloud-sync-panel');
  const save = cloud.getByRole('button', { name: '클라우드에 저장' });
  const compare = cloud.getByRole('checkbox', { name: /서버 ZIP과 비교/ });
  await expect(cloud.getByTestId('saved-cloud-revision')).toContainText(revision);
  await expect(save).toBeDisabled();
  await expect(compare).toBeDisabled();
  const download = page.waitForEvent('download');
  await cloud.getByRole('button', { name: '서버 ZIP 내려받기' }).click();
  expect(readFileSync(await (await download).path())).toEqual(buffer);
  expect(readPackage).toBe(1);
  await expect(save).toBeDisabled();
  await compare.check();
  await save.click();
  await expect(cloud.getByRole('status')).toContainText('다른 편집자가 먼저 저장했습니다');
  await expect(save).toBeDisabled();
  await expect(cloud.getByRole('button', { name: '게시 검토 요청' })).toBeDisabled();
  expect(put).toBe(1);
  await expect(page.getByRole('button', { name: 'TEST ZIP 백업 내려받기' })).toBeEnabled();
  rejectRead = true;
  await cloud.getByRole('button', { name: '현재 revision 다시 확인' }).click();
  await expect(cloud.getByRole('status')).toContainText('Cloudflare Access 로그인');
  await expect(save).toBeDisabled();
  expect(put).toBe(1);
  rejectRead = false;
  conflict = false;
  await cloud.getByRole('button', { name: '현재 revision 다시 확인' }).click();
  await expect(cloud.getByTestId('saved-cloud-revision')).toContainText(revision);
  const updatedDownload = page.waitForEvent('download');
  await cloud.getByRole('button', { name: '서버 ZIP 내려받기' }).click();
  await updatedDownload;
  await compare.check();
  await save.click();
  await expect(cloud.getByRole('status')).toContainText('클라우드에 저장했습니다. 운영 게시 미승인입니다.');
  await cloud.getByRole('button', { name: '게시 검토 요청' }).click();
  await expect(cloud.getByRole('status')).toContainText('게시 필수 조건을 충족하지 못했습니다.');
  expect(put).toBe(2);
});
