import { expect, test, type Page } from '@playwright/test';

const product = {
  id: 'audit-a', name: 'Snack phô mai', category: 'snacks', brand: 'DOP',
  price: 12500, unit: 'Gói 50 g', baseUnit: 'gói', active: true,
  inventory: { quantity: 40 },
  units: [
    { id: 'single', name: 'Gói 50 g', multiplier: 1, price: 12500, isDefault: true },
    { id: 'pack', name: 'Lốc 6 gói', multiplier: 6, price: 70000 },
  ],
};
const nextProduct = { ...product, id: 'audit-b', name: 'Snack bắp' };

function mockCatalog(page: Page) {
  return page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const result = path === '/api/products' ? [product]
      : path === '/api/products/audit-a' ? product
      : [];
    return route.fulfill({ json: result });
  });
}

test('V1 pending and failed navigation cannot add the previous SKU', async ({ page }) => {
  await mockCatalog(page);
  let fail = true;
  let releaseResponse = () => {};
  const delayedResponse = new Promise<void>(resolve => { releaseResponse = resolve; });
  await page.route('**/api/products/audit-b', async route => {
    await delayedResponse;
    await route.fulfill(fail
      ? { status: 503, json: { message: 'offline' } }
      : { json: nextProduct });
  });
  await page.goto('/product?id=audit-b&ui=v1', { waitUntil: 'commit' });
  // Create real same-document history, then return to the uncached SKU with browser Back.
  await page.waitForRequest('**/api/products/audit-b');
  await page.evaluate(() => {
    const app = document.querySelector('#app') as HTMLElement & {
      __vue_app__: { config: { globalProperties: { $router: { push(path: string): Promise<unknown> } } } };
    };
    return app.__vue_app__.config.globalProperties.$router.push('/product?id=audit-a&ui=v1');
  });
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/id=audit-b/);
  const actions = page.locator('.pdp25-actions');
  await expect(actions).toHaveCount(0);
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toHaveCount(0);
  releaseResponse();
  await expect(page.getByRole('heading', { name: 'Chưa tải được sản phẩm', exact: true })).toBeVisible();
  await expect(actions).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('dop_remote_guest_cart'))).toBeNull();
  fail = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('heading', { name: nextProduct.name, exact: true })).toBeVisible();
  await actions.getByRole('button', { name: 'Thêm vào giỏ', exact: true }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('dop_remote_guest_cart') ?? '[]')
    .map(({ productId, qty }: { productId: string; qty: number }) => ({ productId, qty }))))
    .toEqual([{ productId: nextProduct.id, qty: 1 }]);
});

test('V1 rejects malformed detail and a different SKU, then retries the requested product', async ({ page }) => {
  await mockCatalog(page);
  let response = 0;
  const payloads = [{ message: 'invalid payload' }, product, { ...nextProduct, units: [null] }, nextProduct];
  await page.route('**/api/products/audit-b', route => route.fulfill({ json: payloads[response++] }));
  await page.goto('/product?id=audit-b&ui=v1');
  const error = page.getByRole('heading', { name: 'Chưa tải được sản phẩm', exact: true });
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  for (let attempt = 1; attempt <= 3; attempt++) {
    await expect(error).toBeVisible();
    await expect(page.locator('.pdp25-actions')).toHaveCount(0);
    expect(response).toBe(attempt);
    await retry.click();
  }
  await expect(page.getByRole('heading', { name: nextProduct.name, exact: true })).toBeVisible();
  await expect(error).toHaveCount(0);
  await page.goto('/products?ui=v1');
  await expect(page).toHaveURL(/\/products/);
  await expect(page.locator('#catalog-view .product-title').getByText(product.name, { exact: true })).toBeVisible();
});

