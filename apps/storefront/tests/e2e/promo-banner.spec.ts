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
    await expect(combo.locator('.home-combos-head').getByRole('button', { name: 'Xem tất cả', exact: true })).toBeVisible();
    // The approved compact shelf keeps the catalog action in the heading.
    await expect(combo.getByRole('button', { name: 'Xem tất cả combo' })).toHaveCount(0);

    // Both bands share one head: title, the biggest saving, the shelves' "Xem tất cả" link.
    const deals = page.locator('#sale-shelf .home-band-head');
    await expect(deals.getByRole('heading', { name: 'DOP Deals' })).toBeVisible();
    await expect(deals).toContainText('Giảm đến 20% hôm nay.');
    await expect(deals.getByRole('button', { name: 'Xem tất cả' })).toBeVisible();

    const voucher = page.locator('#home-voucher-break');
    await expect(voucher.getByRole('heading', { name: 'Ưu đãi món nguyên giá' })).toBeVisible();
    // The lowest-minimum percent code is shown even though it is last in the API response.
    await expect(voucher).toContainText('Giảm 10% cho món lẻ nguyên giá từ 50.000đ.');
    await expect(voucher).toContainText('Mỗi đơn 1 mã, không giảm trên combo hoặc món đã giảm.');
    await expect(voucher.locator('.deals-voucher-ticket')).toContainText('DOP10');
    await expect(voucher.getByRole('link', { name: 'Xem mã giảm giá' })).toHaveAttribute('href', '/deals#deals-vouchers');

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
  const voucher = page.locator('#home-voucher-break');
  await expect(voucher.getByRole('heading', { name: 'Mã giảm giá tại DOP Mart' })).toBeVisible();
  await expect(voucher).toContainText('Xem các mã giảm giá đang có tại DOP Mart.');
});


test('empty vouchers use a truthful compact strip; a network error is not empty', async ({ page }) => {
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const band = page.locator('#home-voucher-break');
  await expect(band).toHaveAttribute('data-voucher-status', 'empty');
  await expect(band.getByRole('heading', { name: 'Chưa có mã ưu đãi đang áp dụng' })).toBeVisible();
  await expect(band.getByRole('link', { name: 'Kho mã ưu đãi' })).toHaveAttribute('href', '/deals#deals-vouchers');
  expect((await band.boundingBox())!.height).toBeLessThan(120);
  await page.route('**/api/promotions', route => route.fulfill({ status: 503, json: {} }));
  await page.reload();
  await expect(band).toHaveAttribute('data-voucher-status', 'error');
  await expect(band.getByRole('heading', { name: 'Chưa tải được mã ưu đãi' })).toBeVisible();
});

test('deals and combo show one grid of shared cards, with no view switch', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#sale-shelf .home-deals-tiles')).toBeVisible();
    await expect(page.locator('#combo-shelf .commerce-combo-grid')).toBeVisible();
    await expect(page.locator('.shelf-view-switch')).toHaveCount(0);
    // Verify the single remaining CTA opens the complete combo catalog.
    const viewAll=page.locator('#combo-shelf .home-combos-head').getByRole('button',{name:'Xem tất cả',exact:true});
    await expect(viewAll).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await viewAll.click();
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('category')==='combo');
  }
});

