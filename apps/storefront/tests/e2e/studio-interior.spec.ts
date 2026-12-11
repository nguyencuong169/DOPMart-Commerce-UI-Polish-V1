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
  await expect(page.locator('.dop-studio-viewport')).toHaveCSS('background-image', /radial-gradient/);
  await expect(page.locator('#deals-view .deals-hero-card')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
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

test('cart body is full-bleed and scrolls internally with a fixed app-frame CTA', async ({ page }) => {
  await page.goto('/product?id=sku-07617');
  await page.getByRole('button', { name: 'Thêm vào giỏ', exact: true }).click();
  await page.goto('/cart');
  const cart = page.locator('#cart-view');
  await expect(cart.locator('.cart25-image img').first()).toBeVisible();
  await expect(cart.locator('.cart25-items')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(cart.locator('.purchase-summary')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const scroll = cart.getByRole('region', { name: 'Nội dung giỏ hàng' });
  await expect(scroll).toHaveCSS('overflow-y', 'auto');
  const dock = cart.locator('.studio-flow-dock');
  await expect(dock.getByRole('button', { name: /Thanh toán/ })).toBeVisible();
  const before = await dock.boundingBox();
  await scroll.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await dock.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
});

test('product information is hidden until hover or activation and keeps details and reviews', async ({ page }) => {
  await page.goto('/product?id=sku-07617');
  const icon = page.getByRole('button', { name: 'Thông tin sản phẩm', exact: true });
  const panel = page.getByRole('dialog', { name: 'Thông tin sản phẩm' });
  await expect(panel).toBeHidden();
  if (await page.evaluate(() => matchMedia('(hover:hover) and (pointer:fine)').matches)) {
    await icon.hover();
    await expect(panel).toBeVisible();
    await panel.getByRole('heading', { name: 'Mô tả sản phẩm' }).hover();
    await expect(panel).toBeVisible();
    await page.locator('.dop-shop-header .dop-shop-mark').hover();
    await expect(panel).toBeHidden();
  }
  await icon.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Thông tin trên sản phẩm' })).toBeVisible();
  await panel.getByRole('button', { name: 'Đánh giá', exact: true }).click();
  await expect(panel.getByText('Chưa có đánh giá được xác thực cho sản phẩm này.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(icon).toBeFocused();
});

test('registration and sign-in share the flat app canvas without a white panel', async ({ page }) => {
  await page.goto('/login');
  const workspace = page.getByRole('region', { name: 'Nội dung cửa hàng' });
  await expect(workspace).toHaveCSS('overflow-y', 'auto');
  await expect(workspace.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(workspace.locator('.login-card')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await workspace.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(workspace.getByRole('heading', { name: 'Tạo tài khoản' })).toBeVisible();
  await expect(workspace.getByLabel('Họ và tên', { exact: true })).toBeVisible();
  const password = page.locator('#auth-pass');
  await workspace.getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await workspace.getByRole('button', { name: 'Ẩn mật khẩu' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
});

test('short desktop Gallery keeps artwork, paging and the group entry in one viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/products');
  await expect(page.locator('.dop-shop-card img').first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Trang sản phẩm' })).toBeVisible();
  const entry = page.locator('.dop-shop-foot').getByRole('link', { name: 'Đặt nhóm' });
  await expect(entry).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 4)).toBe(true);
});

test('desktop uses the compact product name without replacing the exact identity', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/product?id=sku-07617');
  const title = page.locator('.studio-pdp-title');
  await expect(title.locator('.studio-pdp-title-compact')).toBeVisible();
  await expect(title.locator('.studio-pdp-title-compact')).toHaveText('Red Bull Extra');
  await expect(title).toHaveAccessibleName('Nước tăng lực Red Bull Extra lon 250ml');
  await page.locator('.studio-pdp-heading').getByRole('button', { name: 'Thông tin sản phẩm' }).click();
  await expect(page.getByRole('dialog', { name: 'Thông tin sản phẩm' })
    .getByText('Nước tăng lực Red Bull Extra lon 250ml', { exact: true })).toBeVisible();
});
