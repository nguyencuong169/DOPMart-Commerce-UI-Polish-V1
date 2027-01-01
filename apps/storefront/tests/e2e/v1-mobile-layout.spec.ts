import { fileURLToPath } from 'node:url';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { mockSnackArtwork, expectCheckoutContentMeasure, expectFullBleedCheckoutRail } from './visualFixture';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'sku-75708', name: 'Xúc xích heo Ponnie', unit: 'Gói 4 cây x 70g',
  category: 'noodles', brand: 'Ponnie', price: 33300, oldPrice: 38300,
  badge: '', isNew: false, isFeatured: true, desc: '', origin: 'Việt Nam',
  shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: 'uploads/products/sku-75708/packshot.webp',
};
const profile = { id: 'qa-mobile', name: 'Nguyễn Minh Anh', email: 'qa@example.test', phone: '0900000000' };
const store = {
  id: 'qa-store', name: 'Gian hàng thử nghiệm', tagline: 'Đồ ăn nhà làm', description: '',
  ownerName: 'Nguyễn Minh Anh', contactInfo: '', themeTone: 'green', status: 'ACTIVE',
  dailyHours: null, sortOrder: 0, availability: 'open', isOpenNow: true,
  activeProductCount: 1, inStockProductCount: 1, availableProductCount: 1, previewProducts: [product],
};
async function fixture(page: Page, signedIn=true) {
  await mockSnackArtwork(page);
  await page.route('**/'+product.imagePath+'*', route => route.fulfill({ path: fileURLToPath(new URL('../../../api/'+product.imagePath, import.meta.url)) }));
  await page.addInitScript(signedIn => { if(signedIn) localStorage.setItem('dop_customer_access_token', 'qa-v1-mobile'); else localStorage.removeItem('dop_customer_access_token'); },signedIn);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/invite/missing')) return route.fulfill({ status: 404, json: { message: 'Not found' } });
    const json = path === '/api/products' ? [product]
      : path === '/api/products/'+product.id ? product
      : path === '/api/categories' ? [{id:'noodles',name:'Mì & xúc xích'}]
      : path === '/api/commerce/profile' ? profile
      : path === '/api/commerce/voucher-catalog' ? {signedIn:true, offers:[]}
      : path === '/api/commerce/cart' ? [{productId:product.id, quantity:1, unitPrice:product.price, unitName:product.unit, availableUnitStock:20, product}]
      : path === '/api/partner-stores' ? [store]
      : path === '/api/seller' ? { store, products:[product], vouchers:[] }
      : path === '/api/commerce/wishlist' ? [{productId:product.id}]
      : path.endsWith('/prepaid/plans') ? [{id:'plan',name:'Thẻ 200.000đ',faceValue:200000,price:190000,active:true}]
      : path === '/api/commerce/prepaid' ? {cards:[],purchases:[],entries:[]} : [];
    await route.fulfill({ json });
  });
  await page.emulateMedia({ reducedMotion:'reduce' });
}
async function inside(page: Page, el: Locator) {
  const box = await el.boundingBox(); expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  return box!;
}
for (const width of [320,390,430]) {
  test('V1 mobile action geometry and navigation '+width, async ({page}) => {
    await page.setViewportSize({width,height:844}); await fixture(page);
    await page.goto('/account?ui=v1');
    const menu = page.getByRole('button',{name:'Menu tài khoản'});
    await expect(menu).toBeVisible();
    await expect(page.locator('footer#about-dop,.breadcrumb-trail')).toHaveCount(2);
    await expect(page.locator('footer#about-dop')).toBeHidden();
    await expect(page.locator('.breadcrumb-trail')).toBeHidden();
    const rect = await inside(page,menu);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.x).toBeGreaterThan(0);
    await expect(page.locator('.account-menu-toggle')).toHaveCount(0);
    expect(await menu.locator('..').evaluate(el=>el.classList.contains('mobile-bnav'))).toBe(true);
    await menu.click();
    await expect(page.getByRole('dialog',{name:'Menu tài khoản'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog',{name:'Menu tài khoản'})).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Đơn hàng',exact:true}).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(menu).toHaveAttribute('aria-expanded','false');
    await inside(page,menu);
    await expect(page.getByLabel('Tìm theo mã đơn hoặc sản phẩm')).toHaveCount(0);
    const layout=page.locator('.customer26-layout');
    const main=await layout.boundingBox();
    const header=await page.locator('.commerce-header').boundingBox();
    const nav=await page.locator('.mobile-bnav').boundingBox();
    expect(main!.y).toBeLessThanOrEqual(header!.y+header!.height+1);
    expect(main!.y+main!.height).toBeGreaterThanOrEqual(nav!.y-9);
    await expect(page.locator('.customer26-orders-filter')).toHaveCSS('box-shadow','none');
    const orderEmpty=page.locator('#orders-view .purchase-empty');
    await expect(orderEmpty).toHaveCSS('border-top-style','dashed');
    const emptyBackground=await orderEmpty.evaluate(el=>getComputedStyle(el).backgroundColor);
    const refresh=page.getByRole('button',{name:'Làm mới trạng thái'});
    await expect(refresh.locator('.dop-action-copy > span')).toBeHidden();
    await expect(refresh.locator('svg')).toBeVisible();
    expect((await inside(page,refresh)).width).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole('button',{name:/^Lọc trạng thái đơn:/})).toHaveCount(0);
    await inside(page,refresh);
    await menu.click();
    await page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Mã ưu đãi',exact:true}).click();
    await expect(page).toHaveURL(/tab=vouchers/);
    const prepaid=page.getByRole('link',{name:'Thẻ trả trước DOP Mart'});
    const empty=page.locator('.customer26-voucher-panel .purchase-empty');
    await expect(empty).toHaveCSS('background-color',emptyBackground);
    await expect(empty).toHaveCSS('border-top-style','dashed');
    await expect(page.locator('.customer26-voucher-panel .customer26-section-heading p')).toBeHidden();
    if(await prepaid.count()){
      const button=await prepaid.boundingBox();
      const state=await empty.boundingBox();
      expect(state!.y-(button!.y+button!.height)).toBeGreaterThanOrEqual(8);
    }
    await page.goto('/partner-stores?ui=v1');
    const filter=page.getByRole('button',{name:/^Lọc trạng thái gian hàng:/});
    await expect(filter).toBeVisible();
    const filterHit=await inside(page,filter);
    expect(filterHit.width).toBeGreaterThanOrEqual(44);
    expect(filterHit.height).toBeGreaterThanOrEqual(44);
    await expect(filter.locator('.v1-mobile-toolbar-symbol')).toBeVisible();
    await filter.click();
    await page.getByRole('option',{name:/Chưa nhận đơn/}).click();
    await expect(filter).toHaveAttribute('aria-label',/Chưa nhận đơn/);
    await expect(page.getByText('Không có gian hàng khớp với tìm kiếm hoặc bộ lọc.')).toBeVisible();
    await filter.click();
    await page.getByRole('option',{name:/Tất cả/}).click();
    await expect(page.getByRole('heading',{name:store.name})).toBeVisible();
    await page.goto('/products?ui=v1');
    const category=page.getByRole('button',{name:/^Danh mục:/});
    await expect(category).toBeVisible();
    expect((await inside(page,category)).width).toBeGreaterThanOrEqual(44);
    expect((await inside(page,category)).height).toBeGreaterThanOrEqual(44);
    await expect(category.locator('.v1-catalog-category-icon')).toBeVisible();
    await expect(category.locator('span')).toBeHidden();
    await category.click();
    await expect(page.getByRole('listbox',{name:'Danh mục'})).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto('/product?id='+product.id+'&ui=v1');
    await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
    const basket=page.locator('.pdp25-mobile-basket');
    await expect(basket.locator('.purchase-quantity')).toBeVisible();
    await expect(page.locator('.pdp25-quantity-row')).toHaveCount(0);
    for(const button of await basket.locator('.purchase-quantity button').all()){
      const box=await inside(page,button);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await page.goto('/cart?ui=v1');
    await expect(page.getByRole('button',{name:'Tạo nhóm',exact:true})).toBeVisible();
    const label=page.locator('.cart25-item-check').first();await expect(label).toBeVisible();
    const hit=await inside(page,label);expect(hit.width).toBeGreaterThanOrEqual(44);expect(hit.height).toBeGreaterThanOrEqual(44);
    for(const button of await page.locator('.cart25-quantity .purchase-quantity button').all()){
      const box=await inside(page,button);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const checkbox=label.getByRole('checkbox');await expect(checkbox).toBeChecked();
    await label.click({position:{x:3,y:3}});await expect(checkbox).not.toBeChecked();
    await label.click({position:{x:3,y:3}});await expect(checkbox).toBeChecked();
    await page.goto('/account?tab=wishlist&ui=v1');
    await expect(page.locator('.customer26-wishlist-heading p')).toBeHidden();
    const stepper=page.locator('.customer212-wish-card .card-qty-stepper').first();
    await expect(stepper).toBeVisible();
    const stepperBox=await inside(page,stepper);
    const wishCard=await inside(page,page.locator('.customer212-wish-card').first());
    expect(stepperBox.width).toBeLessThan(wishCard.width);
    for(const button of await stepper.getByRole('button').all()){
      const box=await inside(page,button);expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const card = page.locator('.customer212-wish-card .product-title').first();
    await expect(card).toHaveCSS('clip-path','inset(50%)');
    expect(await card.evaluate(el=>el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Tab');
    await card.focus();
    await expect(card).toBeFocused();
    await expect(card).toHaveCSS('clip-path','none');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/product\?id=sku-75708/);
    await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
    await page.goto('/deals?ui=v1');
    await expect(page.locator('.v1-deals-mobile-kicker').first()).toBeVisible();
    await expect(page.getByRole('heading',{name:'Sản phẩm đang giảm giá'})).toBeVisible();
    const deal=page.getByRole('button',{name:/^Danh mục ưu đãi:/});
    expect((await inside(page,deal)).height).toBeGreaterThanOrEqual(44);
    await deal.click();await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:/^Đến giỏ hàng/})).toBeHidden();
    await page.locator('.mobile-bnav').getByRole('link',{name:/^Giỏ hàng,/}).click();
    await expect(page).toHaveURL(/\/cart/);
    await page.goto('/group-order/missing?ui=v1');
    await expect(page.getByRole('alert').filter({hasText:'Không tìm thấy nhóm'})).toBeVisible();
    const failure=page.locator('.gs-v1-load-failure');await inside(page,failure);
    expect(await failure.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))).toBeGreaterThan(0);
    await failure.getByRole('link',{name:'Về Nhóm của tôi'}).click();
    await expect(page).toHaveURL(/\/group-orders/);
  });
}

