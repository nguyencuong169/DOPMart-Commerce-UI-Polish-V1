import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Hộp',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
// 14 products: one full page of 12 and a second page of 2.
const products = [
  ...Array.from({ length: 8 }, (_, i) => product(`poca-${i + 1}`, `Snack Poca vị ${i + 1}`, { isFeatured: true })),
  product('milk-a', 'TH true MILK không đường', { category: 'drinks', brand: 'TH true Milk' }),
  product('milk-b', 'TH true MILK ít đường', { category: 'drinks', brand: 'TH true Milk' }),
  product('gum', 'Lotte Xylitol chanh bạc hà', { category: 'candy', brand: 'Lotte Xylitol' }),
  product('bull', 'Red Bull Extra', { category: 'drinks', brand: 'Red Bull' }),
  product('jelly', 'Kẹo dẻo Boom đào', { category: 'candy', brand: 'Orion', price: 9000, oldPrice: 12000 }),
  product('rice', 'Bánh gạo Ichi', { category: 'candy', brand: 'Ichi', price: 15000, oldPrice: 18000 }),
];
// The API still lists "Ưu đãi" as a pseudo-category; the catalog must not show it as one.
const categories = [
  { id: 'snacks', name: 'Snack' }, { id: 'drinks', name: 'Đồ uống' }, { id: 'candy', name: 'Bánh kẹo' }, { id: 'sale', name: 'Ưu đãi' },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const titles = async (page: Page) => (await page.locator('#catalog-view .product-grid .commerce-product-card .product-title').allInnerTexts()).map(t => t.trim());
const columns = (page: Page) => page.locator('#catalog-view .catalog213-results > .product-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);

test('search understands the words shoppers use, not only the words in product names', async ({ page }) => {
  await page.goto('/products?q=' + encodeURIComponent('sữa'));
  await expect.poll(() => titles(page)).toEqual(expect.arrayContaining(['TH true MILK không đường', 'TH true MILK ít đường']));
  await page.goto('/products?q=' + encodeURIComponent('kẹo cao su'));
  await expect.poll(() => titles(page)).toEqual(['Lotte Xylitol chanh bạc hà']);
  await page.goto('/products?q=' + encodeURIComponent('nước tăng lực'));
  await expect.poll(() => titles(page)).toEqual(['Red Bull Extra']);
  await page.goto('/products?q=' + encodeURIComponent('giảm giá'));
  await expect.poll(async () => (await titles(page)).sort()).toEqual(['Bánh gạo Ichi', 'Kẹo dẻo Boom đào']);
});

test('a two-letter query is not a prefix of unrelated words', async ({ page }) => {
  await page.goto('/products?q=mi');
  await expect(page.getByText('Chưa tìm thấy sản phẩm')).toBeVisible();
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(0);
  await page.goto('/products?q=mil');
  await expect.poll(() => titles(page)).toEqual(expect.arrayContaining(['TH true MILK không đường']));
});

test('the toolbar keeps its height when a filter is switched on', async ({ page }) => {
  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    const height = () => page.locator('.catalog-toolbar-surface').evaluate(el => Math.round(el.getBoundingClientRect().height));
    const firstCardTop = () => page.locator('#catalog-view .commerce-product-card').first().evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY));
    await page.goto('/products');
    await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
    const [plainHeight, plainTop] = [await height(), await firstCardTop()];
    await page.goto('/products?quick=sale&brand=Orion');
    await expect(page.locator('.catalog-meta-reset')).toBeVisible();
    expect(await height(), `toolbar height at ${width}px`).toBe(plainHeight);
    expect(await firstCardTop(), `first card top at ${width}px`).toBe(plainTop);
  }
});

test('desktop reset sits beside the count, keeps keyword and category, and hands focus to the results heading', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/products?category=snacks&quick=featured&brand=DOP&sort=price-asc');
  const reset = page.locator('.catalog-meta-reset');
  await expect(reset).toBeVisible();
  const [count, button] = await Promise.all([page.locator('.catalog-result-meta').boundingBox(), reset.boundingBox()]);
  expect(Math.abs((button!.y + button!.height / 2) - (count!.y + count!.height / 2))).toBeLessThan(8);
  await expect(page.locator('.catalog-sheet-reset')).toBeHidden();
  await reset.click();
  await expect(page).toHaveURL(/\/products\?category=snacks$/);
  await expect(reset).toHaveCount(0);
  await expect(page.locator('.catalog-heading-group')).toBeFocused();
});

test('below 960px the reset stays in the filter panel instead of the toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/products?quick=sale');
  await expect(page.locator('.catalog-meta-reset')).toBeHidden();
  await page.getByRole('button', { name: /Lọc & sắp xếp/ }).first().click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Xóa bộ lọc' })).toBeVisible();
});

test('Ưu đãi is one destination: not a category, and old category links open the sale filter', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products?category=sale');
    await expect(page).toHaveURL(/\/products\?quick=sale$/);
    await expect.poll(async () => (await titles(page)).sort()).toEqual(['Bánh gạo Ichi', 'Kẹo dẻo Boom đào']);
    const lists = page.locator(width >= 960 ? '.catalog-sidebar .catalog-side-group' : '.catalog-mobile-pills');
    await expect(lists.first()).toBeVisible();
    await expect(lists.first()).not.toContainText('Ưu đãi');
    await expect(page.locator('.catalog-quick-btn.active')).toHaveText('Đang giảm giá');
  }
});

test('the home category tile for Ưu đãi opens the deals page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const tile = page.locator('#categories-bar').getByRole('button', { name: 'Ưu đãi', exact: true });
  await tile.scrollIntoViewIfNeeded();
  await tile.click();
  await expect(page).toHaveURL(/\/deals$/);
});

test('All products adapts its columns but keeps a stable 12-product page', async ({ page }) => {
  for (const [width, expectedColumns] of [[390, 2], [768, 3], [1100, 4], [1279, 4], [1280, 4], [1440, 5], [1720, 5], [2048, 5], [2560, 5]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products');
    await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(12);
    expect(await columns(page), `columns at ${width}px`).toBe(expectedColumns);
    if (width >= 768) {
      const box = await page.locator('#catalog-filter-panel').evaluate(panel => {
        const visible = [...panel.querySelectorAll('.catalog-filter-field')]
          .filter(field => getComputedStyle(field).display !== 'none')
          .map(field => field.getBoundingClientRect());
        return { count: visible.length, tops: [...new Set(visible.map(rect => Math.round(rect.top)))],
          within: visible.every(rect => rect.right <= panel.getBoundingClientRect().right + 1) };
      });
      expect(box.count).toBe(width < 960 ? 5 : 4);
      expect(box.tops).toHaveLength(1);
      expect(box.within).toBe(true);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/products?page=2');
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(2);
  await expect(page.locator('.catalog-page-summary')).toHaveText('13–14 / 14');
});

test('the loading skeleton shows one page of placeholders', async ({ page }) => {
  await page.route('**/api/products', async route => {
    await new Promise(resolve => setTimeout(resolve, 1500));
    await route.fulfill({ json: products });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/products');
  await expect(page.locator('#catalog-view .commerce27-card-skeleton')).toHaveCount(12);
  await expect(page.locator('#catalog-view .commerce-product-card:not(.commerce27-card-skeleton)').first()).toBeVisible();
});
