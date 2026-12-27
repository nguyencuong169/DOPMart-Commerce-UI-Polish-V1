import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'catalog-recovery-sku', name: 'Snack kiểm thử', price: 12500, oldPrice: null,
  category: 'snacks', badge: '', isNew: true, isFeatured: false,
  desc: '', unit: 'Gói', brand: 'DOP', origin: '', shelfLife: '', calories: '',
  sugar: '', sodium: '', protein: '', inventory: { quantity: 10 }, imagePath: null,
};
const categories = [{id: 'snacks', name: 'Snack'}, {id: 'drinks', name: 'Đồ uống'}];

for (const width of [390, 1440]) {
  test(`V1 catalog category failure and independent retry at ${width}px`, async ({page}) => {
    let unavailable = true;
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return path === '/api/categories'
        ? unavailable ? route.fulfill({status: 503, json: {message: 'unavailable'}}) : route.fulfill({json: categories})
        : route.fulfill({json: path === '/api/products' ? [product] : []});
    });
    await page.setViewportSize({width, height: 900});
    await page.goto('/products?ui=v1');
    const catalog = page.locator('#catalog-view');
    await expect(catalog.locator('.product-title')).toHaveText(product.name);
    await expect(catalog.getByText('Chưa tải được danh mục', {exact: false})).toBeVisible();
    await expect(catalog.getByRole('button', {name: 'Thử lại'})).toBeVisible();
    const failedRetry = page.waitForResponse(r => r.url().endsWith('/api/categories') && r.status() === 503);
    await catalog.getByRole('button', {name: 'Thử lại'}).click();
    await failedRetry;
    await expect(catalog.getByRole('alert')).toContainText('Chưa tải được danh mục');
    unavailable = false;
    await catalog.getByRole('button', {name: 'Thử lại'}).click();
    await expect(catalog.getByText('Chưa tải được danh mục', {exact: false})).toHaveCount(0);
    await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
    await expect(catalog.locator('.product-title')).toHaveText(product.name);
    await expect(catalog.locator('.price-now')).toHaveText('12.500đ');
  });
}

test('V1 catalog malformed product response retries immediately', async ({page}) => {
  let invalid = true;
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({json: path === '/api/products' ? invalid ? {unexpected: true} : [product] : path === '/api/categories' ? categories : []});
  });
  await page.goto('/products?ui=v1');
  const catalog = page.locator('#catalog-view');
  await expect(catalog.getByText('Chưa tải được sản phẩm', {exact: true}).last()).toBeVisible();
  invalid = false;
  await catalog.getByRole('button', {name: 'Thử lại'}).click();
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
});

test('V1 stale category snapshot stays usable with warning and retry', async ({page}) => {
  let fail = false, updated = false;
  await page.clock.install();
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return path === '/api/categories'
      ? fail ? route.fulfill({status: 503, json: {message: 'unavailable'}})
        : route.fulfill({json: updated ? [{id:'snacks', name:'Snack mới'}] : categories})
      : route.fulfill({json: path === '/api/products' ? [product] : []});
  });
  await page.goto('/products?ui=v1');
  const catalog = page.locator('#catalog-view');
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
  const categoryMenu = catalog.locator('.v1-catalog-category-menu .dop-select-trigger');
  const compact = await categoryMenu.isVisible();
  if (compact) {
    await categoryMenu.click();
    await page.getByRole('option', {name:'Snack', exact:true}).click();
  } else {
    await catalog.locator('.v1-catalog-categories button').filter({hasText:'Snack'}).click();
  }
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
  await catalog.locator('.product-media').click();
  await expect(page).toHaveURL(/\/product\?id=/);
  fail = true;
  await page.clock.fastForward(61_000);
  await page.goBack();
  await expect(catalog.getByText('Chưa cập nhật được danh mục.', {exact:false})).toBeVisible();
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(3);
  await expect(catalog.locator('.product-title')).toHaveText(product.name);
  fail = false; updated = true;
  await catalog.getByRole('button',{name:'Thử lại'}).click();
  await expect(catalog.locator('.v1-catalog-categories button')).toHaveCount(2);
  if (compact) {
    await expect(categoryMenu).toHaveAccessibleName(/Snack mới/);
    await categoryMenu.click();
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(page.getByRole('option',{name:'Snack mới',exact:true})).toHaveAttribute('aria-selected','true');
    await page.keyboard.press('Escape');
  } else {
    await expect(catalog.locator('.v1-catalog-categories button').filter({hasText:'Snack mới'})).toHaveAttribute('aria-pressed','true');
  }
});