// The outer main surface is flush with the shell on phones; content, controls
// and nested cards retain their own padding. Desktop/tablet keep their gutters.
const mobileMainSurfaces: [string, string, string?][] = [
  ['/', '#storefront-view'],
  ['/products', '.v1-catalog-panel'],
  ['/products?category=combo', '.v1-catalog-panel'],
  ['/product?id=sku-75708', '.pdp25-info'],
  ['/deals', '.deals-hero-card', '.v1-deals-list-panel'],
  ['/cart', '.cart25-items'],
  ['/checkout', '.purchase-summary'],
  ['/orders', '.customer26-layout'],
  ...['overview','wishlist','vouchers','addresses','profile','payments','notifications'].map(tab =>
    ['/account?tab='+tab, '.customer26-layout'] as [string,string]),
  ['/my-store', '.customer26-layout'],
  ['/partner-stores', '.market-v1-hero', '.partner-market'],
  ['/rao-vat', '.cf-main'],
  ['/group-orders', '.v1-group-workspace'],
  ['/group-order/missing', '.gs-v1-load-failure'],
  ['/prepaid', '.prepaid-hero'],
];
// Split by user task so one slow route cannot consume a whole-screen audit's
// timeout and mask measurements on the remaining pages.
const mainSurfaceGroups = [
  {name:'shopping',routes:mobileMainSurfaces.slice(0,8)},
  {name:'account',routes:mobileMainSurfaces.slice(8,16)},
  {name:'community',routes:mobileMainSurfaces.slice(16)},
];
for (const width of [320,390,430]) {
  for (const group of mainSurfaceGroups) test('V1 all main surfaces align with the mobile shell '+width+' '+group.name, async ({page}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({width,height:844});
    await fixture(page);
    for (const [path,...selectors] of group.routes) {
      await page.goto(path+(path.includes('?')?'&':'?')+'ui=v1');
      // A detail loading skeleton may have the same class as the resolved
      // product. Wait for the real product heading before measuring its rail.
      if (path.startsWith('/product?')) await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
      for (const selector of selectors) {
        const surface = page.locator(selector!).first();
        await expect(surface, path+' '+selector).toBeVisible({timeout:10000});
        await expect.poll(async()=>{
          const rect=await surface.boundingBox();
          return !!rect && Math.abs(rect.x)<=1 && Math.abs(rect.width-width)<=1;
        }, {message:path+' '+selector+' matching shell edges'}).toBe(true);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' document width').toBe(true);
      }
      if(path==='/') await expect(page.locator('footer#about-dop .v1-mobile-footer-toggle')).toBeVisible();
      else await expect(page.locator('footer#about-dop')).toBeHidden();
      // The actual route root touches the header and, for a short page, the
      // measured fixed dock. Long pages scroll instead of being stretched.
      await expect.poll(async()=>page.evaluate(()=>{
        const root=document.querySelector('.storefront-content > :last-child')?.getBoundingClientRect();
        const header=document.querySelector('.commerce-header')?.getBoundingClientRect();
        const dock=Array.from(document.querySelectorAll<HTMLElement>('.purchase-mobile-rail,.mobile-bnav'))
          .find(el=>el.getClientRects().length && getComputedStyle(el).position==='fixed')?.getBoundingClientRect();
        return !!root && !!header && !!dock && Math.abs(root.top-header.bottom)<=1 &&
          Math.abs(root.x)<=1 && Math.abs(root.width-innerWidth)<=1 && Math.max(0,dock.top-root.bottom)<=1;
      }),{message:path+' continuous header / main / dock'}).toBe(true);
      if(path.startsWith('/product?')){
        const gallery=await page.locator('.pdp211-gallery').boundingBox();
        const info=await page.locator('.pdp25-info').boundingBox();
        expect(Math.abs(info!.y-gallery!.y-gallery!.height)).toBeLessThanOrEqual(1);
      }
      if(path==='/partner-stores'){
        const outer=await page.locator('.partner-market').boundingBox(),row=await page.locator('.pm1-row').first().boundingBox();
        expect(row!.x-outer!.x).toBeGreaterThanOrEqual(8);
        expect(outer!.x+outer!.width-row!.x-row!.width).toBeGreaterThanOrEqual(8);
      }
      if(width===320){
        await page.evaluate(async()=>{document.documentElement.style.fontSize='125%';await document.fonts.ready;});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' enlarged text document width').toBe(true);
      }
    }
  });
  test('V1 mobile inner gutters remain usable '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);
    await page.goto('/account?tab=notifications&ui=v1');
    const layout=page.locator('.customer26-layout');
    expect(await layout.evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart))).toBeGreaterThanOrEqual(12);
    await page.goto('/deals?ui=v1');
    const deals=page.locator('.v1-deals-list-head');
    expect((await inside(page,deals)).x).toBeGreaterThanOrEqual(12);
    await page.goto('/cart?ui=v1');
    expect(await page.locator('.purchase-page-header').evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart))).toBeGreaterThanOrEqual(12);
  });
}
test('V1 tablet and desktop retain account main gutters',async({page})=>{
  await fixture(page);
  for (const width of [768,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/account?tab=notifications&ui=v1');
    const rect=await inside(page,page.locator('.customer26-layout'));
    expect(rect.x).toBeGreaterThan(0);
    expect(rect.width).toBeLessThan(width);
    await expect(page.locator('footer#about-dop')).toBeVisible();
  }
});

for (const width of [768,1024,1440]) {
  test('V1 desktop product shelf retains compact matched cart and quantity disks with full hit targets '+width, async ({page},testInfo) => {
    await page.setViewportSize({width,height:900});
    await fixture(page);
    const other = {...product,id:'sku-00058',name:'TH true MILK không đường',brand:'TH true MILK',unit:'Hộp 180ml',category:'drinks',oldPrice:undefined,price:11500,imagePath:'uploads/products/sku-00058/box.webp'};
    await page.route('**/'+other.imagePath+'*', route => route.fulfill({path:fileURLToPath(new URL('../../../api/'+other.imagePath,import.meta.url))}));
    await page.route('**/api/products',route=>route.fulfill({json:[product,other]}));
    await page.goto('/products?ui=v1');
    const cards=page.locator('#catalog-results .commerce-product-card');
    await expect(cards).toHaveCount(2);
    const add=cards.locator('.cart-add-btn');
    const stepper=cards.locator('.card-qty-stepper');
    await expect(stepper).toHaveCount(1);
    await expect(add).toHaveCount(1);
    await expect(add).toBeVisible();
    await expect(stepper).toBeVisible();
    const disk=await add.evaluate(el=>{
      const css=getComputedStyle(el);
      return el.getBoundingClientRect().width-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd);
    });
    expect(disk).toBeCloseTo(40,0);
    const metrics=await cards.evaluateAll(els=>els.map(card=>{
      const price=card.querySelector('.price-now')!.getBoundingClientRect();
      const old=card.querySelector('.price-was')?.getBoundingClientRect();
      const title=card.querySelector('.product-title')!.getBoundingClientRect();
      const spec=card.querySelector('.commerce-units-tag')!.getBoundingClientRect();
      const action=card.querySelector('.cart-add-btn,.card-qty-stepper')!.getBoundingClientRect();
      return {priceY:((old?.top??price.top)+price.bottom)/2,actionY:action.y+action.height/2,specGap:spec.y-title.bottom,height:card.getBoundingClientRect().height};
    }));
    expect(Math.abs(metrics[0]!.priceY-metrics[1]!.priceY)).toBeLessThanOrEqual(2);
    expect(Math.abs(metrics[0]!.actionY-metrics[1]!.actionY)).toBeLessThanOrEqual(2);
    expect(Math.abs(metrics[0]!.height-metrics[1]!.height)).toBeLessThanOrEqual(2);
    for (const m of metrics) {expect(m.specGap).toBeGreaterThanOrEqual(0);expect(m.specGap).toBeLessThanOrEqual(9);}
    for(const button of await stepper.getByRole('button').all()){
      const hit=await inside(page,button);
      expect(hit.width).toBeCloseTo(44,0);
      expect(hit.height).toBeCloseTo(44,0);
      expect(await button.evaluate(el=>parseFloat(getComputedStyle(el,'::before').width))).toBeCloseTo(disk,0);
    }
    for(const card of await cards.all()){
      const frame=await inside(page,card);
      const action=await inside(page,card.locator('.cart-add-btn,.card-qty-stepper'));
      expect(action.x).toBeGreaterThanOrEqual(frame.x-1);
      expect(action.x+action.width).toBeLessThanOrEqual(frame.x+frame.width+1);
    }
    if(process.env.HEADER_F_SHOTS)await page.screenshot({path:testInfo.outputPath('catalog-desktop.png'),animations:'disabled'});
  });
}

