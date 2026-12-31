import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Hộp',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
// 26 products: one full page of 24 and a second page of 2.
const products = [
  ...Array.from({ length: 20 }, (_, i) => product(`poca-${i + 1}`, `Snack Poca vị ${i + 1}`, { isFeatured: true })),
  product('milk-a', 'TH true MILK không đường', { category: 'drinks', brand: 'TH true Milk' }),
  product('milk-b', 'TH true MILK ít đường', { category: 'drinks', brand: 'TH true Milk' }),
  product('gum', 'Lotte Xylitol chanh bạc hà', { category: 'candy', brand: 'Lotte Xylitol' }),
  product('bull', 'Red Bull Extra', { category: 'drinks', brand: 'Red Bull' }),
  product('jelly', 'Kẹo dẻo Boom đào', { category: 'candy', brand: 'Orion', price: 9000, oldPrice: 12000 }),
  product('rice', 'Bánh gạo Ichi', { category: 'candy', brand: 'Ichi', price: 15000, oldPrice: 18000 }),
];
// The API still lists "Ưu đãi" as a pseudo-category; the catalog must not show it as one.
const categories = [
  { id: 'snacks', name: 'Snack' }, { id: 'drinks', name: 'Đồ uống' }, { id: 'candy', name: 'Bánh kẹo' }, { id: 'sale', name: 'Ưu đãi' },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

// Search cards set the variant on its own line ("TH true MILK" / "không đường"); compare names as one line.
const titles = async (page: Page) => (await page.locator('#catalog-view .product-grid .commerce-product-card .product-title').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
const columns = (page: Page) => page.locator('#catalog-view .catalog213-results > .product-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
const wideCatalogColumns = async (page:Page) => { const width=page.viewportSize()!.width; const rail=(await page.locator('#catalog-results .product-grid.commerce-adaptive-grid').boundingBox())!.width; return width>=1440&&rail>=1280?6:5; };

test('search understands the words shoppers use, not only the words in product names', async ({ page }) => {
  await page.goto('/products?q=' + encodeURIComponent('sữa'));
  await expect.poll(() => titles(page)).toEqual(expect.arrayContaining(['TH true MILK không đường', 'TH true MILK ít đường']));
  const accented = (await titles(page)).sort();
  await page.goto('/products?q=sua');
  await expect.poll(async () => (await titles(page)).sort()).toEqual(accented);
  await page.goto('/products?q=' + encodeURIComponent('kẹo cao su'));
  await expect.poll(() => titles(page)).toEqual(['Lotte Xylitol chanh bạc hà']);
  await page.goto('/products?q=' + encodeURIComponent('nước tăng lực'));
  await expect.poll(() => titles(page)).toEqual(['Red Bull Extra']);
  await page.goto('/products?q=' + encodeURIComponent('giảm giá'));
  await expect.poll(async () => (await titles(page)).sort()).toEqual(['Bánh gạo Ichi', 'Kẹo dẻo Boom đào']);
});

test('a two-letter query is not a prefix of unrelated words', async ({ page }) => {
  await page.goto('/products?q=mi');
  await expect(page.getByText('Chưa tìm thấy sản phẩm')).toBeVisible();
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(0);
  await page.goto('/products?q=mil');
  await expect.poll(() => titles(page)).toEqual(expect.arrayContaining(['TH true MILK không đường']));
});

test('switched-on filters show as chips below the tools row without moving it', async ({ page }) => {
  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 900 });
    const row = () => page.locator('.v1-catalog-tools').evaluate(el => { const r = el.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height)]; });
    await page.goto('/products');
    await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('.v1-catalog-applied')).toHaveCount(0);
    const plain = await row();
    await page.goto('/products?quick=sale&brand=Orion');
    const chips = page.locator('.v1-catalog-applied');
    await expect(chips.getByRole('button', { name: 'Bỏ lọc Đang giảm giá' })).toBeVisible();
    await expect(chips.getByRole('button', { name: 'Bỏ lọc Orion' })).toBeVisible();
    expect(await row(), `tools row at ${width}px`).toEqual(plain);
    const [rowBox, chipBox] = await Promise.all([page.locator('.v1-catalog-tools').boundingBox(), chips.boundingBox()]);
    expect(chipBox!.y).toBeGreaterThanOrEqual(rowBox!.y + rowBox!.height - 1);
  }
});

test('removing a filter chip keeps keyword, category and sort, and hands focus to the filter button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/products?category=snacks&quick=featured&brand=DOP&sort=price-asc');
  const chips = page.locator('.v1-catalog-applied').getByRole('button');
  await expect(chips).toHaveCount(2);
  await page.getByRole('button', { name: 'Bỏ lọc DOP' }).click();
  await expect(page).not.toHaveURL(/brand=/);
  await expect(chips).toHaveCount(1);
  await expect(page.locator('.v1-catalog-filter-toggle')).toBeFocused();
  await chips.first().click();
  await expect(chips).toHaveCount(0);
  const params = new URL(page.url()).searchParams;
  expect(Object.fromEntries(params)).toEqual({ category: 'snacks', sort: 'price-asc' });
  await expect(page.locator('.v1-catalog-filter-toggle')).toBeFocused();
});

