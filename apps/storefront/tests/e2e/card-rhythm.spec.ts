import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

function item(id: string, name: string, extra: Partial<Product> = {}): Product {
  return { id, name, price: 12000, oldPrice: null, category: 'snacks',
    badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Gói',
    brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
    inventory: { quantity: 20 }, imagePath: null, ...extra };
}
const products = [
  item('fresh', 'Snack khoai tây vị phô mai tên dài không bị cắt', { isNew: true, isFeatured: true }),
  item('sale', 'Snack ưu đãi', { oldPrice: 15000, isFeatured: true }),
  item('units', 'Nước uống nhiều quy cách', { isFeatured: true, units: [
    { id:'single', productId:'units', name:'Lon', multiplier:1, price:12000, oldPrice:null, imagePath:null, isDefault:true, sortOrder:0 },
    { id:'pack', productId:'units', name:'Lốc 4 lon', multiplier:4, price:45000, oldPrice:null, imagePath:null, isDefault:false, sortOrder:1 }
  ] }),
  ...Array.from({length:4}, (_, i) => item('combo:'+i, 'Combo '+i, { category:'combo', oldPrice:15000, comboItems:[{productId:'fresh',qty:1},{productId:'sale',qty:1}] })),
];
test.beforeEach(async ({ page }) => {
  // Deterministic UI fixtures only; production remains API-backed.
  await page.route('**/api/products', route => route.fulfill({json:products}));
  await page.route('**/api/categories', route => route.fulfill({json:[{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]}));
  await page.route('**/api/combos', route => route.fulfill({json:[]}));
  await page.emulateMedia({reducedMotion:'reduce'});
});
test('Homepage shelves, full names, touch controls and combo rhythm', async ({ page }, info) => {
  for (const width of [320,390,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    const home = page.locator('#storefront-view.commerce-home');
    const featured = home.locator('#featured-shelf');
    const combo = home.locator('#combo-shelf .commerce-combo-grid');
    await expect(featured.locator('.product-card').first()).toBeVisible();
    await expect(combo.locator('.commerce-combo-card')).toHaveCount(4);
    expect(await home.locator('.commerce-shelf').evaluateAll(els=>els.map(el=>el.id))).toEqual(['new-shelf','sale-shelf','combo-shelf','featured-shelf']);
    await expect(home.locator('#sale-shelf .product-title')).toHaveText('Snack ưu đãi');
    await expect(home.locator('#new-shelf .section-head--compact')).toBeVisible();
    const card = featured.locator('.product-card').first();
    const button = card.locator('.cart-add-btn');
    const box = await button.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    if (width < 768) {
      await expect(card.locator('.product-title')).toHaveCSS('white-space','normal');
      await expect(combo).toHaveCSS('grid-auto-flow','column');
      expect(await combo.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
      const before = await card.boundingBox();
      await button.click();
      await expect(card.locator('.card-qty-stepper')).toBeVisible();
      const after = await card.boundingBox();
      expect(Math.abs(after!.height-before!.height)).toBeLessThanOrEqual(4);
      await card.getByRole('button',{name:/Xóa/}).click();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(home.getByRole('link',{name:'Voucher DOP'})).toHaveAttribute('href','/deals');
    await expect(combo.locator('.commerce223-combo-art').first().locator('.commerce223-combo-slot')).toHaveCount(2);
    if (width===390 || width===1440) {
      await page.screenshot({path:info.outputPath('homepage-'+width+'.png'),fullPage:true,animations:'disabled'});
    }
  }
});
test('unit picker still opens, selects and returns to the card', async ({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/');
  const card=page.locator('#featured-shelf .product-card').filter({hasText:'Nước uống nhiều quy cách'});
  await card.getByRole('button',{name:/Chọn quy cách/}).click();
  const dialog=card.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:/Lốc 4 lon/})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await card.getByRole('button',{name:/Chọn quy cách/}).click();
  await dialog.getByRole('button',{name:/Lốc 4 lon/}).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.locator('.cart-unit-badge-count')).toHaveText('1');
});

test('Combo cards keep a visible frame across home, catalog and deals', async ({page}) => {
  for (const [path, grid] of [
    ['/', '#combo-shelf'],
    ['/products?category=combo', '.catalog-combo-showroom'],
    ['/deals', '#deals-combos-grid'],
  ]) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const card = page.locator(grid + ' .commerce-combo-card').first();
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({width, height: 850});
      await expect(card).toBeVisible();
      const style = await card.evaluate(el => {
        const css = getComputedStyle(el);
        return { border: css.borderColor, surface: css.backgroundColor, width: el.clientWidth };
      });
      await expect(card).toHaveCSS('border-top-style', 'solid');
      await expect(card).toHaveCSS('border-top-width', '1px');
      expect(style.border).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.surface).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.border).not.toBe(style.surface);
      if (width < 768) expect(style.width).toBeGreaterThan(220);
    }
  }
});