test('V1 detail uses the selected packaging throughout a direct product link', async ({ page }) => {
  await mockCatalog(page);
  await page.goto('/product?id=audit-a&ui=v1');
  const disclosure = page.getByRole('button', { name: 'Thông tin sản phẩm', exact: true });
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  if (await disclosure.isVisible()) await disclosure.click();
  const detailPackaging = page.locator('#pdp25-detail-content dt').getByText('Quy cách', { exact: true }).locator('+ dd');
  await expect(page.locator('.pdp211-quick-facts')).toHaveCount(0);
  const purchase = page.locator('.pdp25-info .pdp25-prices strong');
  for (const [name, price] of [['Lốc 6 gói', '70.000đ'], ['Gói 50 g', '12.500đ']]) {
    await page.getByRole('radio', { name: new RegExp(name) }).click();
    await expect(detailPackaging).toHaveText(name);
    await expect(purchase).toContainText(price);
  }
});

test('V1 unit keyboard navigation skips unavailable options and focuses the selected unit', async ({ page }) => {
  const unavailable = { id: 'carton', name: 'Thùng 48 gói', multiplier: 48, price: 500000 };
  const detail = { ...product, units: [product.units[0], unavailable, product.units[1]] };
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path === '/api/products' ? [detail] : path === '/api/products/audit-a' ? detail : [] });
  });
  await page.goto('/product?id=audit-a&ui=v1');
  const single = page.getByRole('radio', { name: /Gói 50 g/ });
  const carton = page.getByRole('radio', { name: /Thùng 48 gói/ });
  const pack = page.getByRole('radio', { name: /Lốc 6 gói/ });
  await expect(carton).toBeDisabled();
  await single.focus();
  await single.press('ArrowRight');
  await expect(pack).toHaveAttribute('aria-checked', 'true');
  await expect(pack).toBeFocused();
  await pack.press('Home');
  await expect(single).toBeFocused();
  await expect(single).toHaveAttribute('aria-checked', 'true');
  await single.press('End');
  await expect(pack).toBeFocused();
});

for(const width of [390,1440])test('V1 PDP reconnect verifies ordinary DOP product and locks stale purchase '+width,async({page})=>{
 let phase:'initial'|'failed'|'updated'='initial',reads=0;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  const current={...product,price:phase==='updated'?15000:product.price,units:product.units.map(u=>u.id==='single'&&phase==='updated'?{...u,price:15000}:u)};
  if(path==='/api/products/audit-a'){reads++; return phase==='failed'?r.fulfill({status:503,json:{message:'Unavailable'}}):r.fulfill({json:current});}
  return r.fulfill({json:path==='/api/products'?[current]:[]});
 });
 await page.setViewportSize({width,height:900});
 await page.goto('/product?id=audit-a&ui=v1');
 const root=page.locator('#pdp-view'),actions=root.locator('.pdp25-actions');
 await expect(root.locator('.pdp25-prices strong')).toHaveText('12.500đ');
 await expect(actions.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeEnabled();
 const prior=reads;phase='failed';
 await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));});
 await expect(root.getByText('Chưa xác nhận được giá và tồn kho.',{exact:false})).toBeVisible();
 expect(reads-prior).toBe(1);
 await expect(root.locator('.pdp25-prices strong')).toHaveText('12.500đ');
 await expect(actions.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeDisabled();
 await expect(actions.getByRole('button',{name:'Mua ngay',exact:true})).toBeDisabled();
 phase='updated';
 await root.locator('.pdp-detail-freshness').getByRole('button',{name:'Thử lại',exact:true}).click();
 await expect(root.locator('.pdp25-prices strong')).toHaveText('15.000đ');
 await expect(actions.getByRole('button',{name:'Mua ngay',exact:true})).toBeEnabled();
 await expect(root.locator('.pdp-detail-freshness')).toHaveCount(0);
});

