import { expect, test, type Page } from '@playwright/test';

async function clickMap(page: Page, x: number, y: number) {
  const box = (await page.locator('img.map-image').boundingBox())!;
  await page.mouse.click(box.x + (x / 1400) * box.width, box.y + (y / 680) * box.height);
}

test('처음 열면 대전역 3층 지도와 축척이 들어 있고 바로 지점·구간을 만들 수 있다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status').filter({ hasText: '이 브라우저에 저장됨' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: '역사' })).toHaveValue('DJN');
  await expect(page.getByLabel('층과 구간')).toContainText('DJN-F003');
  await expect.poll(() => page.locator('img.map-image').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1400);
  await expect(page.getByLabel('지도 1단위 = ? m')).toHaveValue('0.133');

  await page.getByRole('button', { name: '지점 추가 (N)' }).click();
  await clickMap(page, 175, 300);
  await clickMap(page, 475, 300);
  await page.getByRole('button', { name: '구간 잇기 (E)' }).click();
  await page.locator('[data-node-id="DJN-N001"]').click();
  await page.locator('[data-node-id="DJN-N002"]').click();
  await page.keyboard.press('Escape');
  // 300단위 × 0.133 ≈ 39.9m 자동 계산
  await expect(page.getByLabel('구간 편집')).toContainText('39.9');

  // 새로고침해도 지도·지점 유지, 지도가 다시 덮어써지지 않음
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole('combobox', { name: '역사' })).toHaveValue('DJN');
  await expect(page.locator('[data-node-id]')).toHaveCount(2);
});
