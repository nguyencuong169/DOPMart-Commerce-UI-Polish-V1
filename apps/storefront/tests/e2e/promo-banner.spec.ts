import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const base = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: true, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const combo = (id: string, price: number, oldPrice: number, quantity = 10) =>
  base(`combo:${id}`, `Combo ${id}`, { category: 'combo', isNew: false, price, oldPrice, inventory: { quantity } });

const products = [
  base('a', 'Snack A'), base('b', 'Snack B'),
  base('sale', 'Snack ưu đãi', { isNew: false, oldPrice: 15000 }),
  combo('nho', 29600, 32210),          // 8%
  combo('deadline', 118700, 139600),   // 14.97%: the card badge shows -14%, so the banner must too
  combo('het-hang', 10000, 20000, 0),  // 50%, sold out: must not drive the headline
];
// The API returns rows in database order. The easiest code is deliberately not first.
const promotions = [
  { code: 'YEAREND15', kind: 'percent', value: 15, minimum: 200000 },
  { code: 'GIAM20K', kind: 'fixed', value: 20000, minimum: 150000 },
  { code: 'OFFICE12', kind: 'percent', value: 12, minimum: 120000 },
  { code: 'DOP10', kind: 'percent', value: 10, minimum: 50000 },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: [{ id: 'snacks', name: 'Snack' }, { id: 'combo', name: 'Combo' }] }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: promotions }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('combo header and deals voucher state concrete savings and how the code stacks', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const combo = page.locator('#combo-shelf');
    await expect(combo.getByRole('heading', { name: 'DOP Combo' })).toBeVisible();
    await expect(combo.locator('.home-combos-head')).toContainText('Combo ăn vặt, rẻ hơn mua lẻ.');
    // Matches the card badge (rounded down) and ignores the sold-out 50% combo.
    await expect(combo.locator('.home-combos-head')).toContainText('Tiết kiệm đến 14%.');
    await expect(combo.getByRole('button', { name: 'Xem combo' })).toBeVisible();
    // Three combos in two columns leave one cell; it leads to every combo, and only exists on wide screens.
    const more = combo.getByRole('button', { name: 'Xem tất cả combo' });
    if (width >= 1200) await expect(more).toBeVisible();
    else await expect(more).toBeHidden();

    // Both bands share one head: title, the biggest saving, a pill action.
    const deals = page.locator('#sale-shelf .home-band-head');
    await expect(deals.getByRole('heading', { name: 'DOP Deals' })).toBeVisible();
    await expect(deals).toContainText('Giảm đến 20% hôm nay.');
    await expect(deals.getByRole('button', { name: 'Xem tất cả' })).toBeVisible();

    const voucher = page.locator('#sale-shelf .deals-voucher');
    await expect(voucher.getByRole('heading', { name: 'Giảm thêm cho cả đơn' })).toBeVisible();
    // The lowest-minimum percent code is shown even though it is last in the API response.
    await expect(voucher).toContainText('Giảm 10% cho đơn từ 50.000đ.');
    await expect(voucher).toContainText('Dùng cùng hàng giảm giá và combo, mỗi đơn 1 mã.');
    await expect(voucher.locator('.deals-voucher-ticket')).toContainText('DOP10');
    await expect(voucher.getByRole('link', { name: 'Xem mã giảm giá' })).toHaveAttribute('href', '/deals');

    // The old standalone banner is gone, and retired slogans must not come back.
    await expect(page.locator('#promo-banners')).toHaveCount(0);
    for (const text of ['Mua chung', 'Săn deal', 'Khám phá combo', 'Voucher DOP']) {
      await expect(voucher.getByText(text)).toHaveCount(0);
      await expect(combo.locator('.home-combos-head').getByText(text)).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('deals voucher falls back when there is no percent code', async ({ page }) => {
  await page.route('**/api/promotions', route => route.fulfill({ json: [promotions[1]] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const voucher = page.locator('#sale-shelf .deals-voucher');
  await expect(voucher.getByRole('heading', { name: 'Mã giảm giá tại DOP Mart' })).toBeVisible();
  await expect(voucher).toContainText('Xem các mã giảm giá đang có tại DOP Mart.');
});

test('deals and combo switch between list and grid, and remember the choice', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    for (const [shelf, list, grid] of [
      ['#sale-shelf', '.home-deals-grid--wide', '.home-deals-tiles'],
      ['#combo-shelf', '.home-combo-list', '.commerce-combo-grid'],
    ] as const) {
      const section = page.locator(shelf);
      const toList = section.getByRole('button', { name: 'Xem dạng danh sách' });
      const toGrid = section.getByRole('button', { name: 'Xem dạng lưới' });
      // List is the default design.
      await expect(toList).toHaveAttribute('aria-pressed', 'true');
      await expect(section.locator(list)).toBeVisible();
      await toGrid.click();
      await expect(toGrid).toHaveAttribute('aria-pressed', 'true');
      await expect(section.locator(grid)).toBeVisible();
      await expect(section.locator(list)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await page.reload();
    await expect(page.locator('#sale-shelf .home-deals-tiles')).toBeVisible();
    await expect(page.locator('#combo-shelf .commerce-combo-grid')).toBeVisible();
    // The grid's last row is closed by the link to every combo.
    await expect(page.locator('#combo-shelf .commerce-combo-grid').getByRole('button', { name: 'Xem tất cả combo' })).toBeVisible();
    await page.locator('#sale-shelf').getByRole('button', { name: 'Xem dạng danh sách' }).click();
    await expect(page.locator('#sale-shelf .home-deals-grid--wide')).toBeVisible();
    await page.evaluate(() => localStorage.clear());
  }
});
