import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id:'home-freshness',name:'Snack kiểm tra',price:12000,oldPrice:null,category:'snacks',
  badge:'',isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',
  calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:10},imagePath:null,
};

for(const width of [390,1440])test('Home independently refreshes catalog and promotion snapshots at '+width, async ({page})=>{
  let price=12000, label='Snack', available=true, fail=false;
  const counts={products:0,categories:0,combos:0,promotions:0};
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**', route=>{
    const path=new URL(route.request().url()).pathname.slice(5);
    if(path in counts)counts[path as keyof typeof counts]++;
    if(path==='products')return fail?route.fulfill({status:503,json:{}}):route.fulfill({json:[{...product,price}]});
    if(path==='categories')return route.fulfill({json:[{id:'snacks',name:label}]});
    if(path==='promotions')return fail?route.fulfill({status:503,json:{}}):route.fulfill({json:available?[{code:'P10',kind:'percent',value:10,minimum:10000}]:[]});
    return route.fulfill({json:[]});
  });
  await page.goto('/?ui=v1');
  const shelf=page.locator('#new-shelf'), voucher=page.locator('#home-voucher-break');
  await expect(shelf.locator('.price-now')).toHaveText('12.000đ');
  await expect(voucher).toContainText('P10');
  const prior={...counts};
  price=21000;label='Đồ ăn vặt mới';available=false;
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
  await expect(shelf.locator('.price-now')).toHaveText('21.000đ');
  await expect(page.locator('#categories-bar')).toContainText(label);
  await expect(voucher).toHaveAttribute('data-voucher-status','empty');
  expect(counts).toEqual({products:prior.products+1,categories:prior.categories+1,combos:prior.combos+1,promotions:prior.promotions+1});
  await shelf.locator('.cart-add-btn').click();
  const stepper=shelf.locator('.card-qty-stepper');
  await expect(stepper).toBeVisible();
  fail=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('.commerce214-home-state')).toContainText('Chưa cập nhật được sản phẩm');
  await expect(stepper.locator('.card-qty-btn--plus')).toBeDisabled();
  await expect(stepper.locator('.card-qty-btn').first()).toBeEnabled();
  await stepper.locator('.card-qty-btn').first().click();
  await expect(shelf.locator('.cart-add-btn')).toBeDisabled();
  await expect(voucher).toHaveAttribute('data-voucher-status','error');
  fail=false;available=true;
  await voucher.getByRole('button',{name:'Thử lại'}).click();
  await expect(voucher).toContainText('P10');
  await page.locator('.commerce214-home-state').getByRole('button',{name:'Thử lại'}).click();
  await expect(shelf.locator('.cart-add-btn')).toBeEnabled();
});

test('Home retains legitimate group and voucher entries when product catalogue is empty', async ({page})=>{
  await page.route('**/api/**',route=>route.fulfill({json:[]}));
  await page.goto('/?ui=v1');
  await expect(page.getByText('Chưa có sản phẩm để giới thiệu',{exact:true})).toBeVisible();
  await expect(page.locator('#categories-bar')).toContainText('Chưa có danh mục đang hiển thị');
  await expect(page.locator('#group-order-banner').getByRole('button',{name:'Tạo nhóm'})).toBeVisible();
  await expect(page.locator('#home-voucher-break')).toHaveAttribute('data-voucher-status','empty');
});

test('Home clears advertised voucher at exact expiry without waiting for periodic refresh',async({page})=>{
  await page.clock.install();
  const endsAt=new Date(Date.now()+10_000).toISOString();
  let calls=0;
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({json:path==='/api/products'?[product]:path==='/api/promotions' && ++calls===1?[{code:'END',kind:'percent',value:10,minimum:10000,endsAt}]:[]});
  });
  await page.goto('/?ui=v1');
  const voucher=page.locator('#home-voucher-break');
  await expect(voucher).toContainText('END');
  await page.clock.fastForward(11000);
  await expect(voucher).toHaveAttribute('data-voucher-status','empty');
  await expect(voucher).not.toContainText('END');
  expect(calls).toBeGreaterThanOrEqual(2);
});

test('Home visible poll refreshes once per interval and stops after leaving Home',async({page})=>{
  await page.clock.install();
  let calls=0;
  let price=12000;
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products'){calls++;return route.fulfill({json:[{...product,price}]});}
    return route.fulfill({json:[]});
  });
  await page.goto('/?ui=v1');
  const shelf=page.locator('#new-shelf');
  await expect(shelf.locator('.price-now')).toHaveText('12.000đ');
  const initial=calls;price=25000;
  await page.clock.fastForward(26_000);
  await expect(shelf.locator('.price-now')).toHaveText('25.000đ');
  expect(calls).toBe(initial+1);
  // Navigate via app router, then count only further background requests.
  // Catalog owns its own independent 25s poll. Leave for Gift instead
  // so any later catalogue/cart reads would genuinely originate from Home.
  await page.locator('#home-voucher-break a[href^="/prepaid"]').first().click();
  await expect(page).toHaveURL(/\/prepaid/);
  await expect(page.locator('#storefront-view')).toHaveCount(0);
  await page.waitForTimeout(100);
  const left=calls;
  await page.clock.fastForward(55_000);
  expect(calls).toBe(left);
});

test('Home community retains authorized stale board snapshot, but discards it on permission denial',async({page})=>{
  const now=Date.now();
  const entries=[{id:'public',title:'Tin nội bộ đã xác nhận',type:'Cần bán',author:'Đồng nghiệp',created:now-500,until:now+86400000,ended:false,expired:false,likeCount:1,commentCount:0}];
  let boardStatus=200;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds'))return route.fulfill({status:boardStatus,json:boardStatus===200?{entries,mine:[],hiddenCount:0}:{}});
    return route.fulfill({json:path==='/api/products'?[product]:path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');
  await board.scrollIntoViewIfNeeded();
  await expect(board).toContainText('Tin nội bộ đã xác nhận');
  boardStatus=503;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(board).toContainText('Chưa cập nhật được bảng tin');
  await expect(board).toContainText('Tin nội bộ đã xác nhận');
  boardStatus=403;
  await board.getByRole('button',{name:'Thử lại'}).click();
  await expect(board).not.toContainText('Tin nội bộ đã xác nhận');
});

test('HOME-01 narrow viewport keeps extreme price, long labels and retry controls reachable',async({page})=>{
  let failed=false;
  const long='Món ăn vặt siêu dài '.repeat(10);
  const large={...product,name:long,price:1_000_000_000,oldPrice:1_300_000_000,inventory:{quantity:999,availableQuantity:999}};
  await page.setViewportSize({width:320,height:568});
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products')return route.fulfill({status:failed?503:200,json:failed?{}:[large]});
    if(path==='/api/categories')return route.fulfill({json:[{id:'snacks',name:long}]});
    return route.fulfill({json:path==='/api/promotions'?[{code:'DOP_HOME_LONG_CODE_2026_123456789',kind:'percent',value:10,minimum:100000}]:[]});
  });
  await page.goto('/?ui=v1');
  await expect(page.locator('#sale-shelf .price-now')).toHaveText('1.000.000.000đ');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const amount=page.locator('#sale-shelf .price-now');
  expect(await amount.evaluate(el=>el.getBoundingClientRect().right<=el.closest('.product-bottom')!.getBoundingClientRect().right+1)).toBe(true);
  failed=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('.commerce214-home-state')).toContainText('Chưa cập nhật được sản phẩm');
  await expect(page.locator('#sale-shelf .cart-add-btn')).toBeDisabled();
  await expect(page.locator('.commerce214-home-state').getByRole('button',{name:'Thử lại'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('HOME-01 first-load Mood slot stays below Group Order while the catalog is delayed',async({page})=>{
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve});
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products'){await pending;return route.fulfill({json:[product,{...product,id:'drink',category:'drinks',name:'Nước uống'}]});}
    return route.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'}]:[]});
  });
  await page.goto('/?ui=v1',{waitUntil:'domcontentloaded'});
  const mood=page.locator('#home-mood');
  try {
    await expect(mood).toContainText('Đang tải gợi ý…');
    await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeDisabled();
    await expect(page.locator('#categories-bar .catalog-quick-links a[href="#home-mood"]')).toBeVisible();
    await expect(page.locator('#new-shelf')).toBeAttached();
    const order=await page.locator('.commerce-home').evaluate(el=>Array.from(el.children).map(c=>c.id));
    expect(order.indexOf('new-shelf')).toBeLessThan(order.indexOf('group-order-banner'));
    expect(order.indexOf('group-order-banner')).toBeLessThan(order.indexOf('home-mood'));
  }finally{release();}
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('R3-03 a failed voucher refresh invalidates its timer even when the tab is hidden',async({page})=>{
  await page.clock.install();
  const endsAt=new Date(Date.now()+10_000).toISOString();
  let fail=false;
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/promotions')return fail?route.fulfill({status:503,json:{}}):route.fulfill({json:[{code:'SOON',kind:'percent',value:10,minimum:10000,endsAt}]});
    return route.fulfill({json:path==='/api/products'?[product]:[]});
  });
  await page.goto('/?ui=v1');const voucher=page.locator('#home-voucher-break');
  await expect(voucher).toContainText('SOON');
  fail=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(voucher).toHaveAttribute('data-voucher-status','error');
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));
  await page.clock.fastForward(11_000);
  await expect(voucher).toHaveAttribute('data-voucher-status','error');
  await expect(voucher.getByRole('button',{name:'Thử lại'})).toBeVisible();
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:false}));
  await voucher.getByRole('button',{name:'Thử lại'}).click();
  await expect(voucher).toHaveAttribute('data-voucher-status','error');
  fail=false;
  await voucher.getByRole('button',{name:'Thử lại'}).click();
  // The expired offer must never be advertised even if the response contains it.
  await expect(voucher).toHaveAttribute('data-voucher-status','empty');
  await expect(voucher).not.toContainText('SOON');
});

