import { test, expect } from '@playwright/test';

test('the landing page and gallery are separate routes on the same Studio chrome', async ({ page }) => {
  await page.goto('/');
  const landing = page.locator('.dop-landing');
  await expect(landing.getByRole('heading', { level: 1 })).toHaveText(/Giờ nghỉ\s*có DOP/);
  await expect(page.locator('.dop-shop-header')).toHaveCount(1);
  await expect(page.locator('.commerce-header, .top-strip, #dop-shop-products')).toHaveCount(0);
  await expect(page.locator('.dop-shop')).toHaveAttribute('data-studio-page', 'home');
  await expect(landing.getByText('08:30–17:30 · Thứ Hai–Thứ Sáu')).toBeVisible();
  await expect(landing.getByText('Mục tiêu 2 phút sau xác nhận, với món có sẵn.')).toBeVisible();
  await landing.getByRole('link', { name: 'Chọn món có sẵn', exact: true }).click();
  await expect(page).toHaveURL(/\/products\?inStock=1$/);
  await expect(page.locator('.dop-shop')).toHaveAttribute('data-studio-page', 'catalog');
  await expect(page.getByRole('heading', { name: 'Chọn món yêu thích.' })).toBeVisible();
  await expect(page.locator('.dop-landing')).toHaveCount(0);
});

test('studio search and old filtered root links open /products', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tìm sản phẩm', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Tên sản phẩm' }).fill('Red Bull');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page).toHaveURL(/\/products\?q=Red\+Bull$/);
  await page.goto('/?category=drinks&maxPrice=20000&sort=price-asc');
  await page.waitForURL(url => url.pathname === '/products');
  const params = new URL(page.url()).searchParams;
  expect(params.get('category')).toBe('drinks');
  expect(params.get('sort')).toBe('price-asc');
  await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
  await expect(page.getByLabel('Giá tối đa')).toHaveValue('20000');
  await page.getByLabel('Giá tối đa').fill('15000');
  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect(page).toHaveURL(/maxPrice=15000/);
});

test('the homepage leads into the existing group order panel even on an empty guest cart', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Cả team, một đơn/ }).click();
  await expect(page).toHaveURL(/\/cart#cart-group-order$/);
  await expect(page.getByRole('heading', { name: 'Gom đơn cùng đồng nghiệp' })).toBeVisible();
  await page.getByRole('button', { name: 'Đặt nhóm', exact: true }).click();
  await page.waitForURL(/\/login\?redirect=/);
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/cart#cart-group-order');
});
