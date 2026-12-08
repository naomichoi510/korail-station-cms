import { expect, test } from '@playwright/test';
import type { storeExporterFixture } from '../fixtures/exporter-station';
import type { openRepository } from '../../src/storage/indexedDbRepository';
import type { saveCategory, saveDestinationMenu } from '../../src/domain/editor/commands';

for (const [width, height] of [[1440, 900], [1280, 800], [1100, 768]] as const) {
  test(`관리자 데스크톱 ${width}×${height}에서 편집과 저장에 접근하고 문서 스크롤이 생기지 않습니다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/desktop-fixture-host', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto('/desktop-fixture-host');
    await page.evaluate(async () => {
      const modulePath = '/tests/fixtures/exporter-station.ts';
      const fixture = await import(/* @vite-ignore */ modulePath) as { storeExporterFixture: typeof storeExporterFixture };
      await fixture.storeExporterFixture('complete');
    });
    await page.goto('/');
    await expect(page.getByTestId('live-draft')).toContainText('LABX');
    const nav = page.getByRole('navigation', { name: '관리자 화면' });
    const go = (name: string) => nav.getByRole('button', { name, exact: true }).click();
    const boundedDocument = async () => {
      const size = await page.evaluate(() => {
        const root = document.documentElement;
        return { x: root.scrollWidth - root.clientWidth, y: root.scrollHeight - root.clientHeight };
      });
      expect(size).toEqual({ x: 0, y: 0 });
      await expect(page.getByRole('banner').getByRole('button', { name: '저장', exact: true })).toBeInViewport();
    };

    await expect(nav.getByRole('button', { name: '기본정보', exact: true })).toHaveAttribute('aria-current', 'page');
    await boundedDocument();
    await go('편의시설 분류');
    await expect(page.getByRole('table', { name: '편의시설 분류 메뉴' }).getByRole('row')).toHaveCount(3);
    await page.getByRole('searchbox').fill('dining');
    await expect(page.getByRole('table', { name: '편의시설 분류 메뉴' }).getByRole('row')).toHaveCount(2);
    await page.getByRole('table', { name: '편의시설 분류 메뉴' }).getByRole('button', { name: '수정' }).click();
    await expect(page.getByRole('form', { name: 'dining' })).toBeFocused();
    const recordNav = page.getByRole('navigation', { name: '기록 섹션' });
    await recordNav.getByRole('button', { name: '목적지', exact: true }).click();
    await expect(page.getByRole('region', { name: '목적지 관리' })).toBeFocused();
    await boundedDocument();
    await go('층·지도');
    const floor = page.getByRole('article', { name: '합성 1층 층' });
    const manage = floor.getByLabel('합성 1층 층 관리');
    await manage.click();
    const edit = floor.getByRole('button', { name: '층 정보 수정' });
    await edit.click();
    const dialog = page.getByRole('dialog', { name: '층 정보 수정' });
    await expect(dialog.getByLabel('축척 근거')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(manage).toBeFocused();
    await boundedDocument();

    await go('길안내 편집');
    await expect(page.getByRole('complementary', { name: '지점·구간 목록' })).toBeInViewport();
    await page.getByRole('tab', { name: /구간/ }).click();
    await page.getByRole('button', { name: /합성 승강장 출발점 → 합성 하부 연결점/ }).click();
    const inspector = page.getByRole('complementary', { name: '구간 정보' });
    await expect(inspector).toBeInViewport();
    await expect(inspector.getByRole('button', { name: '이 방향 구간 삭제' })).toBeInViewport();
    await page.getByRole('button', { name: '확대', exact: true }).click();
    await page.getByRole('button', { name: '맞춤', exact: true }).click();
    await inspector.getByRole('tab', { name: '안내', exact: true }).click();
    await expect(inspector.getByRole('textbox', { name: '안내 문구 영어' })).toBeVisible();
    await boundedDocument();
    await page.getByRole('banner').getByRole('button', { name: '백업', exact: true }).click();
    await expect(page.getByRole('button', { name: 'LABX ZIP 백업 내려받기' })).toBeVisible();
    await boundedDocument();
  });
}

test('실제 메뉴 ID로 분류하고 편의시설 표의 검색 및 10행 페이지를 유지합니다', async ({ page }) => {
  await page.route('**/desktop-fixture-host', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/desktop-fixture-host');
  await page.evaluate(async () => {
    const fixturePath = '/tests/fixtures/exporter-station.ts';
    const repoPath = '/src/storage/indexedDbRepository.ts';
    const editorPath = '/src/domain/editor/commands.ts';
    const fixture = await import(/* @vite-ignore */ fixturePath) as { storeExporterFixture: typeof storeExporterFixture };
    const storage = await import(/* @vite-ignore */ repoPath) as { openRepository: typeof openRepository };
    const editor = await import(/* @vite-ignore */ editorPath) as { saveCategory: typeof saveCategory; saveDestinationMenu: typeof saveDestinationMenu };
    await fixture.storeExporterFixture('complete');
    const repository = await storage.openRepository();
    const initial = (await repository.load('LABX'))!;
    const category = editor.saveCategory(initial, 'exit', { ko: '합성 나가는 곳', en: 'Synthetic exit group' }, false);
    if (!category.ok) throw Error(category.message);
    let workspace = category.value;
    for (const [id, categoryId] of [
      ...Array.from({ length: 10 }, (_, i) => [`synthetic-facility-${i + 1}`, 'facilities'] as const),
      ['station-exits', 'exit'], ['parking', 'exit'], ['unknown-menu', 'exit'],
    ] as const) {
      const result = editor.saveDestinationMenu(workspace, {
        id, categoryId, name: { ko: `합성 ${id}`, en: `Synthetic ${id}` },
        destinationIds: [workspace.draft.data.destinations[0]!.id], legacyMobileDestinationId: null,
      }, false);
      if (!result.ok) throw Error(result.message);
      workspace = result.value;
    }
    await repository.save(workspace, initial);
  });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: '관리자 화면' });
  await nav.getByRole('button', { name: '편의시설 분류', exact: true }).click();
  const table = page.getByRole('table', { name: '편의시설 분류 메뉴' });
  await expect(table.getByRole('row')).toHaveCount(11);
  await page.getByRole('button', { name: '다음 페이지' }).click();
  await expect(table.getByRole('row')).toHaveCount(3);
  await page.getByRole('searchbox').fill('synthetic-facility-10');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table.getByRole('row').nth(1)).toContainText('synthetic-facility-10');

  await nav.getByRole('button', { name: '출입구', exact: true }).click();
  await expect(page.getByRole('table')).toContainText('station-exits');
  await expect(page.getByRole('table')).not.toContainText('parking');
  await nav.getByRole('button', { name: '교통수단', exact: true }).click();
  await expect(page.getByRole('table')).toContainText('parking');
  await expect(page.getByRole('table')).not.toContainText('unknown-menu');
  await nav.getByRole('button', { name: 'QR·목적지·메뉴', exact: true }).click();
  await expect(page.getByRole('form', { name: 'unknown-menu' })).toBeAttached();
});
