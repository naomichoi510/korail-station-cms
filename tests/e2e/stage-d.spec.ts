import { openTestStation } from './helpers';
import { expect, test, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';

const dir = mkdtempSync(join(tmpdir(), 'cms-e2e-d-'));
const svg = join(dir, 'floor.svg');
writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 680" width="1400" height="680"><rect x="20" y="150" width="1190" height="400" fill="#eef"/></svg>');
const mockZip = 'contract/v1.1/mock-station.zip';
const evilZip = join(dir, 'evil.zip');
{
  const files = unzipSync(new Uint8Array(readFileSync(mockZip)));
  files['../escape.png'] = strToU8('x');
  writeFileSync(evilZip, zipSync(files));
}
const brokenZip = join(dir, 'broken.zip');
writeFileSync(brokenZip, readFileSync(mockZip).subarray(0, 5000));

async function clickMap(page: Page, x: number, y: number) {
  const box = (await page.locator('img.map-image').boundingBox())!;
  await page.mouse.click(box.x + (x / 1400) * box.width, box.y + (y / 680) * box.height);
}

async function downloadZip(page: Page, name: RegExp): Promise<Record<string, Uint8Array>> {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  const path = await dl.path();
  return unzipSync(new Uint8Array(readFileSync(path)));
}

test('ZIP 백업·가져오기, 손상/경로 탈출 거부 시 기존 상태 유지, 새로고침 복원', async ({ page }) => {
  await openTestStation(page);
  await expect(page.getByRole('status').filter({ hasText: '이 브라우저에 저장됨' })).toBeVisible();
  const backup = page.getByLabel('백업과 가져오기');
  const zipInput = backup.locator('input[type="file"]');

  // 1) TEST 백업: station.json + 자산 15개
  const testFiles = await downloadZip(page, /TEST ZIP 백업 내려받기/);
  expect(Object.keys(testFiles).length).toBe(16);
  expect(testFiles['assets/TEST-A101.png']).toEqual(new Uint8Array(readFileSync('contract/v1.1/assets/TEST-A101.png')));

  // 2) 계약 샘플 ZIP 가져오기 → 같은 역(TEST) 덮어쓰기 확인
  await zipInput.setInputFiles(mockZip);
  const confirm = page.getByRole('alertdialog', { name: '가져오기 확인' });
  await expect(confirm).toContainText('파일 15');
  await expect(confirm).toContainText('같은 역사(TEST)');
  await confirm.getByRole('button', { name: '덮어쓰고 가져오기' }).click();
  await expect(backup).toContainText('TEST 역사를 가져왔습니다');
  // 가져온 Blob으로 지도·사진 표시
  await expect.poll(() => page.locator('img.map-image').evaluate((i: HTMLImageElement) => i.src.startsWith('blob:'))).toBe(true);
  await expect.poll(() => page.locator('.edge-thumb').count()).toBeGreaterThan(0);

  // 3) QAS 만들기: 층 + 지점 2개
  await page.getByRole('button', { name: '+ 새 역사' }).click();
  await page.getByLabel('역 ID').fill('QAS');
  await page.getByLabel('역 이름 한국어').fill('시험역');
  await page.getByRole('button', { name: '만들기' }).click();
  await page.getByRole('button', { name: '+ 평면도로 층 추가' }).click();
  await page.locator('input[name="map"]').setInputFiles(svg);
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await page.getByRole('button', { name: '지점 추가 (N)' }).click();
  await clickMap(page, 200, 300);
  await clickMap(page, 500, 300);
  await expect(page.locator('[data-node-id]')).toHaveCount(2);
  const djnFiles = await downloadZip(page, /QAS ZIP 백업 내려받기/);
  expect(Object.keys(djnFiles).sort()).toEqual(['assets/QAS-A001.svg', 'station.json']);
  const djnZip = join(dir, 'djn.zip');
  writeFileSync(djnZip, zipSync(djnFiles));

  // 4) 지점을 하나 더 추가한 뒤, 잘못된 ZIP은 거부되고 상태가 그대로인지
  await clickMap(page, 800, 300);
  await expect(page.locator('[data-node-id]')).toHaveCount(3);
  await zipInput.setInputFiles(evilZip);
  await expect(page.getByRole('alert', { name: '가져오기 실패' })).toContainText('상위/현재 폴더 경로');
  await expect(page.getByRole('alert', { name: '가져오기 실패' })).toContainText('기존 데이터는 바뀌지 않았습니다');
  await zipInput.setInputFiles(brokenZip);
  await expect(page.getByRole('alert', { name: '가져오기 실패' })).toContainText('손상');
  await expect(page.locator('[data-node-id]')).toHaveCount(3);
  await expect(page.getByRole('combobox', { name: '역사' })).toHaveValue('QAS');

  // 5) 백업 ZIP으로 되돌리기 (덮어쓰기) → 지점 2개
  await zipInput.setInputFiles(djnZip);
  await page.getByRole('alertdialog', { name: '가져오기 확인' }).getByRole('button', { name: '덮어쓰고 가져오기' }).click();
  await expect(page.locator('[data-node-id]')).toHaveCount(2);
  // 자동 저장(400ms 지연) 완료 대기
  await page.waitForTimeout(800);
  await expect(page.getByRole('status').filter({ hasText: /이 브라우저에 저장됨 .+/ })).toBeVisible();

  // 6) 새로고침 후에도 복원 상태 유지
  await page.reload();
  await expect(page.getByRole('combobox', { name: '역사' })).toHaveValue('QAS');
  await expect(page.locator('[data-node-id]')).toHaveCount(2);
});