// Exercise the less-common card states with the same component and real packaging.
for (const width of [320,390,768,1440]) {
  test('V1 product card keeps long seller, sale price and multi-unit state readable '+width, async ({page},testInfo) => {
    await page.setViewportSize({width,height:900});
    await fixture(page);
    const longSeller='Đặc sản nhà làm của đồng nghiệp tầng 20 - gian hàng mùa lễ hội';
    const milk={...product,id:'sku-07156',name:'TH true MILK Hilo tự nhiên',brand:'TH true MILK',
      unit:'Hộp 180ml',category:'drinks',price:10500,oldPrice:null,imagePath:'uploads/products/sku-07156/box.webp',
      units:[
        {id:'box',productId:'sku-07156',name:'Hộp 180ml',multiplier:1,price:10500,oldPrice:null,imagePath:'uploads/products/sku-07156/box.webp',isDefault:true,sortOrder:0},
        {id:'pack',productId:'sku-07156',name:'Lốc 4 hộp',multiplier:4,price:40300,oldPrice:null,imagePath:'uploads/products/sku-07156/packshot.webp',isDefault:false,sortOrder:1},
      ],inventory:{quantity:100}};
    const linked={...product,id:'long-seller-ponnie',name:'Xúc xích heo Ponnie vị nguyên bản gói đặc biệt',price:123456,oldPrice:150000,
      partnerStoreId:store.id,partnerStore:{...store,name:longSeller,selfFulfilled:true}};
    await page.route('**/uploads/products/sku-07156/**',route=>{
      const file=new URL(route.request().url()).pathname.endsWith('/box.webp')?'box.webp':'packshot.webp';
      return route.fulfill({path:fileURLToPath(new URL('../../../api/uploads/products/sku-07156/'+file,import.meta.url))});
    });
    await page.route('**/api/products',route=>route.fulfill({json:[product,milk,linked]}));
    await page.route('**/api/commerce/cart',route=>route.fulfill({json:[
      {productId:product.id,quantity:1,unitPrice:product.price,unitName:product.unit,availableUnitStock:20,product},
      {productId:milk.id,unitId:'box',quantity:2,unitPrice:10500,unitName:'Hộp 180ml',unitMultiplier:1,availableUnitStock:100,product:milk},
      {productId:milk.id,unitId:'pack',quantity:1,unitPrice:40300,unitName:'Lốc 4 hộp',unitMultiplier:4,availableUnitStock:25,product:milk},
    ]}));
    await page.goto('/products?ui=v1');
    const cards=page.locator('#catalog-results .commerce-product-card');
    await expect(cards).toHaveCount(3);
    const seller=cards.filter({has:page.locator('[aria-description="Gian hàng: '+longSeller+'"]')});
    await expect(seller.locator('.v1-seller-chip')).toHaveCount(0);
    await expect(seller.locator('.product-title')).toHaveAttribute('aria-description','Gian hàng: '+longSeller);
    await expect(seller.locator('.price-now')).toHaveText('123.456đ');
    await expect(seller.locator('.price-was')).toHaveText('150.000đ');
    const multi=cards.filter({has:page.locator('.card-unit-summary')});
    const add=multi.locator('.card-unit-summary');
    await expect(add).toHaveAccessibleName(/2 Hộp 180ml · 1 Lốc 4 hộp/);
    await expect(add).toHaveText(/2 hộp · 1 lốc 4/);
    await expect(multi.locator('.cart-unit-badge-count')).toHaveCount(0);
    await expect(multi.locator('.card-qty-stepper')).toHaveCount(0);
    const box=await inside(page,add);
    expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeCloseTo(44,0);
    await expect(cards.locator('.product-title[aria-description="Gian hàng: DOP Mart"]')).toHaveCount(2);
    if(process.env.HEADER_F_SHOTS)await page.screenshot({path:testInfo.outputPath('catalog-states.png'),animations:'disabled'});
    await add.click();
    const picker=page.getByRole('dialog',{name:/Chọn quy cách/});
    await expect(picker).toBeVisible();
    await expect(picker.getByRole('group',{name:'Số lượng Hộp 180ml trong giỏ'}).locator('output')).toHaveText('2');
    await expect(picker.getByRole('group',{name:'Số lượng Lốc 4 hộp trong giỏ'}).locator('output')).toHaveText('1');
    await expect(picker.locator('.card-unit-option').filter({hasText:'Lốc 4 hộp'}).locator('img')).toHaveAttribute('src',/packshot\.webp/);
    await expect(picker.locator('.card-unit-art img[data-loaded]')).toHaveCount(2);
    if(process.env.HEADER_F_SHOTS)await page.screenshot({path:testInfo.outputPath('catalog-unit-picker.png'),animations:'disabled'});
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);await expect(add).toBeFocused();
  });
}