test('R3-05 Home blocks combo increase when its independent snapshot fails or disagrees',async({page})=>{
  const a={...product,id:'qa-a',name:'Snack A'},b={...product,id:'qa-b',name:'Snack B'};
  const combo:Product={...product,id:'combo:qa-home',name:'Combo QA độc lập',price:22000,category:'combo',isNew:false,
    comboItems:[{productId:a.id,qty:1},{productId:b.id,qty:1}]};
  let mode:'ok'|'fail'|'malformed'|'mismatch'|'slow'='ok';
  let releaseSlow!:()=>void;const slow=new Promise<void>(resolve=>{releaseSlow=resolve});
  const definition={id:'qa-home',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems};
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/combos'){
      if(mode==='slow')await slow;
      if(mode==='fail')return route.fulfill({status:503,json:{}});
      if(mode==='malformed')return route.fulfill({json:[{...definition,itemsResolved:{invalid:true}}]});
      return route.fulfill({json:[mode==='mismatch'?{...definition,items:[{productId:a.id,qty:2},{productId:b.id,qty:1}]}:definition]});
    }
    return route.fulfill({json:path==='/api/products'?[a,b,combo]:[]});
  });
  await page.setViewportSize({width:1440,height:900});await page.goto('/?ui=v1');
  const card=page.locator('#combo-shelf .commerce-product-card').first();
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  await card.locator('.cart-add-btn').click();
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  const refresh=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
  mode='fail';await refresh();
  await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
  await expect(page.locator('.commerce214-stale').filter({hasText:'thành phần combo'})).toBeVisible();
  await expect(page.locator('#new-shelf .cart-add-btn').first()).toBeEnabled();
  // Header search must use the same guard while Home is active, not a different add path.
  const search=page.getByRole('searchbox',{name:'Tìm sản phẩm'});await search.fill('Combo QA');
  const row=page.locator('#commerce28-search-suggestions .v1-search-result-row').filter({hasText:combo.name});
  await expect(row.locator('.card-qty-btn--plus')).toBeDisabled();
  await search.press('Escape');
  await expect(card.locator('.card-qty-btn').first()).toBeEnabled();
  await card.locator('.card-qty-btn').first().click();await expect(card.locator('.cart-add-btn')).toBeDisabled();
  mode='malformed';
  const malformed=page.waitForResponse(r=>r.url().endsWith('/api/combos'));
  await refresh();await (await malformed).finished();
  await expect(page.locator('.commerce214-stale').filter({hasText:'Chưa cập nhật được thành phần combo'})).toBeVisible();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  mode='mismatch';
  const mismatch=page.waitForResponse(r=>r.url().endsWith('/api/combos'));
  await page.locator('.commerce214-stale').filter({hasText:'Chưa cập nhật được thành phần combo'}).getByRole('button',{name:'Thử lại'}).click();
  await (await mismatch).finished();
  await expect(page.locator('.commerce214-stale').filter({hasText:'Thành phần combo vừa thay đổi'})).toBeVisible();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  mode='ok';await page.locator('.commerce214-stale').filter({hasText:'Thành phần combo vừa thay đổi'}).getByRole('button',{name:'Thử lại'}).click();
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  await expect(page.locator('.commerce214-stale').filter({hasText:'Thành phần combo vừa thay đổi'})).toHaveCount(0);
  mode='slow';const started=page.waitForRequest(r=>r.url().endsWith('/api/combos'));
  await refresh();await started;
  try {
    await expect(card.locator('.cart-add-btn')).toBeDisabled();
    await expect(page.locator('#new-shelf .cart-add-btn').first()).toBeEnabled();
  }finally{releaseSlow();}
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
});

const qaUnit=(id:string,multiplier:number,isDefault:boolean)=>({id,productId:product.id,name:multiplier===1?'Gói lẻ':'Lốc '+multiplier+' gói',multiplier,price:12000*multiplier,oldPrice:null,imagePath:null,isDefault,sortOrder:multiplier});
const guestRow=(id:string,unitId:string|undefined,multiplier:number,qty=1)=>({id,productId:product.id,unitId,unitMultiplier:multiplier,unitPrice:12000*multiplier,qty,stock:10,checked:true});
const readHomeGuest=(page:import('@playwright/test').Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
for(const width of [390,1440])test('H5-01 canonical aliases cannot exceed current physical stock at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const pack=qaUnit('pack',4,true);
  const rows=[guestRow(product.id,undefined,2),guestRow(product.id+':pack','pack',4)];
  await page.addInitScript(rows=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows)),rows);
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[{...product,units:[pack],inventory:{quantity:10,availableQuantity:10}}]:[]}));
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.card-qty-stepper')).toContainText('2');
  await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
  expect(await readHomeGuest(page)).toHaveLength(2);
  await card.locator('.card-qty-btn').first().click();
  await expect(card.locator('.card-qty-stepper')).toContainText('1');
  await expect(card.locator('.card-qty-btn--plus')).toBeEnabled();
  await card.locator('.card-qty-btn--plus').click();
  await expect(card.locator('.card-qty-stepper')).toContainText('2');
  // The stepper is optimistic; wait for the exact committed guest basket, not just its rendered digit.
  await expect.poll(async()=> (await readHomeGuest(page)).reduce((sum:number,row:{qty:number})=>sum+row.qty*4,0)).toBe(8);
});

test('H5-02 variant picker uses the current multiplier (including after stock changes)',async({page})=>{
  const rows=[guestRow(product.id+':one','one',1),guestRow(product.id+':pack','pack',2)];
  let multiplier=4;
  await page.addInitScript(rows=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows)),rows);
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[{...product,units:[qaUnit('one',1,true),qaUnit('pack',multiplier,false)],inventory:{quantity:5,availableQuantity:5}}]:[]}));
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await card.locator('.card-unit-summary').click();
  const picker=card.getByRole('dialog',{name:/Chọn quy cách/});
  const row=picker.locator('.card-unit-option').filter({hasText:'Gói lẻ'});
  await expect(row.locator('.card-qty-btn--plus')).toBeDisabled();
  multiplier=2;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(row.locator('.card-qty-btn--plus')).toBeEnabled();
  await row.locator('.card-qty-btn--plus').click();
  await expect(row.locator('.card-qty-value')).toHaveText('2');
  expect((await readHomeGuest(page)).reduce((sum:number,row:{qty:number,unitId:string})=>sum+row.qty*(row.unitId==='pack'?2:1),0)).toBe(4);
});

for(const width of [320,390,430,1440])test('H5-03 sold-out selected product retains a safe cart review link at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  let stock=5;
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[{...product,inventory:{quantity:stock,availableQuantity:stock}}]:[]}));
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await card.locator('.cart-add-btn').click();
  await expect(card.locator('.card-qty-stepper')).toBeVisible();
  stock=0;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(card).toHaveClass(/commerce-sold-out/);
  const review=card.getByRole('link',{name:/Kiểm tra giỏ/});
  await expect(review).toBeVisible();
  await expect(review).toHaveAttribute('href','/cart');
  await expect(card.locator('.cart-add-btn')).not.toBeVisible();
  expect(await readHomeGuest(page)).toHaveLength(1);
});

test('H5-04 malformed catalog nested rows preserve last good snapshot and retry',async({page})=>{
  let bad=true;
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[bad?{...product,units:[null]}:product]:[]}));
  await page.goto('/?ui=v1');
  const state=page.locator('.commerce214-home-state');
  await expect(state.getByRole('button',{name:'Thử lại'})).toBeVisible();
  bad=false;await state.getByRole('button',{name:'Thử lại'}).click();
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  bad=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(state.getByRole('button',{name:'Thử lại'})).toBeVisible();
  await expect(card).toBeVisible();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  bad=false;await state.getByRole('button',{name:'Thử lại'}).click();
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('H5-05 malformed linked seller preview preserves stale read-only display and retry',async({page})=>{
  let bad=false;const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const sellerProduct={...product,id:'seller-sku',name:'Món quầy QA',partnerStoreId:'seller-qa',inventory:{quantity:5,availableQuantity:5},units:[{...qaUnit('one',1,true),productId:'seller-sku'}]};
  const seller={id:'seller-qa',name:'Gian hàng QA',isOpenNow:true,status:'ACTIVE',availability:'open',themeTone:'green',activeProductCount:1,inStockProductCount:1,availableProductCount:1};
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({json:path==='/api/partner-stores'?[{...seller,previewProducts:bad?[null]:[sellerProduct]}]:path==='/api/products'?[product,sellerProduct]:[]});
  });
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community');
  await market.scrollIntoViewIfNeeded();
  await expect(market.getByText('Món quầy QA',{exact:true}).first()).toBeVisible();
  bad=true;await page.waitForTimeout(5200);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(market).toContainText('Chưa cập nhật được món từ gian hàng');
  await expect(market.getByText('Món quầy QA',{exact:true}).first()).toBeVisible();
  await expect(market.locator('.cart-add-btn').first()).toBeDisabled();
  bad=false;await market.getByRole('button',{name:'Thử lại'}).click();
  await expect(market).not.toContainText('Chưa cập nhật được món từ gian hàng');
  expect(errors).toEqual([]);
});

for(const width of [320,390,1440])test('H7-01 malformed category snapshot preserves last good tiles and retry at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  let categories:unknown=[null];
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill({json:path==='/api/categories'?categories:path==='/api/products'?[product]:[]});
  });
  await page.goto('/?ui=v1');
  const root=page.locator('#categories-bar');
  await expect(root.getByText('Chưa tải được danh mục')).toBeVisible();
  categories=[{id:'snacks',name:'Danh mục QA'}];
  await root.getByRole('button',{name:'Thử lại'}).click();
  await expect(root.getByText('Danh mục QA',{exact:true})).toBeVisible();
  for(const malformed of [[null],[{id:123,name:'Invalid'}],[{id:'x',name:'A'},{id:'x',name:'B'}]]){
    categories=malformed;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(root.getByText('Chưa cập nhật được danh mục.')).toBeVisible();
    await expect(root.getByText('Danh mục QA',{exact:true})).toBeVisible();
    categories=[{id:'snacks',name:'Danh mục QA'}];await root.getByRole('button',{name:'Thử lại'}).click();
    await expect(root.getByRole('button',{name:'Thử lại'})).toHaveCount(0);
    // Error text clears when the retry starts, not when the new snapshot arrives.
    await expect(root).toHaveAttribute('aria-busy','false');
    await expect(root.getByText('Danh mục QA',{exact:true})).toBeVisible();
  }
  categories=[];await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(root).toContainText('Chưa có danh mục đang hiển thị');
  expect(errors).toEqual([]);
});

test('H7-02 invalid voucher terms never advertise, fixed and empty remain valid',async({page})=>{
  const good={code:'GOOD',kind:'percent',value:20,minimum:10000};
  let rows:unknown=[{...good,minimum:-10000}];
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/promotions'?rows:[]}));
  await page.goto('/?ui=v1');
  const banner=page.locator('#home-voucher-break');
  await expect(banner).toHaveAttribute('data-voucher-status','error');
  await expect(banner).not.toContainText('-10.000đ');
  for(const invalid of [{...good,minimum:'10000'},{...good,value:101},{...good,endsAt:'invalid'}]){
    rows=[invalid];await banner.getByRole('button',{name:'Thử lại'}).click();
    await expect(banner).not.toHaveAttribute('aria-busy','true');
    await expect(banner).toHaveAttribute('data-voucher-status','error');
    await expect(banner).not.toContainText('GOOD');
  }
  rows=[{...good,kind:'fixed',value:10000}];await banner.getByRole('button',{name:'Thử lại'}).click();
  await expect(banner).toHaveAttribute('data-voucher-status','available');
  await expect(banner.locator('.deals-voucher-ticket strong')).toHaveCount(0);
  rows=[good];await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(banner).toContainText('GOOD');
  rows=[];await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(banner).toHaveAttribute('data-voucher-status','empty');
});