test('below 960px the reset stays in the filter panel instead of the toolbar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/products?quick=sale');
  await expect(page.locator('.catalog-meta-reset')).toBeHidden();
  await page.getByRole('button', { name: /^Bộ lọc/ }).first().click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Xóa bộ lọc' })).toBeVisible();
});

test('Ưu đãi is one destination: not a category, and old category links open the sale filter', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products?category=sale');
    await expect(page).toHaveURL(/\/products\?quick=sale$/);
    await expect.poll(async () => (await titles(page)).sort()).toEqual(['Bánh gạo Ichi', 'Kẹo dẻo Boom đào']);
    const tools=page.locator('.v1-catalog-tools');
    await expect(tools).toBeVisible();
    await expect(tools.getByRole('button',{name:'Ưu đãi',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Bỏ lọc Đang giảm giá'})).toBeVisible();
  }
});

test('the home category tile for Ưu đãi opens the deals page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const tile = page.locator('#categories-bar').getByRole('button', { name: 'Ưu đãi', exact: true });
  await tile.scrollIntoViewIfNeeded();
  await tile.click();
  await expect(page).toHaveURL(/\/deals$/);
});

test('All products adapts its columns but keeps a stable 24-product page', async ({ page }) => {
  for (const [width, expectedColumns] of [[390, 2], [768, 3], [1100, 4], [1279, 4], [1280, 5], [1366, 5], [1440, 6], [1720, 6], [2048, 6], [2560, 6]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products');
    await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(24);
    expect(await columns(page), `columns at ${width}px`).toBe(expectedColumns);
    await expect(page.locator('#catalog-filter-panel')).toBeHidden();
    await expect(page.locator('.v1-catalog-filter-toggle')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/products?page=2');
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(2);
  await expect(page.locator('.catalog-page-summary')).toHaveText('25–26 / 26');
});

test('the loading skeleton shows one page of placeholders', async ({ page }) => {
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/products', async route => {
    await pending;
    await route.fulfill({ json: products });
  });
  try{
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/products');
    await expect(page.locator('#catalog-view .commerce27-card-skeleton')).toHaveCount(24);
    await expect.poll(()=>columns(page)).toBe(6);
  }finally{release();}
  await expect(page.locator('#catalog-view .commerce-product-card:not(.commerce27-card-skeleton)').first()).toBeVisible();
});


test('wide V1 catalog shares PDP media scale and centers partial rows with its own column count', async ({ page }) => {
  const grid = page.locator('#catalog-results .product-grid.commerce-adaptive-grid');
  for (const width of [1280, 1440, 1920, 2560]) {
    await page.setViewportSize({width, height:900});
    await page.goto('/products?category=snacks');
    await expect(grid.locator('.commerce-product-card')).toHaveCount(20);
    const listCard = await grid.locator('.commerce-product-card').first().boundingBox();
    const listMedia = await grid.locator('.product-media').first().boundingBox();
    const expectedColumns=await wideCatalogColumns(page);
    expect(await columns(page)).toBe(expectedColumns);
    const gap = await grid.evaluate(el=>getComputedStyle(el).columnGap);
    await page.route('**/api/products/poca-1', route => route.fulfill({json:products[0]}));
    await page.goto('/product?id=poca-1');
    const carousel = page.locator('.pdp211-related-carousel');
    const related = carousel.locator('.commerce-product-card').first();
    await expect(related).toBeVisible();
    const relatedCard = await related.boundingBox();
    const relatedMedia = await related.locator('.product-media').boundingBox();
    // Both rails share the same rule, based on their own available width.
    const relatedRail=(await carousel.boundingBox())!;
    const relatedColumns=width>=1440 && relatedRail.width>=1280?6:5;
    expect(Math.abs(relatedCard!.width-(relatedRail.width-(relatedColumns-1)*parseFloat(gap))/relatedColumns)).toBeLessThan(4);
    if(expectedColumns===relatedColumns)expect(Math.abs(listCard!.width-relatedCard!.width)).toBeLessThan(3);
    expect(Math.abs(listMedia!.height-relatedMedia!.height)).toBeLessThan(2);
    expect(await carousel.evaluate(el=>getComputedStyle(el).columnGap)).toBe(gap);
    await page.unroute('**/api/products/poca-1');
  }

  let count = 24;
  await page.route('**/api/products', route=>route.fulfill({json:products.slice(0,count)}));
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({width,height:900});
    for (count of [1, 2, 6, 24]) {
      await page.goto('/products');
      await expect(grid.locator('.commerce-product-card')).toHaveCount(count);
      const positions = await grid.evaluate(el=>{
        const bounds = el.getBoundingClientRect();
        const cards = [...el.querySelectorAll('.commerce-product-card')].map(c=>c.getBoundingClientRect());
        const lastY = cards.at(-1)!.top;
        const row = cards.filter(c=>Math.abs(c.top-lastY)<1);
        return {left:row[0].left-bounds.left,right:bounds.right-row.at(-1)!.right,
          row:row.length,width:cards[0].width, lastWidth:row[0].width};
      });
      const expectedColumns=await wideCatalogColumns(page);
      expect(positions.row).toBe(count%expectedColumns || expectedColumns);
      expect(Math.abs(positions.left-positions.right)).toBeLessThan(3);
      expect(Math.abs(positions.width-positions.lastWidth)).toBeLessThan(2);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
});
