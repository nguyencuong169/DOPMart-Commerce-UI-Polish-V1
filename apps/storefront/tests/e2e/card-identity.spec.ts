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
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.route('**/api/partner-stores', route => route.fulfill({ json: [] }));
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
    // Homepage shows the smallest actual saleable unit, even if a larger pack is the catalog default.
    for(const [id,size] of [['milk-180','180ml'],['milk-110','110ml']]){
      const name = 'TH true MILK ít đường, Hộp '+size;
      const link=shelf.getByRole('link',{name,exact:true});
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href',new RegExp('homeUnit='+id+'-1'));
      const card=cards.filter({has:page.getByRole('link',{name,exact:true})});
      await expect(card.locator('.commerce-units-tag')).toHaveText('Hộp '+size);
      await expect(card).toContainText('7.000đ');
      await expect(card.getByRole('button',{name:'Chọn quy cách cho TH true MILK ít đường, Hộp '+size})).toHaveCount(1);
      await expect(card).not.toContainText('Lốc 4 hộp');
    }
    await expect(cards.filter({has:page.getByRole('link',{name:/Kẹo dẻo Zoo Jelly/})}).locator('.commerce-units-tag')).toHaveText('Gói 100g');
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

test('group banner follows the first shelf; deals carry the voucher and precede combo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('#group-order-banner')).toHaveCount(1);
  await expect(page.locator('#promo-banners')).toHaveCount(0);
  await expect(page.locator('#home-voucher-break')).toHaveCount(1);
  const ids = await page.locator('#storefront-view > *').evaluateAll(els => els.map(el => el.id).filter(Boolean));
  const at = (id: string) => ids.indexOf(id);
  const shelves = ids.filter(value => value.endsWith('-shelf'));

  // Group ordering follows the first shelf and precedes every other shelf.
  expect(at('group-order-banner')).toBeGreaterThan(at('new-shelf'));
  for (const id of shelves.filter(value => value !== 'new-shelf')) {
    expect(at(id)).toBeGreaterThan(at('group-order-banner'));
  }
  // The two community experiences are separated by the merchandising shelves.
  expect(at('home-market-community')).toBeGreaterThan(at('group-order-banner'));
  expect(at('home-classifieds-community')).toBeGreaterThan(at('home-market-community'));
  if (at('sale-shelf') >= 0) expect(at('sale-shelf')).toBeGreaterThan(at('home-market-community'));
  if (at('best-shelf') >= 0) expect(at('home-classifieds-community')).toBeLessThan(at('best-shelf'));
  // The voucher stays alongside Deals; Combo closes the homepage in a red band.
  if (at('combo-shelf') >= 0 && at('sale-shelf') >= 0) {
    expect(at('home-voucher-break')).toBe(at('sale-shelf') + 1);
    expect(at('home-classifieds-community')).toBe(at('home-voucher-break') + 1);
    expect(at('combo-shelf')).toBe(ids.length - 1);
  }
});


test('V1 home merchandising and community bands span the same full bleed rail', async ({ page }) => {
  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?ui=v1');
    await expect(page.locator('#new-shelf')).toBeVisible();
    await expect(page.locator('#home-market-community')).toBeVisible();
    const bounds = await page.locator('#storefront-view').evaluate(el => {
      const root = el.getBoundingClientRect();
      return [...el.querySelectorAll(':scope > :is(.commerce-shelf,.home-community,.home-mood,#group-order-banner,#home-voucher-break,.commerce28-home-recent)')]
        .map(band => ({id:band.id, left: Math.abs(band.getBoundingClientRect().left-root.left), right: Math.abs(band.getBoundingClientRect().right-root.right)}));
    });
    expect(bounds.length).toBeGreaterThan(4);
    for (const band of bounds) {
      expect(band.left, `${band.id} left inset at ${width}px`).toBeLessThanOrEqual(1);
      expect(band.right, `${band.id} right inset at ${width}px`).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