const boardFixture=(now:number,id='qa-post',until=now+86400000)=>({id,title:'Tin '+id,type:'Cần bán',author:'Đồng nghiệp',created:now-1000,until,ended:false,expired:false,likeCount:1,commentCount:2});
for(const width of [390,1440])test('H7-03 malformed board data cannot replace last good authorized preview at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const post=boardFixture(Date.now());
  let entries:unknown=[post];let boardStatus=200;
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return path.endsWith('/classifieds')?route.fulfill({status:boardStatus,json:{entries,mine:[],hiddenCount:0}}):route.fulfill({json:path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  await expect(board.getByText(post.title,{exact:true})).toBeVisible();
  for(const malformed of [[{...post,author:42}],[{...post,id:123},{...post,id:456}],[post,post],[{...post,likeCount:'1'}]]){
    entries=malformed;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(board.getByText('Chưa cập nhật được bảng tin.')).toBeVisible();
    await expect(board.getByText(post.title,{exact:true})).toBeVisible();
    entries=[post];await board.getByRole('button',{name:'Thử lại'}).click();
    await expect(board.getByRole('button',{name:'Thử lại'})).toHaveCount(0);
  }
  boardStatus=403;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(board.getByText(post.title,{exact:true})).toHaveCount(0);
  await expect(board.getByRole('button',{name:'Thử lại'})).toBeVisible();
  boardStatus=200;entries=[];await board.getByRole('button',{name:'Thử lại'}).click();
  await expect(board).toContainText('Chưa có tin đang hiển thị');
  expect(errors).toEqual([]);
});

test('H7-04 board expiry hides each post on time even when later fetches fail',async({page})=>{
  await page.clock.install();
  const now=Date.now(),first=boardFixture(now,'one',now+10_000),second=boardFixture(now,'two',now+15_000);
  let fail=false;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds'))return fail?route.fulfill({status:503,json:{}}):route.fulfill({json:{entries:[first,second],mine:[],hiddenCount:0}});
    return route.fulfill({json:path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  await expect(board.getByText(first.title,{exact:true})).toBeVisible();
  await expect(board.getByText(second.title,{exact:true})).toBeVisible();
  fail=true;await page.clock.fastForward(11_000);
  await expect(board.getByText(first.title,{exact:true})).toHaveCount(0);
  await expect(board.getByText(second.title,{exact:true})).toBeVisible();
  await page.clock.fastForward(6_000);
  await expect(board.getByText(second.title,{exact:true})).toHaveCount(0);
  await expect(board.getByRole('button',{name:'Thử lại'})).toBeVisible();
});

for(const width of [390,1440])test('H7-05 stale market clearly distinguishes unconfirmed stock and permits cart review at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  let failed=false,closed=false,slow=false,release:(()=>void)|undefined;
  const sellerProduct={...product,id:'seller-sku',name:'Món quầy QA',partnerStoreId:'seller-qa',inventory:{quantity:5,availableQuantity:5},units:[{...qaUnit('one',1,true),productId:'seller-sku'}]};
  const seller={id:'seller-qa',name:'Gian hàng QA',isOpenNow:true,status:'ACTIVE',availability:'open',themeTone:'green',activeProductCount:1,inStockProductCount:1,availableProductCount:1};
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/partner-stores'){
      if(slow)await new Promise<void>(resolve=>release=resolve);
      return failed?route.fulfill({status:503,json:{}}):route.fulfill({json:[{...seller,isOpenNow:!closed,availability:closed?'paused':'open',previewProducts:[sellerProduct]}]});
    }
    return route.fulfill({json:path==='/api/products'?[sellerProduct]:[]});
  });
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community');await market.scrollIntoViewIfNeeded();
  const card=market.locator('.commerce-product-card').first();
  await expect(market.locator('.community-stall-kicker')).toHaveText('ĐANG NHẬN ĐƠN');
  await expect(card.locator('.card-stock-on-stage')).toBeVisible();
  await card.locator('.cart-add-btn').click();
  await expect(card.locator('.card-qty-stepper')).toBeVisible();
  failed=true;slow=true;await page.waitForTimeout(5200);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(market.locator('.community-stall-kicker')).toHaveText('ĐANG XÁC MINH');
  await expect(card.locator('.card-stock-on-stage')).toHaveCount(0);
  await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
  await expect.poll(()=>typeof release).toBe('function');
  release!();slow=false;
  await expect(market.locator('.community-stall-kicker')).toHaveText('CHƯA XÁC NHẬN');
  await expect(card.locator('.card-qty-btn').first()).toBeEnabled();
  await card.locator('.card-qty-btn').first().click();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  failed=false;await market.getByRole('button',{name:'Thử lại'}).click();
  await expect(market.locator('.community-stall-kicker')).toHaveText('ĐANG NHẬN ĐƠN');
  await expect(card.locator('.card-stock-on-stage')).toBeVisible();
  failed=true;await page.waitForTimeout(5200);await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(market.getByRole('button',{name:'Thử lại'})).toBeVisible();
  failed=false;closed=true;await market.getByRole('button',{name:'Thử lại'}).click();
  await expect(market.locator('.commerce-product-card')).toHaveCount(0);
  await expect(market).not.toContainText('ĐANG NHẬN ĐƠN');
});

test('H7-04 hidden board expires locally without a fetch and refreshes on visibility',async({page})=>{
  await page.clock.install();
  const now=Date.now(),post=boardFixture(now,'hidden',now+10_000);
  let reads=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds')){reads++;return route.fulfill({json:{entries:[post],mine:[],hiddenCount:0}});}
    return route.fulfill({json:path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  await expect(board.getByText(post.title,{exact:true})).toBeVisible();
  const initialReads=reads;
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));
  await page.clock.fastForward(11_000);
  await expect(board.getByText(post.title,{exact:true})).toHaveCount(0);
  expect(reads).toBe(initialReads);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
  await expect.poll(()=>reads).toBe(initialReads+1);
  await expect(board.getByText(post.title,{exact:true})).toHaveCount(0);
});

for(const width of [390,1440])test('H9-05 Home card and quick search never assert stale stock at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  let failed=false;
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    return path==='/api/products'&&failed?route.fulfill({status:503,json:{}}):route.fulfill({json:path==='/api/products'?[{...product,inventory:{quantity:5,availableQuantity:5}}]:[]});
  });
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.card-stock-on-stage')).toBeVisible();
  failed=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  const state=page.locator('.commerce214-home-state');
  await expect(state).toContainText('Chưa cập nhật được sản phẩm');
  await expect(card.locator('.card-stock-on-stage')).toHaveCount(0);
  const mobile=page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'});
  if(await mobile.isVisible())await mobile.click();
  const search=page.locator('input[type=search]').filter({visible:true}).first();
  if(await search.count())await search.fill(product.name);
  else await page.locator('input[placeholder*="Tìm"]').filter({visible:true}).first().fill(product.name);
  const row=page.locator('.v1-search-result-row').first();
  await expect(row.locator('.v1-search-badge')).toHaveText('Chưa xác nhận');
  await expect(row.locator('.v1-search-quick-add')).toBeDisabled();
  failed=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(row.locator('.v1-search-badge')).toHaveText('Còn hàng');
  await expect(row.locator('.v1-search-quick-add')).toBeEnabled();
  await expect(card.locator('.card-stock-on-stage')).toBeVisible();
});