test('V1 cached detail after same-route navigation is read-only until requested SKU is confirmed',async({page})=>{
 let release!:()=>void;
 const held=new Promise<void>(r=>{release=r});
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products/audit-b'){await held;return r.fulfill({status:503,json:{message:'Unavailable'}});}
  return r.fulfill({json:path==='/api/products'?[product,nextProduct]:path==='/api/products/audit-a'?product:[]});
 });
 await page.goto('/product?id=audit-a&ui=v1');
 await expect(page.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeEnabled();
 await page.evaluate(()=>{const el=document.querySelector('#app') as HTMLElement & {__vue_app__:{config:{globalProperties:{$router:{push(path:string):Promise<unknown>}}}}};return el.__vue_app__.config.globalProperties.$router.push('/product?id=audit-b&ui=v1');});
 try{
  await expect(page.getByRole('heading',{name:nextProduct.name,exact:true})).toBeVisible();
  await expect(page.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeDisabled();
 }finally{release();}
 await expect(page.locator('.pdp-detail-freshness')).toHaveAttribute('data-tone','warning');
 await expect(page.locator('.pdp25-actions').getByRole('button',{name:'Mua ngay',exact:true})).toBeDisabled();
});
test('V1 PDP stock recovery requires explicit approval before switching packaging',async({page})=>{
 let stock=40;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  const current={...product,inventory:{quantity:stock}};
  return r.fulfill({json:path==='/api/products'?[current]:path==='/api/products/audit-a'?current:[]});
 });
 await page.goto('/product?id=audit-a&homeUnit=pack&ui=v1');
 const actions=page.locator('.pdp25-actions'), add=actions.getByRole('button',{name:'Thêm vào giỏ',exact:true});
 await expect(page.getByRole('radio',{name:/Lốc 6 gói/})).toHaveAttribute('aria-checked','true');
 await expect(add).toBeEnabled();
 stock=2;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.locator('.pdp-detail-freshness')).toContainText('Quy cách “Lốc 6 gói”');
 await expect(page.getByRole('radio',{name:/Gói 50 g/})).toHaveAttribute('aria-checked','true');
 await expect(add).toBeDisabled();
 await page.getByRole('button',{name:'Xác nhận quy cách',exact:true}).click();
 await expect(add).toBeEnabled();
 await add.click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]').map((x:{productId:string,qty:number,unitId:string})=>({productId:x.productId,qty:x.qty,unitId:x.unitId})))).toEqual([{productId:'audit-a',qty:1,unitId:'single'}]);
});
test('V1 PDP network loss blocks purchase and reconnect waits for detail confirmation',async({page})=>{
 await mockCatalog(page);
 await page.goto('/product?id=audit-a&ui=v1');
 const actions=page.locator('.pdp25-actions'),add=actions.getByRole('button',{name:'Thêm vào giỏ',exact:true});
 await expect(add).toBeEnabled();
 await page.context().setOffline(true);
 await expect(page.locator('.pdp-detail-freshness')).toContainText('Mất kết nối');
 await expect(add).toBeDisabled();
 let release!:()=>void;
 const held=new Promise<void>(r=>{release=r});
 await page.route('**/api/products/audit-a',async r=>{await held;await r.fulfill({json:product});});
 await page.context().setOffline(false);
 try{
  await expect(page.locator('.pdp-detail-freshness')).toContainText('Đang cập nhật giá và tồn kho');
  await expect(add).toBeDisabled();
 }finally{release();}
 await expect(add).toBeEnabled();
});
test('V1 PDP two open tabs revalidate independent offers and remove an archived SKU',async({page,context})=>{
 let archived=false,stock=40;
 await context.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  const current={...product,inventory:{quantity:stock}};
  if(path==='/api/products/audit-a'&&archived)return r.fulfill({status:404,json:{}});
  return r.fulfill({json:path==='/api/products'?(archived?[]:[current]):path==='/api/products/audit-a'?current:[]});
 });
 const other=await context.newPage();
 for(const tab of [page,other]){
  await tab.goto('/product?id=audit-a&ui=v1');
  await expect(tab.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeEnabled();
 }
 stock=0;
 for(const tab of [page,other]){
  await tab.bringToFront();
  await tab.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(tab.locator('.pdp25-stock:visible')).toHaveText('Hết hàng');
  await expect(tab.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeDisabled();
 }
 archived=true;
 await other.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(other.getByRole('heading',{name:'Không tìm thấy sản phẩm',exact:true})).toBeVisible();
 await expect(other.locator('.pdp25-actions')).toHaveCount(0);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Không tìm thấy sản phẩm',exact:true})).toBeVisible();
 await expect(page.locator('.pdp25-actions')).toHaveCount(0);
 await other.close();
});

