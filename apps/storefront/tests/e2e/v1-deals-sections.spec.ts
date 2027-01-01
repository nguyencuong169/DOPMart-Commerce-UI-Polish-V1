import { expect, test, type Page } from '@playwright/test';
import {fileURLToPath} from 'node:url';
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
    if (path.startsWith('/api/products/')) return route.fulfill({json:products.find(p=>p.id===decodeURIComponent(path.split('/').at(-1)!))??null});
    if (path === '/api/categories') return route.fulfill({json: [{id:'snacks',name:'Snack'}, {id:'combo',name:'Combo'}]});
    return route.fulfill({json: []});
  });
  await page.emulateMedia({reducedMotion: 'reduce'});
}
async function choose(page: Page, name: string) {
  await page.locator('#deals-hot-shelf').getByRole('button', {name:/^Danh mục ưu đãi:/}).click();
  await page.getByRole('option', {name, exact: true}).click();
}
test('V1 mixed discounts retain all products, align trailing row, and exclude combos from the dedicated offers page', async ({page}) => {
  await setup(page, [...singles, bundle]);
  await page.goto('/deals?ui=v1');
  const products = page.locator('#deals-hot-grid > .commerce-product-card');
  const combos = page.locator('#deals-combos-grid > .commerce-combo-card');
  await expect(products).toHaveCount(6);
  await expect(combos).toHaveCount(0);
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(0);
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
    if (width >= 1280) expect(rows.filter(r => Math.abs(r.y-rows[0].y)<2)).toHaveLength(width>=1440 && grid!.width>=1280 ? 6 : 5);
  }
  await page.locator('#deals-hot-shelf').getByRole('button', {name:/^Danh mục ưu đãi:/}).click();
  await expect(page.getByRole('option', {name:'Combo',exact:true})).toHaveCount(0);
  await page.getByRole('option',{name:'Snack',exact:true}).click();
  await expect(products).toHaveCount(6);
  await choose(page, 'Tất cả ưu đãi');
  await expect(products).toHaveCount(6);
  await expect(combos).toHaveCount(0);
});
test('V1 combo-only, product-only and empty results have no duplicate or empty combo section', async ({page}) => {
  // Components are in the catalog, but not individually discounted.
  await setup(page, [...singles.map(p => ({...p, oldPrice:null})), bundle]);
  await page.goto('/deals?ui=v1');
  await expect(page.getByText('Hiện chưa có sản phẩm giảm giá trong mục này.')).toBeVisible();
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(0);
  await page.unroute('**/api/**');
  await setup(page, singles);
  await page.reload();
  await expect(page.locator('#deals-hot-grid > .commerce-product-card')).toHaveCount(6);
  await expect(page.locator('#deals-combos-grid')).toHaveCount(0);
  await choose(page, 'Snack');
  await expect(page.locator('#deals-hot-grid > .commerce-product-card')).toHaveCount(6);
  await expect(page.locator('#deals-view .commerce-combo-card')).toHaveCount(0);
});

