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
  // A combo makes the combo shelf the last block, as on the real page.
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
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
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
  expect(catalogTitle[5]).not.toBe(newTitle[5]);
  await expect(category.locator('.cat-card')).toHaveCount(7);
  await page.setViewportSize({width:390,height:844});
  await expect(category.locator('.section-head')).toBeVisible();
  await expect(category.locator('.cat-card')).toHaveCount(7);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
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
      await expect(page.locator('footer')).toBeHidden();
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
    await expect(footer).toBeHidden();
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
  for (const width of [390, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#categories-bar .cat-card')).toHaveCount(7);
    const edge = await page.evaluate(() => {
      const footer = getComputedStyle(document.querySelector('footer#about-dop')!);
      const hero = getComputedStyle(document.querySelector('#categories-bar')!, '::before');
      // "50% 17.28px": a half-width horizontal radius and the dome height.
      const [horizontal, vertical] = footer.borderTopLeftRadius.split(' ');
      return {
        horizontal, vertical: parseFloat(vertical), rightVertical: parseFloat(footer.borderTopRightRadius.split(' ')[1]),
        bottom: footer.borderBottomLeftRadius, heroContent: hero.content, hero: parseFloat(hero.height),
        categoryImage: getComputedStyle(document.querySelector('#categories-bar')!).backgroundImage,
      };
    });
    expect(edge.horizontal).toBe('50%');
    const originalDome = Math.min(22, Math.max(6, width * .012));
    expect(edge.vertical, `footer dome height at ${width}px`).toBeCloseTo(originalDome, 1);
    expect(edge.rightVertical).toBeCloseTo(originalDome, 1);
    expect(edge.heroContent).toBe('none');
    expect(edge.categoryImage).toContain('linear-gradient');
    expect(edge.bottom).toBe('0px');
  }
});

test('V1 optional community block is honest on an empty market; no private board request for guests', async ({ page }) => {
  const requests:string[]=[];
  page.on('request',request=>requests.push(new URL(request.url()).pathname));
  await page.goto('/?ui=v1');
  const community=page.locator('#home-community');
  await community.scrollIntoViewIfNeeded();
  await expect(community.getByRole('heading',{name:'Gần hơn mỗi ngày.'})).toBeVisible();
  await expect(community.getByRole('heading',{name:'Gian hàng liên kết'})).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(community.getByRole('heading',{name:'Rao vặt nội bộ'})).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(community.getByText('Chưa có món sẵn hàng để giới thiệu. Xem các quầy để biết thêm.')).toBeVisible();
  await expect(community.getByRole('link',{name:'Khám phá'})).toHaveAttribute('href', /partner/);
  await expect(community.getByRole('link',{name:'Đăng nhập xem tin'})).toHaveAttribute('href', /login/);
  expect(requests.some(path=>path.startsWith('/api/')&&path.includes('classifieds'))).toBe(false);
  for(const selector of ['#categories-bar','#new-shelf','#sale-shelf','#best-shelf']){
    const block=page.locator(selector);if(await block.count())await expect(block).toHaveCSS('background-image',/linear-gradient/);
  }
  for(const selector of ['.home-mood','#group-order-banner','#home-community']){
    const block=page.locator(selector);if(await block.count())await expect(block).toHaveCSS('background-image','none');
  }
});