for(const width of [768,1366,1920])test('V1 desktop smart basket replaces add with exact stepper and artwork favorite '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 await mockCatalog(page);
 await page.goto('/product?id=audit-a&ui=v1');
 const root=page.locator('#pdp-view'),rail=root.locator('.pdp25-actions'),add=rail.getByRole('button',{name:'Thêm vào giỏ',exact:true}),buy=rail.getByRole('button',{name:'Mua ngay',exact:true});
 const favorite=root.locator('.pdp25-stage').getByRole('button',{name:'Yêu thích '+product.name,exact:true});
 await expect(favorite).toBeVisible();
 await expect(rail.locator('.pdp25-favorite')).toHaveCount(0);
 await expect(root.locator('.pdp211-quick-facts,.pdp25-quantity-row')).toHaveCount(0);
 await expect(root.locator('.v1-seller-byline')).toContainText('DOP Mart');
 await expect(root.locator('.v1-seller-byline svg')).toBeVisible();
 await expect(add).toBeEnabled();
 const initial=(await add.boundingBox())!, b=(await buy.boundingBox())!;
 expect(Math.abs(initial.y-b.y)).toBeLessThan(2);
 expect(Math.abs(initial.width-b.width)).toBeLessThan(2);
 await add.click();
 const step=rail.locator('.purchase-quantity'),count=step.locator('output');
 await expect(count).toHaveText('1');await expect(add).toHaveCount(0);
 await step.getByRole('button',{name:'Tăng số lượng trong giỏ'}).click();
 await expect(count).toHaveText('2');
 await expect(rail.locator('.pdp211-mobile-price strong')).toHaveText('25.000đ');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]').map((x:{qty:number,unitId:string})=>({qty:x.qty,unitId:x.unitId})))).toEqual([{qty:2,unitId:'single'}]);
 const qty=(await step.boundingBox())!,buyBox=(await buy.boundingBox())!;
 expect(Math.abs(qty.width-buyBox.width)).toBeLessThan(2);
 expect(Math.abs(initial.y-qty.y)).toBeLessThan(2);
 expect(Math.abs(qty.height-buyBox.height)).toBeLessThan(2);
 await step.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
 await expect(count).toHaveText('1');
 await step.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
 await expect(add).toBeEnabled();await expect(step).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('V1 desktop PDP partner identity and stale warning have readable separation',async({page})=>{
 const seller={id:'fixture-shop',name:'Gian hàng nước giải khát của đồng nghiệp',isOpenNow:true,selfFulfilled:false};
 const item={...product,partnerStoreId:seller.id,partnerStore:seller};
 let failure=false;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  return path==='/api/products/audit-a'&&failure?r.fulfill({status:503,json:{}}):
    r.fulfill({json:path==='/api/products'?[item]:path==='/api/products/audit-a'?item:[]});
 });
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/product?id=audit-a&ui=v1');
 const identity=page.locator('.v1-seller-byline');
 const link=identity.getByRole('link',{name:seller.name});
 await expect(link).toHaveAttribute('href',/store=fixture-shop/);
 await expect(link.locator('svg')).toBeVisible();
 await expect(identity).toContainText('DOP Mart giao');
 failure=true;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 const notice=page.locator('.pdp-detail-freshness');
 await expect(notice).toHaveAttribute('data-tone','warning');
 const n=(await notice.boundingBox())!,p=(await page.locator('.pdp211-price-panel').boundingBox())!;
 expect(p.y-(n.y+n.height)).toBeGreaterThanOrEqual(10);
});

