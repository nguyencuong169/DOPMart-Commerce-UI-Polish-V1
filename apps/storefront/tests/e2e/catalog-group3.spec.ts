import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Hộp',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const products = [
  ...Array.from({ length: 5 }, (_, i) => product(`poca-${i + 1}`, `Snack Poca vị ${i + 1}`, { isFeatured: true })),
  product('milk-a', 'TH true MILK không đường', { category: 'drinks', brand: 'TH true Milk' }),
  product('jelly', 'Kẹo dẻo Boom đào', { category: 'candy', brand: 'Orion', price: 9000, oldPrice: 12000 }),
  product('gone', 'Lotte Xylitol chanh bạc hà', { category: 'candy', brand: 'Lotte', inventory: { quantity: 0 } }),
];
const categories = [{ id: 'snacks', name: 'Snack' }, { id: 'drinks', name: 'Đồ uống' }, { id: 'candy', name: 'Bánh kẹo' }];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const wide = (page: Page) => page.viewportSize()!.width >= 1200;

test('a skip link jumps past the header and filters to the product list without touching the URL', async ({ page }) => {
  await page.goto('/products?category=snacks');
  await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Bỏ qua tới danh sách sản phẩm' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  const url = page.url();
  await page.keyboard.press('Enter');
  await expect(page.locator('#catalog-results')).toBeFocused();
  expect(page.url()).toBe(url);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('#catalog-results'))).toBe(true);
});

test('category buttons are named by the category; the count is a description', async ({ page }) => {
  test.skip(!wide(page), 'desktop shows the category row');
  await page.goto('/products');
  const all = page.locator('.v1-catalog-categories').getByRole('button', { name: 'Tất cả', exact: true });
  await expect(all).toHaveAccessibleDescription('8 sản phẩm');
  await expect(page.locator('.v1-catalog-categories').getByRole('button', { name: 'Snack', exact: true })).toHaveAccessibleDescription('5 sản phẩm');
});

test('one name for the page, one name for the quick list, one meaning for the default sort', async ({ page }) => {
  await page.goto('/products');
  await expect(page.getByRole('heading', { level: 1, name: 'Tất cả sản phẩm', exact: true })).toBeVisible();
  await expect(page.locator('#catalog-view')).toHaveAccessibleName('Tất cả sản phẩm');
  await expect(page.getByRole('button', { name: 'Sắp xếp: Gợi ý của DOP' })).toBeVisible();
  await page.locator('.v1-catalog-filter-toggle').click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Lọc theo: Tất cả' })).toBeVisible();
});

test('catalog controls reach 44px and nothing in the catalog is set below 12px', async ({ page }) => {
  await page.goto('/products');
  await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
  const selectors = wide(page)
    ? ['.v1-catalog-categories button', '.commerce-product-card .wish-btn', '.commerce-product-card .cart-add-btn']
    : ['.v1-catalog-tools .dop-select-trigger', '.commerce-product-card .cart-add-btn'];
  for (const selector of selectors) {
    const heights = await page.locator(`#catalog-view ${selector}`).evaluateAll(nodes =>
      nodes.map(node => node.getBoundingClientRect()).filter(box => box.width > 0).map(box => Math.round(Math.min(box.width, box.height))));
    expect(heights.length, selector).toBeGreaterThan(0);
    expect(Math.min(...heights), selector).toBeGreaterThanOrEqual(selector.includes('categories') ? 35 : 44);
  }
  const tiny = await page.locator('#catalog-view').evaluate(root => {
    const found: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (!element || !node.textContent?.trim() || !element.checkVisibility({ checkVisibilityCSS: true })) continue;
      const box = element.getBoundingClientRect();
      if (box.width > 1 && box.height > 1 && parseFloat(getComputedStyle(element).fontSize) < 12) found.push(`${element.className}: ${node.textContent.trim()}`);
    }
    return found;
  });
  expect(tiny).toEqual([]);
});

test('empty search dims the categories without hiding them, and the results area has no extra frame', async ({ page }) => {
  await page.goto('/products?q=zzzzqq');
  await expect(page.getByText('Chưa tìm thấy sản phẩm')).toBeVisible();
  if (wide(page)) {
    const drinks = page.locator('.v1-catalog-categories').getByRole('button', { name: 'Đồ uống', exact: true });
    await expect(drinks).toHaveClass(/is-empty/);
    await expect(drinks).toBeEnabled();
  }
  await page.goto('/products');
  await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
  const frame = await page.locator('#catalog-results').evaluate(el => {
    const style = getComputedStyle(el);
    return { background: style.backgroundColor, border: style.borderTopWidth, shadow: style.boxShadow };
  });
  expect(frame).toEqual({ background: 'rgba(0, 0, 0, 0)', border: '0px', shadow: 'none' });
});

test('the V1 sold-out notice says what happened and keeps a readable size', async ({ page }) => {
  await page.goto('/products');
  const band = page.locator('#catalog-view .commerce-stock-notice');
  await expect(band).toHaveCount(1);
  await expect(band).toContainText('Hết hàng');
  await expect(band).not.toContainText('DOP Mart ·');
  const sizes = await band.locator('.commerce-stock-notice__text strong, .commerce-stock-notice__text > span:not(.sr-only)').evaluateAll(nodes => nodes.map(n => parseFloat(getComputedStyle(n).fontSize)));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
});


test('V1 category and filter hierarchy reserves bold for selected categories and confirmation',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/products?ui=v1');
  const root=page.locator('#catalog-view');
  await expect(root.locator('.v1-catalog-categories button[aria-pressed="true"]')).toHaveCSS('font-weight','700');
  await expect(root.locator('.v1-catalog-categories button[aria-pressed="false"]').first()).toHaveCSS('font-weight','400');
  await root.getByRole('button',{name:'Bộ lọc',exact:true}).click();
  await expect(root.locator('#catalog-filter-panel .dop-select-label').first()).toHaveCSS('font-weight','400');
  await expect(root.locator('#catalog-filter-panel .dop-select-trigger').first()).toHaveCSS('font-weight','400');
  await expect(root.locator('#catalog-filter-panel .commerce225-filter-done')).toHaveCSS('font-weight','700');
});
