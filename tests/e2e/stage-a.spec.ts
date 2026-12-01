import { openTestStation } from './helpers';
import { expect, test } from '@playwright/test';

test('TEST 역사 평면도가 표시되고 확대 후에도 지점 좌표가 같다', async ({ page }) => {
  await openTestStation(page);
  await expect(page.getByText('TEST 합성 데이터 · 개발 전용 · 미검증')).toBeVisible();
  await expect(page.locator('img.map-image')).toBeVisible();
  await expect.poll(() => page.locator('img.map-image').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  const node = page.locator('.map-node circle').first();
  await node.click();
  const props = page.getByLabel('지점 편집');
  await expect(props).toContainText('TEST-N001');
  const coordBefore = [await props.getByLabel('x').inputValue(), await props.getByLabel('y').inputValue()];

  const canvas = page.locator('.map-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -600);
  await page.getByRole('button', { name: '확대' }).click();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();

  await expect(props.getByLabel('x')).toHaveValue(coordBefore[0]!);
  await expect(props.getByLabel('y')).toHaveValue(coordBefore[1]!);
  await page.screenshot({ path: 'test-results/stage-a-zoomed.png' });

  await page.getByRole('button', { name: /2층/ }).click();
  await expect(page.locator('.map-node')).toHaveCount(4);
  await page.getByRole('button', { name: '맞춤' }).click();
  await page.screenshot({ path: 'test-results/stage-a-floor2.png' });
});

test('키보드로 확대/이동/맞춤을 할 수 있다', async ({ page }) => {
  await openTestStation(page);
  const canvas = page.locator('.map-canvas');
  await canvas.focus();
  const zoom = page.locator('.map-zoom');
  const before = await zoom.textContent();
  await page.keyboard.press('+');
  await expect(zoom).not.toHaveText(before!);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('0');
  await expect(zoom).toHaveText(before!);
});