test('V1 ordinary shopping rails use up to 5 columns and home deals preview whole rows', async ({page}) => {
  const saleItems = Array.from({length: 12}, (_, k) =>
    base('sku-qa-sale-'+k, 'Ưu đãi '+k, {homeShelf:'sale', isNew:false, oldPrice:15000}));
  await page.route('**/api/products', route => route.fulfill({ json: [...saleItems, ...products.filter(p=>p.category==='combo')] }));
  for (const [width, count] of [[390,2],[1280,4],[1366,5],[1440,6],[1920,6]]) {
    await page.setViewportSize({width,height:900});
    for (const [url, selector, columns] of [
      ['/products','#catalog-results .product-grid',width >= 1280 ? 5 : count],
      ['/products?category=combo','#catalog-results .product-grid',Math.max(1,count-1)],
      ['/deals','#deals-hot-grid',width >= 1280 ? 5 : count],
      ['/','#sale-shelf .home-deals-tiles',width >= 1280 ? 5 : count],
    ] as const) {
      await page.goto(url);
      const grid=page.locator(selector).first();
      await expect(grid.locator('.product-card:not(.loading)').first()).toBeVisible();
      expect(await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),url+' @ '+width).toBe(columns);
      if (url==='/') {
        // One full row (two rows of two on phones), never a lone offer below.
        await expect(grid.locator('.product-card:visible')).toHaveCount(columns === 2 ? 4 : columns);
        const band=page.locator('#home-voucher-break');
        expect(await band.evaluate(e=>e.clientWidth===e.parentElement?.clientWidth)).toBe(true);
      }
    }
  }
});

test('V1 deals premium artwork fills its own stage without clipping or a separate background box', async ({ page }, testInfo) => {
  for (const width of [320, 390, 768, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/deals');
    const card = page.locator('.deals-hero-card');
    const image = card.locator('.deals-hero-visual img');
    await expect(image).toBeVisible();
    await image.evaluate((img: HTMLImageElement) => img.decode());
    const stage = await card.evaluate(el => {
      const image = el.querySelector<HTMLImageElement>('.deals-hero-visual img')!;
      const visual = image.parentElement!;
      const bounds = (node: Element) => node.getBoundingClientRect().toJSON();
      return {
        card: bounds(el), image: bounds(image), visual: bounds(visual),
        copy: bounds(el.querySelector('.deals-hero-copy')!),
        heading: bounds(el.querySelector('.deals-hero-brand')!),
        actions: bounds(el.querySelector('.deals-hero-actions')!),
        background: getComputedStyle(el).backgroundImage,
        visualBackground: getComputedStyle(visual).backgroundColor,
        ratio: image.naturalWidth / image.naturalHeight,
        fit: getComputedStyle(image).objectFit,
      };
    });
    expect(stage.background, 'continuous banner background at ' + width).toContain('linear-gradient');
    expect(stage.visualBackground).toBe('rgba(0, 0, 0, 0)');
    expect(stage.fit).toBe('contain');
    expect(Math.abs(stage.image.width / stage.image.height - stage.ratio)).toBeLessThan(0.015);
    expect(stage.image.width, "premium scale at " + width).toBeGreaterThanOrEqual(width < 768 ? Math.min(280,width-60) : width < 1280 ? 280 : width < 1920 ? 460 : 540);
    expect(stage.image.left).toBeGreaterThanOrEqual(stage.visual.left - 1);
    expect(stage.image.right).toBeLessThanOrEqual(stage.visual.right + 1);
    expect(stage.image.top).toBeGreaterThanOrEqual(stage.card.top);
    expect(stage.image.bottom).toBeLessThanOrEqual(stage.card.bottom + 1);
    if (width < 768) {
      expect(stage.image.top).toBeGreaterThanOrEqual(stage.heading.bottom-1);
      expect(stage.actions.top).toBeGreaterThanOrEqual(stage.image.bottom-1);
      expect(stage.actions.width).toBeLessThanOrEqual(270);
    }
    else expect(stage.visual.left).toBeGreaterThanOrEqual(stage.copy.right);
    if(width<768){
      await expect(card.getByRole('button',{name:'Xem món giảm giá'})).toBeHidden();
      await expect(card.getByRole('link',{name:'DOP Gift'})).toBeVisible();
    }else await expect(card.getByRole('button', { name: 'Xem món giảm giá' })).toBeVisible();
    await expect(card.getByRole('link', { name: 'Mã ưu đãi' })).toBeVisible();
    if (width === 1920 || width === 390) await card.screenshot({path: testInfo.outputPath('deals-premium-' + width + '.png')});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