for (const width of [320,390,430]) {
  test('V1 mobile product shelf aligns price and touch-safe cart controls '+width, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await fixture(page);
    const other = {...product,id:'qa-second-product',name:'Món thứ hai',oldPrice:undefined,price:15000};
    await page.route('**/api/products',route=>route.fulfill({json:[product,other]}));
    await page.goto('/products?ui=v1');
    const cards=page.locator('#catalog-results .product-card.commerce-product-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.locator('.card-qty-stepper')).toHaveCount(1);
    await expect(cards.locator('.cart-add-btn')).toHaveCount(1);
    const rows=await cards.evaluateAll(elements=>elements.map(el=>getComputedStyle(el).gridTemplateAreas));
    expect(rows).toEqual(['"visual" "copy" "bottom"','"visual" "copy" "bottom"']);
    const [a,b]=await Promise.all([cards.nth(0).boundingBox(),cards.nth(1).boundingBox()]);
    const rail=cards.filter({has:page.locator('.card-qty-stepper')}).locator('.product-bottom');
    const [railBox,amount,qty]=await Promise.all([rail.boundingBox(),rail.locator('.price-col').boundingBox(),rail.locator('.card-qty-stepper').boundingBox()]);
    const narrow=railBox!.width<164;
    const current=(await rail.locator('.price-now').boundingBox())!;
    const oldPrice=await rail.locator('.price-was').boundingBox();
    const priceCenter=((oldPrice?.y??current.y)+current.y+current.height)/2;
    if(narrow){
      expect(qty!.y).toBeGreaterThanOrEqual(amount!.y+amount!.height);
      expect(qty!.width).toBeCloseTo(railBox!.width,0);
    }else{
      expect(Math.abs(priceCenter-qty!.y-qty!.height/2)).toBeLessThanOrEqual(2);
      expect(current.x+current.width).toBeLessThanOrEqual(qty!.x+1);
    }
    expect(Math.abs(a!.height-b!.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(a!.y+a!.height-b!.y-b!.height)).toBeLessThanOrEqual(2);
    const addCard=cards.filter({has:page.locator('.cart-add-btn')});
    const price=(await addCard.locator('.price-now').boundingBox())!;
    const add=(await addCard.locator('.cart-add-btn').boundingBox())!;
    if(narrow){
      // Both controls reserve the same second row. Moving the idle button
      // up beside the price would shift the rail on the very first click.
      expect(price.y+price.height).toBeLessThanOrEqual(add.y);
      expect(Math.abs(add.y-qty!.y)).toBeLessThanOrEqual(1);
      expect(add.height).toBeCloseTo(qty!.height,0);
    }else{
      expect(Math.abs(price.y+price.height/2-add.y-add.height/2)).toBeLessThanOrEqual(2);
      expect(price.x+price.width).toBeLessThanOrEqual(add.x+1);
      expect(Math.abs(price.y+price.height/2-priceCenter)).toBeLessThanOrEqual(2);
    }
    const addRail=(await addCard.locator('.product-bottom').boundingBox())!;
    expect(Math.abs(addRail.x+addRail.width-add.x-add.width)).toBeLessThanOrEqual(2);
    const plus=(await rail.locator('.card-qty-btn--plus').boundingBox())!;
    expect(Math.abs(qty!.x+qty!.width-plus.x-plus.width)).toBeLessThanOrEqual(1);
    const minus=rail.locator('.card-qty-btn').first();
    expect(await minus.evaluate(el=>getComputedStyle(el,'::before').boxShadow)).not.toBe('none');
    await expect(addCard.locator('.cart-add-btn svg')).toBeVisible();
    const cartDisk=await addCard.locator('.cart-add-btn').evaluate(el=>{
      const css=getComputedStyle(el);
      return el.getBoundingClientRect().width-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd);
    });
    const stepperDisk=await cards.locator('.card-qty-btn--plus').evaluate(el=>parseFloat(getComputedStyle(el,'::before').width));
    expect(cartDisk).toBeCloseTo(width<=359?34:36,0);
    expect(stepperDisk).toBeCloseTo(width<=359?34:36,0);
    for (const card of await cards.all()){
      const frame=await inside(page,card);
      const action=await inside(page,card.locator('.card-qty-stepper,.cart-add-btn'));
      const artwork=await inside(page,card.locator('.product-media'));
      expect(action.x).toBeGreaterThanOrEqual(frame.x-1);
      expect(action.x+action.width).toBeLessThanOrEqual(frame.x+frame.width+1);
      expect(artwork.width/frame.width).toBeGreaterThan(0.84);
      expect(artwork.height/artwork.width).toBeGreaterThan(0.85);
      await expect(card.locator('.v1-seller-chip')).toHaveCount(0);
      await expect(card.locator('.product-title')).toHaveAttribute('aria-description','Gian hàng: DOP Mart');
      await expect(card.locator('.commerce-units-tag')).toBeVisible();
      expect(await card.locator('.product-title').evaluate(el=>el.getBoundingClientRect().width)).toBeLessThanOrEqual(2);
      for(const button of await card.locator('.card-qty-stepper button,.cart-add-btn').all()){
        const box=await inside(page,button);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(frame.x-1);
        expect(box.x+box.width).toBeLessThanOrEqual(frame.x+frame.width+1);
      }
    }
    const discounted=cards.filter({has:page.locator('.badge-sale')});
    await expect(discounted).toHaveCount(1);
    const badge=await inside(page,discounted.locator('.badge-sale'));
    const artwork=await inside(page,discounted.locator('.product-media'));
    expect(badge.y).toBeGreaterThanOrEqual(artwork.y-1);
    expect(badge.y+badge.height).toBeLessThanOrEqual(artwork.y+artwork.height);
  });
}