for (const width of [320,390,430,1440]) {
  test('H11-01/02 Home headlines never promise stale Deals or unverified Combo savings at '+width, async({page})=>{
    await page.setViewportSize({width,height:900});
    const a={...product,id:'a',price:12000,oldPrice:16000,homeShelf:'sale'}, b={...product,id:'b'};
    const combo={...product,id:'combo:qa',category:'combo',price:18000,oldPrice:26000,comboItems:[{productId:'a',qty:1},{productId:'b',qty:1}]};
    const def={id:'qa',name:'QA combo',comboPrice:18000,isActive:true,status:'active',items:combo.comboItems};
    let failProducts=false,failCombos=false;
    await page.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/api/products')return failProducts?route.fulfill({status:503,json:{}}):route.fulfill({json:[a,b,combo]});
      if(path==='/api/combos')return failCombos?route.fulfill({status:503,json:{}}):route.fulfill({json:[def]});
      return route.fulfill({json:[]});
    });
    await page.goto('/?ui=v1');
    const deal=page.locator('#sale-shelf .home-band-copy'),combos=page.locator('#combo-shelf .home-band-copy');
    await expect(deal).toContainText('Giảm đến 25% hôm nay');
    await expect(combos).toContainText('Tiết kiệm đến 30%');
    failCombos=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(combos).toContainText('Đang xác minh ưu đãi combo.');
    await expect(page.locator('#combo-shelf .cart-add-btn')).toBeDisabled();
    await expect(deal).toContainText('Giảm đến 25% hôm nay');
    failProducts=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(deal).toContainText('Đang xác minh ưu đãi');
    await expect(page.locator('#sale-shelf .cart-add-btn')).toBeDisabled();
    failProducts=false;failCombos=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect(deal).toContainText('Giảm đến 25% hôm nay');
    await expect(combos).toContainText('Tiết kiệm đến 30%');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  });
  test('H11-03 Home guest draft survives auth, never submits implicitly at '+width, async({page})=>{
    await page.setViewportSize({width,height:900});
    const posts:unknown[]=[];
    await page.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/api/customer/login')return route.fulfill({json:{token:'fixture-token'}});
      if(path==='/api/commerce/profile')return route.fulfill({json:{id:route.request().headers().authorization==='Bearer other-token'?'other-owner':'fixture-owner',name:'QA',email:'fixture@example.test'}});
      if(path==='/api/commerce/group-orders'&&route.request().method()==='POST'){posts.push(route.request().postDataJSON());return route.fulfill({json:{inviteCode:'fixture-room'}});}
      return route.fulfill({json:path==='/api/products'?[product]:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
    });
    await page.goto('/?ui=v1');
    const banner=page.locator('#group-order-banner'),name=banner.locator('#home-group-name'),duration=banner.getByRole('button',{name:/Thời gian mở nhóm:/});
    await banner.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
    await expect(name).toHaveAttribute('aria-invalid','true');
    expect(new URL(page.url()).pathname).toBe('/');
    await name.fill('Team QA Marketing');await duration.click();await page.getByRole('option',{name:'Mở 60 phút'}).click();
    await banner.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/login'&&url.searchParams.get('redirect')==='/#group-order-banner');
    expect(posts).toHaveLength(0);
    await page.goBack();
    await expect(name).toHaveValue('Team QA Marketing');await expect(duration).toContainText('60 phút');
    await banner.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
    const form=page.locator('#login-view .v1-login-card');
    await form.locator('#auth-contact').fill('fixture@example.test');
    await form.locator('#auth-pass').fill('valid-fixture-password');
    await form.getByRole('button',{name:'Đăng nhập',exact:true}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/'&&url.hash==='#group-order-banner');
    await expect(name).toHaveValue('Team QA Marketing');await expect(duration).toContainText('60 phút');
    await page.reload();await expect(name).toHaveValue('Team QA Marketing');await expect(duration).toContainText('60 phút');
    expect(posts).toHaveLength(0);
    const draft=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('dopmart.home.group.draft.v1')||'{}'));
    expect(draft.owner).toBe('fixture-owner');
    // Exercise real cross-tab auth replacement. The app itself reloads on a
    // storage event; a simultaneous manual page.reload races that navigation
    // and can abort the test without proving anything about draft isolation.
    const authTab=await page.context().newPage();
    await authTab.route('**/h11-account-switch',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Account switch fixture</title>'}));
    await authTab.goto('/h11-account-switch');
    try{
      const switchAccount=async(token:string)=>{
        const navigation=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
        await authTab.evaluate(value=>localStorage.setItem('dop_customer_access_token',value),token);
        await navigation;await page.waitForLoadState('domcontentloaded');
      };
      await switchAccount('other-token');await expect(name).toHaveValue('');await expect(duration).toContainText('30 phút');expect(posts).toHaveLength(0);
      await switchAccount('fixture-token');await expect(name).toHaveValue('Team QA Marketing');await expect(duration).toContainText('60 phút');
    }finally{await authTab.close();}
    await banner.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
    await expect(page).toHaveURL(/group-order\/fixture-room/);expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({name:'Team QA Marketing',durationMinutes:60});
  });
  test('H11-04 queued invalidation during pending Home reads triggers one trailing refresh at '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    const counts={products:0,promotions:0}; let price=12000,available=true,hold=false;
    let release!:()=>void;const gate=new Promise<void>(r=>release=r);
    await page.route('**/api/**',async route=>{
      const path=new URL(route.request().url()).pathname.slice(5);
      if(path==='products'||path==='promotions'){
        counts[path]++;
        const json=path==='products'?[{...product,price}]:available?[{code:'Q10',kind:'percent',value:10,minimum:0}]:[];
        if(hold)await gate;
        return route.fulfill({json});
      }
      return route.fulfill({json:[]});
    });
    await page.goto('/?ui=v1');
    const priceLabel=page.locator('#new-shelf .price-now'),voucher=page.locator('#home-voucher-break');
    await expect(priceLabel).toHaveText('12.000đ');await expect(voucher).toContainText('Q10');
    await expect(voucher).not.toHaveAttribute('aria-busy','true');
    const baseline={...counts};hold=true;
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await expect.poll(()=>counts).toEqual({products:baseline.products+1,promotions:baseline.promotions+1});
    price=21000;available=false;
    await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));});
    hold=false;release();
    await expect(priceLabel).toHaveText('21.000đ');await expect(voucher).toHaveAttribute('data-voucher-status','empty');
    await expect(voucher).not.toContainText('Q10');
    expect(counts).toEqual({products:baseline.products+2,promotions:baseline.promotions+2});
  });
  test('H11-05 corrupted create success keeps original room key until explicit Home retry at '+width,async({page},testInfo)=>{
    await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-token'));
    const posts:unknown[]=[];let release!:()=>void;const gate=new Promise<void>(r=>release=r);
    await page.route('**/api/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/api/commerce/profile')return route.fulfill({json:{id:'fixture-owner',name:'QA',email:'fixture@example.test'}});
      if(path==='/api/commerce/group-orders'&&route.request().method()==='POST'){
        posts.push(route.request().postDataJSON());if(posts.length===1)await gate;
        return route.fulfill({json:posts.length===1?{}:{inviteCode:'same-room'}});
      }
      return route.fulfill({json:path==='/api/products'?[product]:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
    });
    await page.goto('/?ui=v1');
    const banner=page.locator('#group-order-banner'),name=banner.locator('#home-group-name');
    await name.fill('Team QA');
    const create=banner.locator('.group-banner-cta');await expect(create).toBeEnabled();await create.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);
    const before=(await create.boundingBox())!.width;
    try{
      await create.click();await expect(create).toHaveAttribute('data-phase','pending');await expect(create).toBeDisabled();
      await expect.poll(()=>posts.length).toBe(1);await create.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click()});
      expect(posts).toHaveLength(1);expect(Math.abs((await create.boundingBox())!.width-before)).toBeLessThanOrEqual(1);
      await page.screenshot({path:testInfo.outputPath('home-group-pending-'+width+'.png')});
    }finally{release()}
    // Smart button uses the compact recovery label; assert the real semantic state as well.
    const retry=banner.getByRole('button',{name:'Kiểm tra',exact:true});
    await expect(retry).toHaveAttribute('data-phase','recovery');
    await expect(retry).toBeVisible();await expect(name).toBeDisabled();expect(posts).toHaveLength(1);
    await expect.poll(()=>retry.locator('.dop-action-copy').evaluate((el:HTMLElement)=>el.style.transform||el.style.opacity||el.style.visibility)).toBe('');
    expect(Math.abs((await retry.boundingBox())!.width-before)).toBeLessThanOrEqual(1);
    await page.screenshot({path:testInfo.outputPath('home-group-recovery-'+width+'.png')});
    await page.reload();await expect(retry).toBeVisible();await expect(name).toHaveValue('Team QA');expect(posts).toHaveLength(1);
    await retry.click();await expect(page).toHaveURL(/group-order\/same-room/);
    expect(posts).toHaveLength(2);expect(posts[1]).toEqual(posts[0]);
  });
}

// Capture an earlier public or office-only response, then invalidate it while
// it is in flight. The trailing request must run immediately, not at the next poll.
for (const width of [390,1440]) for (const kind of ['market','board'] as const) {
  test('H13 community '+kind+' coalesces pending invalidation and respects visibility at '+width, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.clock.install();
    if(kind==='board')await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
    const sellerProduct={...product,id:'seller-h13',name:'Món quầy H13',partnerStoreId:'seller-h13-store',inventory:{quantity:5,availableQuantity:5},units:[{...qaUnit('one',1,true),productId:'seller-h13'}]};
    const seller={id:'seller-h13-store',name:'Gian hàng H13',isOpenNow:true,status:'ACTIVE',availability:'open',themeTone:'green',activeProductCount:1,inStockProductCount:1,availableProductCount:1};
    const post=boardFixture(Date.now(),'h13-removed');
    let reads=0,mutations=0,old=true;
    const release: (()=>void)[]=[];
    await page.route('**/api/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(route.request().method()!=='GET' && (path.includes('/cart')||path.endsWith('/classifieds')))mutations++;
      if(path===(kind==='market'?'/api/partner-stores':'/api/commerce/classifieds')){
        const n=++reads;
        const snapshot=kind==='market'?[{...seller,isOpenNow:old,availability:old?'open':'paused',previewProducts:old?[sellerProduct]:[]}]:{entries:old?[post]:[],mine:[],hiddenCount:0};
        if(n<=2)await new Promise<void>(resolve=>release[n-1]=resolve);
        return route.fulfill({json:snapshot});
      }
      return route.fulfill({json:path==='/api/products'?[sellerProduct]:path.endsWith('/profile')?{id:'h13-owner',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
    });
    await page.goto('/?ui=v1');
    const block=page.locator(kind==='market'?'#home-market-community':'#home-classifieds-community');
    await block.scrollIntoViewIfNeeded();
    await expect.poll(()=>typeof release[0]).toBe('function');
    old=false;
    // Multiple signals should schedule just one trailing read.
    await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
    const hidden=width===390;
    if(hidden)await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));
    const firstResponse=page.waitForResponse(r=>new URL(r.url()).pathname===(kind==='market'?'/api/partner-stores':'/api/commerce/classifieds'));
    release[0]!();
    await (await firstResponse).finished();
    await page.clock.fastForward(200);
    if(hidden)expect(reads).toBe(1);
    else await expect.poll(()=>typeof release[1]).toBe('function');
    if(kind==='market'){
      await expect(block.locator('.community-stall-kicker').first()).not.toContainText('ĐANG NHẬN ĐƠN');
      await expect(block.locator('.cart-add-btn').first()).toBeDisabled();
    }else await expect(block.getByText(post.title,{exact:true})).toHaveCount(0);
    if(hidden)await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
    await expect.poll(()=>typeof release[1]).toBe('function');
    expect(reads).toBe(2);
    release[1]!();
    if(kind==='market'){
      await expect(block.locator('.commerce-product-card')).toHaveCount(0);
      await expect(block).not.toContainText('ĐANG NHẬN ĐƠN');
    }else await expect(block).toContainText('Chưa có tin đang hiển thị');
    await page.clock.fastForward(1000);
    expect(reads).toBe(2);
    // No reads after unmount, even with the next poll and resume.
    if(kind==='market') {
      const signIn=page.getByRole('link',{name:'Đăng nhập xem tin'});
      await signIn.click();
      await expect(page).toHaveURL(/\/login|\/dang-nhap/);
    } else {
      await page.locator('#hero-section .campaign-cta:visible').click();
      await expect(page).toHaveURL(/\/products/);
    }
    await page.clock.fastForward(26_000);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    expect(reads).toBe(2);expect(mutations).toBe(0);
  });
}

test('H13 board discards pending old-account snapshot on cross-tab session change',async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await context.addInitScript(()=>{
    if(!localStorage.getItem('dop_customer_access_token'))localStorage.setItem('dop_customer_access_token','h13-a');
  });
  const older=boardFixture(Date.now(),'private-A'),newer=boardFixture(Date.now(),'current-B');
  let oldRelease:(()=>void)|undefined;
  let oldReads=0,newReads=0;
  await context.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const auth=route.request().headers()['authorization'];
    const isA=auth==='Bearer h13-a';
    if(path.endsWith('/classifieds')){
      if(isA){oldReads++;await new Promise<void>(resolve=>oldRelease=resolve);}
      else newReads++;
      try { await route.fulfill({json:{entries:[isA?older:newer],mine:[],hiddenCount:0}}); }catch{/* retired request may have been aborted */}
      return;
    }
    return route.fulfill({json:path.endsWith('/profile')?{id:isA?'a':'b',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  let board=page.locator('#home-classifieds-community');
  await board.scrollIntoViewIfNeeded();
  await expect.poll(()=>typeof oldRelease).toBe('function');
  const other=await context.newPage();
  // A same-origin blank document avoids starting another storefront feed.
  await other.route('**/home13-session-switch',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Session fixture</title>'}));
  await other.goto('/home13-session-switch');
  const reload=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
  await other.evaluate(()=>localStorage.setItem('dop_customer_access_token','h13-b'));
  await reload;
  oldRelease!();
  await page.waitForLoadState('domcontentloaded');
  board=page.locator('#home-classifieds-community');
  await board.scrollIntoViewIfNeeded();
  await expect(board.getByText(newer.title,{exact:true})).toBeVisible();
  await expect(board.getByText(older.title,{exact:true})).toHaveCount(0);
  expect(oldReads).toBe(1);expect(newReads).toBeGreaterThan(0);
  await other.close();
});

// Check the edges of the mobile/desktop breakpoint as well as common and
// unusually narrow widths. Each case renders actual V1 Home with API fixtures.
for (const width of [320, 375, 414, 767, 769, 820, 1366, 1920]) {
  test('V1 Home accessibility and breakpoint '+width, async ({page}) => {
    const drink: Product = {...product, id:'qa-drink', name:'Sữa kiểm thử',
      price:12000, oldPrice:18000, category:'drinks', unit:'Hộp', inventory:{quantity:30}};
    const snack: Product = {...product, id:'qa-snack', name:'Snack kiểm thử',
      price:9000, oldPrice:null, unit:'Gói', inventory:{quantity:30}};
    await page.setViewportSize({width,height:width<768?640:900});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.route('**/api/**',r=>r.fulfill({json:[]}));
    await page.route('**/api/products',r=>r.fulfill({json:[drink,snack]}));
    await page.route('**/api/categories',r=>r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]}));
    await page.route('**/api/promotions',r=>r.fulfill({json:[{code:'QATEST',kind:'percent',minimum:10000,value:10}]}));
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('/?ui=v1');
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');
    const main=page.locator('main.commerce-home');
    await expect(main.locator('.commerce-product-card').first()).toBeVisible();
    await expect(main.locator('#home-voucher-break')).toHaveAttribute('data-voucher-status','available');
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    expect(errors).toEqual([]);
    // Browser-computed accessible names also honor aria-labelledby and
    // native labels; do not mistake a labelled icon for an unnamed control.
    await expect(main.getByRole('button',{name:'',exact:true})).toHaveCount(0);
    await expect(main.getByRole('link',{name:'',exact:true})).toHaveCount(0);
  });
}

