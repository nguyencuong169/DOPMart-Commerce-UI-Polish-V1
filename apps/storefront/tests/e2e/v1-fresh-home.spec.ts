import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const products: Product[] = Array.from({length: 12}, (_, index) => ({
  id: 'fresh-'+index, name: 'Sản phẩm '+index, price: 10000, oldPrice: null,
  category: 'snacks', badge: '', isNew: index >= 4, isFeatured: false, desc: '',
  unit: 'Gói 60g', brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '',
  sodium: '', protein: '', inventory: {quantity: 4}, imagePath: 'uploads/products/fixture/fresh.webp',
  homeShelf: index < 4 ? 'best' : 'new', bestSellerRank: index < 4 ? index+1 : null, salesRank: null,
}));

test.beforeEach(async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json: products}));
  await page.route('**/api/categories', route => route.fulfill({json: [{id:'snacks',name:'Snack'}]}));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products' || path === '/api/categories') return route.fallback();
    return route.fulfill({json: []});
  });
  await page.route('**/uploads/products/fixture/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="80"><rect width="40" height="80"/></svg>',
  }));
  await page.emulateMedia({reducedMotion: 'reduce'});
});

for (const width of [390, 1440]) {
  test(`V1 home keyboard focus follows cart controls at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.route('**/api/products', route => route.fulfill({
      json: products.map(product => ({...product, inventory: {quantity: 2}})),
    }));
    await page.goto('/?ui=v1');
    const card = page.locator('#new-shelf .commerce-product-card').first();
    const add = card.locator('.cart-add-btn');
    const plus = card.locator('.card-qty-btn--plus');
    const minus = card.locator('.card-qty-btn').first();
    await add.press('Enter');
    await expect(plus).toBeFocused();
    await page.keyboard.press('Space');
    await expect(card.locator('.card-qty-value')).toHaveText('2');
    await expect(plus).toBeDisabled();
    await expect(minus).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    await expect(minus).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(add).toBeFocused();
  });
}

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`V1 home mobile search accepts immediate Escape with ${reducedMotion}`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({reducedMotion});
    await page.goto('/?ui=v1');
    const toggle = page.getByRole('button', {name: 'Mở tìm kiếm sản phẩm'});
    await toggle.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#commerce28-search-suggestions')).toHaveCount(0);
  });
}

test('fresh V1 homepage keeps defaults, names suggestions honestly, and centers four cards', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const best = page.locator('#best-shelf');
  await expect(best.getByRole('heading', {name:'DOP gợi ý'})).toBeVisible();
  await expect(best.locator('.home-shelf-kicker')).toHaveCount(0);
  const cards = best.locator('.commerce-product-card');
  await expect(cards).toHaveCount(4);
  const padding = await cards.evaluateAll(elements => {
    const rail = elements[0].parentElement!.getBoundingClientRect();
    return {
      left: elements[0].getBoundingClientRect().left - rail.left,
      right: rail.right - elements.at(-1)!.getBoundingClientRect().right,
    };
  });
  expect(padding.left).toBeGreaterThan(20);
  expect(Math.abs(padding.left-padding.right)).toBeLessThan(2);
  await best.getByRole('button', {name: /Xem tất cả/}).click();
  await expect(page).toHaveURL(/\/products(?:\?ui=v1)?$/);
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(12);
});

test('V1 real ranked and partially filled shelves are distinguished', async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json: products.map((product,index) =>
    index < 2 ? {...product,salesRank:index+1} : product,
  )}));
  await page.goto('/?ui=v1');
  await expect(page.locator('#best-heading')).toHaveText('DOP gợi ý');
  await expect(page.locator('#best-shelf .home-shelf-kicker')).toHaveText('BÁN CHẠY & GỢI Ý');
  await page.route('**/api/products', route => route.fulfill({json: products.map((product,index) =>
    index < 4 ? {...product,salesRank:index+1} : product,
  )}));
  await page.reload();
  await expect(page.locator('#best-heading')).toHaveText('DOP Best Seller');
  await expect(page.locator('#best-shelf .home-shelf-kicker')).toHaveCount(0);
});

test('V1 empty cart keeps original card widths and centers the trailing suggestions', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/cart?ui=v1');
  const cards = page.locator('#cart-view .commerce28-shelf .commerce-product-card');
  await expect(cards).toHaveCount(8);
  const bounds = await cards.evaluateAll(elements => {
    const rects = elements.map(element=>element.getBoundingClientRect());
    const rail = elements[0].parentElement!.getBoundingClientRect();
    const lastRow = rects.filter(rect=>Math.abs(rect.top-rects.at(-1)!.top)<2);
    return {
      left: lastRow[0].left-rail.left, right: rail.right-lastRow.at(-1)!.right,
      firstWidth: rects[0].width, lastWidth: lastRow[0].width,
      count: lastRow.length,
    };
  });
  expect(bounds.count).toBeLessThan(6);
  expect(bounds.left).toBeGreaterThan(20);
  expect(Math.abs(bounds.left-bounds.right)).toBeLessThan(2);
  expect(Math.abs(bounds.firstWidth-bounds.lastWidth)).toBeLessThan(1);
});
