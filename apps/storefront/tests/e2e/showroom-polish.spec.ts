import { test, expect, type Page } from '@playwright/test';

const sizes = [
  { width: 1440, height: 900, cols: 3 },
  { width: 1024, height: 768, cols: 3 },
  { width: 768, height: 1024, cols: 2 },
  { width: 320, height: 640, cols: 1 },
  { width: 375, height: 667, cols: 1 },
  { width: 390, height: 844, cols: 1 },
  { width: 430, height: 932, cols: 1 },
];

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
}

// Run against the actual configured API with seeded categories, combos and component photos.
// No network stubs or orders; missing seed data must fail rather than count as a pass.
for (const size of sizes) {
  test(`showroom navigation and combo detail at ${size.width}px`, async ({ page }, info) => {
    test.skip(info.project.name !== 'viewport-1440', 'Explicit viewport matrix; run once per size');
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('.campaign-art').first()).toBeVisible();
    await noOverflow(page);
    await page.screenshot({path: info.outputPath('home.png')});
    if (size.width >= 960 || size.width < 768) {
      const trigger = page.locator(size.width >= 960 ? '.commerce-desktop-search-toggle' : '.mobile-search-toggle');
      if (size.width >= 960) {
        await expect(page.locator('.mobile-menu-btn')).toBeHidden();
        await expect(page.locator('.cart-link-label')).toBeHidden();
      }
      await trigger.click();
      const chips = page.locator('.commerce-search-categories');
      await expect(chips).toBeVisible();
      await expect(chips).toHaveCSS('flex-wrap', 'nowrap');
      const combo = chips.getByRole('button', { name: 'Combo', exact: true });
      await expect(combo).toBeVisible();
      await combo.click();
      await expect(combo).toHaveAttribute('aria-pressed', 'true');
      await noOverflow(page);
      await page.screenshot({path: info.outputPath('search.png')});
      await page.locator('#desktop-search').press('Enter');
      await expect(page).toHaveURL(/\/products\?.*category=combo/);
    }
    await page.goto('/products');
    await expect(page.locator('.catalog-sidebar')).toHaveCount(0);
    const catalog = page.locator('.catalog-corner-select');
    await expect(catalog).toBeVisible();
    await expect(catalog).toHaveCSS('position','fixed');
    await catalog.getByRole('button', { name: /^Catalog:/ }).click();
    await catalog.getByRole('option', { name: 'Combo', exact: true }).click();
    await expect(page).toHaveURL(/\/products\?.*category=combo/);
    const grid = page.locator('.catalog-combo-showroom .catalog213-results > .product-grid');
    await expect(grid.locator('.commerce-combo-card').first()).toBeVisible();
    await expect.poll(() => grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)).toBe(size.cols);
    await noOverflow(page);
    await page.screenshot({path: info.outputPath('combo-list.png')});
    await grid.locator('.commerce-combo-card .product-media').first().click();
    await expect(page).toHaveURL(/\/product\?.*id=/);
    const contents = page.locator('.commerce-combo-inline');
    await expect(contents).toBeVisible();
    await expect(contents.locator('.commerce225-combo-item').first()).toBeVisible();
    await expect(page.locator('.pdp-combo-ambient img').first()).toBeVisible();
    await noOverflow(page);
    await page.screenshot({path: info.outputPath('combo-detail.png'), fullPage:true});
    await page.goBack();
    await expect(page).toHaveURL(/\/products\?.*category=combo/);
    expect(errors).toEqual([]);
  });
}
