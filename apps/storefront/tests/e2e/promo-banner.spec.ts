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

test('combo and voucher tiles state concrete savings and how the code stacks', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const promo = page.locator('#promo-banners');
    await expect(promo.getByRole('heading', { name: 'Combo ăn vặt, rẻ hơn mua lẻ' })).toBeVisible();
    // Matches the card badge (rounded down) and ignores the sold-out 50% combo.
    await expect(promo).toContainText('Tiết kiệm đến 14%.');
    await expect(promo.getByRole('button', { name: 'Xem combo' })).toBeVisible();

    await expect(promo.getByRole('heading', { name: 'Giảm thêm cho cả đơn' })).toBeVisible();
    // The lowest-minimum percent code is shown even though it is last in the API response.
    await expect(promo).toContainText('Giảm 10% cho đơn từ 50.000đ.');
    await expect(promo).toContainText('Dùng cùng hàng giảm giá và combo, mỗi đơn 1 mã.');
    await expect(promo.locator('.promo-ticket')).toContainText('DOP10');
    await expect(promo.getByRole('link', { name: 'Xem mã giảm giá' })).toHaveAttribute('href', '/deals');

    // Retired slogans must not come back, and the group banner keeps the "nhóm" wording to itself.
    for (const text of ['Mua chung', 'Săn deal', 'Khám phá combo', 'Voucher DOP']) {
      await expect(promo.getByText(text)).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('voucher tile falls back when there is no percent code', async ({ page }) => {
  await page.route('**/api/promotions', route => route.fulfill({ json: [promotions[1]] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const promo = page.locator('#promo-banners');
  await expect(promo.getByRole('heading', { name: 'Mã giảm giá tại DOP Mart' })).toBeVisible();
  await expect(promo).toContainText('Xem các mã giảm giá đang có tại DOP Mart.');
});
