import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: true, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const products = [
  product('a', 'Snack A'), product('b', 'Snack B'), product('c', 'Snack C'),
  product('sale', 'Snack ưu đãi', { isNew: false, oldPrice: 15000 }),
  // A combo verifies the optional shelf remains between Deals and Group Order.
  product('combo:x', 'Combo X', {
    category: 'combo', isNew: false, price: 15000, oldPrice: 20000,
    comboItems: [{ productId: 'a', qty: 2 }, { productId: 'b', qty: 1 }],
  }),
];
const categories = ['Đồ uống', 'Snack', 'Mì & Ăn liền', 'Bánh kẹo', 'Đồ khô', 'Combo', 'Ưu đãi']
  .map((name, index) => ({ id: `cat-${index}`, name }));

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [{id:'x',name:'Combo X',comboPrice:15000,isActive:true,items:products.at(-1)!.comboItems}] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.route('**/api/partner-stores', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('V1 DOP Catalog matches the editorial typography but uses a distinct navy accent', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const category=page.locator('#categories-bar'), news=page.locator('#new-shelf');
  await expect(category.getByRole('heading',{name:'DOP Catalog'})).toBeVisible();
  await expect(news.getByRole('heading',{name:'DOP New'})).toBeVisible();
  await expect(page.locator('#sale-heading')).toHaveText('DOP Deals');
  await expect(page.locator('#sale-shelf .home-band-copy p')).toContainText('Giảm đến');
  await expect(page.locator(':is(#categories-bar, #new-shelf, #sale-shelf) .home-shelf-kicker')).toHaveCount(0);
  const style = (selector: string) => page.locator(selector).evaluate(el=>{
    const c=getComputedStyle(el);
    return [c.fontFamily,c.fontSize,c.fontWeight,c.fontStyle,c.letterSpacing,c.color];
  });
  const [catalogTitle, newTitle] = await Promise.all([
    style('#categories-bar .section-heading'), style('#new-shelf .section-heading'),
  ]);
  expect(catalogTitle.slice(0,5)).toEqual(newTitle.slice(0,5));
  expect(catalogTitle[1]).toBe('28px');
  expect(catalogTitle[2]).toBe('700');
  expect(catalogTitle[5]).not.toBe(newTitle[5]);
  await expect(category.locator('.cat-card')).toHaveCount(7);
  await page.setViewportSize({width:390,height:844});
  await expect(category.locator('.section-head')).toBeVisible();
  await expect(category.locator('.cat-card')).toHaveCount(7);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:320,height:844});
  const header=await category.locator('.section-head').evaluate(el=>{
    const title=el.querySelector('h2')!, action=el.querySelector('.commerce218-section-action')!, shortcuts=el.querySelector('.catalog-quick-links')!;
    const t=title.getBoundingClientRect(), a=action.getBoundingClientRect(), s=shortcuts.getBoundingClientRect();
    return {fits:title.scrollWidth<=title.clientWidth+1, aligned:t.right<=a.left, secondaryBelow:s.top>=Math.max(t.bottom,a.bottom)-1,
      touch:[...shortcuts.querySelectorAll('a'),action].every(control=>control.getBoundingClientRect().height>=44)};
  });
  expect(header).toEqual({fits:true,aligned:true,secondaryBelow:true,touch:true});
  await page.setViewportSize({width:768,height:1024});
  expect(await page.locator('#new-shelf .commerce218-section-action').evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({width:1440,height:900});
  await category.getByRole('button',{name:'Xem tất cả · DOP Catalog'}).click();
  await expect(page).toHaveURL(/\/products(?:\?.*)?$/);
});

test('all seven categories fit one row from 1280px, with no clipped tile or scroll arrow', async ({ page }) => {
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const track = page.locator('#categories-bar .dop-carousel-track');
    await expect(track.locator('.cat-card')).toHaveCount(7);
    const fit = await track.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const tiles = [...el.querySelectorAll('.cat-card')].map(tile => tile.getBoundingClientRect());
      return {
        overflow: el.scrollWidth - el.clientWidth,
        lastRightOverrun: Math.round(tiles[tiles.length - 1].right - rect.right),
        firstLeftUnderrun: Math.round(rect.left - tiles[0].left),
      };
    });
    expect(fit.overflow, `row overflow at ${width}px`).toBeLessThanOrEqual(0);
    expect(fit.lastRightOverrun, `last tile clipped at ${width}px`).toBeLessThanOrEqual(2);
    await expect(page.getByRole('button', { name: 'Cuộn sang phải' })).toHaveCount(0);
  }
});

test('group banner: gold action, quiet duration picker, and no tinted halo band', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const banner = page.locator('#group-order-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveCSS('background-image', 'none');
  await expect(banner.locator('.dop-select--inverse')).toHaveCount(1);
  await expect(banner.locator('.group-flow, .group-banner-kicker')).toHaveCount(0);

  const contrast = await banner.evaluate(section => {
    const cta = section.querySelector('.group-banner-cta') as HTMLElement;
    const card = section.querySelector('.group-banner-card') as HTMLElement;
    const toRgb = (css: string) => {
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('2d')!; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const style = getComputedStyle(cta);
    const fill = toRgb(style.backgroundColor);
    const stops = (getComputedStyle(card).backgroundImage.match(/color\([^)]*\)|rgba?\([^)]*\)/g) ?? []).map(toRgb);
    return {
      label: ratio(fill, toRgb(style.color)),
      againstCard: Math.min(...stops.map(stop => ratio(fill, stop))),
      stops: stops.length,
    };
  });
  expect(contrast.stops).toBeGreaterThan(0);
  expect(contrast.label, 'CTA label on its fill').toBeGreaterThanOrEqual(4.5);
  expect(contrast.againstCard, 'CTA fill against the green card').toBeGreaterThanOrEqual(3);
});