for (const width of [320,390,430]) {
  test('V1 continuous shell keeps the last scrolling control above the dock '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await fixture(page);
    for (const route of ['/product?id=sku-75708','/deals','/checkout','/partner-stores','/rao-vat','/prepaid']) {
      await page.goto(route+(route.includes('?')?'&':'?')+'ui=v1');
      if(route.startsWith('/product?'))await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
      if(route==='/partner-stores')await expect(page.locator('.pm1-row').first()).toBeVisible();
      if(route==='/deals')await expect(page.locator('.v1-deals-list-panel .commerce-product-card').first()).toBeVisible();
      if(route==='/checkout')await expect(page.locator('.purchase-summary')).toBeVisible();
      if(route==='/prepaid')await expect(page.locator('.prepaid-v1-summary')).toBeVisible();
      await expect(page.locator('.storefront-content > :last-child')).toBeVisible();
      await expect.poll(async()=>page.evaluate(()=>{
        // Async data or decoded images can extend the page after the first
        // scroll. Always measure at the actual current end of the document.
        window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
        const root=document.querySelector('.storefront-content > :last-child');
        const docks=Array.from(document.querySelectorAll<HTMLElement>('.purchase-mobile-rail,.mobile-bnav,.prepaid-v1-summary'))
          .filter(el=>el.getClientRects().length&&getComputedStyle(el).position==='fixed');
        if(!root||!docks.length)return false;
        const top=Math.min(...docks.map(el=>el.getBoundingClientRect().top));
        const controls=Array.from(root.querySelectorAll<HTMLElement>('button,a[href],input,textarea,select,[role=button]'))
          .filter(el=>{
            if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden'||el.closest('[inert]'))return false;
            for(let n:HTMLElement|null=el;n&&n!==root;n=n.parentElement){
              if(['fixed','sticky'].includes(getComputedStyle(n).position))return false;
            }
            return true;
          });
        return controls.length>0 && controls.every(el=>el.getBoundingClientRect().bottom<=top+1);
      }),{message:route+' last scrolling control clear of fixed dock'}).toBe(true);
    }
  });
}

