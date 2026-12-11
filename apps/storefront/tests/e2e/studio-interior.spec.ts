import { test, expect } from '@playwright/test';

test('cart keeps the Studio title, progress and group action at every viewport', async ({ page }) => {
  await page.goto('/cart#cart-group-order');
  const header = page.locator('#cart-view .purchase-page-header');
  await expect(header.getByRole('heading', { level: 1 })).toHaveText('Giỏ hàng');
  await expect(header).toHaveCSS('background-image', /radial-gradient/);
  await expect(header.getByRole('navigation', { name: 'Tiến trình đặt hàng' })).toBeVisible();
  await expect(header.getByRole('link', { name: /Tiếp tục mua sắm/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đặt nhóm', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Studio interior keeps live search and the normal search route', async ({ page }) => {
  await page.goto('/deals');
  await expect(page.locator('.commerce-header .dop-shop-mark')).toBeVisible();
  await expect(page.locator('#deals-view .deals-hero-card')).toHaveCSS('background-image', /radial-gradient/);
  if ((page.viewportSize()?.width ?? Infinity) < 768) {
    await page.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' }).click();
  }
  const search = page.getByRole('searchbox', { name: 'Tìm sản phẩm', exact: true });
  await search.fill('Red Bull');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/products\?q=Red\+Bull$/);
});