test('the last shelf leaves room before the footer, and nothing overflows sideways', async ({ page }) => {
  for (const [width, minGap] of [[1440, 44], [390, 24]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#new-shelf .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('#combo-shelf .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('footer')).toBeAttached();
    if(width<768){
      await expect(page.locator('footer.v1-footer-home .v1-mobile-footer-toggle')).toBeVisible();
      await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      const dock=page.locator('.mobile-bnav');
      await expect(dock).toBeVisible();
      expect(await page.evaluate(()=>{
        const cards=[...document.querySelectorAll('#storefront-view .commerce-product-card')].filter(el=>el.getBoundingClientRect().height>0);
        const last=Math.max(...cards.map(el=>el.getBoundingClientRect().bottom));
        const dock=document.querySelector('.mobile-bnav')!.getBoundingClientRect().top;
        return last<=dock+1&&document.documentElement.scrollWidth<=innerWidth;
      })).toBe(true);
      continue;
    }
    const gap = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#storefront-view .commerce-product-card')];
      const last = Math.max(...cards.map(card => card.getBoundingClientRect().bottom));
      return Math.round(document.querySelector('footer')!.getBoundingClientRect().top - last);
    });
    expect(gap, `gap to footer at ${width}px`).toBeGreaterThanOrEqual(minGap);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('combo card shows one art slot per sold pack without listing the contents', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const card = page.locator('#combo-shelf .product-card', { hasText: 'Combo X' });
  await expect(card).toBeVisible();
  await expect(card.locator('.commerce-units-tag--contents')).toHaveCount(0);
  await expect(card.locator('.commerce223-combo-slot')).toHaveCount(3);
  // A regular product keeps its single-line pack-size spec.
  const regular = page.locator('#new-shelf .product-card', { hasText: 'Snack C' });
  await expect(regular.locator('.commerce-units-tag')).toHaveText('Gói');
  await expect(regular.locator('.commerce-units-tag--contents')).toHaveCount(0);
});

test('footer: group ordering is reachable, categories match the catalog, text is readable', async ({ page }) => {
  // Out of order on purpose: the footer must follow sortOrder, not the API's array order.
  const api = [
    { id: 'combo', name: 'Combo', sortOrder: 6 }, { id: 'sale', name: 'Ưu đãi', sortOrder: 7 },
    { id: 'drinks', name: 'Đồ uống', sortOrder: 1 }, { id: 'dry', name: 'Đồ khô', sortOrder: 5 },
    { id: 'noodles', name: 'Mì & Ăn liền', sortOrder: 3 }, { id: 'snacks', name: 'Snack', sortOrder: 2 },
    { id: 'candy', name: 'Bánh kẹo', sortOrder: 4 },
  ];
  await page.route('**/api/categories', route => route.fulfill({ json: api }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const footer = page.locator('footer#about-dop');
  await footer.scrollIntoViewIfNeeded();

  const sections = [
    ['Danh mục', ['Đồ uống', 'Snack', 'Mì & Ăn liền', 'Bánh kẹo', 'Đồ khô', 'Combo']],
    ['Mua sắm', ['Tất cả sản phẩm', 'Ưu đãi', 'Thẻ trả trước', 'Giỏ hàng']],
    ['Cộng đồng', ['Đặt nhóm', 'Gian hàng liên kết', 'Rao vặt']],
    ['Khách hàng', ['Tài khoản của tôi', 'Theo dõi đơn hàng']],
  ] as const;
  for(const [label,links] of sections){
    await expect(footer.getByRole('navigation',{name:label,exact:true}).getByRole('link')).toHaveText([...links]);
  }
  await expect(footer.locator('.v1-desktop-footer-inner .v1-footer-meta .v1-footer-copyright')).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Đặt nhóm' })).toHaveAttribute('href', '/cart#cart-group-order');
  await expect(footer.getByRole('link', { name: 'Ưu đãi' })).toHaveAttribute('href', '/deals');
  await expect(footer.locator('.v1-desktop-footer-inner').getByText('Giao tận bàn miễn phí', {exact:true})).toBeVisible();

  const sizes = await footer.locator('.v1-desktop-footer-inner').evaluate(el => {
    const px = (node: Element | null) => parseFloat(getComputedStyle(node!).fontSize);
    return {
      link: px(el.querySelector('nav a')), title: px(el.querySelector('.v1-footer-heading')),
      info: px(el.querySelector('.footer-service-content p')), bottom: px(el.querySelector('.v1-footer-copyright')),
      height: el.closest('footer')!.getBoundingClientRect().height,
    };
  });
  expect(sizes.link, 'footer links').toBeGreaterThanOrEqual(14);
  expect(sizes.title, 'group titles').toBeGreaterThanOrEqual(14);
  expect(sizes.info, 'store info').toBeGreaterThanOrEqual(13);
  expect(sizes.bottom, 'copyright line').toBeGreaterThanOrEqual(12);
  expect(sizes.height, 'footer stays compact at 1440').toBeLessThan(224);
  for(const width of [960,1024,1280,1920]){
    await page.setViewportSize({width,height:900});
    await expect(footer.locator('.v1-desktop-footer-inner')).toBeVisible();
    const metrics=await footer.locator('.v1-desktop-footer-inner').evaluate(el=>{
      const sections=Array.from(el.querySelectorAll(':scope > .footer-group'));
      const tops=sections.map(g=>g.getBoundingClientRect().top);
      const boxes=sections.map(g=>g.getBoundingClientRect());
      return {height:el.closest('footer')!.getBoundingClientRect().height,
        tops:Math.max(...tops)-Math.min(...tops),
        columns:boxes.every((b,i)=>i===0||b.left>=boxes[i-1].right),
        overflow:document.documentElement.scrollWidth>innerWidth,
        meta:el.querySelector('.v1-footer-meta')!.getBoundingClientRect().height,
        service:el.querySelector('.footer-service-content')!.getBoundingClientRect().height,
        centerOffset:Math.abs((el.querySelector('.footer-service-content')!.getBoundingClientRect().left+el.querySelector('.footer-service-content')!.getBoundingClientRect().right)/2-(el.querySelector('.v1-footer-meta')!.getBoundingClientRect().left+el.querySelector('.v1-footer-meta')!.getBoundingClientRect().right)/2)};
    });
    expect(metrics.height,String(width)).toBeLessThan(224);
    expect(metrics.tops).toBeLessThanOrEqual(1);
    expect(metrics.columns).toBe(true);
    expect(metrics.service).toBeLessThan(24);
    expect(metrics.centerOffset).toBeLessThanOrEqual(1);
    expect(metrics.overflow).toBe(false);
  }
  await page.setViewportSize({width:768,height:900});
  const toggle=footer.locator('.v1-mobile-footer-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  const panel=footer.locator('#v1-mobile-footer-panel');
  for(const [label,links] of sections){
    const nav=panel.getByRole('navigation',{name:label,exact:true});
    await expect(nav.getByRole('link')).toHaveText([...links]);
    for(const link of await nav.getByRole('link').all())expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect((await footer.boundingBox())!.height).toBeLessThan(422);
  await toggle.click();
  await expect(panel).toBeHidden();
  for (const width of [320, 390]) {
    await page.setViewportSize({width,height:900});
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.click();
    await expect(panel.getByText('Miễn phí giao hàng nội bộ')).toBeVisible();
    await expect(panel.locator('.v1-footer-menu-grid')).toBeHidden();
    await expect(panel.locator('.v1-footer-meta')).toBeHidden();
    await toggle.click();
    await expect(page.locator('.mobile-bnav')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('V1 mobile quick menu fits narrow screens and uses canonical routes', async ({page}) => {
  const api = [
    {id:'combo',name:'Combo',sortOrder:6},{id:'sale',name:'Ưu đãi',sortOrder:7},
    {id:'drinks',name:'Đồ uống',sortOrder:1},{id:'dry',name:'Đồ khô',sortOrder:5},
    {id:'noodles',name:'Mì & Ăn liền',sortOrder:3},{id:'snacks',name:'Snack',sortOrder:2},
    {id:'candy',name:'Bánh kẹo',sortOrder:4},
  ];
  await page.route('**/api/categories', r => r.fulfill({json:api}));
  await page.route('**/api/commerce/partner-voucher-catalog', r => r.fulfill({json:[]}));
  await page.setViewportSize({width:320,height:568});
  await page.goto('/');
  const launcher=page.locator('.mobile-menu-btn');
  const drawer=page.getByRole('dialog',{name:'Menu danh mục và tiện ích'});
  await launcher.click();
  await expect(drawer.locator('.drawer-quick-btn')).toHaveText(['Tất cả','Đồ uống','Snack','Mì & Ăn liền','Bánh kẹo','Đồ khô','Combo','Ưu đãi']);
  for (const width of [320,390,430]){
    await page.setViewportSize({width,height:width===320?568:844});
    const metrics=await drawer.evaluate(el=>{
      const links=Array.from(el.querySelectorAll('.drawer-quick-btn,.drawer-link'));
      return {scroll:el.scrollHeight-el.clientHeight,wide:el.scrollWidth-el.clientWidth,min:Math.min(...links.map(a=>a.getBoundingClientRect().height))};
    });
    expect(metrics.scroll).toBeLessThanOrEqual(1);
    expect(metrics.wide).toBeLessThanOrEqual(1);
    expect(metrics.min).toBeGreaterThanOrEqual(44);
  }
  await expect(drawer.getByRole('button',{name:'Đóng menu'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
  await launcher.click();
  await drawer.getByRole('link',{name:'Ưu đãi',exact:true}).click();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(drawer).toBeHidden();
  await launcher.click();
  await expect(drawer.getByRole('link',{name:'Ưu đãi',exact:true})).toHaveAttribute('aria-current','page');
  await page.keyboard.press('Escape');
  await page.route('**/api/categories', r => r.fulfill({json:[]}));
  await page.reload();
  await launcher.click();
  await expect(drawer.getByRole('link',{name:'Mì & Ăn liền'})).toHaveAttribute('href','/products?category=noodles');
  await expect(drawer.getByRole('link',{name:'Bánh kẹo'})).toHaveAttribute('href','/products?category=candy');
});

test('group banner suggests products the shelves are not already showing', async ({ page }) => {
  const art = { imagePath: 'uploads/products/sku-12255/packshot.webp' };
  const catalog = [
    // DOP New shows the first six new products. Snack 6, Nước 2 and Hạt 1 are the ones left off every shelf.
    ...[1, 2, 3, 4, 5, 6].map(n => product(`n${n}`, `Snack ${n}`, art)),
    product('d1', 'Nước 1', { imagePath:'uploads/products/sku-04990/can.webp', category: 'drinks' }), product('d2', 'Nước 2', { imagePath:'uploads/products/sku-04990/can.webp', category: 'drinks' }),
    product('k1', 'Hạt 1', { imagePath:'uploads/products/sku-64384/packshot.webp', category: 'dry', isNew: false }),
  ];
  // Catalog order: Snack 1-5, Nước 1, then Snack 6 and Nước 2, so the shelf ends after Nước 1.
  const ordered = [...catalog.slice(0, 5), catalog[6], catalog[5], catalog[7], catalog[8]];
  await page.route('**/api/products', route => route.fulfill({ json: ordered }));
  await page.route('**/uploads/**', route => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'),
  }));
  await page.route('**/uploads/products/**',route=>{
    const name=resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1));
    return existsSync(name)?route.fulfill({path:name}):route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const picks = page.locator('#group-order-banner .group-picks--v1 .product-title');
  await expect(picks).toHaveCount(3);
  const names = await picks.allTextContents();
  const onShelves = await page.locator('.commerce-shelf .product-title').allTextContents();
  expect(onShelves.length).toBeGreaterThan(0);
  for (const name of names) expect(onShelves, `"${name}" is already on a shelf`).not.toContain(name);
  // Shelf composition is data-driven; require distinct picks absent from rendered shelves.
  expect(new Set(names).size).toBe(3);
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    const stages=page.locator('.group-picks--v1 .commerce-product-card .product-media.has-product-floor:visible');
    expect(await stages.count()).toBeGreaterThan(0);
    for(const stage of await stages.all()){
      await stage.scrollIntoViewIfNeeded();
      const art=stage.locator('img[data-photo-calibrated][data-loaded]');
      await expect(art).toBeVisible();
      await expect(art).toHaveCSS('transform','none');
      const bag=await art.getAttribute('data-photo-bag');
      const floor=await stage.evaluate(el=>getComputedStyle(el,'::after').display);
      expect(floor).toBe(bag?'none':'block');
      await expect(art).toHaveCSS('filter',bag?/drop-shadow/: 'none');
    }
  }
  await page.setViewportSize({width:1440,height:900});
  const pick = page.locator('#group-order-banner .group-picks--v1 .commerce-product-card').first();
  const link=pick.locator('.product-media');
  await link.hover();
  await expect(pick.locator('.product-title')).toHaveCSS('text-decoration-line','none');
  const id = new URL((await link.getAttribute('href'))!,page.url()).searchParams.get('id')!;
  await pick.getByRole('button',{name:/Thêm .* vào giỏ/}).click();
  await expect.poll(()=>page.evaluate(productId=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]').find((x:{productId:string;qty:number})=>x.productId===productId)?.qty,id)).toBe(1);
  await expect(pick.locator('.card-qty-value')).toHaveText('1');
  await pick.getByRole('button',{name:/Tăng số lượng/}).click();
  await expect(pick.locator('.card-qty-value')).toHaveText('2');
  await expect(page).toHaveURL(/\/$/);
});

test('hero edge is flat while the original footer dome is preserved, at every width', async ({ page }) => {
  for (const width of [320, 390, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#categories-bar .cat-card')).toHaveCount(7);
    await expect(page.locator('#storefront-view > #home-classifieds-community:last-child')).toBeVisible();
    await expect(page.locator('#combo-shelf')).toBeVisible();
    const order = await page.locator('#storefront-view > *').evaluateAll(els=>els.map(el=>el.id));
    expect(order.indexOf('home-voucher-break')).toBeLessThan(order.indexOf('sale-shelf'));
    expect(order.indexOf('sale-shelf')).toBeLessThan(order.indexOf('combo-shelf'));
    expect(order.indexOf('combo-shelf')).toBeLessThan(order.indexOf('group-order-banner'));
    const edge = await page.evaluate(() => {
      const footer = getComputedStyle(document.querySelector('footer#about-dop')!);
      const hero = getComputedStyle(document.querySelector('#categories-bar')!, '::before');
      // "50% 17.28px": a half-width horizontal radius and the dome height.
      const [horizontal, vertical] = footer.borderTopLeftRadius.split(' ');
      return {
        horizontal, vertical: parseFloat(vertical), rightVertical: parseFloat(footer.borderTopRightRadius.split(' ')[1]),
        bottom: footer.borderBottomLeftRadius, heroContent: hero.content, hero: parseFloat(hero.height),
        categoryImage: getComputedStyle(document.querySelector('#categories-bar')!).backgroundImage,
        canvas: getComputedStyle(document.querySelector('#home-classifieds-community')!).backgroundColor,
        bands: Array.from(document.querySelectorAll('#storefront-view > :is(#categories-bar,#new-shelf,#sale-shelf,#combo-shelf,#group-order-banner,.home-mood,#best-shelf,#home-market-community,#home-classifieds-community,#home-voucher-break)')).map(el=>({id:el.id||el.className,color:getComputedStyle(el).backgroundColor,image:getComputedStyle(el).backgroundImage})),
        tail: getComputedStyle(document.querySelector('#storefront-view')!, '::after').backgroundColor,
      };
    });
    expect(edge.horizontal).toBe('50%');
    const originalDome = Math.min(22, Math.max(6, width * .012));
    expect(edge.vertical, `footer dome height at ${width}px`).toBeCloseTo(originalDome, 1);
    expect(edge.rightVertical).toBeCloseTo(originalDome, 1);
    expect(edge.heroContent).toBe('none');
    expect(edge.categoryImage).toBe('none');
    expect(edge.canvas).not.toBe('rgba(0, 0, 0, 0)');
    for (const band of edge.bands) {
      expect(band.color, band.id).toBe(edge.canvas);
      expect(band.image, band.id).toBe('none');
    }
    expect(edge.tail, `color below Connect at ${width}px`).toBe(edge.canvas);
    expect(edge.bottom).toBe('0px');
  }
});

test('V1 independent community blocks are honest on an empty market; no private board request for guests', async ({ page }) => {
  const requests:string[]=[];
  page.on('request',request=>requests.push(new URL(request.url()).pathname));
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community'), board=page.locator('#home-classifieds-community');
  await market.scrollIntoViewIfNeeded();
  await expect(market.getByRole('heading',{name:'Gian hàng liên kết.'})).toBeVisible();
  await expect(market.locator('.community-stall-awning span')).toHaveCount(11);
  await expect(market.getByText('Chưa có món sẵn hàng để giới thiệu. Xem các quầy để biết thêm.')).toBeVisible();
  await expect(market.getByRole('link',{name:'Khám phá gian hàng'})).toHaveAttribute('href', /partner-stores/);
  await expect(market.getByRole('link',{name:'Mở gian hàng'})).toHaveAttribute('href', /my-store/);
  await expect(market.getByRole('link',{name:'Mở gian hàng'})).toBeVisible();
  await market.getByRole('button',{name:'Ưu đãi',exact:true}).click();
  await expect(market.getByText('Chưa có món ưu đãi sẵn hàng.')).toBeVisible();
  await expect(market.getByRole('link',{name:'Mở gian hàng'})).toHaveCount(0);
  await board.scrollIntoViewIfNeeded();
  await expect(board.getByRole('heading',{name:'Bàn bên đang rao gì?'})).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(board.getByRole('link',{name:'Đăng nhập xem tin'})).toHaveAttribute('href', /login/);
  await expect(board.getByRole('link',{name:'Vào rao vặt'})).toHaveAttribute('href', /rao-vat/);
  await expect(board.locator('.community-all')).toHaveCount(0);
  await expect(board.getByRole('link',{name:'Được quan tâm'})).toHaveAttribute('href', /xem=xu-huong/);
  expect(requests.some(path=>path.startsWith('/api/')&&path.includes('classifieds'))).toBe(false);
  expect(await page.locator('.home-community').count()).toBe(2);
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await market.getByRole('button',{name:'Mới nhất'}).click();
  await market.getByRole('link',{name:'Mở gian hàng'}).click();
  await expect(page).toHaveURL(/login/);
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/my-store');
});

test('V1 Connect prioritizes composing only on a confirmed empty latest feed', async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  let failed=false;
  await page.route('**/api/commerce/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds')&&failed) return route.fulfill({status:503,json:{}});
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}
      :path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');
  await board.scrollIntoViewIfNeeded();
  await expect(board.locator('.connect-status')).toHaveAttribute('data-signal','ready');
  await expect(board.getByRole('link',{name:'Đăng bài',exact:true})).toHaveClass(/connect-main/);
  await board.getByRole('button',{name:'Được quan tâm'}).click();
  await expect(board.getByRole('link',{name:'Vào rao vặt'})).toHaveClass(/connect-main/);
  await board.getByRole('button',{name:'Tin mới'}).click();
  await expect(board.getByRole('link',{name:'Đăng bài',exact:true})).toHaveClass(/connect-main/);
  failed=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(board.locator('.connect-status')).toHaveAttribute('data-signal','stale');
  await expect(board.getByRole('link',{name:'Vào rao vặt'})).toHaveClass(/connect-main/);
});

test('V1 market preview filters real exact-unit offers; board preview reads only active authorised entries', async ({page}) => {
  const now=Date.now();
  const boardPost=(id:string,title:string,patch:Record<string,unknown>={})=>({
    id,title,type:'Cần bán',author:'Đồng nghiệp A',created:now-12000,until:now+86400000,
    ended:false,expired:false,likeCount:0,commentCount:0,...patch
  });
  const entries=[boardPost('new','Tin mới nhất',{created:now-2000}),boardPost('hot','Tin được quan tâm',{commentCount:5}),
    boardPost('gift','Tặng đồ thật',{type:'Tặng đồ'}),boardPost('ended','Tin đã kết thúc',{ended:true})];
  const listing=(id:string,extra:Partial<Product>={})=>product(id,id,{
    partnerStoreId:'booth',inventory:{quantity:10,availableQuantity:10},
    units:[{id:id+'-single',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0}],...extra
  });
  const sale=listing('Market ưu đãi');
  sale.units![0]!.oldPrice=12000;
  await page.route('**/api/partner-stores',route=>route.fulfill({json:[{
    id:'booth',name:'Quầy thực',status:'ACTIVE',isOpenNow:true,availability:'open',
    previewProducts:[listing('Market giá thường'),sale],
  }]}));
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  await page.route('**/api/commerce/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({json:path.endsWith('/classifieds')?{entries,mine:[boardPost('private','Tin riêng đã ẩn')],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'Đồng nghiệp QA',email:'qa@example.test'}
      :path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community'), board=page.locator('#home-classifieds-community');
  await market.scrollIntoViewIfNeeded();
  await expect(market.locator('.commerce-product-card')).toHaveCount(2);
  await expect(market.locator('.community-panel--market')).toHaveCount(1);
  await expect(market.locator('.community-stall-intro h3')).toHaveText('Quầy thực');
  await expect(market.locator('.card-preview-only')).toHaveCount(0);
  await market.getByRole('button',{name:'Ưu đãi',exact:true}).click();
  await expect(market.locator('.commerce-product-card')).toHaveCount(1);
  await expect(market.locator('.cart-add-btn')).toBeVisible();
  await expect(market.locator('.product-title')).toContainText('Market ưu đãi');
  await expect(market.locator('.product-title')).toHaveAttribute('href', /homeUnit=Market/);
  await expect(market.locator('.v1-seller-chip')).toHaveCount(0);
  await expect(market.locator('.product-title')).toHaveAttribute('aria-description',/thực/);
  await board.scrollIntoViewIfNeeded();
  await expect(board.getByText('Tin mới nhất',{exact:true})).toBeVisible();
  await expect(board.locator('.connect-status')).toHaveAttribute('data-signal','ready');
  await expect(board.locator('.connect-post').filter({hasText:'Tin mới nhất'})).toHaveAttribute('data-fresh','true');
  await expect(board.locator('.connect-post').filter({hasText:'Tin mới nhất'})).toContainText('Vừa đăng');
  await expect(board.locator('.connect-post').filter({hasText:'Tin mới nhất'})).not.toContainText('Vừa xong');
  await expect(board.getByRole('link',{name:'Vào rao vặt'})).toHaveClass(/connect-main/);
  await expect(board.getByText('Tin riêng đã ẩn',{exact:true})).toHaveCount(0);
  await expect(board.getByText('Tin đã kết thúc',{exact:true})).toHaveCount(0);
  await board.getByRole('button',{name:'Được quan tâm'}).click();
  await expect(board.getByRole('button',{name:'Được quan tâm'})).toHaveAttribute('aria-pressed','true');
  await expect(board.locator('.community-post')).toHaveCount(1);
  await expect(board.locator('.community-post')).toHaveAttribute('href', /post=hot/);
  await expect(board.getByRole('link',{name:'Xem thêm'})).toHaveAttribute('href', /xem=xu-huong/);
  await board.getByRole('button',{name:'Tặng đồ'}).click();
  await expect(board.getByText('Tặng đồ thật',{exact:true})).toBeVisible();
});

test('V1 mirrored linked stalls use the common live exact-unit cart and reject a fresh price change',async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const regular=(id:string,storeId:string)=>product(id,'Món '+id,{
    partnerStoreId:storeId,inventory:{quantity:10,availableQuantity:10},
    units:[
      {id:id+'-pack',productId:id,name:'Lốc 3',multiplier:3,price:24000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:1},
      {id:id+'-single',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:false,sortOrder:0},
    ],
    createdAt:'2026-12-24T00:00:00Z',
  });
  const a=regular('market-one','booth-one'), b=regular('market-two','booth-two');
  const store=(id:string,p:Product)=>({id,name:'Gian hàng '+id,status:'ACTIVE',themeTone:id==='booth-one'?'navy':'green',isOpenNow:true,availability:'open',previewProducts:[p]});
  let changed=false;
  await page.route('**/api/products',route=>route.fulfill({json:[...products,a,b]}));
  await page.route('**/api/partner-stores',route=>route.fulfill({json:[store('booth-one',a),
    store('booth-two',changed?{...b,units:b.units!.map(u=>u.multiplier===1?{...u,price:9500}:u)}:b)]}));
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community');
  await market.scrollIntoViewIfNeeded();
  const rows=market.locator('.community-panel--market');
  await expect(rows).toHaveCount(2);
  const geometry=await rows.evaluateAll(els=>els.map(el=>{
    const intro=el.querySelector('.community-stall-intro')!.getBoundingClientRect();
    const cards=el.querySelector('.community-stall-content')!.getBoundingClientRect();
    return intro.x<cards.x;
  }));
  expect(geometry).toEqual([true,false]);
  await expect(rows.nth(0)).toHaveAttribute('data-store-tone','navy');
  await expect(rows.nth(1)).toHaveAttribute('data-store-tone','green');
  const tones = await rows.evaluateAll(els=>els.map(el=>getComputedStyle(el.querySelector('.community-stall-intro')!).backgroundColor));
  expect(new Set(tones).size).toBe(2);
  await expect(rows.nth(0).locator('.community-stall-intro h3')).toHaveCSS('color','rgb(255, 255, 255)');
  const board=page.locator('#home-classifieds-community');
  const boardColors=await board.evaluate(el=>({
    width:el.getBoundingClientRect().width,root:el.parentElement!.getBoundingClientRect().width,
    bg:getComputedStyle(el).backgroundColor, inner:getComputedStyle(el.querySelector('.connect-board')!).backgroundColor,
    title:getComputedStyle(el.querySelector('.connect-intro h2')!).color
  }));
  expect(boardColors.width).toBeCloseTo(boardColors.root,0);
  expect(boardColors.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(boardColors.inner).not.toBe('rgba(0, 0, 0, 0)');
  expect(boardColors.title).toBe('rgb(255, 255, 255)');

  await expect(market.locator('.community-stall-awning span')).toHaveCount(22);
  const first=rows.nth(0).locator('.commerce-product-card');
  const second=rows.nth(1).locator('.commerce-product-card');
  await expect(first.locator('.product-title')).toHaveAttribute('href',/homeUnit=market-one-single/);
  await expect(first.locator('.cart-add-btn')).toBeEnabled();
  await expect(first.locator('.cart-add-btn')).toHaveCSS('color','rgb(255, 255, 255)');
  await first.locator('.cart-add-btn').click();
  await expect(first.locator('.card-qty-value')).toHaveText('1');
  await first.getByRole('button',{name:/Tăng số lượng/}).click();
  await expect(first.locator('.card-qty-value')).toHaveText('2');
  const qty=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')
    .filter((x:{productId:string})=>x.productId==='market-one')
    .map((x:{unitId:string;qty:number})=>[x.unitId,x.qty]));
  await expect.poll(qty).toEqual([['market-one-single',2]]);
  await first.getByRole('button',{name:/Giảm số lượng/}).click();
  await expect(first.locator('.card-qty-value')).toHaveText('1');
  await expect.poll(qty).toEqual([['market-one-single',1]]);
  changed=true;
  await second.locator('.cart-add-btn').click();
  await expect(market.getByText(/Quầy, món, giá hoặc quy cách vừa thay đổi/)).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')
    .some((x:{productId:string})=>x.productId==='market-two'))).toBe(false);
  for (const width of [390,320]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const stacked=await rows.evaluateAll(els=>els.every(el=>el.querySelector('.community-stall-intro')!.getBoundingClientRect().y <
      el.querySelector('.community-stall-content')!.getBoundingClientRect().y));
    expect(stacked).toBe(true);
  }
});

test('V1 linked stall rails match desktop catalogue cards and a compact, reachable mobile swipe control', async ({page})=>{
  const listings=(shop:string)=>Array.from({length:3},(_,index)=>{
    const id=shop+'-item-'+index;
    return product(id,'Món '+index+' · '+shop,{
      partnerStoreId:shop,inventory:{quantity:10,availableQuantity:10},
      units:[{id:id+'-single',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0}],
      createdAt:'2026-12-24T00:00:00Z',
    });
  });
  const a=listings('shop-a'),b=listings('shop-b');
  const stall=(id:string,items:Product[])=>({
    id,name:id==='shop-a'?'Trạm Sữa & Tráng Miệng':'Bếp Nhà Mây',tagline:'Một vài món ngon từ quầy đồng nghiệp',
    status:'ACTIVE',themeTone:id==='shop-a'?'navy':'orange',isOpenNow:true,availability:'open',previewProducts:items,
  });
  await page.route('**/api/products',route=>route.fulfill({json:[...products,...a,...b]}));
  await page.route('**/api/partner-stores',route=>route.fulfill({json:[stall('shop-a',a),stall('shop-b',b)]}));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community');
  await market.scrollIntoViewIfNeeded();
  const cards=market.locator('.community-offers > .product-card');
  await expect(cards).toHaveCount(6);
  for(const width of [1440,1280]){
    await page.setViewportSize({width,height:900});
    const standard=await page.locator('#new-shelf .product-card').first().evaluate(el=>el.getBoundingClientRect().width);
    for(const actual of await cards.evaluateAll(elements=>elements.map(el=>el.getBoundingClientRect().width))){
      expect(actual, 'market card at '+width+'px').toBeCloseTo(standard,0);
    }
    await expect(market.locator('.community-swipe-cue:visible')).toHaveCount(0);
  }
  await page.setViewportSize({width:390,height:844});
  const first=market.locator('.community-panel--market').first();
  const cue=first.locator('.community-swipe-cue');
  await expect(cue).toBeVisible();
  await expect(first.locator('.community-stall-awning span').first()).toHaveCSS('height','25px');
  const intro=await first.locator('.community-stall-intro').evaluate(el=>{
    const title=el.querySelector('h3')!.getBoundingClientRect(),cta=el.querySelector('.community-stall-cta')!.getBoundingClientRect();
    return {titleRight:title.right,ctaLeft:cta.left,ctaHeight:cta.height,
      roof:el.querySelector('.community-stall-awning span')!.getBoundingClientRect().height};
  });
  expect(intro.ctaLeft).toBeGreaterThanOrEqual(intro.titleRight);
  expect(intro.ctaHeight).toBeGreaterThanOrEqual(44);
  expect(intro.roof).toBeCloseTo(25,0);
  const rail=first.locator('.community-offers');
  const bounds=()=>rail.evaluate(el=>({x:el.scrollLeft,limit:el.scrollWidth-el.clientWidth}));
  const visibleCards=()=>rail.evaluate(el=>{
    const track=el.getBoundingClientRect();
    const cards=[...el.querySelectorAll(':scope > .product-card')].map(card=>card.getBoundingClientRect());
    const shown=cards.filter(r=>r.left>=track.left-2 && r.right<=track.right+2);
    return {count:shown.length,unclipped:shown.every(r=>r.top>=track.top-2&&r.bottom<=track.bottom+2)};
  });
  expect((await bounds()).limit).toBeGreaterThan(0);
  await expect.poll(visibleCards).toEqual({count:2,unclipped:true});
  await cue.click();
  await expect(cue).toHaveText('Về đầu');
  await expect.poll(async()=>{const x=await bounds();return Math.abs(x.limit-x.x)}).toBeLessThanOrEqual(2);
  await expect.poll(visibleCards).toEqual({count:2,unclipped:true});
  await cue.click();
  await expect(cue).toHaveText('Vuốt xem thêm');
  await expect.poll(async()=>(await bounds()).x).toBeLessThanOrEqual(2);
  await page.setViewportSize({width:320,height:700});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const within=await first.locator('.community-stall-intro').evaluate(el=>{
    const r=el.getBoundingClientRect(), cta=el.querySelector('.community-stall-cta')!.getBoundingClientRect();
    return cta.left>=r.left && cta.right<=r.right && cta.bottom<=r.bottom;
  });
  expect(within).toBe(true);
});

test('V1 DOP Connect follows the reference and uses real routes, fresh signals and responsive touch targets', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');
  await board.scrollIntoViewIfNeeded();
  await expect(board.getByRole('heading',{name:'Bàn bên đang rao gì?'})).toBeVisible();
  await expect(board.getByRole('link',{name:'Ăn uống',exact:true})).toHaveAttribute('href',/muc=an-uong/);
  await expect(board.getByRole('link',{name:'Tìm đồ thất lạc',exact:true})).toHaveAttribute('href',/muc=tim-do-that-lac/);
  await expect(board.locator('.connect-post')).toHaveCount(0);
  await expect(board.locator('.connect-status')).toHaveAttribute('data-signal','private');
  await expect(board.getByRole('link',{name:'Đăng bài',exact:true})).toHaveAttribute('href',/redirect=.*rao-vat.*dang-bai/);
  await expect(board.getByRole('link',{name:/Đường truyền này chờ bạn/})).toHaveAttribute('href',/redirect=.*rao-vat.*dang-bai/);
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const geometry=await board.locator('.connect-board').evaluate(root=>{
      const r=root.getBoundingClientRect();
      const controls=[...root.querySelectorAll('a,button')].map(el=>el.getBoundingClientRect());
      const nodes=[...root.querySelectorAll('.connect-node,.connect-hub a')].map(el=>el.getBoundingClientRect());
      return {fits:controls.every(x=>x.left>=r.left-1&&x.right<=r.right+1&&x.height>=44),
        overlapped:nodes.some((a,i)=>nodes.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)),nodes:nodes.map(n=>({x:n.x,y:n.y,w:n.width,h:n.height}))};
    });
    expect(geometry.fits,'controls at '+width).toBe(true);
    expect(geometry.overlapped,'network nodes at '+width+' '+JSON.stringify(geometry.nodes)).toBe(false);
  }
  await board.getByRole('link',{name:'Đăng bài',exact:true}).click();
  await expect(page).toHaveURL(/login/);
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/rao-vat?dang-bai=1');
  let writes=0;
  await page.route('**/api/customer/login',r=>r.fulfill({json:{token:'fixture-token'}}));
  await page.route('**/api/commerce/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/classifieds')&&r.request().method()==='POST')writes++;
    return r.fulfill({json:path.endsWith('/profile')?{id:'fixture-owner',name:'QA',email:'fixture@example.test'}:path.endsWith('/classifieds')?{entries:[],mine:[],hiddenCount:0}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  const form=page.locator('#login-view .v1-login-card');
  await form.locator('#auth-contact').fill('fixture@example.test');
  await form.locator('#auth-pass').fill('valid-fixture-password');
  await form.getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(/\/rao-vat(?:\?|$)/);
  await expect(page.getByRole('heading',{name:'Đăng bài mới'})).toBeVisible();
  await expect.poll(()=>new URL(page.url()).searchParams.has('dang-bai')).toBe(false);
  expect(writes).toBe(0);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Đăng bài mới'})).toHaveCount(0);
});

for (const width of [390,1440]) test('V1 DOP Connect staggered inward network and design hierarchy '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community .connect-board');
  const network=board.locator('.connect-network');
  await network.scrollIntoViewIfNeeded();
  await expect(network.locator('.connect-pulse').first()).toBeAttached();
  const mobile=width<650;
  if(mobile) {
    await expect(board.locator('.connect-description')).toBeHidden();
    await expect(board.locator('.connect-brand')).toBeHidden();
    expect((await board.locator('h2').boundingBox())!.height).toBeLessThanOrEqual(1);
  } else {
    await expect(board.locator('.connect-description')).toBeVisible();
    await expect(board.locator('h2')).toHaveCSS('font-weight','700');
  }
  const contrast=await board.evaluate(root=>{
    const ctxt=document.createElement('canvas').getContext('2d')!;
    const rgb=(color:string)=>{ctxt.clearRect(0,0,1,1);ctxt.fillStyle=color;ctxt.fillRect(0,0,1,1);return Array.from(ctxt.getImageData(0,0,1,1).data);};
    const relative=(c:number[])=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    return [...root.querySelectorAll('.connect-actions a,.connect-hub a,.connect-node,.connect-status,.connect-filters a,.connect-invite,.connect-invite strong,.connect-login')].map(el=>{
      const fg=getComputedStyle(el).color;
      let bg='';let parent:Element|null=el;
      while(parent){const candidate=getComputedStyle(parent).backgroundColor;if(rgb(candidate)[3]===255){bg=candidate;break;}parent=parent.parentElement;}
      const a=relative(rgb(fg)),b=relative(rgb(bg));return {name:el.textContent?.trim(),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });
  });
  for(const item of contrast)expect(item.ratio,item.name).toBeGreaterThanOrEqual(4.5);
  const flow=await network.evaluate(async root=>{
    const start=performance.now();let max=0,min=3;const ids=new Set<string>();let maxNew=0,previous=new Set<Element>(),sampled=false;
    let inward=true,progressed=false;let last=new Map<Element,number>();
    while(performance.now()-start<4200){
      await new Promise<void>(res=>requestAnimationFrame(()=>res()));
      const elements=[...root.querySelectorAll('.connect-pulse')];
      const current=new Set(elements);max=Math.max(max,elements.length);
      if(performance.now()-start>2000)min=Math.min(min,elements.length);
      if(sampled)maxNew=Math.max(maxNew,elements.filter(el=>!previous.has(el)).length);
      sampled=true;
      for(const el of elements){const id=el.getAttribute('data-flow-id')!;ids.add(id);
        inward=inward&&/200 200$/.test(el.getAttribute('d')||'');
        const value=parseFloat(getComputedStyle(el).strokeDashoffset);
        if(last.has(el)&&last.get(el)!>value)progressed=true;
        last.set(el,value);
      }
      previous=current;
      last=new Map([...last].filter(([el])=>current.has(el)));
    }
    return {max,min,distinct:ids.size,maxNew,inward,progressed};
  });
  expect(flow.max).toBeLessThanOrEqual(3);
  expect(flow.max).toBeGreaterThanOrEqual(2);
  expect(flow.min).toBeGreaterThanOrEqual(1);
  expect(flow.distinct).toBeGreaterThanOrEqual(3);
  expect(flow.maxNew).toBeLessThanOrEqual(1); // staggered starts, never synchronized
  expect(flow.inward&&flow.progressed).toBe(true);
  console.log("DOP Connect flow",width,JSON.stringify(flow),"min text contrast",Math.min(...contrast.map(x=>x.ratio)).toFixed(2));
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(network.locator('.connect-pulse')).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(network.locator('.connect-pulse').first()).toBeAttached();
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(network.locator('.connect-pulse')).toHaveCount(0);
});

test('V1 stall information width stays independent of 1, 2 or 3 products',async({page})=>{
  const listings=(shop:string)=>Array.from({length:3},(_,index)=>{
    const id=shop+'-fixed-'+index;
    return product(id,'Món '+index,{partnerStoreId:shop,inventory:{quantity:10,availableQuantity:10},
      units:[{id:id+'-single',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0}],createdAt:'2026-12-24T00:00:00Z'});
  });
  const a=listings('fixed-a'),b=listings('fixed-b');
  let count=1;
  await page.route('**/api/products',route=>route.fulfill({json:[...products,...a,...b]}));
  await page.route('**/api/partner-stores',route=>route.fulfill({json:[a,b].map((items,i)=>({
    id:i?'fixed-b':'fixed-a',name:'Gian hàng '+i,status:'ACTIVE',isOpenNow:true,availability:'open',previewProducts:items.slice(0,count)
  }))}));
  const widths=new Map<number,number>();
  for(count=1;count<=3;count++){
    await page.goto('/?ui=v1');
    await page.locator('#home-market-community').scrollIntoViewIfNeeded();
    const rows=page.locator('#home-market-community .community-panel--market');
    await expect(rows).toHaveCount(2);
    await expect(rows.locator('.product-card')).toHaveCount(count*2);
    for(const width of [390,768,1024,1280,1440,1920]){
      await page.setViewportSize({width,height:900});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
      if(width<768){
        // The stacked awning must fill the row after its responsive layout
        // settles; don't use a transitional desktop bounding box as baseline.
        await expect.poll(()=>rows.evaluateAll(els=>els.map(el=>{
          const intro=el.querySelector('.community-stall-intro')!;
          return Math.abs(intro.getBoundingClientRect().width-el.clientWidth)<2;
        }))).toEqual([true,true]);
      }
      if(width>=1024){
        // A viewport resize can be reported before the container's second
        // style pass. Wait for the measured rail and its density to agree.
        await expect.poll(()=>rows.evaluateAll(els=>els.map(el=>{
          const rail=el.parentElement!.clientWidth;
          const expected=innerWidth>=1440&&rail>=1280?6:innerWidth>=1280&&rail>=1000?5:innerWidth>=960&&rail>=810?4:innerWidth>=768&&rail>=520?3:2;
          return Number.parseInt(getComputedStyle(el).getPropertyValue('--commerce-product-columns'))===expected;
        }))).toEqual([true,true]);
      }
      const geometry=await rows.evaluateAll(els=>els.map(el=>{
        const w=el.querySelector('.community-stall-intro')!.getBoundingClientRect().width;
        const rail=el.querySelector('.community-offers')!.getBoundingClientRect();
        const cards=[...el.querySelectorAll('.community-offers > .product-card')].map(card=>card.getBoundingClientRect());
        return {w,centered:cards.length>0&&Math.abs((cards[0]!.left+cards.at(-1)!.right)/2-(rail.left+rail.right)/2)<3};
      }));
      expect(geometry[0]!.w).toBeCloseTo(geometry[1]!.w,0);
      if(count===1)widths.set(width,geometry[0]!.w);
      else await expect.poll(()=>rows.first().locator('.community-stall-intro').evaluate(el=>el.getBoundingClientRect().width),{message:'fixed width at '+width+' / '+count}).toBeCloseTo(widths.get(width)!,0);
      if(width>=1024||count<=2)expect(geometry.every(x=>x.centered),'centered '+width+'/'+count).toBeTruthy();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    }
  }
});

function projectorPost(id:string,title:string,now=Date.now()){
  return {id,title,type:'Cần bán',author:'Nguyễn QA',created:now-60000,until:now+86400000,ended:false,expired:false,
    likeCount:3,commentCount:2,body:'Nội dung thật đã xác minh từ API.\nHẹn nhận tại pantry.',contact:'Pantry tầng 3',detail:'150.000đ',
    own:false,version:1,liked:false,reaction:null,reactions:{heart:3,haha:0,wow:0,sad:0},
    images:[{id:'one',url:'/uploads/classifieds/qa-photo-one.webp'},{id:'two',url:'/uploads/classifieds/qa-photo-two.webp'}]};
}

test('Connect desktop projector opens only on demand, verifies detail, restores focus and retains full post route',async({page})=>{
  let detailReads=0,writes=0;
  const entry=projectorPost('qa-projector','Bàn phím cơ còn tốt');
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()!=='GET')writes++;
    if(path.endsWith('/classifieds/'+entry.id)){detailReads++;return route.fulfill({json:entry});}
    if(path.endsWith('/classifieds/'+entry.id+'/comments'))return route.fulfill({json:{comments:[],commentCount:0}});
    if(path.includes('/uploads/classifieds/'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#888"/></svg>'});
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[entry],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post');await expect(card).toBeVisible();
  expect(detailReads).toBe(0);
  await expect(board).not.toContainText(entry.body);
  await expect(card).toHaveAttribute('href',/post=qa-projector/);
  await card.focus();await card.press('Enter');
  const dialog=page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading',{name:entry.title})).toBeVisible();
  expect(detailReads).toBe(1);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(dialog).toContainText(entry.body.split('\n')[0]!);
  await expect(dialog).toContainText('150.000đ');
  await expect(dialog).toContainText('Pantry tầng 3');
  await expect(dialog.getByRole('img')).toHaveAttribute('alt','Ảnh 1 của '+entry.title);
  await dialog.getByRole('button',{name:'Ảnh sau'}).click();
  await expect(dialog.getByRole('img')).toHaveAttribute('alt','Ảnh 2 của '+entry.title);
  await expect(dialog.getByRole('button',{name:'Ảnh sau'})).toBeDisabled();
  await dialog.getByRole('button',{name:'Ảnh trước'}).click();
  await expect(dialog.getByRole('img')).toHaveAttribute('alt','Ảnh 1 của '+entry.title);
  for(const size of [{width:1920,height:1080},{width:1366,height:768},{width:1024,height:650}]){
    await page.setViewportSize(size);
    await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const r=await dialog.boundingBox();expect(r).not.toBeNull();
    expect(r!.x).toBeGreaterThanOrEqual(0);expect(r!.x+r!.width).toBeLessThanOrEqual(size.width+1);
    expect(r!.y).toBeGreaterThanOrEqual(0);expect(r!.y+r!.height).toBeLessThanOrEqual(size.height+1);
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  }
  await dialog.getByRole('button',{name:'Đóng chi tiết tin'}).focus();
  await page.keyboard.press('Shift+Tab');await expect(dialog.getByRole('combobox',{name:'Viết bình luận'})).toBeFocused();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(card).toBeFocused();
  await card.click();await expect(dialog.getByRole('heading',{name:entry.title})).toBeVisible();
  await dialog.getByRole('link',{name:'Xem toàn bộ bài'}).click();
  await expect(page).toHaveURL(/rao-vat\?post=qa-projector/);
  await expect(dialog).toHaveCount(0);
  expect(writes).toBe(0);
  // On phones the same anchor remains the real full-detail route.
  await page.setViewportSize({width:390,height:844});await page.goto('/?ui=v1');
  await board.scrollIntoViewIfNeeded();await expect(card).toBeVisible();await card.click();
  await expect(page).toHaveURL(/rao-vat\?post=qa-projector/);await expect(dialog).toHaveCount(0);
});

test('Connect projector recovers from network and denied or ended details without retaining unverified content',async({page,context})=>{
  const entry=projectorPost('qa-recovery','Tin kiểm tra');
  let state:'error'|'ready'|'denied'|'ended'|'malformed'='error',reads=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds/'+entry.id)){
      reads++;
      if(state==='error')return route.fulfill({status:503,json:{}});
      if(state==='denied')return route.fulfill({status:404,json:{}});
      return route.fulfill({json:state==='ended'?{...entry,ended:true}:state==='malformed'?{...entry,id:'other'}:{...entry,images:[]}});
    }
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[entry],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1440,height:900});await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post'),dialog=page.getByRole('dialog');
  await card.click();await expect(dialog.getByRole('heading',{name:'Chưa mở được tin'})).toBeVisible();
  await expect(dialog).not.toContainText('Nội dung thật');
  state='ready';await dialog.getByRole('button',{name:'Thử lại'}).click();await expect(dialog.getByRole('heading',{name:entry.title})).toBeVisible();
  expect(reads).toBe(2);
  await context.setOffline(true);await expect(dialog).not.toContainText('Nội dung thật');await expect(dialog.getByRole('heading',{name:'Chưa mở được tin'})).toBeVisible();
  await context.setOffline(false);await expect(dialog.getByRole('heading',{name:entry.title})).toBeVisible();
  await dialog.getByRole('button',{name:'Đóng chi tiết tin'}).click();
  for(const status of ['denied','ended','malformed'] as const){
    state=status;await card.click();
    await expect(dialog.getByRole('heading',{name:status==='malformed'?'Chưa mở được tin':'Tin không còn khả dụng'})).toBeVisible();
    await expect(dialog).not.toContainText('Nội dung thật');
    await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  }
});

test('Connect projector discards a delayed detail after closing or session switch',async({page})=>{
  const first=projectorPost('qa-old','Tin cũ'),second=projectorPost('qa-next','Tin mới');
  let release:(()=>void)|undefined;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds/'+first.id)){await new Promise<void>(resolve=>release=resolve);return route.fulfill({json:first}).catch(()=>{});}
    if(path.endsWith('/classifieds/'+second.id))return route.fulfill({json:{...second,images:[]}});
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[first,second],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1440,height:900});await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const dialog=page.getByRole('dialog');
  await board.locator('.connect-post').filter({hasText:first.title}).click();
  await expect(dialog.getByRole('heading',{name:'Đang mở tin…'})).toBeVisible();
  await expect.poll(()=>typeof release).toBe('function');
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await board.locator('.connect-post').filter({hasText:second.title}).click();
  await expect(dialog.getByRole('heading',{name:second.title})).toBeVisible();
  release!();await expect(dialog).not.toContainText(first.title);
  await page.evaluate(()=>{localStorage.removeItem('dop_customer_access_token');window.dispatchEvent(new StorageEvent('storage',{key:'dop_customer_access_token'}));});
  await expect(dialog).toHaveCount(0);
});