for (const width of [320, 390, 767, 768, 1024, 1366, 1440, 1920, 2560]) {
  test('V1 cart and checkout keep unified workspaces on the same content edges '+width, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await fixture(page);
    for (const [path, selector] of [['/cart', '.cart25-items'], ['/checkout', '#checkout-order-form']]) {
      await page.goto(path+'?ui=v1');
      const layout = page.locator('.purchase-layout');
      const start = page.locator(selector), end = page.locator('.purchase-summary');
      const checkout=path==='/checkout';
      for (const [index,card] of [start,end].entries()) {
        await expect(card).toBeVisible();
        if(checkout && width>=768){
          await expectCheckoutContentMeasure(card,index===0?560:640);
          expect(await card.evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart))).toBeGreaterThanOrEqual(16);
        }else{
          await expect(card).toHaveCSS('padding-inline-start', width < 768 ? '12px' : '16px');
          await expect(card).toHaveCSS('padding-inline-end', width < 768 ? '12px' : '16px');
        }
        // Both transaction workspaces now have square interior panels.
        await expect(card).toHaveCSS('border-top-left-radius','0px');
        if(!checkout)await expect(card).toHaveCSS('box-shadow','none');
      }
      if(checkout)await expectFullBleedCheckoutRail(page,page.locator('#checkout-view > .container'),layout);
      else {
        const main=page.locator('#cart-view .cart-main-card');
        await expect(main).toBeVisible();
        await expect(main).toHaveCSS('border-top-left-radius',width<768?'0px':'16px');
        await expect(main.locator('.purchase-page-header')).toHaveCSS('box-shadow','none');
        const group=main.locator('#cart-group-order');
        await expect(group).toBeVisible();
        await expect(group).toHaveCSS('border-top-width','1px');
        await expect(group).toHaveCSS('box-shadow','none');
        const frame=(await main.boundingBox())!;
        const steps=(await main.locator('.purchase-page-header').boundingBox())!;
        const body=(await layout.boundingBox())!;
        expect(Math.abs(steps.y+steps.height-body.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(frame.x-body.x)).toBeLessThanOrEqual(1);
        const groupBox=(await group.boundingBox())!;
        const summaryBox=(await end.boundingBox())!;
        expect(Math.abs(groupBox.x-body.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(groupBox.width-body.width)).toBeLessThanOrEqual(1);
        expect(groupBox.y).toBeGreaterThanOrEqual(summaryBox.y+summaryBox.height-1);
        if(width<768){expect(frame.x).toBeCloseTo(0,0);expect(frame.width).toBeCloseTo(width,0);}
        await expect(page.getByRole('button',{name:/^Thanh toán/})).toHaveCount(1);
      }
      const a = await inside(page, start), b = await inside(page, end), frame = await inside(page, layout);
      expect(Math.abs(a.x - frame.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.x + b.width - frame.x - frame.width)).toBeLessThanOrEqual(1);
      if(path==='/checkout' && width<768){
        for(const box of [a,b,frame]){
          expect(Math.abs(box.x)).toBeLessThanOrEqual(.5);
          expect(Math.abs(box.width-width)).toBeLessThanOrEqual(.5);
        }
      }
      if (width < 960) {
        expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
        expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
      } else if(checkout){
        expect(Math.abs(b.x-a.x-a.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1);
        await expect(start).toHaveCSS('border-inline-end-width','1px');
      }else {
        expect(Math.abs(b.x-a.x-a.width)).toBeLessThanOrEqual(1);
        await expect(layout.locator('.purchase-column')).toHaveCSS('border-inline-end-width','1px');
        await expect(end).toHaveCSS('position','sticky');
      }
    }
  });
}

