import { expect, test } from '@playwright/test';

test('합성 fixture 경로 미리보기: 성공 단계·층 전환·안전한 실패, 실제 역은 엔진 전 미제공', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status').filter({ hasText: '이 브라우저에 저장됨' })).toBeVisible();
  await page.getByRole('button', { name: '경로 미리보기' }).click();

  const cases = page.getByLabel('미리보기 사례');
  await expect(cases.locator('.edge-item')).toHaveCount(8);
  const result = page.getByLabel('미리보기 결과');
  await expect(result).toContainText('합성 fixture 시안 (공통 경로 엔진 아님)');
  await expect(result).toContainText('TEST·개발용 데이터가 차단');

  // 성공: 단차 없는 길 (엘리베이터)
  await cases.locator('.edge-item', { hasText: 'stepFree' }).first().click();
  await expect(result).toContainText('총 4단계 · 합성 비용 26m');
  const steps = result.getByLabel('안내 단계').locator('li');
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(0).locator('img')).toBeVisible();
  await expect.poll(() => steps.nth(0).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  // 1층 지도: 경로 구간 강조·번호
  await expect(page.locator('[data-route-edge-id]')).toHaveCount(2); // E001, E008 (1층 안)
  await expect(page.locator('.map-step-no')).toHaveCount(2);
  // 4단계(2층) 선택 → 2층 지도
  await steps.nth(3).getByRole('button').click();
  await expect(page.getByRole('toolbar', { name: '경로 층' }).getByRole('button', { pressed: true })).toContainText('2');
  await expect(page.locator('[data-route-edge-id="TEST-E010"]')).toHaveCount(1);
  await expect(steps.nth(3)).toHaveClass(/active/);

  // 실패: 엘리베이터 운행 중지 가정 → 안전한 실패, 경로 없음
  await cases.locator('.edge-item', { hasText: 'closed-lift' }).click();
  await expect(result).toContainText('TEST-E009 구간을 통행 불가');
  await expect(page.getByRole('alert', { name: '안내 불가' })).toContainText('역무원');
  await expect(page.locator('[data-route-edge-id]')).toHaveCount(0);

  // 편집 화면에서 지도를 바꾸면 fixture와 어긋나 표시하지 않음
  await page.getByRole('button', { name: '편집', exact: true }).click();
  await page.locator('.edge-item', { hasText: 'TEST-E006' }).click();
  await page.getByLabel('구간 편집').getByLabel('종류').selectOption('stairs');
  await page.getByRole('button', { name: '경로 미리보기' }).click();
  await cases.locator('.edge-item', { hasText: 'shortest' }).click();
  await expect(result).toContainText('총 4단계'); // shortest는 E006을 쓰지 않음
  await cases.locator('.edge-item', { hasText: 'avoidStairs' }).click();
  await expect(page.getByRole('alert', { name: '미리보기 불가' })).toContainText('계단 피하기 경로에 계단');
  await expect(page.locator('[data-route-edge-id]')).toHaveCount(0);

  // 실제 역(DJN)은 공통 엔진 전 미리보기 미제공
  await page.getByRole('button', { name: '+ 새 역사' }).click();
  await page.getByLabel('역 ID').fill('DJN');
  await page.getByLabel('역 이름 한국어').fill('대전역');
  await page.getByRole('button', { name: '만들기' }).click();
  await expect(page.getByLabel('층과 구간')).toContainText('공통 경로 엔진');
  await expect(page.getByLabel('미리보기 사례')).toHaveCount(0);
});
