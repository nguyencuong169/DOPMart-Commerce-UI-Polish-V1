import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

// Deterministic fixtures: two different products share one name and differ only by pack size.
const unit = (productId: string, name: string, multiplier: number, price: number, isDefault: boolean) => ({
  id: `${productId}-${multiplier}`, productId, name, multiplier, price, oldPrice: null, imagePath: null, isDefault, sortOrder: multiplier,
});
function product(id: string, name: string, extra: Partial<Product> = {}): Product {
  return { id, name, price: 12000, oldPrice: null, category: 'drinks',
    badge: '', isNew: true, isFeatured: false, desc: '', unit: 'Gói',
    brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
    inventory: { quantity: 20 }, imagePath: null, ...extra };
}
const milk = (id: string, size: string) => product(id, 'TH true MILK ít đường', {
  price: 27400, unit: `Lốc 4 hộp ${size}`,
  units: [unit(id, `Hộp ${size}`, 1, 7000, false), unit(id, 'Lốc 4 hộp', 4, 27400, true)],
});
const products = [
  milk('milk-180', '180ml'),
  milk('milk-110', '110ml'),
  product('jelly', 'Kẹo dẻo Zoo Jelly', { category: 'candy', unit: 'Gói 100g' }),
  product('low', 'Snack sắp hết', { category: 'snacks', unit: 'Gói 68g', inventory: { quantity: 3 } }),
  product('sale', 'Snack ưu đãi', { category: 'snacks', unit: 'Gói 68g', isNew: false, oldPrice: 15000 }),
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: [{ id: 'drinks', name: 'Đồ uống' }] }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('each card has one link, a distinct accessible name and one spec line', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const shelf = page.locator('#new-shelf');
    const cards = shelf.locator('.commerce-product-card');
    await expect(cards).toHaveCount(4);
    for (const card of await cards.all()) {
      const media = card.locator('.product-media');
      await expect(media).toHaveAttribute('href', /\/product/);
      await expect(media).toHaveAttribute('tabindex', '-1');
      await expect(media).toHaveAttribute('aria-hidden', 'true');
      await expect(card.getByRole('link')).toHaveCount(1);
      await expect(card.locator('.commerce-units-tag')).toBeVisible();
    }
    // Same visible name, different accessible names.
    await expect(shelf.getByRole('link', { name: 'TH true MILK ít đường, Lốc 4 hộp 180ml' })).toHaveCount(1);
    await expect(shelf.getByRole('link', { name: 'TH true MILK ít đường, Lốc 4 hộp 110ml' })).toHaveCount(1);
    await expect(shelf.getByRole('button', { name: /Chọn quy cách cho TH true MILK ít đường, Lốc 4 hộp 110ml/ })).toHaveCount(1);
    // The default unit stays next to the price and is not repeated in the spec line.
    await expect(cards.nth(0).locator('.commerce-units-tag')).toHaveText('Hộp 180ml');
    await expect(cards.nth(0)).toContainText('/ Lốc 4 hộp');
    await expect(cards.nth(2).locator('.commerce-units-tag')).toHaveText('Gói 100g');
  }
});

test('stock is mentioned only when it is low', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const shelf = page.locator('#new-shelf');
  await expect(shelf.locator('.commerce-product-card')).toHaveCount(4);
  await expect(shelf.getByText('Còn hàng')).toHaveCount(0);
  await expect(shelf.getByText('Sắp hết · còn 3')).toHaveCount(1);
});

test('banners alternate with shelves: group order after the first shelf, promo after deals', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('#group-order-banner')).toHaveCount(1);
  await expect(page.locator('#promo-banners')).toHaveCount(1);
  const ids = await page.locator('#storefront-view > *').evaluateAll(els => els.map(el => el.id).filter(Boolean));
  const at = (id: string) => ids.indexOf(id);
  const shelves = ids.filter(value => value.endsWith('-shelf'));

  // Group ordering follows the first shelf and precedes every other shelf.
  expect(at('group-order-banner')).toBeGreaterThan(at('new-shelf'));
  for (const id of shelves.filter(value => value !== 'new-shelf')) {
    expect(at(id)).toBeGreaterThan(at('group-order-banner'));
  }

  // The combo/voucher banner sits after the deals shelf and before the shelves that follow it.
  expect(at('promo-banners')).toBeGreaterThan(at('sale-shelf'));
  for (const id of shelves.filter(value => !['new-shelf', 'sale-shelf'].includes(value))) {
    expect(at(id)).toBeGreaterThan(at('promo-banners'));
  }

  // Two banners never touch: a shelf always sits between them.
  const between = ids.slice(
    Math.min(at('group-order-banner'), at('promo-banners')) + 1,
    Math.max(at('group-order-banner'), at('promo-banners')),
  );
  expect(between.some(value => value.endsWith('-shelf'))).toBe(true);
});