const h16Sample:Product={id:'home-qa',name:'Món thử',price:12000,oldPrice:null,category:'snacks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:99,availableQuantity:99},imagePath:null};
const h16Routes=async(page:import('@playwright/test').Page,rows:Product[],extra:Record<string,unknown>={})=>{
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?rows:extra[path]??[]})});
 await page.emulateMedia({reducedMotion:'reduce'});
};
for(const kind of ['duplicate','string-price','invalid-active'] as const)test('H16 Combo definition fails closed: '+kind,async({page})=>{
 const a={...h16Sample,id:'a'},b={...h16Sample,id:'b'};
 const combo:Product={...h16Sample,id:'combo:qa-s16',category:'combo',name:'Combo QA kiểm tra',isNew:false,price:22000,oldPrice:24000,comboItems:[{productId:'a',qty:1},{productId:'b',qty:1}]};
 const base={id:'qa-s16',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems};
 const bad=kind==='duplicate'?[base,{...base,comboPrice:90000}]:kind==='string-price'?[{...base,comboPrice:'90000'}]:[{...base,isActive:'false'}];
 const snapshots:Record<string,unknown>={'/api/combos':[base]};
 await h16Routes(page,[a,b,combo],snapshots);
 await page.goto('/?ui=v1');
 const card=page.locator('#combo-shelf .commerce-product-card').first(),add=card.locator('.cart-add-btn');
 await expect(add).toBeEnabled();
 snapshots['/api/combos']=bad;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 const notice=page.locator('.commerce214-stale').filter({hasText:'Chưa cập nhật được thành phần combo'});
 await expect(notice).toBeVisible();
 await expect(card).toBeVisible();
 await expect(add).toBeDisabled();
 await expect(page.locator('#combo-shelf .home-band-copy')).not.toContainText('Tiết kiệm đến');
 snapshots['/api/combos']=[base];
 await notice.getByRole('button',{name:'Thử lại'}).click();
 await expect(add).toBeEnabled();
 await expect(notice).toHaveCount(0);
 await expect(page.locator('#combo-shelf .home-band-copy')).toContainText('Tiết kiệm đến 8%');
});

for(const width of [390,1440])test('H16 600 SKU and 24 categories rapid mood changes '+width,async({page})=>{
 const categories=Array.from({length:24},(_,i)=>({id:i===0?'drinks':i===1?'snacks':i===2?'noodles':i===3?'candy':'qa-cat-'+i,name:'Danh mục '+i,sortOrder:i}));
 const products=Array.from({length:600},(_,i)=>({...h16Sample,id:'qa-sku-'+i,name:'Món thử '+i,category:categories[i%24]!.id,price:5000+(i%15)*1000,homeShelf:(i%3===0?'new':i%3===1?'best':'sale') as Product['homeShelf'],oldPrice:i%3===2?25000:null}));
 await h16Routes(page,products,{'/api/categories':categories});
 await page.setViewportSize({width,height:844});
 const errs:string[]=[];page.on('pageerror',e=>errs.push(e.message));
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await page.goto('/?ui=v1');
 const mood=page.locator('#home-mood');await expect(mood.locator('.mood-item')).toHaveCount(2,{timeout:15000});
 await expect(page.locator('#categories-bar .cat-card')).toHaveCount(24);
 const start=Date.now();
 for(let i=0;i<6;i++){await mood.getByRole('button',{name:['Snack + nước','Bữa phụ','Đồ ngọt'][i%3]!}).click();await expect(mood.locator('.mood-item')).toHaveCount(2);const bar=mood.getByRole('progressbar');expect(Number(await bar.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(30000);await mood.getByRole('button',{name:'Đổi món'}).click();}
 const count=await page.locator('#new-shelf .commerce-product-card').count();expect(count).toBeLessThanOrEqual(6);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);expect(errs).toEqual([]);
 console.log('stress',width,'6 intent/swap loops ms',Date.now()-start,'new shelf count',count);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
});
test('H16 Catalog true network timeout recovers without reload',async({page})=>{
 test.setTimeout(40000);
 let allow=false,reads=0;let release!:()=>void;const gate=new Promise<void>(r=>release=r);
 await page.route('**/api/**',async r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/api/products'){reads++;if(!allow)await gate;return r.fulfill({json:[h16Sample]}).catch(()=>{});}
   return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/?ui=v1');await expect(page.locator('#categories-bar .cat-card')).toHaveCount(1);
 try{
  await expect(page.locator('.commerce214-home-state')).toContainText('Chưa tải được',{timeout:15000});
  allow=true;await page.locator('.commerce214-home-state').getByRole('button',{name:'Thử lại'}).click();
  await expect(page.locator('#new-shelf .commerce-product-card')).toHaveCount(1,{timeout:10000});
  expect(reads).toBe(2);console.log('catalog timed out then recovered; GETs',reads);
 }finally{release();}
});

for(const width of [320,390,768,1440])test('H16 50-char legal promotion code layout '+width,async({page})=>{
 const code='W'.repeat(50);
 await page.setViewportSize({width,height:844});
 await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/api/promotions'?[{code,kind:'percent',minimum:100000000,value:99}]:[]}));
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?ui=v1');
 const block=page.locator('#home-voucher-break');
 await expect(block.locator('.deals-voucher-ticket span')).toHaveText(code);
 await page.evaluate(()=>document.fonts.ready);
 const layout=await block.evaluate(el=>{
  const box=(selector:string)=>el.querySelector(selector)!.getBoundingClientRect();
  const parent=el.getBoundingClientRect(),ticket=box('.deals-voucher-ticket'),code=box('.deals-voucher-ticket span'),copy=box('.deals-voucher-copy'),cta=box('.deals-voucher-action');
  return {viewport:innerWidth,docWidth:document.documentElement.scrollWidth,codeRight:Math.round(code.right),sectionRight:Math.round(parent.right),ticketRight:Math.round(ticket.right),copyWidth:Math.round(copy.width),ctaRight:Math.round(cta.right),codeFits:code.right<=parent.right+1 && el.querySelector<HTMLElement>('.deals-voucher-ticket span')!.scrollWidth <= el.querySelector<HTMLElement>('.deals-voucher-ticket span')!.clientWidth+1,copyFits:copy.width>0&&copy.right<=parent.right+1,ctaFits:cta.right<=parent.right+1};
 });
 console.log(width,JSON.stringify(layout));
 expect(layout.codeFits&&layout.copyFits&&layout.ctaFits).toBe(true);
});


test.describe('H17 authoritative basket and voucher changes',()=>{
const base:Product={id:'qa17-drink',name:'Nước QA',price:10000,oldPrice:null,category:'drinks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Lon',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null};
const drink={...base,units:[],active:true};
const snack={...base,id:'qa17-snack',name:'Snack QA',category:'snacks',unit:'Gói',price:12000,units:[],active:true};
for(const mode of ['personal','group'] as const) for(const scenario of [
 'first-price','second-price','previous-price','previous-removed','previous-increased','previous-multiplier'
] as const) test((scenario.startsWith('previous')?'H18':'H17')+' Mood '+scenario+' prompts review '+mode,async({page})=>{
 await page.addInitScript(mode=>{
  localStorage.setItem('dop_customer_access_token','qa17-owner');
  if(mode==='group')localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa17',mode:'group',target:'qa17'}));
  const original=window.fetch.bind(window);
  window.fetch=(input,opts)=>{
   if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events'))return original(input,opts);
   return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
  };
 },mode);
 const writes:string[]=[];
 const changedAt=scenario==='first-price'?1:2;
 let changed=false;
 const multiplierScenario=scenario==='previous-multiplier';
 const unitId=multiplierScenario?'qa18-single':'';
 const current=(id:string):Product=>id===drink.id?{
   ...drink,price:changed && (scenario==='first-price'||scenario==='previous-price')?45000:10000,
   units:multiplierScenario?[{id:unitId,productId:drink.id,name:'Lon',price:10000,oldPrice:null,multiplier:changed?2:1,isDefault:true,sortOrder:0,imagePath:null}]:[],
 }:{...snack,price:changed && scenario==='second-price'?45000:12000};
 const qty=new Map<string,number>();
 const cart=()=>[...qty].map(([id,quantity])=>({id,productId:id,unitId:id===drink.id?unitId:'',unitName:current(id).unit,
   unitMultiplier:current(id).units?.[0]?.multiplier??1,unitPrice:current(id).price,availableUnitStock:20,quantity,product:current(id)}));
 const group=()=>({id:'qa17-group',inviteCode:'qa17',name:'Nhóm QA',status:'OPEN',revision:writes.length,expiresAt:new Date(Date.now()+120000).toISOString(),ownerId:'qa17-owner',owner:{id:'qa17-owner',name:'QA'},isOwner:true,isMember:true,members:[{id:'qa17-member',customerId:'qa17-owner',isMe:true,customer:{id:'qa17-owner',name:'QA'},items:cart(),readyAt:null}],items:cart(),total:cart().reduce((n,row)=>n+row.unitPrice*row.quantity,0),itemCount:cart().length});
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  const method=r.request().method();
  if(path==='/api/products')return r.fulfill({json:[current(drink.id),current(snack.id)]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa17-owner',name:'QA',email:'qa@example.test'}});
  if(path.endsWith('/cart'))return r.fulfill({json:mode==='personal'?cart():[]});
  if(path.endsWith('/invite/qa17'))return r.fulfill({json:group()});
  if(method==='PUT'&&(path.includes('/commerce/cart/')||path.includes('/group-orders/qa17-group/items/'))){
    const id=decodeURIComponent(path.split('/').at(-1)!);writes.push(id);
    if(writes.length===changedAt){
      changed=true;
      if(scenario==='previous-removed')qty.delete(drink.id);
      if(scenario==='previous-increased')qty.set(drink.id,2);
    }
    qty.set(id,r.request().postDataJSON().quantity);
    return r.fulfill({json:mode==='group'?group():{ok:true}});
  }
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?ui=v1');const mood=page.locator('#home-mood');
 await expect(mood.locator('.mood-total')).toHaveText('22.000đ');await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
 await mood.getByRole('button',{name:'Thêm 2 món'}).click();
 await expect.poll(()=>writes.length).toBe(changedAt);
 await expect(mood.locator('.mood-actions a')).toBeVisible();
 const displayed=await mood.locator('.mood-total').textContent();
 const msg=(await mood.locator('.mood-notice').textContent())?.trim();
 const actual=cart().reduce((n,r)=>n+r.unitPrice*r.quantity,0);
 console.log(mode,JSON.stringify({displayed,actual,msg,writes}));
 expect(actual).toBe(({ 'first-price':45000,'second-price':55000,'previous-price':57000,
   'previous-removed':12000,'previous-increased':32000,'previous-multiplier':22000 })[scenario]);
 await expect(mood.getByRole('link',{name:'Kiểm tra giỏ'})).toBeVisible();
 await expect(mood.locator('.mood-notice')).toContainText('Đã xác nhận thêm '+changedAt+' món');
 await expect(mood.locator('.mood-total')).toHaveText('—');
 const journal=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('dop.home-mood.v1:')).map(k=>JSON.parse(localStorage.getItem(k)!)));
 expect(journal).toEqual([expect.objectContaining({confirmed:changedAt,uncertain:false})]);
 await page.reload();
 await expect(mood.getByRole('link',{name:'Kiểm tra giỏ'})).toBeVisible();
 expect(writes).toHaveLength(changedAt);
 if(scenario==='previous-removed')expect(qty.has(drink.id)).toBe(false);
 await mood.getByRole('button',{name:'Đã xem giỏ, chọn lại'}).click();
 await expect(mood.getByRole('link',{name:'Kiểm tra giỏ'})).toHaveCount(0);
 expect(writes).toHaveLength(changedAt);
});
test('H17 Voucher already confirmed must show pending when newer invalidation held',async({page})=>{
 let second=false,returned=false;let release!:()=>void;const gate=new Promise<void>(r=>release=r);
 await page.route('**/api/**',async r=>{
  if(new URL(r.request().url()).pathname==='/api/promotions'){
    if(second){returned=true;await gate;return r.fulfill({json:[]});}
    return r.fulfill({json:[{code:'QA17',kind:'percent',value:30,minimum:10000}]});
  }
  return r.fulfill({json:[]});
 });
 await page.goto('/?ui=v1');const voucher=page.locator('#home-voucher-break');await expect(voucher).toContainText('QA17');
 try{
   second=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await expect.poll(()=>returned).toBe(true);
   console.log('voucher while refresh pending',await voucher.getAttribute('data-voucher-status'),await voucher.innerText());
   await expect(voucher).not.toContainText('QA17',{timeout:1000});
 }finally{release();}
 await expect(voucher).toHaveAttribute('data-voucher-status','empty');
});

test('H17 Home linked shop price updates after authoritative cart observation',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('dop_customer_access_token','qa17-market-owner');
  const original=window.fetch.bind(window);
  window.fetch=(input,opts)=>{
   if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events'))return original(input,opts);
   return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
  };
 });
 let changed=false,quantity=0,storeReads=0,writes=0,refreshObserved=false;
 let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);
 const productId='qa17-market',storeId='qa17-shop',unitId='qa17-single';
 const shop={id:storeId,name:'Gian hàng QA',status:'ACTIVE',themeTone:'navy',isOpenNow:true,availability:'open'};
 const market=()=>({...base,id:productId,name:'Snack gian hàng QA',price:changed?14000:9000,partnerStoreId:storeId,partnerStore:shop,active:true,
 units:[{id:unitId,productId,name:'Gói',price:changed?14000:9000,oldPrice:null,multiplier:1,isDefault:true,sortOrder:0,imagePath:null}]});
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  const method=r.request().method();
  if(path==='/api/products')return r.fulfill({json:[market()]});
  if(path==='/api/partner-stores'){
   storeReads++;
   if(changed){refreshObserved=true;await gate;}
   return r.fulfill({json:[{...shop,previewProducts:[market()]}]});
  }
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa17-market-owner',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/cart')return r.fulfill({json:quantity?[{productId,unitId,quantity,unitPrice:market().price,unitMultiplier:1,availableUnitStock:20,product:market()}]:[]});
  if(method==='PUT'&&path.includes('/commerce/cart/')){writes++;quantity=r.request().postDataJSON().quantity;changed=true;return r.fulfill({json:{ok:true}});}
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?ui=v1');const marketBlock=page.locator('#home-market-community');await marketBlock.scrollIntoViewIfNeeded();
 const card=marketBlock.locator('.commerce-product-card').first();
 await expect(card.locator('.price-now')).toHaveText('9.000đ');await expect(card.locator('.cart-add-btn')).toBeEnabled();
 await card.locator('.cart-add-btn').click();await expect(card.locator('.card-qty-value')).toHaveText('1');
 try {
   await expect.poll(()=>refreshObserved).toBe(true);
   await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
   await expect(card.locator('.card-qty-btn').first()).toBeEnabled();
   expect(writes).toBe(1);
 } finally { release(); }
 // No stale price or unverified add should survive the acknowledged change.
 await expect(card.locator('.price-now')).toHaveText('14.000đ');
 await expect(card.locator('.card-qty-btn--plus')).toBeEnabled();
 expect(writes).toBe(1);
});

});

