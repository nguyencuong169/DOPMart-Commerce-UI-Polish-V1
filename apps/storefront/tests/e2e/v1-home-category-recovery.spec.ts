import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'home-recovery-sku', name: 'Snack kiểm thử', price: 12500, oldPrice: null,
  category: 'snacks', badge: '', isNew: true, isFeatured: false,
  desc: '', unit: 'Gói', brand: 'DOP', origin: '', shelfLife: '', calories: '',
  sugar: '', sodium: '', protein: '', inventory: { quantity: 10 }, imagePath: null,
};
const categories = [{id: 'snacks', name: 'Snack'}, {id: 'drinks', name: 'Đồ uống'}];

async function mockCatalog(page: Page) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({json: path === '/api/products' ? [product] : []});
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
}

for (const width of [390, 1440]) {
  test(`V1 home combines unavailable sections and recovers at ${width}px`, async ({page}) => {
    await mockCatalog(page);
    let retry = false;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const calls = {products: 0, categories: 0};
    for (const key of ['products', 'categories'] as const) {
      await page.route('**/api/' + key, async route => {
        calls[key]++;
        if (!retry) return route.fulfill({status: 503, json: {}});
        await pending;
        return route.fulfill({json: key === 'products' ? [product] : categories});
      });
    }
    await page.setViewportSize({width, height: 844});
    await page.goto('/?ui=v1');
    const home = page.locator('.commerce-home');
    const action = home.getByRole('button', {name: 'Thử lại'});
    await expect(home.getByRole('alert')).toContainText('Chưa tải được danh mục và sản phẩm');
    await expect(action).toHaveCount(1);
    const before = {...calls};
    retry = true;
    try {
      await action.press('Enter');
      await expect(home.getByText('Đang tải lại danh mục và sản phẩm…')).toBeVisible();
      await expect(action).toHaveCount(0);
      await expect(home.locator('.commerce-shelf')).toHaveCount(0);
    } finally { release(); }
    await expect(home.locator('#new-shelf .product-media')).toBeFocused();
    await expect(home.locator('[data-category]')).toHaveCount(2);
    expect(calls).toEqual({products: before.products + 1, categories: before.categories + 1});
  });

  test(`V1 category error and independent retry at ${width}px`, async ({page}) => {
    await mockCatalog(page);
    let unavailable = true, requests = 0;
    await page.route('**/api/categories', route => {
      requests++;
      return unavailable ? route.fulfill({status: 503, json: {message: 'unavailable'}}) : route.fulfill({json: categories});
    });
    await page.setViewportSize({width, height: 900});
    await page.goto('/?ui=v1');
    const shelf = page.locator('#new-shelf');
    const section = page.locator('#categories-bar');
    await expect(shelf.locator('.product-title')).toHaveText(product.name);
    await expect(shelf.locator('.price-now')).toHaveText('12.500đ');
    await expect(section).toContainText('Chưa tải được danh mục');
    await expect(section.getByRole('button', {name: 'Thử lại'})).toBeVisible();
    await expect(page.getByText('Chưa tải được sản phẩm', {exact: true})).toHaveCount(0);
    const before = requests;
    const retryResponse = page.waitForResponse(r => r.url().endsWith('/api/categories') && r.status() === 503);
    await section.getByRole('button', {name: 'Thử lại'}).click();
    await retryResponse;
    await expect(section.getByRole('alert')).toBeVisible();
    await expect(section.getByRole('button', {name: 'Thử lại'})).toBeFocused();
    expect(requests).toBe(before + 1);
    unavailable = false;
    await page.keyboard.press('Enter');
    await expect(section.locator('[data-category]')).toHaveCount(2);
    await expect(section.locator('[data-category]').first()).toBeFocused();
    await expect(section.getByText('Chưa tải được danh mục')).toHaveCount(0);
    await expect(shelf.locator('.product-title')).toHaveText(product.name);
    await section.locator('[data-category="snacks"]').click();
    await expect(page).toHaveURL(/category=snacks/);
    await expect(page.locator('#catalog-view')).toContainText(product.name);
  });
}

test('V1 home retries products independently and reloads a cached empty result', async ({page}) => {
  await mockCatalog(page);
  let response: 'error' | 'empty' | 'ready' = 'error';
  let categoryCalls = 0;
  await page.route('**/api/categories', route => {
    categoryCalls++;
    return route.fulfill({json: categories});
  });
  await page.route('**/api/products', route => response === 'error'
    ? route.fulfill({status: 503, json: {}})
    : route.fulfill({json: response === 'empty' ? [] : [product]}));
  await page.goto('/?ui=v1');
  const state = page.locator('.commerce214-home-state');
  await expect(page.locator('#categories-bar [data-category]')).toHaveCount(2);
  const before = categoryCalls;
  await expect(state.getByRole('alert')).toContainText('Chưa tải được sản phẩm');
  await state.getByRole('button', {name: 'Thử lại'}).press('Enter');
  await expect(state.getByRole('button')).toBeFocused();
  response = 'empty';
  await state.getByRole('button').press('Enter');
  await expect(state.getByRole('button', {name: 'Tải lại'})).toBeFocused();
  response = 'ready';
  await page.keyboard.press('Enter');
  await expect(page.locator('#new-shelf .product-title')).toHaveText(product.name);
  await expect(state).toHaveCount(0);
  expect(categoryCalls).toBe(before);
});

