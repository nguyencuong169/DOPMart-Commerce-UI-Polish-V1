import { test, expect } from '@playwright/test';

test('the homepage is the only storefront list and uses its own chrome', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Chọn món yêu thích.' })).toBeVisible();
  await expect(page.locator('.dop-shop-header')).toHaveCount(1);
  await expect(page.locator('.commerce-header, .top-strip, .home-showcase, #hero-section')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tất cả', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Tìm sản phẩm', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Tên sản phẩm' }).fill('Red Bull');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page).toHaveURL(/\/\?q=Red\+Bull$/);
  await expect(page.getByRole('heading', { name: 'Kết quả cho “Red Bull”' })).toBeVisible();
});

test('old product links retain their filters at the canonical root', async ({ page }) => {
  await page.goto('/products?category=drinks&maxPrice=20000&sort=price-asc');
  await page.waitForURL(url => url.pathname === '/');
  expect(new URL(page.url()).pathname).toBe('/');
  const params = new URL(page.url()).searchParams;
  expect(params.get('category')).toBe('drinks');
  expect(params.get('sort')).toBe('price-asc');
  await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Giá tối đa')).toHaveValue('20000');
  await page.getByLabel('Giá tối đa').fill('15000');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page).toHaveURL(/maxPrice=15000/);
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('group ordering is still reachable from the homepage with an empty guest cart', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Đặt nhóm', exact: true }).click();
  await expect(page).toHaveURL(/\/cart#cart-group-order$/);
  await expect(page.getByRole('heading', { name: 'Gom đơn cùng đồng nghiệp' })).toBeVisible();
  await page.getByRole('button', { name: 'Đặt nhóm', exact: true }).click();
  const redirect = new URL(page.url()).searchParams.get('redirect');
  if (!redirect) await page.waitForURL(/\/login\?redirect=/);
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/cart#cart-group-order');
});