// M14: the public detail and the independently loaded combo definition are
// separate observations. An Admin edit between them must not become a sale.
const m14Parts = ['Mì QA', 'Xúc xích QA', 'Snack QA'].map((name,index)=>({
  id:'m14-part-'+index, name, category:'snacks', active:true, price:10000, unit:'Gói',
  inventory:{quantity:20,availableQuantity:20},units:[],
}));
const m14Signature='b'.repeat(64);
const m14Offer={
  id:'combo:m14',name:'Combo M14',category:'combo',active:true,price:18000,oldPrice:20000,
  unit:'gói',inventory:{quantity:20,availableQuantity:20},units:[],
  comboItems:[{productId:m14Parts[0].id,qty:1},{productId:m14Parts[2].id,qty:1}],
  comboPurchase:{signature:m14Signature,components:[m14Parts[0],m14Parts[2]].map(p=>({
    productId:p.id,qty:1,unitId:'',multiplier:1,name:p.name,unitName:p.unit,unitPrice:p.price,lineNet:9000,availableBase:20,
  }))},
};
function m14Definition(stale:boolean){
  const parts=stale?[m14Parts[0],m14Parts[1]]:[m14Parts[0],m14Parts[2]];
  return {id:'m14',name:m14Offer.name,comboPrice:m14Offer.price,isActive:true,status:'active',
    offerSignature:stale?'a'.repeat(64):m14Signature,items:parts.map(p=>({productId:p.id,qty:1}))};
}
function m14GuestCart(page:Page){
  return page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]').map((row:{productId:string;qty:number})=>({productId:row.productId,qty:row.qty})));
}
for(const mode of ['stale','failed'] as const)test('M14 '+mode+' combo blocks purchase, then exact explicit recheck allows one addition',async({page})=>{
  let failure=true, reads=0;
  await page.route('**/api/**',route=>{
    const path=decodeURIComponent(new URL(route.request().url()).pathname);
    if(path==='/api/products')return route.fulfill({json:[...m14Parts,m14Offer]});
    if(path==='/api/products/'+m14Offer.id)return route.fulfill({json:m14Offer});
    if(path==='/api/combos'){
      reads++;
      return route.fulfill(failure&&mode==='failed'?{status:503,json:{}}:{json:[m14Definition(failure&&mode==='stale')]});
    }
    if(path==='/api/categories')return route.fulfill({json:[{id:'combo',name:'Combo'}]});
    return route.fulfill({json:[]});
  });
  await page.goto('/product?id='+encodeURIComponent(m14Offer.id)+'&ui=v1');
  await expect(page.locator('#pdp-view h1')).toHaveText(m14Offer.name);
  const warning=page.locator('.pdp-detail-freshness');
  await expect(warning).toBeVisible();
  await expect(page.locator('.commerce225-combo-grid')).toContainText(m14Parts[2].name);
  await expect(page.locator('.commerce225-combo-grid')).not.toContainText(m14Parts[1].name);
  const add=page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).first();
  await expect(add).toBeDisabled();
  expect(await m14GuestCart(page)).toEqual([]);
  failure=false;const beforeReads=reads;
  await warning.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(add).toBeEnabled();
  expect(reads).toBeGreaterThan(beforeReads);
  expect(await m14GuestCart(page)).toEqual([]);
  await add.click();
  await expect.poll(()=>m14GuestCart(page)).toEqual([{productId:m14Offer.id,qty:1}]);
});

