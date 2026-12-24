import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Hộp',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const products = [
  product('short', 'Snack Poca'),
  product('milk-a', 'TH true MILK không đường (lốc 4 hộp)', { category: 'drinks', brand: 'TH' }),
  product('milk-b', 'TH true MILK ít đường (lốc 4 hộp)', { category: 'drinks', brand: 'TH' }),
  product('gum', 'Lotte Xylitol chanh bạc hà hũ 55.1g', { category: 'snacks', brand: 'Lotte' }),
  product('chips', 'Snack khoai tây Lay’s vị tự nhiên', { category: 'snacks', brand: 'Lays' }),
];
const categories = [{ id: 'snacks', name: 'Snack' }, { id: 'drinks', name: 'Đồ uống' }];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const cards = (page: Page) => page.locator('#catalog-view .product-grid .commerce-product-card');

test('desktop names wrap to two lines, mobile cards keep the accessible link without reserving visual title space', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products');
    await expect(cards(page)).toHaveCount(products.length);
    const metrics = await cards(page).evaluateAll(list => list.map(card => {
      const title = card.querySelector<HTMLElement>('.product-title')!;
      const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
      return {
        name: title.textContent!.trim(),
        lines: Math.round(title.getBoundingClientRect().height / lineHeight),
        clipped: title.scrollHeight > title.clientHeight + 1,
        whiteSpace: getComputedStyle(title).whiteSpace,
        clipPath: getComputedStyle(title).clipPath,
        titleHeight: title.getBoundingClientRect().height,
        specOffset: Math.round(card.querySelector('.commerce-card-subinfo')!.getBoundingClientRect().top - card.getBoundingClientRect().top),
      };
    }));
    for (const item of metrics) {
      if (width >= 768) {
        expect(item.whiteSpace, `${item.name} @${width}`).toBe('normal');
        expect(item.lines, `${item.name} @${width}`).toBe(2);
      } else {
        expect(item.clipPath).toBe('inset(50%)');
        expect(item.titleHeight).toBeLessThanOrEqual(1);
      }
    }
    // The look-alike milks keep their distinguishing words visible.
    if (width >= 768) {
      expect(metrics.find(item => item.name.includes('ít đường'))!.clipped).toBe(false);
      expect(metrics.find(item => item.name.includes('không đường'))!.clipped).toBe(false);
    } else {
      await expect(cards(page).first().getByRole('link')).toHaveCount(1);
      await expect(cards(page).first().locator('.v1-seller-chip')).toBeVisible();
      await expect(cards(page).first().locator('.commerce-units-tag')).toBeVisible();
      const namedLink = cards(page).first().getByRole('link');
      await namedLink.focus();
      await expect(cards(page).first()).toHaveCSS('outline-style', 'solid');
    }
    expect(new Set(metrics.map(item => item.specOffset)).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('one modal filter works on mobile and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/products');
  const toggle = page.locator('.v1-catalog-filter-toggle');
  const panel = page.locator('#catalog-filter-panel');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).not.toHaveAttribute('role', 'dialog');

  await toggle.click();
  const dialog = page.getByRole('dialog', { name: 'Bộ lọc' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(page.getByRole('button', { name: 'Đóng bộ lọc' })).toBeFocused();

  // Tab never leaves the dialog, in either direction.
  for (let step = 0; step < 14; step++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('#catalog-filter-panel')!.contains(document.activeElement)), `Tab ${step}`).toBe(true);
  }
  for (let step = 0; step < 4; step++) {
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.querySelector('#catalog-filter-panel')!.contains(document.activeElement)), `Shift+Tab ${step}`).toBe(true);
  }

  // The page behind is hidden from keyboard and screen readers and cannot scroll.
  expect(await page.evaluate(() => document.querySelector('.site-header')!.closest('[inert]') !== null)).toBe(true);
  expect(await cards(page).first().evaluate(card => card.closest('[inert]') !== null)).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');

  // Escape closes an open select first, then the sheet, and focus returns to the opener.
  await dialog.locator('.dop-select-trigger').first().click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).not.toHaveClass(/mobile-open/);
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBeLessThan(5);
  expect(await cards(page).first().evaluate(card => card.closest('[inert]') !== null)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(panel).toHaveAttribute('role', 'dialog');
  await expect(panel).toHaveAttribute('aria-modal', 'true');
});

test('empty results name their cause and each recovery button changes only what it says', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = page.locator('.commerce29-state');

  await page.goto('/products?q=zzzzqq');
  await expect(state).toContainText('Không có sản phẩm nào khớp “zzzzqq”. Kiểm tra chính tả hoặc thử từ ngắn hơn.');
  await expect(state).not.toContainText('bộ lọc');
  await expect(state.getByRole('button')).toHaveText(['Xóa từ khóa']);
  await state.getByRole('button', { name: 'Xóa từ khóa' }).click();
  await expect(cards(page)).toHaveCount(products.length);
  await expect(page).not.toHaveURL(/q=/);

  await page.goto('/products?q=zzzzqq&category=snacks&inStock=0');
  await expect(state).toContainText('Không có sản phẩm nào khớp “zzzzqq” trong Snack với bộ lọc hiện tại.');
  await expect(state.getByRole('button')).toHaveText(['Xóa từ khóa', 'Xóa bộ lọc', 'Tìm trong tất cả danh mục']);

  await state.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(page).toHaveURL(/category=snacks/);
  await expect(page).toHaveURL(/q=zzzzqq/);
  await expect(page).not.toHaveURL(/inStock/);

  await state.getByRole('button', { name: 'Tìm trong tất cả danh mục' }).click();
  await expect(page).not.toHaveURL(/category=/);
  await expect(page).toHaveURL(/q=zzzzqq/);

  await page.goto('/products?brand=Khong-co');
  await expect(state).toContainText('Không có sản phẩm nào khớp bộ lọc hiện tại. Bỏ bớt bộ lọc để xem thêm.');
  await expect(state.getByRole('button')).toHaveText(['Xóa bộ lọc']);
});
