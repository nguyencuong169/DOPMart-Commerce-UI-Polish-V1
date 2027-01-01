import { expect, test } from '@playwright/test';
import { mockVisualApi, semanticColor } from './visualFixture';

for (const width of [320, 390, 768, 1440, 1920]) {
  test('V1 linked market has one title and directory workspace at ' + width, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockVisualApi(page);
    await page.goto('/partner-stores?ui=v1');

    const workspace = page.locator('.market-v1 > .partner-market');
    const header = workspace.locator('header.market-v1-hero');
    const title = workspace.getByRole('heading', { level: 1, name: 'Gian hàng liên kết' });
    const tools = workspace.locator('.market-tools');
    const row = workspace.locator('.pm1-row').first();
    await expect(title).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(row).toBeVisible();
    await expect(tools.getByRole('searchbox', { name: 'Tìm gian hàng' })).toBeVisible();
    await semanticColor(workspace, 'background-color', '--bg-surface');
    await page.evaluate(() => document.fonts.ready);

    const { x, y, width: w } = (await workspace.boundingBox())!;
    const h = (await header.boundingBox())!;
    const t = (await tools.boundingBox())!;
    expect(Math.abs(h.x - x)).toBeLessThanOrEqual(1);
    expect(Math.abs(h.y - y)).toBeLessThanOrEqual(1);
    expect(Math.abs(h.x + h.width - x - w)).toBeLessThanOrEqual(1);
    expect(t.y - h.y - h.height).toBeGreaterThanOrEqual(8);
    expect(await header.evaluate(el => {
      const cs = getComputedStyle(el);
      return cs.borderTopWidth === '0px' && cs.borderBottomWidth === '1px' && cs.borderRadius === '0px';
    })).toBe(true);

    if (width >= 768) {
      await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(header.locator('.market-v1-hero-awning')).toBeHidden();
      await expect(header.locator('.market-v1-hero-mark')).toHaveCSS('width', '24px');
      const crumb = (await page.locator('.market-v1 > .breadcrumb-trail').boundingBox())!;
      expect(Math.abs(y - crumb.y - crumb.height - 8)).toBeLessThanOrEqual(1);
    } else {
      await expect(header.locator('.market-v1-hero-awning')).toBeVisible();
      await expect(header.locator('p')).toBeHidden();
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (width === 1440 || width === 390) await page.screenshot({ path: testInfo.outputPath('partner-workspace-' + width + '.png') });
  });
}

test('V1 empty linked market preserves its registration CTA within the main card', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockVisualApi(page);
  await page.route('**/api/partner-stores', route => route.fulfill({ json: [] }));
  await page.goto('/partner-stores?ui=v1');
  const workspace = page.locator('.market-v1 > .partner-market');
  await expect(workspace.getByRole('heading', { level: 1, name: 'Gian hàng liên kết' })).toBeVisible();
  const action = workspace.getByRole('link', { name: 'Đăng ký gian hàng' });
  await expect(action).toBeVisible();
  await semanticColor(action, 'background-color', '--cta-primary-bg');
  const a = (await action.boundingBox())!;
  const w = (await workspace.boundingBox())!;
  expect(a.height).toBeGreaterThanOrEqual(44);
  expect(a.y + a.height).toBeLessThanOrEqual(w.y + w.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
