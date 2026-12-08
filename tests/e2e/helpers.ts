import { expect, type Page } from '@playwright/test';

/** 시작 화면은 대전역(DJN)이므로, TEST 합성 데이터를 쓰는 시험은 TEST 역사로 바꿔서 시작합니다. */
export async function openTestStation(page: Page): Promise<void> {
  await page.goto('/?editor=compat');
  await expect(page.getByRole('status').filter({ hasText: '이 브라우저에 저장됨' })).toBeVisible();
  await page.getByRole('combobox', { name: '역사' }).selectOption('TEST');
}
