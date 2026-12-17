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
test('unit picker still opens, selects and returns to the card', async ({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/products');
  const card=page.locator('.commerce-product-card').filter({hasText:'Nước uống nhiều quy cách'});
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

test('responsive browsing grids reserve one fewer track for bundles', async ({page}) => {
  const ordinary = Array.from({length:8}, (_, i) => item('shelf-'+i, 'Món ưu đãi '+i, {
    oldPrice: 18000, homeShelf: 'sale',
  }));
  const bundles = Array.from({length:7}, (_, i) => item('combo:shelf-'+i, 'Combo ưu đãi '+i, {
    category: 'combo', oldPrice:20000, comboItems:[{productId:'shelf-0',qty:1},{productId:'shelf-1',qty:1}],
  }));
  await page.route('**/api/products', route => route.fulfill({json:[...ordinary,...bundles]}));
  await page.route('**/api/promotions', route => route.fulfill({json:[]}));
  const columns = (selector: string) => page.locator(selector).evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const matrix = [[390,2],[768,3],[1280,4],[1440,5],[2048,6],[2560,6]] as const;
  for (const [path, productGrid, comboGrid] of [
    ['/', '#sale-shelf .commerce-adaptive-grid', '#combo-shelf .commerce-adaptive-grid'],
    ['/deals', '#deals-hot-grid', '#deals-combos-grid'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator(productGrid+' .commerce-product-card').first()).toBeVisible();
    await expect(page.locator(comboGrid+' .commerce-combo-card').first()).toBeVisible();
    for (const [width, expected] of matrix) {
      await page.setViewportSize({width,height:900});
      expect(await columns(productGrid), path+' at '+width).toBe(expected);
      if (path !== '/' || width >= 768) expect(await columns(comboGrid), path+' combo at '+width).toBe(expected-1);
      else expect(await page.locator(comboGrid).evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
      expect(await noOverflow()).toBe(true);
    }
  }
  await page.getByRole('button',{name:'Combo',exact:true}).click();
  await expect(page.locator('#deals-hot-grid .commerce-combo-card')).toHaveCount(7);
  expect(await columns('#deals-hot-grid')).toBe(5);
  for (const [suffix, isCombo] of [['',false],['?category=snacks',false],['?category=combo',true]] as const) {
    await page.goto('/products'+suffix);
    const selector = '.catalog213-results > .product-grid';
    await expect(page.locator(selector+' .commerce-product-card').first()).toBeVisible();
    for (const [width, expected] of matrix) {
      await page.setViewportSize({width,height:900});
      expect(await columns(selector), suffix+' at '+width).toBe(expected-Number(isCombo));
      expect(await noOverflow()).toBe(true);
    }
    if(isCombo) await expect(page.locator(selector+' .commerce-combo-card')).toHaveCount(7);
  }
});