for (const width of [320,390,430]) {
  test('V1 B+C dock opens contextual menus immediately and slides to selection '+width, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await fixture(page);
    await page.goto('/products?ui=v1');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const dock=page.locator('.mobile-bnav');
    const track=dock.locator('.bnav-active-track');
    const deals=dock.locator('button[aria-label="Menu ưu đãi"]');
    const account=dock.locator('button[aria-label="Menu tài khoản"]');
    await expect(dock.getByRole('link',{name:'Sản phẩm',exact:true})).toBeVisible();
    for(const item of await dock.locator('.bnav-item').all()){
      if (await item.evaluate(el=>el.classList.contains('bnav-item--cart'))) await expect(item.locator('.bnav-label')).toBeHidden();
      else await expect(item.locator('.bnav-label')).toBeVisible();
      const rect=await inside(page,item);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(await item.getAttribute('aria-label')).toBeTruthy();
    }
    const initial=await track.boundingBox();
    await deals.click();
    const dealDialog=page.getByRole('dialog',{name:'Ưu đãi',exact:true});
    await expect(dealDialog).toBeVisible();
    await expect(page).toHaveURL(/\/products/);
    await expect(deals).toHaveAttribute('aria-expanded','true');
    await expect(deals).toHaveClass(/bnav-item--selected/);
    await expect.poll(async()=>Math.abs((await track.boundingBox())!.x+(await track.boundingBox())!.width/2-(await deals.boundingBox())!.x-(await deals.boundingBox())!.width/2)).toBeLessThan(2);
    expect((await track.boundingBox())!.x).toBeGreaterThan(initial!.x);
    // The dock track and the sheet have separate entrance animations.
    // Wait for the sheet's final edge (same strict 0.5px assertion), not
    // an intermediate frame while the track is already aligned.
    await expect.poll(async()=>{
      const sheet=await dealDialog.boundingBox();
      return sheet?Math.abs(sheet.y+sheet.height-844):Infinity;
    }).toBeLessThan(.5);
    const sheet=await inside(page,dealDialog);
    expect(sheet.y+sheet.height).toBeCloseTo(844,0);
    await page.keyboard.press('Escape');
    await expect(dealDialog).toBeHidden();
    await expect(deals).toBeFocused();
    await expect(dock.getByRole('link',{name:'Sản phẩm',exact:true})).toHaveClass(/bnav-item--selected/);
    await account.click();
    const accountDialog=page.getByRole('dialog',{name:'Menu tài khoản'});
    await expect(accountDialog).toBeVisible();
    await expect(page).toHaveURL(/\/products/);
    await expect(account).toHaveClass(/bnav-item--selected/);
    await expect(accountDialog.getByRole('link',{name:'Đơn hàng',exact:true})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(accountDialog).toBeHidden();
    await deals.click();
    await dealDialog.getByRole('link',{name:'Voucher DOP Mart',exact:true}).click();
    await expect(page).toHaveURL(/\/deals.*#deals-vouchers$/);
    await expect(dealDialog).toBeHidden();
    await expect(deals).toHaveClass(/bnav-item--selected/);
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(track).toHaveCSS('transition-duration','0s');
    await account.click();
    await expect(accountDialog).toBeVisible();
    await accountDialog.getByRole('link',{name:'Đơn hàng',exact:true}).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(accountDialog).toBeHidden();
    await expect(page.locator('#mobile-account-menu')).toHaveCount(1);
  });
}

for (const width of [320,390,430]) test('V1 B+C community sheet and separate cart keep stable tab positions '+width, async ({page}) => {
  await page.setViewportSize({width,height:844});
  await fixture(page);
  await page.goto('/products?ui=v1');
  const dock=page.locator('.mobile-bnav');
  const tabs=dock.locator('.bnav-item');
  await expect(tabs).toHaveCount(5);
  const community=dock.getByRole('button',{name:'Menu cộng đồng',exact:true});
  const cart=dock.getByRole('link',{name:/^Giỏ hàng,/});
  const track=dock.locator('.bnav-active-track');
  const before=await tabs.evaluateAll(els=>els.map(el=>({x:el.getBoundingClientRect().x,w:el.getBoundingClientRect().width})));
  expect((await cart.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  expect(await cart.evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.getBoundingClientRect().height))).toBeLessThan(1);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const motion = await community.evaluate(el => new Promise<{x:number,y:number}[]>(resolve=>{
    const track=document.querySelector('.bnav-active-track')!;
    const sheet=document.querySelector('#mobile-community-menu')!;
    const samples:{x:number,y:number}[]=[];
    (el as HTMLElement).focus(); (el as HTMLElement).click();
    let t0=performance.now();
    const frame=()=>{samples.push({x:track.getBoundingClientRect().x,y:sheet.getBoundingClientRect().y});if(performance.now()-t0<420)requestAnimationFrame(frame);else resolve(samples);};
    requestAnimationFrame(frame);
  }));
  expect(motion.length).toBeGreaterThan(3);
  expect(new Set(motion.map(f=>Math.round(f.x))).size).toBeGreaterThan(2);
  expect(new Set(motion.map(f=>Math.round(f.y))).size).toBeGreaterThan(2);
  const sheet=page.getByRole('dialog',{name:'Cộng đồng',exact:true});
  await expect(sheet).toBeVisible();
  await expect(community).toHaveAttribute('aria-expanded','true');
  await expect(community).toHaveClass(/bnav-item--selected/);
  await expect.poll(async()=>Math.abs((await track.boundingBox())!.x+(await track.boundingBox())!.width/2-(await community.boundingBox())!.x-(await community.boundingBox())!.width/2)).toBeLessThan(2);
  await expect(sheet.getByRole('link',{name:/Gian hàng liên kết/})).toHaveAttribute('href','/partner-stores');
  await expect(sheet.getByRole('link',{name:/Rao vặt/})).toHaveAttribute('href','/rao-vat');
  await expect(sheet.getByRole('link',{name:/Đặt hàng nhóm/})).toHaveAttribute('href','/group-orders');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(community).toBeFocused();
  expect(await tabs.evaluateAll(els=>els.map(el=>({x:el.getBoundingClientRect().x,w:el.getBoundingClientRect().width})))).toEqual(before);
  await community.click();
  await sheet.getByRole('link',{name:/Rao vặt/}).click();
  await expect(page).toHaveURL(/\/rao-vat/);
  await expect(sheet).toBeHidden();
  await expect(community).toHaveAttribute('aria-current','page');
  await community.click();
  await sheet.getByRole('link',{name:/Đặt hàng nhóm/}).click();
  await expect(page).toHaveURL(/\/group-orders/);
  await expect(sheet).toBeHidden();
  await expect(community).toHaveAttribute('aria-current','page');
  expect(await tabs.evaluateAll(els=>els.map(el=>({x:el.getBoundingClientRect().x,w:el.getBoundingClientRect().width})))).toEqual(before);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(track).toHaveCSS('transition-duration','0s');
  await community.click(); await expect(sheet).toBeVisible();
  await page.setViewportSize({width:1024,height:844});
  await expect(sheet).toBeHidden();
});

test('V1 F off-route voucher destination receives focus and a single current menu item',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await fixture(page);
  await page.goto('/products?ui=v1');
  const trigger=page.locator('.mobile-bnav').getByRole('button',{name:'Menu ưu đãi'});
  const menu=page.getByRole('dialog',{name:'Ưu đãi',exact:true});
  await trigger.click();
  await menu.getByRole('link',{name:'Voucher DOP Mart',exact:true}).click();
  await expect(page).toHaveURL(/\/deals.*#deals-vouchers$/);
  const heading=page.locator('#deals-vouchers h2,#deals-vouchers h3').first();
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await trigger.click();
  await expect(menu.locator('a[aria-current="page"]')).toHaveCount(1);
  await expect(menu.getByRole('link',{name:'Voucher DOP Mart',exact:true})).toHaveAttribute('aria-current','page');
  await menu.getByRole('link',{name:'Tất cả ưu đãi',exact:true}).click();
  await expect(page).toHaveURL(/\/deals(?:\?[^#]*)?$/);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThanOrEqual(1);
  await trigger.click();
  await expect(menu.locator('a[aria-current="page"]')).toHaveCount(1);
  await expect(menu.getByRole('link',{name:'Tất cả ưu đãi',exact:true})).toHaveAttribute('aria-current','page');
});

test('V1 F guest dock retains sign-in destination and opens offers straight away',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await fixture(page,false);
  await page.goto('/products?ui=v1');
  const dock=page.locator('.mobile-bnav');
  await expect(dock.getByRole('link',{name:'Đăng nhập',exact:true})).toBeVisible();
  await expect(page.locator('#mobile-account-menu')).toHaveCount(0);
  const deals=dock.getByRole('button',{name:'Menu ưu đãi'});
  await deals.click();
  await expect(page.getByRole('dialog',{name:'Ưu đãi',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await dock.getByRole('link',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(/\/login/);
});

test('V1 F account menu selects only the current subsection',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await fixture(page);
  await page.goto('/account?tab=vouchers&ui=v1');
  await page.locator('.mobile-bnav').getByRole('button',{name:'Menu tài khoản'}).click();
  const menu=page.getByRole('dialog',{name:'Menu tài khoản'});
  await expect(menu.locator('a[aria-current="page"]')).toHaveCount(1);
  await expect(menu.getByRole('link',{name:'Mã ưu đãi',exact:true})).toHaveAttribute('aria-current','page');
});

// Desktop companion of the mobile screen sweep. Inspect the mounted real
// async controls, not only the standalone component fixture.
for(const width of [320,390,1440])test('V1 all main surfaces keep async button labels inside their bounds '+width,async({page})=>{
 test.setTimeout(180000);
 await page.setViewportSize({width,height:width<768?844:900});
 await fixture(page);
 const surfaces=[...mobileMainSurfaces];
 for(const [path,...selectors] of surfaces){
  await page.goto(path+(path.includes('?')?'&':'?')+'ui=v1');
  if(path.startsWith('/product?'))await expect(page.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
  for(const selector of selectors)await expect(page.locator(selector!).first(),path+' '+selector).toBeVisible({timeout:15000});
  await page.evaluate(()=>document.fonts.ready);
  const result=await page.evaluate(()=>{
   const buttons=[...document.querySelectorAll<HTMLButtonElement>('.dop-async-button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
   return {overflow:document.documentElement.scrollWidth>innerWidth+1,
    buttons:buttons.length,clipped:buttons.filter(e=>{
      const copy=e.querySelector<HTMLElement>('.dop-action-copy');
      return copy && !(innerWidth<768&&e.classList.contains('dop-action-mobile-icon-only')) && copy.scrollWidth>copy.clientWidth+1;
    }).map(e=>e.textContent)};
  });
  expect(result.overflow,path).toBe(false);
  expect(result.clipped,path).toEqual([]);
 }
});

for (const width of [320,390,767]) test('V1 mobile checkout voucher gives the field more room than its stable action '+width, async ({page})=>{
  await page.setViewportSize({width,height:844});await fixture(page);
  await page.goto('/checkout?ui=v1');
  const input=page.locator('#checkout-voucher');
  await expect(input).toBeVisible();
  const action=page.locator('.checkout25-voucher').filter({has:input}).locator('button.dop-async-button');
  await expect(action).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  for(const scale of ['100%','125%']){
    await page.evaluate(value=>{document.documentElement.style.fontSize=value;},scale);
    const metrics=await input.evaluate(e=>{
      const input=e as HTMLInputElement, button=e.closest('.checkout25-voucher')!.querySelector('button.dop-async-button')!;
      const field=input.getBoundingClientRect(),control=button.getBoundingClientRect(),style=getComputedStyle(input);
      const ctx=document.createElement('canvas').getContext('2d')!;
      ctx.font=style.font;
      const inner=input.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      return {fieldWidth:field.width,buttonWidth:control.width,fieldRight:field.right,buttonLeft:control.left,buttonRight:control.right,width:innerWidth,
        fieldHeight:field.height,buttonHeight:control.height,placeholderWidth:ctx.measureText(input.placeholder).width,inner,docWidth:document.documentElement.scrollWidth};
    });
    const diagnosis=scale+' '+JSON.stringify(metrics);
    expect(metrics.fieldWidth,diagnosis).toBeGreaterThan(metrics.buttonWidth);
    expect(metrics.fieldRight,diagnosis).toBeLessThanOrEqual(metrics.buttonLeft+1);
    expect(metrics.buttonRight,diagnosis).toBeLessThanOrEqual(metrics.width+1);
    expect(Math.min(metrics.fieldHeight,metrics.buttonHeight),diagnosis).toBeGreaterThanOrEqual(44);
    expect(Math.abs(metrics.fieldHeight-metrics.buttonHeight),diagnosis).toBeLessThanOrEqual(1);
    expect(metrics.placeholderWidth,diagnosis).toBeLessThanOrEqual(metrics.inner+1);
    expect(metrics.docWidth,diagnosis).toBeLessThanOrEqual(metrics.width+1);
  }
});
