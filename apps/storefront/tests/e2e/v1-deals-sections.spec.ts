import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const item = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, category: 'snacks', price: 10000, oldPrice: 12000,
  badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '',
  sodium: '', protein: '', inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const singles = Array.from({ length: 6 }, (_, i) => item('sale-' + i, 'Món giảm giá ' + (i + 1)));
const bundle = item('combo:discount', 'Combo ưu đãi 2 món', {
  category: 'combo', comboItems: [{productId: 'sale-0', qty: 1}, {productId: 'sale-1', qty: 1}],
});
async function setup(page: Page, products: Product[]) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({json: products});
    if (path === '/api/categories') return route.fulfill({json: [{id:'snacks',name:'Snack'}, {id:'combo',name:'Combo'}]});
    return route.fulfill({json: []});
  });
  await page.emulateMedia({reducedMotion: 'reduce'});
}
async function choose(page: Page, name: string) {
  await page.locator('#deals-hot-shelf').getByRole('button', {name:/^Danh mục ưu đãi:/}).click();
  await page.getByRole('option', {name, exact: true}).click();
}
test('V1 mixed discounts retain all products, align trailing row, and show a single labelled combo grid', async ({page}) => {
  await setup(page, [...singles, bundle]);
  await page.goto('/deals?ui=v1');
  const products = page.locator('#deals-hot-grid > .commerce-product-card');
  const combos = page.locator('#deals-combos-grid > .commerce-combo-card');
  await expect(products).toHaveCount(6);
  await expect(combos).toHaveCount(1);
  await expect(page.getByRole('heading', {name:'Combo đang giảm giá', exact:true})).toBeVisible();
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(1);
  for (const width of [320,390,768,1024,1280,1440,1920]) {
    await page.setViewportSize({width,height:900});
    const grid = await page.locator('#deals-hot-grid').boundingBox();
    const rows = await products.evaluateAll(nodes => nodes.map(el => {
      const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width};
    }));
    const lastRowY = rows.at(-1)!.y;
    const lastRow = rows.filter(r => Math.abs(r.y - lastRowY) < 2);
    expect(Math.abs(lastRow[0].x - rows[0].x), 'last row starts at same column at ' + width).toBeLessThan(2);
    expect(Math.abs(rows.at(-1)!.width-rows[0].width)).toBeLessThan(2);
    expect(grid!.width).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (width >= 1280) expect(rows.filter(r => Math.abs(r.y-rows[0].y)<2)).toHaveLength(5);
  }
  await choose(page, 'Combo');
  await expect(page.locator('#deals-hot-grid > .commerce-combo-card')).toHaveCount(1);
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(1);
  await expect(page.getByRole('heading', {name:'Combo đang giảm giá', exact:true})).toBeVisible();
  await choose(page, 'Tất cả ưu đãi');
  await expect(products).toHaveCount(6);
  await expect(combos).toHaveCount(1);
});
test('V1 combo-only, product-only and empty results have no duplicate or empty combo section', async ({page}) => {
  // Components are in the catalog, but not individually discounted.
  await setup(page, [...singles.map(p => ({...p, oldPrice:null})), bundle]);
  await page.goto('/deals?ui=v1');
  await expect(page.locator('#deals-hot-grid > .commerce-combo-card')).toHaveCount(1);
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(1);
  await expect(page.getByRole('heading', {name:'Combo đang giảm giá',exact:true})).toBeVisible();
  await page.unroute('**/api/**');
  await setup(page, singles);
  await page.reload();
  await expect(page.locator('#deals-hot-grid > .commerce-product-card')).toHaveCount(6);
  await expect(page.locator('#deals-combos-grid')).toHaveCount(0);
  await choose(page, 'Combo');
  await expect(page.getByText('Hiện chưa có combo giảm giá trong mục này.')).toBeVisible();
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(0);
});