test('V1 home preserves products after a failed refresh and replaces them on retry', async ({page}) => {
  await mockCatalog(page);
  await page.clock.install();
  let fail = false;
  let name = product.name;
  await page.route('**/api/products', route => fail
    ? route.fulfill({status: 503, json: {}})
    : route.fulfill({json: [{...product, name}]}));
  await page.goto('/?ui=v1');
  const title = page.locator('#new-shelf .product-title');
  await expect(title).toHaveText(name);
  await page.locator('#new-shelf .inline-link').click();
  await expect(page).toHaveURL(/\/products/);
  fail = true;
  await page.clock.fastForward(6_000);
  await page.goBack();
  const warning = page.locator('.commerce214-home-state .commerce214-stale');
  await expect(warning).toContainText('danh sách đã tải trước đó');
  await expect(title).toHaveText(name);
  fail = false;
  name = 'Snack mới';
  await warning.getByRole('button', {name: 'Thử lại'}).click();
  await expect(title).toHaveText(name);
  await expect(warning).toHaveCount(0);
});

test('V1 home shows one loading shelf while categories remain usable', async ({page}) => {
  await mockCatalog(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/categories', route => route.fulfill({json: categories}));
  await page.route('**/api/products', async route => {
    await pending;
    await route.fulfill({json: [product]});
  });
  try {
    await page.goto('/?ui=v1', {waitUntil: 'domcontentloaded'});
    await expect(page.locator('#categories-bar [data-category]').first()).toBeEnabled();
    await expect(page.locator('.commerce-home .commerce-shelf')).toHaveCount(1);
    await expect(page.locator('#new-shelf .commerce27-card-skeleton').first()).toBeVisible();
    await expect(page.locator('.commerce214-home-state')).toHaveCount(0);
  } finally { release(); }
  await expect(page.locator('#new-shelf .product-title')).toHaveText(product.name);
});

test('V1 categories loading is independent of products', async ({page}) => {
  await mockCatalog(page);
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/categories', async route => {
    await blocked;
    await route.fulfill({json: categories});
  });
  try {
    await page.goto('/?ui=v1', {waitUntil: 'domcontentloaded'});
    await expect(page.locator('#new-shelf .product-title')).toHaveText(product.name);
    const section = page.locator('#categories-bar');
    await expect(section).toBeVisible();
    await expect(section).toHaveAttribute('aria-busy', 'true');
    await expect(section.locator('.cat-skeleton-tile')).toHaveCount(7);
  } finally { release(); }
  await expect(page.locator('#categories-bar [data-category]')).toHaveCount(2);
  await expect(page.locator('#categories-bar')).toHaveAttribute('aria-busy', 'false');
});

test('V1 stale category snapshot stays usable and retry refreshes names', async ({page}) => {
  await mockCatalog(page);
  let fail = false, requests = 0;
  await page.clock.install();
  await page.route('**/api/categories', route => {
    requests++;
    return fail ? route.fulfill({status: 503, json: {message: 'unavailable'}})
      : route.fulfill({json: requests > 1 ? [{id: 'snacks', name: 'Snack mới'}] : categories});
  });
  await page.goto('/?ui=v1');
  const section = page.locator('#categories-bar');
  await expect(section.locator('[data-category]')).toHaveCount(2);
  const before = requests;
  await section.getByRole('button', {name: /Xem tất cả/}).click();
  await expect(page).toHaveURL(/\/products/);
  fail = true;
  await page.clock.fastForward(61_000);
  await page.goBack();
  await expect(section).toContainText('Chưa cập nhật được danh mục');
  await expect(section.locator('[data-category]')).toHaveCount(2);
  expect(requests).toBeGreaterThan(before);
  fail = false;
  await section.getByRole('button', {name: 'Thử lại'}).click();
  await expect(section.locator('[data-category]')).toHaveCount(1);
  await expect(section.locator('[data-category="snacks"]')).toContainText('Snack mới');
  await expect(section.getByText('Chưa cập nhật được danh mục.')).toHaveCount(0);
});

test('V1 malformed category response can be retried without caching it', async ({page}) => {
  await mockCatalog(page);
  let invalid = true;
  await page.route('**/api/categories', route => route.fulfill({json: invalid ? {unexpected: true} : categories}));
  await page.goto('/?ui=v1');
  const section = page.locator('#categories-bar');
  await expect(section.getByRole('alert')).toContainText('Chưa tải được danh mục');
  invalid = false;
  await section.getByRole('button', {name: 'Thử lại'}).click();
  await expect(section.locator('[data-category]')).toHaveCount(2);
});