test('Connect hologram restores a stable focus target if its opener expires, and closes at mobile breakpoint',async({page})=>{
  const now=Date.now(),first={...projectorPost('qa-expiry','Tin sắp hết hạn',now),until:now+60000},second=projectorPost('qa-second','Tin còn hạn',now);
  let release:(()=>void)|undefined;
  await page.clock.install({time:new Date(now)});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds/'+first.id)){await new Promise<void>(resolve=>release=resolve);return route.fulfill({json:first}).catch(()=>{});}
    if(path.endsWith('/classifieds/'+second.id))return route.fulfill({json:{...second,images:[]}});
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[first,second],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post').filter({hasText:first.title}),dialog=page.getByRole('dialog');
  await card.focus();await card.press('Enter');
  await expect(dialog.getByRole('button',{name:'Đóng chi tiết tin'})).toBeFocused();
  await expect.poll(()=>typeof release).toBe('function');
  await page.clock.fastForward(61000);
  await expect(card).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(board.getByRole('button',{name:'Tin mới'})).toBeFocused();
  release!();
  await expect(page.getByText(first.body,{exact:true})).toHaveCount(0);
  const next=board.locator('.connect-post').filter({hasText:second.title});
  await next.click();await expect(dialog.getByRole('heading',{name:second.title})).toBeVisible();
  await page.setViewportSize({width:768,height:900});
  await expect(dialog).toHaveCount(0);await expect(next).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.style.overflow)).not.toBe('hidden');
});