test('M14 group combo sends the originally reviewed signature; stale 409 never replays',async({page})=>{
  let changed=false,qty=0,revision=1, writes=0;
  const replacement={...m14Offer,comboItems:[{productId:m14Parts[0].id,qty:1},{productId:m14Parts[1].id,qty:1}],
    comboPurchase:{signature:'c'.repeat(64),components:[m14Parts[0],m14Parts[1]].map(p=>({productId:p.id,qty:1,unitId:'',multiplier:1,name:p.name,unitName:p.unit,unitPrice:p.price,lineNet:9000,availableBase:20}))}};
  const offer=()=>changed?replacement:m14Offer;
  const room=()=>({id:'m14-room',inviteCode:'m14',name:'M14 QA',status:'OPEN',revision,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,
    members:[{id:'me',isMe:true,customer:{id:'me',name:'Tôi'},items:qty?[{productId:offer().id,unitId:'',quantity:qty,product:offer()}]:[],readyAt:null}]});
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','m14-owner');
    localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'m14',mode:'group',target:'m14'}));
    const base=window.fetch.bind(window);
    window.fetch=(input,opts)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/group-orders/m14-room/events'))return base(input,opts);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(){}}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  await page.route('**/api/**',r=>{
    const path=decodeURIComponent(new URL(r.request().url()).pathname);
    if(path==='/api/products')return r.fulfill({json:[...m14Parts,offer()]});
    if(path==='/api/products/'+m14Offer.id)return r.fulfill({json:offer()});
    if(path==='/api/combos')return r.fulfill({json:[{...m14Definition(false),offerSignature:offer().comboPurchase.signature,items:offer().comboItems}]});
    if(path==='/api/categories')return r.fulfill({json:[{id:'combo',name:'Combo'}]});
    if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
    if(path.endsWith('/invite/m14'))return r.fulfill({json:room()});
    if(path.includes('/group-orders/m14-room/items/')&&r.request().method()==='PUT'){
      writes++;const payload=r.request().postDataJSON();
      if(writes===1){expect(payload.expectedOfferSignature).toBe(m14Signature);changed=true;revision++;return r.fulfill({status:409,json:{code:'COMBO_OFFER_CHANGED',message:'Combo vừa thay đổi'}});}
      expect(payload.expectedOfferSignature).toBe(replacement.comboPurchase.signature);qty=payload.quantity;revision++;return r.fulfill({json:{ok:true}});
    }
    return r.fulfill({json:[]});
  });
  await page.goto('/product?id='+encodeURIComponent(m14Offer.id)+'&ui=v1');
  const add=page.getByRole('button',{name:'Thêm vào giỏ nhóm',exact:true});
  await expect(add).toBeEnabled();await add.click();
  await expect.poll(()=>writes).toBe(1);expect(qty).toBe(0);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.commerce225-combo-grid')).toContainText(m14Parts[1].name);
  await expect(add).toBeEnabled();expect(writes).toBe(1);
  await add.click();await expect.poll(()=>qty).toBe(1);expect(writes).toBe(2);
});

test('M14 offline and second tab recover the current combo without replaying an add',async({page,context})=>{
  let stale=false;
  await context.route('**/api/**',r=>{
    const path=decodeURIComponent(new URL(r.request().url()).pathname);
    if(path==='/api/products')return r.fulfill({json:[...m14Parts,m14Offer]});
    if(path==='/api/products/'+m14Offer.id)return r.fulfill({json:m14Offer});
    if(path==='/api/combos')return r.fulfill({json:[m14Definition(stale)]});
    if(path==='/api/categories')return r.fulfill({json:[{id:'combo',name:'Combo'}]});
    return r.fulfill({json:[]});
  });
  const url='/product?id='+encodeURIComponent(m14Offer.id)+'&ui=v1';
  await page.goto(url);
  const add=page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).first();
  await expect(add).toBeEnabled();
  await context.setOffline(true);
  await expect(add).toBeDisabled();
  stale=true;
  await context.setOffline(false);
  await expect(page.locator('.pdp-detail-freshness')).toContainText(/thành phần combo/i);
  await expect(add).toBeDisabled();
  expect(await m14GuestCart(page)).toEqual([]);
  const second=await context.newPage();
  await second.goto(url);
  await expect(second.getByRole('button',{name:'Thêm vào giỏ',exact:true}).first()).toBeDisabled();
  stale=false;
  await page.locator('.pdp-detail-freshness').getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(add).toBeEnabled();
  expect(await m14GuestCart(page)).toEqual([]);
  await second.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(second.getByRole('button',{name:'Thêm vào giỏ',exact:true}).first()).toBeEnabled();
  expect(await m14GuestCart(second)).toEqual([]);
  await second.close();
});