test('H18 group room refreshes after a missed stream event on Home resume',async({page})=>{
 await page.addInitScript(()=>{
   localStorage.setItem('dop_customer_access_token','qa18-owner');
   localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa18',mode:'group',target:'qa18'}));
   const original=window.fetch.bind(window);
   window.fetch=(input,opts)=>{
     if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events'))return original(input,opts);
     return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
   };
 });
 const product={id:'qa18-drink',name:'Nước QA',price:10000,oldPrice:null,category:'drinks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Lon',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null,units:[],active:true};
 const snack={...product,id:'qa18-snack',name:'Snack QA',category:'snacks',price:12000};
 let closed=false,groupReads=0,homeReads=0,writes=0;
 const group=()=>({id:'qa18-group',inviteCode:'qa18',name:'Nhóm QA',status:closed?'CANCELLED':'OPEN',revision:closed?2:1,expiresAt:new Date(Date.now()+180000).toISOString(),ownerId:'qa18-owner',owner:{id:'qa18-owner',name:'QA'},isOwner:true,isMember:true,members:[{id:'qa18-member',customerId:'qa18-owner',isMe:true,customer:{id:'qa18-owner',name:'QA'},items:[],readyAt:null}],items:[],total:0,itemCount:0});
 await page.route('**/api/**',r=>{
   const path=new URL(r.request().url()).pathname;
   if(r.request().method()==='PUT')writes++;
   if(path==='/api/products'){homeReads++;return r.fulfill({json:[product,snack]});}
   if(path==='/api/categories')return r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]});
   if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa18-owner',name:'QA',email:'qa@example.test'}});
   if(path.endsWith('/invite/qa18')){groupReads++;return r.fulfill({json:group()});}
   return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?ui=v1');const mood=page.locator('#home-mood');
 await expect(mood.locator('.mood-destination')).toHaveText('Giỏ nhóm');
 await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
 await page.waitForTimeout(500);
 const priorGroup=groupReads,priorHome=homeReads;
 closed=true; // server closes room; stream is connected but sync event is lost
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect.poll(()=>homeReads).toBeGreaterThan(priorHome);
 await page.waitForTimeout(1200);
 console.log('H18 missed group sync after online',JSON.stringify({groupReads,priorGroup,homeReads,priorHome,serverStatus:group().status,mood:await mood.locator('.mood-destination').innerText(),enabled:await mood.getByRole('button',{name:'Thêm 2 món'}).isEnabled(),writes}));
 expect(writes).toBe(0);
 expect(groupReads).toBeGreaterThan(priorGroup);
 await expect(mood.locator('.mood-destination')).not.toHaveText('Giỏ nhóm');
});