test('Connect thread hover projects horizontally, keeps pointer and keyboard context, and reads real replies on demand',async({page})=>{
  const entry=projectorPost('qa-hover','Tin trên thread');
  let detailReads=0,commentReads=0,writes=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()!=='GET')writes++;
    if(path.endsWith('/classifieds/'+entry.id+'/comments')){
      commentReads++;return route.fulfill({json:{commentCount:2,comments:[
        {id:'root',author:'An QA',body:'Mình quan tâm món này',created:Date.now()-60000,parentId:null,likeCount:1,liked:false,own:false},
        {id:'reply',author:'Bình QA',body:'Hẹn pantry nhé',created:Date.now()-30000,parentId:'root',likeCount:0,liked:false,own:false}
      ]}});
    }
    if(path.endsWith('/classifieds/'+entry.id)){detailReads++;return route.fulfill({json:{...entry,images:[]}});}
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[entry],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1440,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post'),dialog=page.getByRole('dialog');
  await expect(card).toBeVisible();expect(detailReads).toBe(0);expect(commentReads).toBe(0);
  const filter=board.getByRole('button',{name:'Tin mới'});await filter.focus();
  // Passing over a post briefly is not consent to load its private thread.
  await card.hover();await page.waitForTimeout(100);await filter.hover();await page.waitForTimeout(390);
  expect(detailReads).toBe(0);expect(commentReads).toBe(0);await expect(dialog).toHaveCount(0);
  await card.hover();await expect(dialog).toBeVisible();await expect(dialog).toHaveAttribute('aria-modal','false');await expect(filter).toBeFocused();
  await expect(dialog.getByText('Mình quan tâm món này')).toBeVisible();
  await expect(dialog.locator('.projector-reply')).toContainText('Hẹn pantry nhé');
  expect(detailReads).toBe(1);expect(commentReads).toBe(1);
  // Sample the actual CSS timeline: extend horizontally while remaining a
  // fine line, then expand upward from its unchanged lower-left origin.
  const stages=await dialog.locator('.projector-glass').evaluate(el=>{
    const node=el as HTMLElement, name=getComputedStyle(node).animationName;
    node.style.animationName='none';void node.offsetHeight;node.style.animationName=name;void node.offsetHeight;
    const animation=node.getAnimations().find(a=>a instanceof CSSAnimation&&a.animationName===name);
    if(!animation)throw new Error('Missing projection animation: '+name+' / '+node.getAnimations().length);
    animation.pause();animation.currentTime=180;const line=el.getBoundingClientRect().toJSON();
    animation.currentTime=500;const sheet=el.getBoundingClientRect().toJSON();
    animation.finish();const final=el.getBoundingClientRect().toJSON();
    return {line,sheet,final};
  });
  expect(stages.line.width).toBeGreaterThan(stages.final.width*.55);
  expect(stages.line.height).toBeLessThan(stages.final.height*.03);
  expect(stages.sheet.height).toBeGreaterThan(stages.final.height*.65);
  expect(stages.sheet.left).toBeCloseTo(stages.line.left,0);
  expect(stages.sheet.bottom).toBeCloseTo(stages.line.bottom,0);
  const rail=await dialog.locator('.projector-rail').evaluate(el=>{
    const node=el as HTMLElement,name=getComputedStyle(node).animationName;
    node.style.animationName='none';void node.offsetHeight;node.style.animationName=name;void node.offsetHeight;
    const a=node.getAnimations().find(a=>a instanceof CSSAnimation&&a.animationName===name);
    if(!a)throw new Error('Missing horizontal rail animation');
    a.pause();a.currentTime=180;const during=Number(getComputedStyle(node).opacity);
    a.finish();const final=Number(getComputedStyle(node).opacity);
    return {during,final};
  });
  expect(rail.during).toBeGreaterThan(.9);expect(rail.final).toBe(0);
  const geometry=await dialog.evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,overflow:el.scrollWidth-el.clientWidth}));
  const trigger=await card.boundingBox();expect(geometry.right).toBeLessThan(trigger!.x);expect(geometry.left).toBeGreaterThanOrEqual(0);expect(geometry.overflow).toBeLessThanOrEqual(1);
  // Mouse can cross the gap to the preview and it remains available.
  await dialog.hover();await page.waitForTimeout(650);await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Ghim cửa sổ chi tiết'}).click();await expect(dialog).toHaveAttribute('aria-modal','true');
  await expect(dialog.getByRole('button',{name:'Đóng chi tiết tin'})).toBeFocused();expect(detailReads).toBe(1);expect(commentReads).toBe(1);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(card).toBeFocused();
  await page.mouse.move(20,100);await card.hover();
  await expect(dialog.getByRole('button',{name:'Viết bình luận'})).toBeVisible();
  await dialog.getByRole('button',{name:'Viết bình luận'}).click();
  await expect(dialog.getByRole('combobox',{name:'Viết bình luận'})).toBeFocused();
  await dialog.getByRole('link',{name:'Xem toàn bộ bài'}).click();await expect(page).toHaveURL(/rao-vat\?post=qa-hover/);
  expect(writes).toBe(0);
  await page.setViewportSize({width:390,height:844});await page.goto('/?ui=v1');await board.scrollIntoViewIfNeeded();await card.hover();await page.waitForTimeout(500);await expect(dialog).toHaveCount(0);
});

