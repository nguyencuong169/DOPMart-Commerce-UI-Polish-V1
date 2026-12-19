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
  // Home has its own layouts: two wide deal cards over three small ones (a swipe row
  // on phones), and one combo per row.
  await page.goto('/');
  await expect(page.locator('#sale-shelf .home-deals-grid--wide .commerce-product-card').first()).toBeVisible();
  for (const [width, wide, small] of [[390,1,0],[768,2,3],[1280,2,3],[1440,2,3],[2048,2,3]] as const) {
    await page.setViewportSize({width,height:900});
    expect(await columns('#sale-shelf .home-deals-grid--wide'), 'home wide deals at '+width).toBe(wide);
    const row = page.locator('#sale-shelf .home-deals-grid--small');
    if (small) expect(await columns('#sale-shelf .home-deals-grid--small'), 'home small deals at '+width).toBe(small);
    else expect(await row.evaluate(el => getComputedStyle(el).display === 'flex' && el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await columns('#combo-shelf .home-combo-list'), 'home combo at '+width).toBe(width >= 1200 ? 2 : 1);
    // Phones show three combos and a link to the rest.
    if (width <= 640) expect(await page.locator('#combo-shelf .home-combo-list > .commerce-combo-card:visible').count()).toBeLessThanOrEqual(3);
    expect(await noOverflow()).toBe(true);
  }
  for (const [path, productGrid, comboGrid] of [
    ['/deals', '#deals-hot-grid', '#deals-combos-grid'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator(productGrid+' .commerce-product-card').first()).toBeVisible();
    await expect(page.locator(comboGrid+' .commerce-combo-card').first()).toBeVisible();
    for (const [width, expected] of matrix) {
      await page.setViewportSize({width,height:900});
      expect(await columns(productGrid), path+' at '+width).toBe(expected);
      expect(await columns(comboGrid), path+' combo at '+width).toBe(expected-1);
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
    const card = page.locator(selector+' .commerce-product-card').first();
    let previousWideCard = 0;
    for (const [width, expected] of matrix) {
      await page.setViewportSize({width,height:900});
      const label = (suffix || 'all products')+' at '+width;
      expect(await columns(selector), label).toBe(Math.min(5, expected-Number(isCombo)));
      expect(await noOverflow(), label).toBe(true);
      if (width >= 1440) {
        const sidebar = page.locator('#catalog-view .catalog-sidebar');
        await expect(sidebar).toBeVisible();
        const menu = (await sidebar.boundingBox())!;
        const tile = (await card.boundingBox())!;
        expect(menu.x+menu.width, label+' sidebar').toBeLessThan(tile.x);
        if (!isCombo) {
          const media = (await card.locator('.product-media').boundingBox())!;
          expect(Math.abs(media.width-media.height), label+' proportional packshot').toBeLessThan(2);
          if (width === 2048) expect(tile.width, label+' fluid card').toBeGreaterThan(previousWideCard);
        }
        previousWideCard = tile.width;
      }
    }
    if(isCombo) await expect(page.locator(selector+' .commerce-combo-card')).toHaveCount(7);
  }
});

test('centered empty state and compact unit picker keep actions reachable at 320px', async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await page.goto('/products?q=khong-co-mon-nay');
  const state = page.locator('.commerce29-state');
  await expect(state.getByRole('heading',{name:'Chưa tìm thấy sản phẩm'})).toBeVisible();
  const reset = state.getByRole('button',{name:'Xóa từ khóa'});
  await expect(reset).toBeVisible();
  expect((await reset.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const stateBox = (await state.boundingBox())!;
  const iconBox = (await state.locator('.commerce27-state-icon').boundingBox())!;
  const headingBox = (await state.getByRole('heading').boundingBox())!;
  expect(Math.abs((iconBox.x + iconBox.width / 2) - (stateBox.x + stateBox.width / 2))).toBeLessThan(2);
  expect(iconBox.y + iconBox.height).toBeLessThanOrEqual(headingBox.y);
  await reset.click();
  const picker = page.getByRole('button',{name:/Chọn quy cách cho Nước uống nhiều quy cách/});
  await picker.click();
  const dialog = page.getByRole('dialog',{name:/Chọn quy cách cho Nước uống nhiều quy cách/});
  for (const button of [dialog.getByRole('button',{name:'Đóng chọn quy cách'}), dialog.getByRole('button',{name:/Lốc 4 lon/})]) {
    await expect(button).toBeVisible();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('Deals starts on the same breadcrumb rail as Catalog', async ({ page }) => {
  const measure = async (content: string) => {
    await expect(page.locator(content)).toBeVisible();
    return page.evaluate(selector => {
      const box = (query: string) => document.querySelector(query)!.getBoundingClientRect();
      const header = box('.site-header');
      const trail = box('.breadcrumb-trail');
      return {
        top: trail.top - header.bottom,
        left: trail.left,
        after: box(selector).top - trail.bottom,
      };
    }, content);
  };

  for (const width of [320, 390, 768, 1440, 2048]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products');
    const catalog = await measure('.catalog-layout');
    await page.goto('/deals');
    const deals = await measure('.deals-hero-card');
    for (const key of ['top', 'left', 'after'] as const) {
      expect(Math.abs(deals[key] - catalog[key]), `${key} at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test('product detail breadcrumb distinguishes a connection error and a missing item', async ({page}) => {
  let status = 503;
  await page.route('**/api/products/unavailable', route => route.fulfill({status,json:{}}));
  await page.goto('/product?id=unavailable');
  const current = page.getByRole('navigation',{name:'Đường dẫn'}).locator('[aria-current=page]');
  await expect(page.getByRole('heading',{name:'Chưa tải được sản phẩm'})).toBeVisible();
  await expect(current).toHaveText('Chưa tải được sản phẩm');
  status = 404;
  await page.getByRole('button',{name:'Thử lại'}).click();
  await expect(page.getByRole('heading',{name:'Không tìm thấy sản phẩm'})).toBeVisible();
  await expect(current).toHaveText('Không tìm thấy sản phẩm');
});