{
const productId='qa19-market',storeId='qa19-shop',unitId='qa19-single';
const marketH19Base:Product={id:productId,name:'Snack gian hàng QA19',price:9000,oldPrice:15000,category:'snacks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null};
const marketH19Shop={id:storeId,name:'Gian hàng QA19',status:'ACTIVE',themeTone:'navy',isOpenNow:true,availability:'open'};
const marketCases = [
  ...['price','stock-zero','stock-limited','disabled','shop-paused','unit-name','old-price','additional-smaller-unit','unchanged','stale-public','invalid-unit'].map(scenario=>({scenario,group:false})),
  ...['stock-limited','shop-paused','unchanged'].map(scenario=>({scenario,group:true})),
];
for(const {scenario,group} of marketCases) test('H19 linked shelf '+(group?'group':'personal')+' observation '+scenario,async({page})=>{
 await page.addInitScript(group=>{
  localStorage.setItem('dop_customer_access_token','qa19-owner');
  if(group)localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa19',mode:'group',target:'qa19'}));
  const original=window.fetch.bind(window);
  window.fetch=(input,opts)=>{
   if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith(group?'/group-orders/qa19-group/events':'/commerce/notifications/events'))return original(input,opts);
   return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){(window as any).qa19Sync=()=>c.enqueue(new TextEncoder().encode('data: '+JSON.stringify({kind:group?'sync':'customer-cart'})+'\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
  };
 },group);
 let changed=false,quantity=1,storeReads=0,cartReads=0,writes=0,secondChange=false;
 const available=()=>changed&&scenario==='stock-zero'?0:changed&&(scenario==='stock-limited'||scenario==='stale-public')?(secondChange?2:1):20;
 const snapshot=()=>({...marketH19Base,price:changed&&scenario==='price'?14000:9000,oldPrice:changed&&scenario==='old-price'?null:15000,partnerStoreId:storeId,
   partnerStore:{...marketH19Shop,...(changed&&scenario==='shop-paused'?{isOpenNow:false,status:'PAUSED',availability:'paused'}:{})},
   active:!(changed&&(scenario==='disabled'||scenario==='shop-paused')),inventory:{quantity:available(),availableQuantity:available()},
   units:[{id:changed&&scenario==='invalid-unit'?'qa19-replacement':unitId,productId,name:changed&&scenario==='unit-name'?'Hộp':'Gói',price:changed&&scenario==='price'?14000:9000,oldPrice:changed&&scenario==='old-price'?null:15000,multiplier:scenario==='additional-smaller-unit'?2:1,isDefault:true,sortOrder:0,imagePath:null},
     ...(changed&&scenario==='additional-smaller-unit'?[{id:'qa19-less',productId,name:'Miếng',price:5000,oldPrice:null,multiplier:1,isDefault:false,sortOrder:1,imagePath:null}]:[])]});
 const initialSnapshot=snapshot();
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname,method=r.request().method();
  if(path==='/api/products')return r.fulfill({json:snapshot().active?[snapshot()]:[]});
  if(path==='/api/partner-stores'){
    storeReads++;
    if(changed&&scenario==='stale-public')return r.fulfill({json:[{...initialSnapshot.partnerStore,previewProducts:[initialSnapshot]}]});
    return r.fulfill({json:[{...snapshot().partnerStore,previewProducts:snapshot().active&&available()>0?[snapshot()]:[]}]});
  }
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa19-owner',name:'QA',email:'qa@example.test'}});
  const current=snapshot(), invalid=changed&&scenario==='invalid-unit';
  if(path==='/api/commerce/cart'){
    if(group)return r.fulfill({json:[]});
    cartReads++;
    return r.fulfill({json:quantity?[{productId,unitId,quantity,unitPrice:current.price,unitMultiplier:scenario==='additional-smaller-unit'?2:1,availableUnitStock:invalid?0:Math.floor(available()/(scenario==='additional-smaller-unit'?2:1)),product:invalid?{...current,inventory:{quantity:20,availableQuantity:0}}:current}]:[]});
  }
  if(path.endsWith('/invite/qa19')){
    cartReads++;
    const {units,...product}=current;
    const items=[{id:productId,productId,unitId,quantity,unitPrice:current.price,unitMultiplier:1,availableUnitStock:available(),product:{...product,inventory:{quantity:20}}}];
    return r.fulfill({json:{id:'qa19-group',inviteCode:'qa19',name:'Nhóm QA',status:'OPEN',revision:changed?2:1,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,members:[{id:'qa19-member',customerId:'qa19-owner',isMe:true,customer:{id:'qa19-owner',name:'QA'},items,readyAt:null}],items,total:9000,itemCount:1}});
  }
  if(method==='PUT'&&(path.includes('/commerce/cart/')||path.includes('/group-orders/qa19-group/items/'))){writes++;quantity=r.request().postDataJSON().quantity;return r.fulfill({json:{ok:true}});}
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/?ui=v1');
 const block=page.locator('#home-market-community'); await block.scrollIntoViewIfNeeded();
 const card=block.locator('.commerce-product-card').first(), plus=card.locator('.card-qty-btn--plus');
 await expect(plus).toBeEnabled();await expect(card.locator('.price-was')).toHaveText('15.000đ');await expect.poll(()=>page.evaluate(()=>typeof (window as any).qa19Sync)).toBe('function');
 await page.waitForTimeout(400);
 const before=storeReads,cartBefore=cartReads;
 changed=true;await page.evaluate(()=>(window as any).qa19Sync());
 await expect.poll(()=>cartReads).toBeGreaterThan(cartBefore);
 await page.waitForTimeout(1000);

 expect(writes).toBe(0);
 if(['stock-zero','disabled','shop-paused'].includes(scenario)) {
   await expect.poll(async()=> (await card.count())===0 || !await plus.isEnabled().catch(()=>false),{timeout:1500}).toBe(true);
 }else if(scenario==='stock-limited'){
   await expect(plus).toBeDisabled({timeout:1500});
 }else if(scenario==='price'){
   await expect(card.locator('.price-now')).toHaveText('14.000đ');
 }else if(scenario==='unit-name'){
   await expect(card).toContainText('Hộp',{timeout:1500});
 }else if(scenario==='old-price'){
   await expect(card.locator('.price-was')).toHaveCount(0,{timeout:1500});
 }else if(scenario==='additional-smaller-unit'){
   await expect(card.locator('.price-now')).toHaveText('5.000đ');
   await expect(card).toContainText('Miếng');
 }else if(scenario==='unchanged'){
   await expect(plus).toBeEnabled();
   expect(storeReads).toBe(before);
 }else if(scenario==='invalid-unit'){
   await expect.poll(()=>storeReads).toBeGreaterThan(before);
   await expect(card.locator('.price-now')).toHaveText('9.000đ');
   await expect(card.locator('.cart-add-btn')).toBeDisabled();
 }else{
   await expect(plus).toBeDisabled();
   await expect(card).toContainText('Giá chưa xác nhận');
   await expect(card.locator('.price-was')).toHaveCount(0);
   await expect(card.locator('.card-qty-btn').first()).toBeEnabled();
   await page.waitForTimeout(600);
   const count=storeReads;
   await page.waitForTimeout(500);
   expect(storeReads).toBe(count); // unchanged conflict must not spin
   secondChange=true;
   await page.evaluate(()=>(window as any).qa19Sync());
   await expect.poll(()=>storeReads).toBeGreaterThan(count);
   expect(writes).toBe(0);
 }
});

}

// HOME-01 H20 — actual group row schema (raw physical quantity/reserved,
// selected unit terms) and shared inventory, independent of catalogue reads.
for(const width of [320,390,1440])for(const scenario of ['stock','disabled','shared','mixed','late-read','preflight','read-error','decrease'] as const)
test('H20 group '+scenario+' at '+width,async({page})=>{
 const id='qa20-snack',storeId='qa20-shop',unitId='qa20-single',packId='qa20-pack';
 const market=scenario==='mixed',shop={id:storeId,name:'Quầy QA20',status:'ACTIVE',themeTone:'navy',isOpenNow:true,availability:'open'};
 const sku:Product={id,name:'Snack QA20',price:9000,oldPrice:null,category:'snacks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null,homeShelf:'new',
   units:[{id:unitId,productId:id,name:'Gói',price:9000,oldPrice:null,multiplier:1,isDefault:true,sortOrder:0,imagePath:null},...(market?[{id:packId,productId:id,name:'Lốc 6',price:48000,oldPrice:null,multiplier:6,isDefault:false,sortOrder:1,imagePath:null}]:[])]};
 const presented=market?{...sku,partnerStoreId:storeId,partnerStore:shop}:sku;
 let stock=20,active=true,other=0,own=1,revision=1,cartReads=0,writes=0,publishedStock=20,publishedActive=true;
 let stale=false,staleStarted=false,staleReturned=false,readError=false,releaseOld!:()=>void;
 const oldGate=new Promise<void>(resolve=>releaseOld=resolve);
 const current=()=>({...presented,inventory:{quantity:publishedStock,availableQuantity:publishedStock},active:publishedActive});
 function room(){
  const item=(quantity:number)=>({productId:id,unitId:market?packId:unitId,quantity,unitMultiplier:market?6:1,
   availableUnitStock:Math.floor(stock/(market?6:1)),product:{id,name:sku.name,unit:market?'Lốc 6':'Gói',price:market?48000:9000,active,
    partnerStoreId:market?storeId:null,partnerStore:market?shop:null,inventory:{quantity:stock+2,reservedQuantity:2}}});
  return {id:'qa20-group',inviteCode:'qa20',name:'QA20',status:'OPEN',revision,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,
    members:[{id:'me',isMe:true,customer:{id:'me',name:'Tôi'},items:own?[item(own)]:[],readyAt:null},{id:'other',isMe:false,customer:{id:'other',name:'Đồng nghiệp'},items:other?[item(other)]:[],readyAt:null}]};
 }
 await page.addInitScript(()=>{
   localStorage.setItem('dop_customer_access_token','qa20-owner');
   localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa20',mode:'group',target:'qa20'}));
   const base=window.fetch.bind(window);
   window.fetch=(input,opts)=>{
    if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/group-orders/qa20-group/events'))return base(input,opts);
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){(window as any).qa20Sync=()=>controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
   };
 });
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products')return r.fulfill({json:publishedActive?[current()]:[]});
  if(path==='/api/partner-stores')return r.fulfill({json:market?[{...shop,previewProducts:[current()]}]:[]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path.endsWith('/invite/qa20')){
    cartReads++;if(readError)return r.fulfill({status:503,json:{message:'offline'}});
    const snapshot=room();
    if(stale){stale=false;staleStarted=true;await oldGate;await r.fulfill({json:snapshot});staleReturned=true;return;}
    return r.fulfill({json:snapshot});
  }
  if(r.request().method()==='PUT'&&path.includes('/group-orders/qa20-group/items/')){writes++;own=r.request().postDataJSON().quantity;revision++;return r.fulfill({json:room()});}
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/?ui=v1');
 const block=page.locator(market?'#home-market-community':'#new-shelf');
 await block.scrollIntoViewIfNeeded();
 const card=block.locator('.commerce-product-card').filter({has:page.locator('a[href*="qa20-snack"]')});
 await card.scrollIntoViewIfNeeded();
 const increase=market?card.locator('.cart-add-btn'):card.locator('.card-qty-btn--plus');
 await expect(increase).toBeEnabled();
 await expect.poll(()=>page.evaluate(()=>typeof (window as any).qa20Sync)).toBe('function');
 if(scenario==='late-read'){
   stale=true;await page.evaluate(()=>(window as any).qa20Sync());await expect.poll(()=>staleStarted).toBe(true);
 }
 if(scenario==='stock'||scenario==='late-read'||scenario==='preflight')stock=1;
 else if(scenario==='disabled')active=false;
 else if(scenario==='shared')other=19;
 else if(scenario==='read-error')readError=true;
 else if(scenario==='decrease')stock=0;
 else stock=6;
 revision++;
 try{
  if(scenario==='preflight'){
    // The click starts before SSE arrives, but fresh group read must block PUT.
    const before=cartReads;await increase.click();await expect.poll(()=>cartReads).toBeGreaterThan(before);
  }else{
    const before=cartReads;await page.evaluate(()=>(window as any).qa20Sync());await expect.poll(()=>cartReads).toBeGreaterThan(before);
  }
  await expect(increase).toBeDisabled();
  expect(await card.evaluate(el=>{
    const price=el.querySelector('.price-col')!;
    const control=el.querySelector('.card-qty-stepper,.cart-add-btn')!;
    return price.scrollWidth<=price.clientWidth+2 && control.getBoundingClientRect().right<=el.getBoundingClientRect().right+2 &&
      el.scrollWidth<=el.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2;
  })).toBe(true);
  expect(writes).toBe(0);
  if(scenario==='late-read'){
    releaseOld();await expect.poll(()=>staleReturned).toBe(true);await page.waitForTimeout(300);await expect(increase).toBeDisabled();
  }
  if(scenario==='read-error'){
    readError=false;revision++;await page.evaluate(()=>(window as any).qa20Sync());await expect(increase).toBeEnabled();
  }else if(scenario==='decrease'){
    const minus=card.locator('.card-qty-btn').first();
    await expect(minus).toBeEnabled();await minus.click();await expect.poll(()=>writes).toBe(1);
    await expect.poll(()=>own).toBe(0);
    return;
  }else if(scenario==='shared'){
    // The same 20/20 limit is visible in header quick search; my stepper stays 1.
    if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
    await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('Snack QA20');
    const hit=page.locator('#commerce28-search-suggestions .v1-search-result-row').filter({hasText:'Snack QA20'});
    await expect(hit.locator('.card-qty-btn--plus')).toBeDisabled();
    await expect(hit.locator('.card-qty-value')).toHaveText('1');
    expect(await page.locator('#commerce28-search-suggestions').evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
    other=18;revision++;await page.evaluate(()=>(window as any).qa20Sync());
    await expect(hit.locator('.card-qty-btn--plus')).toBeEnabled();
  }else if(scenario==='mixed'){
    publishedStock=stock=7;revision++;await page.evaluate(()=>(window as any).qa20Sync());
    await expect(increase).toBeEnabled({timeout:10000});
  }else if(scenario!=='disabled'){
    publishedStock=stock=2;revision++;await page.evaluate(()=>(window as any).qa20Sync());
    await expect(increase).toBeEnabled({timeout:10000});
  }
  expect(writes).toBe(0);
 }finally{if(staleStarted)releaseOld();}
});

// H21 — the same basket counts physical product units across all members
// and managed offers; a successful PUT cannot accept unseen combo terms.
for(const screen of ['home','catalog'] as const)for(const width of [320,390,1440])for(const scenario of ['single-after-combo','combo-after-single','combo-after-combo','unavailable-other','composition','offer-race','independent','lost-response','account-switch','post-change'] as const)
test((screen==='home'?'H21 whole group ':'C02 Catalog whole group ')+scenario+' at '+width,async({page})=>{
 const sku=(id:string,name:string,quantity:number):Product=>({...h16Sample,id,name,category:'snacks',price:9000,oldPrice:null,isNew:true,homeShelf:'new',inventory:{quantity,availableQuantity:quantity},
   units:[{id:id+'-unit',productId:id,name:'Gói',price:9000,oldPrice:null,multiplier:1,isDefault:true,sortOrder:0,imagePath:null}]});
 const a=sku('h21-a','Snack A H21',['composition','offer-race','lost-response','account-switch','post-change'].includes(scenario)?20:2);
 const b=sku('h21-b','Snack B H21',10),c=sku('h21-c','Snack C H21',20),d=sku('h21-d','Snack D H21',20);
 const combo=(id:string,name:string,parts:{product:Product;qty:number}[],signature:string):Product=>({...h16Sample,id,name,category:'combo',unit:'gói',isNew:false,price:15000,oldPrice:18000,
   inventory:{quantity:Math.min(...parts.map(p=>Math.floor(p.product.inventory!.quantity/p.qty)))},units:undefined,
   comboItems:parts.map(p=>({productId:p.product.id,qty:p.qty,lineNet:7500})),
   comboPurchase:{signature,components:parts.map(({product,qty})=>({productId:product.id,qty,unitId:product.units![0]!.id,multiplier:1,name:product.name,unitName:'Gói',unitPrice:9000,lineNet:7500,availableBase:product.inventory!.quantity}))}});
 const original=combo('combo:h21-a','Combo H21 một',[{product:a,qty:['composition','offer-race','lost-response','account-switch','post-change'].includes(scenario)?1:2},{product:b,qty:1}],'a'.repeat(64));
 const second=combo('combo:h21-b','Combo H21 hai',[{product:a,qty:1},{product:d,qty:1}],'b'.repeat(64));
 const replacement=combo(original.id,original.name,[{product:c,qty:1},{product:b,qty:1}],'c'.repeat(64));
 const row=(p:Product,quantity:number,active=true)=>({productId:p.id,unitId:p.category==='combo'?'':p.units![0]!.id,unitMultiplier:p.category==='combo'?undefined:1,quantity,
   product:{...p,active,partnerStoreId:null,partnerStore:null,...(p.category==='combo'?{}:{inventory:{quantity:p.inventory!.quantity,reservedQuantity:0}})}});
 let changed=false,removed=false,own=0,rev=1,writes=0,reads=0,held=false,release!:()=>void,holdGroup=false,groupRelease!:()=>void;
 const gate=new Promise<void>(r=>release=r);
 const actual=()=>changed?replacement:original;
 const target=scenario==='single-after-combo'?a:scenario==='combo-after-combo'?second:scenario==='unavailable-other'||scenario==='independent'?c:original;
 const activeProducts=()=>[...(scenario==='unavailable-other'&&!removed?[]:[a]),b,c,d,actual(),second];
 const definition=(p:Product)=>({id:p.id.slice(6),name:p.name,comboPrice:p.price,isActive:true,status:'active',items:p.comboItems,offerSignature:p.comboPurchase!.signature});
 function room(){
  const prior=scenario==='combo-after-single'||scenario==='unavailable-other'?row(a,2,scenario!=='unavailable-other'):row(actual(),1);
  return {id:'h21-group',inviteCode:'h21',name:'H21',status:'OPEN',revision:rev,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,
    members:[{id:'me',isMe:true,customer:{id:'me',name:'Tôi'},items:own?[row(target.id===original.id?actual():target,own)]:[],readyAt:null},
     {id:'other',isMe:false,customer:{id:'other',name:'Đồng nghiệp'},items:removed?[]:[prior],readyAt:null}]};
 }
 await page.addInitScript(()=>{
   if(!localStorage.getItem('dop_customer_access_token')){localStorage.setItem('dop_customer_access_token','h21-owner');localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'h21',mode:'group',target:'h21'}));}
   const base=window.fetch.bind(window);
   window.fetch=(input,opts)=>{
    if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/group-orders/h21-group/events'))return base(input,opts);
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){(window as any).h21sync=()=>controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
   };
 });
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products'||path==='/api/combos'){
    if(held)await gate;
    return r.fulfill({json:path==='/api/products'?activeProducts():[definition(actual()),definition(second)]});
  }
  if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path.endsWith('/invite/h21')){
    reads++;
    if(r.request().headers()['authorization']==='Bearer h21-other-account')return r.fulfill({json:{...room(),isMember:false}});
    if(holdGroup){holdGroup=false;await new Promise<void>(resolve=>groupRelease=resolve);}
    try{return await r.fulfill({json:room()});}catch{return;}
  }
  if(r.request().method()==='PUT'&&path.includes('/group-orders/h21-group/items/')){
    writes++;const payload=r.request().postDataJSON();
    if(target.category==='combo'){
      if(scenario==='offer-race'&&writes===1){
        expect(payload.expectedOfferSignature).toBe(original.comboPurchase!.signature);
        changed=true;rev++;
        return r.fulfill({status:409,json:{code:'COMBO_OFFER_CHANGED',message:'Combo vừa thay đổi'}});
      }
      expect(payload.expectedOfferSignature).toBe((target.id===original.id?actual():target).comboPurchase!.signature);
    }
    own=payload.quantity;rev++;if(scenario==='post-change')changed=true;if(scenario==='lost-response')return r.abort('connectionreset');return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(screen==='home'?'/?ui=v1':'/products?ui=v1');
 const shelf=page.locator(screen==='catalog'?'#catalog-view':target.category==='combo'?'#combo-shelf':'#new-shelf');await shelf.scrollIntoViewIfNeeded();
 const card=shelf.locator('.commerce-product-card').filter({has:page.locator('a[href*="id='+target.id+'"],a[href*="id='+encodeURIComponent(target.id)+'"]')});
 await card.scrollIntoViewIfNeeded();
 const add=card.locator('.cart-add-btn');
 await expect.poll(()=>page.evaluate(()=>typeof (window as any).h21sync)).toBe('function');
 if(scenario==='composition'){
   await expect(add).toBeEnabled();await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack A H21/);
   held=true;changed=true;rev++;const before=reads;
   await page.evaluate(()=>(window as any).h21sync());await expect.poll(()=>reads).toBeGreaterThan(before);
   try{await expect(add).toBeDisabled();expect(writes).toBe(0);}
   finally{held=false;release();}
   await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack C H21/);
   await expect(add).toBeEnabled();
 }else if(scenario==='offer-race'){
   await expect(add).toBeEnabled();await add.click();
   await expect.poll(()=>writes).toBe(1);await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack C H21/);
   await expect(add).toBeEnabled();expect(own).toBe(0);
 }else if(scenario==='account-switch'){
   await expect(add).toBeEnabled();holdGroup=true;await add.click();
   await expect.poll(()=>typeof groupRelease).toBe('function');
   const second=await page.context().newPage();
   await second.route('**/h21-account-switch',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Session fixture</title>'}));
   await second.goto('/h21-account-switch');
   const reload=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
   await second.evaluate(()=>localStorage.setItem('dop_customer_access_token','h21-other-account'));
   await reload;groupRelease();await second.close();
   await page.waitForLoadState('domcontentloaded');await page.waitForTimeout(500);
   expect(writes).toBe(0);expect(own).toBe(0);return;
 }else if(scenario!=='independent'&&scenario!=='lost-response'&&scenario!=='post-change'){
   await expect(add).toBeDisabled();expect(writes).toBe(0);
   if(scenario==='unavailable-other')await expect(page.locator(screen==='home'?'[data-home-group-purchase-status]':'[data-catalog-group-purchase-status]')).toContainText('Kiểm tra giỏ nhóm');
   if(scenario==='single-after-combo'){
     if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
     await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('Snack A H21');
     const hit=page.locator('#commerce28-search-suggestions .v1-search-result-row').filter({hasText:'Snack A H21'});
     await expect(hit.locator('.v1-search-quick-add')).toBeDisabled();
     await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).press('Escape');
   }
   removed=true;rev++;let before=reads;await page.evaluate(()=>(window as any).h21sync());await expect.poll(()=>reads).toBeGreaterThan(before);
   if(scenario==='unavailable-other')await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await expect(add).toBeEnabled();
 }
 await expect(add).toBeEnabled();
 await add.click();await expect(card.locator('.card-qty-value')).toHaveText('1');
 expect(own).toBe(1);if(scenario==='post-change'){await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack C H21/);await expect(page.locator('#toast').getByText('Chưa xác nhận được lần cập nhật giỏ nhóm. Kiểm tra giỏ trước khi tiếp tục.',{exact:true})).toBeVisible();}if(scenario==='lost-response')await page.waitForTimeout(600);expect(writes).toBe(scenario==='offer-race'?2:1);
 expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+2 && document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});