test('Connect compact pinned thread keeps one scroller and real idempotent writes in the existing API',async({page})=>{
  const entry={...projectorPost('qa-thread-write','Tin có nội dung dài cần xem thêm'),body:'Nội dung giữ nguyên. '.repeat(70),images:[],likeCount:0,commentCount:1,reactions:{heart:0,haha:0,wow:0,sad:0}};
  type CommentFixture={id:string;author:string;body:string;created:number;parentId:string|null;likeCount:number;liked:boolean;own:boolean};
  const list:CommentFixture[]=[{id:'parent',author:'An QA',body:'Mình quan tâm',created:Date.now()-10000,parentId:null,likeCount:0,liked:false,own:false}];
  const keys:string[]=[],reactionWrites:unknown[]=[],likeWrites:unknown[]=[];
  let reaction:'heart'|null=null,loseReaction=true,loseComment=true,detailReads=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-projector'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname,method=route.request().method();
    const current=()=>({...entry,liked:!!reaction,reaction,likeCount:reaction?1:0,reactions:{heart:reaction?1:0,haha:0,wow:0,sad:0},commentCount:list.length});
    if(path.endsWith('/classifieds/'+entry.id+'/like')&&method==='POST'){
      const data=route.request().postDataJSON();reactionWrites.push(data);reaction=data.desiredReaction;
      if(loseReaction){loseReaction=false;return route.abort('failed');}
      return route.fulfill({json:current()});
    }
    if(path.endsWith('/comments/parent/like')&&method==='POST'){
      const data=route.request().postDataJSON();likeWrites.push(data);list[0]!.liked=data.desiredLiked;list[0]!.likeCount=data.desiredLiked?1:0;
      return route.fulfill({json:{liked:list[0]!.liked,likeCount:list[0]!.likeCount}});
    }
    if(path.endsWith('/classifieds/'+entry.id+'/comments')){
      if(method==='GET')return route.fulfill({json:{comments:list,commentCount:list.length}});
      const data=route.request().postDataJSON();keys.push(data.requestId);
      const row={id:'created-'+data.requestId,author:'QA',body:data.body,created:Date.now(),parentId:data.parentId??null,likeCount:0,liked:false,own:true};
      if(!list.some(c=>c.id===row.id))list.push(row);
      if(loseComment){loseComment=false;return route.abort('failed');}
      return route.fulfill({json:{...list.find(c=>c.id===row.id),commentCount:list.length}});
    }
    if(path.endsWith('/classifieds/'+entry.id)){detailReads++;return route.fulfill({json:current()});}
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[current()],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.setViewportSize({width:1024,height:768});await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post'),dialog=page.getByRole('dialog');
  await card.hover();await expect(dialog.getByRole('button',{name:'Viết bình luận'})).toBeVisible();
  for(const width of [1024,1366]){
    await page.setViewportSize({width,height:768});
    const r=await dialog.boundingBox(),header=await page.locator('.site-header').boundingBox();
    expect(r!.y).toBeGreaterThanOrEqual(header!.y+header!.height+15);
    expect(r!.width).toBeLessThanOrEqual(width===1024?480:540);
    const footer=await dialog.locator('.projector-footer').boundingBox();
    expect(footer!.y+footer!.height).toBeLessThanOrEqual(r!.y+r!.height+1);
  }
  expect(reactionWrites).toHaveLength(0);expect(keys).toHaveLength(0);
  await dialog.getByRole('button',{name:'Viết bình luận'}).click();
  const input=dialog.getByRole('combobox',{name:'Viết bình luận'});
  await expect(input).toBeFocused();
  const scroll=dialog.getByRole('region',{name:'Nội dung và bình luận'});
  await expect(scroll).toBeVisible();await expect(dialog.getByRole('button',{name:'Xem thêm'})).toBeVisible();
  await dialog.getByRole('button',{name:'Xem thêm'}).click();
  const before=await dialog.locator('.projector-header').boundingBox();
  await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
  expect(await dialog.locator('.projector-header').boundingBox()).toEqual(before);
  await expect(input).toBeInViewport();await expect(dialog.getByRole('button',{name:'Đóng chi tiết tin'})).toBeInViewport();
  expect(await dialog.locator('.projector-thread-list').evaluate(el=>getComputedStyle(el).overflowY)).toBe('visible');
  await dialog.getByRole('button',{name:'Trả lời'}).first().click();await expect(dialog.getByText('Trả lời An QA')).toBeVisible();
  await input.fill('Mình sẽ liên hệ.');
  await dialog.getByRole('button',{name:'Gửi bình luận'}).click();
  await expect(dialog.getByRole('status').filter({hasText:'Chưa xác nhận được lần gửi'})).toBeVisible();
  expect(keys).toHaveLength(1);expect(list).toHaveLength(2);
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  // Refreshing and reopening recovers the same pending draft and key.
  await page.reload();await board.scrollIntoViewIfNeeded();await card.click();await expect(input).toHaveValue('Mình sẽ liên hệ.');
  await dialog.getByRole('button',{name:'Gửi lại'}).click();
  await expect(dialog.getByRole('status').filter({hasText:'Đã gửi bình luận'})).toBeVisible();
  expect(keys).toEqual([keys[0],keys[0]]);expect(list).toHaveLength(2);
  await expect(dialog.getByText('Mình sẽ liên hệ.',{exact:true})).toHaveCount(1);
  await dialog.getByRole('button',{name:'Thả tim'}).click();
  await expect(dialog.getByRole('button',{name:'1 cảm xúc'})).toHaveAttribute('aria-pressed','true');
  expect(reactionWrites).toEqual([{reaction:'heart',desiredReaction:'heart'}]);expect(detailReads).toBeGreaterThan(1);
  await dialog.getByRole('button',{name:'Thích bình luận'}).first().click();
  await expect(dialog.getByRole('button',{name:'Bỏ thích bình luận'})).toHaveAttribute('aria-pressed','true');
  expect(likeWrites).toEqual([{desiredLiked:true}]);
  await dialog.getByRole('button',{name:'Đóng chi tiết tin'}).focus();
  await page.keyboard.press('Shift+Tab');await expect(input).toBeFocused();
  await page.keyboard.press('Escape');await expect(card).toBeFocused();
});