test('V1 refreshed offers keep voucher amounts, conditions and every action reachable', async ({page}) => {
  await setup(page, singles);
  const offers = [
    {code:'DOP10',kind:'percent',value:10,minimum:50000},
    {code:'GIAM10K',kind:'fixed',value:10000,minimum:80000},
    {code:'SHIPFREE',kind:'shipping',value:20000,minimum:0},
    {code:'MAUUDAIDAICHOHETHONGDOPMART',kind:'fixed',value:1000000,minimum:2500000},
    {code:'DOP20',kind:'percent',value:20,minimum:100000},
    {code:'MAXVALUE',kind:'fixed',value:100000000,minimum:100000000},
  ];
  await page.route('**/api/promotions', r => r.fulfill({json:offers}));
  await page.route('**/api/commerce/partner-voucher-catalog', r => r.fulfill({json:[{
    id:'partner-max',code:'PARTNERMAX',kind:'fixed',value:100000000,minimum:100000000,
    accountLimit:1,startsAt:null,endsAt:null,status:'available',partnerStoreId:'shop-qa',
    issuerName:'Gian hàng QA',storeOpen:true,saved:false,ownUses:0,
  }]}));
  await page.goto('/deals?ui=v1');
  const wallet=page.locator('#deals-vouchers');
  const tickets=wallet.locator('.voucher-ticket');
  await expect(tickets).toHaveCount(7);
  await expect(wallet.locator('[data-voucher-issuer="partner"].voucher-ticket')).toContainText('100.000.000đ');
  await expect(tickets.nth(0)).toContainText('10%');
  await expect(tickets.nth(1)).toContainText('10.000đ');
  await expect(tickets.nth(2)).toContainText('Giảm phí giao');
  await expect(tickets.nth(2)).toContainText('Chỉ món nguyên giá');
  await expect(page.locator('.v1-deals-gift-shelf .deals-prepaid')).toHaveAttribute('href','/prepaid');
  for(const width of [320,375,390,430,431,767,768,1024,1440,1920,2560]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    const controls=page.locator('.v1-deals-list-tools button, #deals-vouchers .btn-save-code, .deals-hero-actions > :is(button,a), .v1-deals-gift-shelf .deals-prepaid');
    for(const control of await controls.all()){
      if(!await control.isVisible())continue;
      await control.scrollIntoViewIfNeeded();
      const rect=await control.boundingBox();
      expect(rect?.height).toBeGreaterThanOrEqual(43.5);
      expect(rect!.x).toBeGreaterThanOrEqual(-1);
      expect(rect!.x+rect!.width).toBeLessThanOrEqual(width+1);
    }
    for(const ticket of await tickets.all()){
      expect(await ticket.evaluate(el=>{
        const value=el.querySelector('.v1-voucher-value')!;
        const val=value.getBoundingClientRect();
        const amount=value.querySelector('strong')!;
        const range=document.createRange();range.selectNodeContents(amount);
        const amountRects=[...range.getClientRects()].filter(r=>r.width>0);
        const amountFits=amountRects.length===1 && amountRects[0].left>=val.left-1 && amountRects[0].right<=val.right+1;
        const summary=el.querySelector('.v1-voucher-summary')!.getBoundingClientRect();
        const button=el.querySelector('button')!.getBoundingClientRect();
        const separated=innerWidth<768 ? summary.bottom<=button.top+1 : summary.right<=button.left+1;
        return amountFits && val.right<=summary.left+1 && separated && el.scrollWidth<=el.clientWidth+1;
      }), 'ticket columns at '+width).toBe(true);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.deals-hero-actions').getByRole('link',{name:'Mã ưu đãi'}).click();
  await expect(page).toHaveURL(/#deals-vouchers$/);
  await wallet.getByRole('button',{name:'Lưu mã DOP10'}).click();
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await page.goto('/deals?ui=v1');
  await page.locator('.deals-hero-actions').getByRole('link',{name:'DOP Gift'}).click();
  await expect(page).toHaveURL(/\/prepaid/);
});

test('V1 active Deals tab opens only relevant contextual links and closes on resize',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await setup(page,singles);
  await page.goto('/deals?ui=v1');
  const nav=page.locator('.mobile-bnav');
  const trigger=nav.getByRole('button',{name:'Menu ưu đãi'});
  const menu=page.getByRole('dialog',{name:'Ưu đãi'});
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link',{name:'Voucher gian hàng liên kết'})).toHaveCount(0);
  await expect(menu.getByRole('link')).toHaveCount(4);
  await page.mouse.click(12,80);
  await expect(menu).toBeHidden();
  await trigger.click();await expect(menu).toBeVisible();
  await page.setViewportSize({width:1440,height:900});
  await expect(menu).toBeHidden();
  await expect(page.locator('.deals-hero-actions .v1-deals-desktop-cta')).toBeVisible();
  await page.setViewportSize({width:320,height:740});
  await trigger.click();await menu.getByRole('link',{name:'Món giảm giá'}).click();
  await expect(page).toHaveURL(/#deals-hot-shelf$/);
  await expect(page.locator('#deals-hot-heading')).toBeFocused();
  await page.reload();await expect(page.locator('#deals-hot-heading')).toBeVisible();
  await page.locator('.mobile-bnav').getByRole('link',{name:'Sản phẩm',exact:true}).click();
  await expect(page).toHaveURL(/\/products/);
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(menu).toBeVisible();
  await expect(page).toHaveURL(/\/products/);
  await menu.getByRole('link',{name:'Tất cả ưu đãi',exact:true}).click();
  await expect(page).toHaveURL(/\/deals/);
});


test('V1 deals and catalog filter and order by the actual displayed unit, with equal mobile card rows',async({page})=>{
  const box='uploads/products/sku-07156/box.webp', pack='uploads/products/sku-07156/packshot.webp';
  const make=(id:string, name:string, packOld:number|null, singlePrice:number, singleOld:number|null, stock:number)=>item(id,name,{
    price:60000,oldPrice:packOld,unit:'Lốc 6 hộp',imagePath:pack,inventory:{quantity:8,availableQuantity:stock},
    units:[
      {id:id+'-pack',productId:id,name:'Lốc 6 hộp',multiplier:6,price:60000,oldPrice:packOld,isDefault:true,sortOrder:0,imagePath:pack},
      {id:id+'-single',productId:id,name:'Hộp 180ml',multiplier:1,price:singlePrice,oldPrice:singleOld,isDefault:false,sortOrder:1,imagePath:box},
    ],
  });
  const rows=[
    make('hidden-sale','Lốc ưu đãi nhưng đã hết tồn quy cách',70000,10000,null,2),
    make('actual-sale','Hộp đang giảm giá',null,8000,10000,2),
    item('plain-sale','Món giảm giá thứ hai',{price:9000,oldPrice:10000,imagePath:box}),
    make('pack-sale','Lốc ưu đãi còn hàng',80000,13000,null,8),
  ];
  await setup(page,rows);
  await page.route('**/uploads/products/sku-07156/**',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+(new URL(route.request().url()).pathname.endsWith('/box.webp')?box:pack),import.meta.url))}));
  for(const width of [320,390,430,1440]){
    await page.setViewportSize({width,height:844});
    await page.goto('/deals?ui=v1');
    const cards=page.locator('#deals-hot-grid > .commerce-product-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.locator('.product-title')).toHaveText([rows[1].name,rows[2].name]);
    await expect(cards.first().locator('.price-now')).toHaveText('8.000đ');
    await expect(cards.first().locator('.product-img')).toHaveAttribute('src',/box\.webp/);
    await page.getByRole('button',{name:/^Sắp xếp ưu đãi:/}).click();
    await page.getByRole('option',{name:'Giá thấp đến cao'}).click();
    await expect(cards.locator('.price-now')).toHaveText(['8.000đ','9.000đ']);
    if(width<768){
      const pair=await cards.evaluateAll(list=>list.slice(0,2).map(el=>({h:el.getBoundingClientRect().height,bottom:el.querySelector('.product-bottom')!.getBoundingClientRect().bottom})));
      expect(Math.abs(pair[0]!.h-pair[1]!.h)).toBeLessThanOrEqual(1);
      // The single add icon and multi-unit picker have a 2px optical baseline difference.
      expect(Math.abs(pair[0]!.bottom-pair[1]!.bottom)).toBeLessThanOrEqual(2);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/products?ui=v1&quick=sale&maxPrice=10000&sort=price-asc');
  const results=page.locator('#catalog-view .product-grid .commerce-product-card');
  await expect(results).toHaveCount(2);
  await expect(results.locator('.price-now')).toHaveText(['8.000đ','9.000đ']);
  await results.first().locator('.product-media').click();
  await expect(page.locator('.pdp25-prices strong')).toHaveText('8.000đ');
});

test('V1 Deals uses the Catalog panel radius, label scale and equal mobile hero actions', async ({page}) => {
  await setup(page, singles);
  await page.goto('/deals?ui=v1');
  const panel = page.locator('.v1-deals-list-panel');
  const empty = page.locator('#deals-vouchers .coupon-strip-empty');
  await expect(panel).toBeVisible();
  await expect(empty).toBeVisible();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({width, height:900});
    const expected = await page.evaluate(() => {
      const sample = document.createElement('div');
      sample.style.fontSize = 'var(--text-label)';
      sample.style.borderRadius = 'var(--v1-task-radius)';
      document.body.append(sample);
      const values = {font:getComputedStyle(sample).fontSize, radius:getComputedStyle(sample).borderTopLeftRadius};
      sample.remove();
      return values;
    });
    await expect(panel).toHaveCSS('border-top-left-radius', width < 768 ? '0px' : expected.radius);
    await expect(empty).toHaveCSS('font-size', expected.font);
    if (width < 768) {
      const actions = await page.locator('.deals-hero-actions .deals-voucher-jump').evaluateAll(links =>
        links.map(link => ({width:link.getBoundingClientRect().width, height:link.getBoundingClientRect().height, scrollWidth:link.scrollWidth, clientWidth:link.clientWidth})));
      expect(actions).toHaveLength(2);
      expect(Math.abs(actions[0]!.width-actions[1]!.width)).toBeLessThanOrEqual(1);
      for (const action of actions) {
        expect(action.height).toBeGreaterThanOrEqual(44);
        expect(action.scrollWidth).toBeLessThanOrEqual(action.clientWidth+1);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  }
});