test('V1 DOP Connect signal is snapshot recency, not author presence; offline and aging stop fresh indicators',async({page})=>{
  await page.clock.install();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const now=Date.now(),post=boardFixture(now,'fresh-signal',now+86400000);
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','mock-browser-test'));
  let hold=false, release:(()=>void)|undefined;
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds')&&hold)await new Promise<void>(resolve=>release=resolve);
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[post],mine:[],hiddenCount:0}:path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');const board=page.locator('#home-classifieds-community');await board.scrollIntoViewIfNeeded();
  const card=board.locator('.connect-post');
  await expect(card).toHaveAttribute('data-fresh','true');
  await expect(board.locator('.connect-pulse').first()).toBeAttached();
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await expect(board.locator('.connect-status')).toHaveAttribute('data-signal','stale');
  await expect(card).toHaveAttribute('data-fresh','false');
  await expect(board.locator('.connect-pulse')).toHaveCount(0);
  hold=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect.poll(()=>typeof release).toBe('function');
  await expect(card).toHaveAttribute('data-fresh','false');
  await expect(board.locator('.connect-pulse')).toHaveCount(0);
  hold=false;release!();
  await expect(card).toHaveAttribute('data-fresh','true');
  await page.clock.fastForward(301000);
  await expect(card).toHaveAttribute('data-fresh','false');
  await expect(card.getByText('Vừa đăng',{exact:true})).toHaveCount(0);
});
