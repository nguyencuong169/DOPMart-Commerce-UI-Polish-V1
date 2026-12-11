import { test, expect } from '@playwright/test';

test('cart keeps the Studio title, progress and group action at every viewport', async ({ page }) => {
  await page.goto('/cart#cart-group-order');
  const header = page.locator('#cart-view .studio-page-head');
  await expect(header.getByRole('heading', { level: 1 })).toHaveText('Giỏ hàng');
  await expect(header.getByRole('navigation', { name: 'Tiến trình đặt hàng' })).toBeVisible();
  await expect(header.getByRole('link', { name: /Tiếp tục mua sắm/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đặt nhóm', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Studio interior keeps live search and the normal search route', async ({ page }) => {
  await page.goto('/deals');
  await expect(page.locator('.commerce-header .dop-shop-mark')).toBeVisible();
  await expect(page.locator('#deals-view .deals-hero-card')).toHaveCSS('background-image', /radial-gradient/);
  await page.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' }).click();
  const search = page.getByRole('searchbox', { name: 'Tìm sản phẩm', exact: true });
  await search.fill('Red Bull');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/products\?q=Red\+Bull$/);
});

test('live product packshots change the full Studio shell and reset on the gallery', async ({ page }) => {
  const shell = page.locator('.dop-studio-shell');
  const header = page.locator('.dop-shop-header');
  await page.goto('/product?id=sku-07617');
  await expect(shell).toHaveAttribute('data-product-tone', /amber|orange/);
  await expect(page.locator('.pdp25-stage')).toHaveCSS('background-image', 'none');
  const first = await header.evaluate(el => getComputedStyle(el).backgroundColor);
  await page.goto('/product?id=sku-12255');
  await expect(shell).toHaveAttribute('data-product-tone', 'rose');
  expect(await header.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(first);
  await page.goto('/products');
  await expect(shell).toHaveAttribute('data-product-tone', 'blue');
  await expect(header).toHaveCount(1);
});

test('the shared drawer opens on catalog mobile and respects keyboard dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/products');
  const trigger = page.getByRole('button', { name: 'Mở menu', exact: true });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: 'Menu danh mục và tiện ích' });
  await expect(drawer.getByRole('button', { name: 'Đóng menu' })).toBeFocused();
  await expect(drawer.getByRole('link', { name: 'Đặt nhóm' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer.getByRole('button', { name: 'Đóng menu' }).click();
  await expect(drawer).toBeHidden();
});