test('V1 Home a single seller retains one real stall and editorial shelves exclude displayed linked SKUs',async({page})=>{
  const shop='single-store';
  const listings=Array.from({length:5},(_,index)=>{
    const id='single-'+index;
    return product(id,'Món đối tác '+index,{partnerStoreId:shop,homeShelf:'new',inventory:{quantity:10,availableQuantity:10},
      units:[{id:id+'-unit',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0}]});
  });
  await page.route('**/api/products',r=>r.fulfill({json:[...products,...listings]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{id:shop,name:'Quầy QA',status:'ACTIVE',isOpenNow:true,availability:'open',previewProducts:listings}]}));
  for(const width of [320,390,768,1366,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/?ui=v1');
    const market=page.locator('#home-market-community');
    await market.scrollIntoViewIfNeeded();
    await expect(market.locator('.community-panel--market')).toHaveCount(1);
    await expect(market.locator('.community-stall-intro h3')).toHaveText('Quầy QA');
    await expect(market.locator('.community-offers > .product-card')).toHaveCount(5);
    await expect(page.locator('#new-shelf [data-partner-card=true],#sale-shelf [data-partner-card=true],#best-shelf [data-partner-card=true]')).toHaveCount(0);
    const rail=market.locator('.community-offers');
    const cue=market.getByRole('button',{name:/Xem thêm sản phẩm/});
    const row=market.locator('.community-panel--market');
    const railWidth=await row.evaluate(el=>el.parentElement!.clientWidth);
    const slots=width>=1440&&railWidth>=1280?5:width>=1280&&railWidth>=1000?4:width>=1024?3:2;
    const shown=await rail.evaluate(el=>{ const box=el.getBoundingClientRect(); return [...el.children].filter(card=>{const r=card.getBoundingClientRect();return r.left>=box.left-2&&r.right<=box.right+2;}).length; });
    expect(shown).toBe(slots);
    if(slots<5){
      await expect.poll(()=>rail.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
      await cue.click();
      await expect.poll(()=>rail.evaluate(el=>Math.abs(el.scrollWidth-el.clientWidth-el.scrollLeft)<=2)).toBe(true);
    }else{
      await expect(cue).toBeHidden();
      expect(await rail.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('V1 Home deduplicates exact displayed market IDs, not seller ownership or product names',async({page})=>{
  const storeId='dedup-shop', sameName='Snack giống tên';
  const own=product('own-same-name',sameName,{homeShelf:'new',isNew:true,createdAt:'2026-12-30T12:00:00Z'});
  const listings=Array.from({length:7},(_,i)=>{
    const id='dedup-'+i, discounted=i===0;
    return product(id,i===0?sameName:'Món quầy '+i,{
      partnerStoreId:storeId,homeShelf:discounted?'sale':'new',isNew:!discounted,
      createdAt:'2026-12-'+(20-i)+'T12:00:00Z',
      price:9000,oldPrice:discounted?12000:null,inventory:{quantity:10,availableQuantity:10},
      units:[{id:id+'-unit',productId:id,name:'Gói',multiplier:1,price:9000,oldPrice:discounted?12000:null,imagePath:null,isDefault:true,sortOrder:0}],
    });
  });
  await page.route('**/api/products',r=>r.fulfill({json:[own,...listings]}));
  let release!:()=>void;const delayed=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/partner-stores',async r=>{
    await delayed;
    return r.fulfill({json:[{id:storeId,name:'Quầy QA',status:'ACTIVE',isOpenNow:true,availability:'open',previewProducts:listings}]});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?ui=v1');
  await expect(page.locator('#new-shelf a.product-title[href*="own-same-name"]')).toHaveCount(1);
  await expect(page.locator('#sale-shelf a.product-title[href*="dedup-0"]')).toHaveCount(1);
  const market=page.locator('#home-market-community');
  await market.scrollIntoViewIfNeeded();
  release();
  await expect(market.locator('.community-offers > .product-card')).toHaveCount(6);
  const read=()=>page.evaluate(()=>{
    const ids=(selector:string)=>[...document.querySelectorAll<HTMLAnchorElement>(selector+' a.product-title')].map(a=>new URL(a.href).searchParams.get('id'));
    return {market:ids('#home-market-community'),editorial:['#new-shelf','#sale-shelf','#best-shelf'].flatMap(ids)};
  });
  await expect.poll(async()=>{const x=await read();return x.editorial.filter(id=>x.market.includes(id));}).toEqual([]);
  expect((await read()).editorial).toContain('own-same-name');
  expect((await read()).editorial).toContain('dedup-6');
  await market.getByRole('button',{name:'Ưu đãi',exact:true}).click();
  await expect(market.locator('.community-offers > .product-card')).toHaveCount(1);
  await expect.poll(async()=>{const x=await read();return x.editorial.filter(id=>x.market.includes(id));}).toEqual([]);
  expect((await read()).editorial).toContain('dedup-1');
  expect((await read()).editorial).toContain('own-same-name');
  await page.setViewportSize({width:768,height:1024});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await market.getByRole('button',{name:'Mới nhất',exact:true}).click();
  await expect(market.locator('.community-offers > .product-card')).toHaveCount(6);
  await expect.poll(async()=>{const x=await read();return x.editorial.filter(id=>x.market.includes(id));}).toEqual([]);
});
