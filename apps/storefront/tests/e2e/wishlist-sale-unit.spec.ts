import { expect, test, type Page } from '@playwright/test';

const can = {id:'can', productId:'drink', name:'Lon 250ml', multiplier:1, price:12500, oldPrice:15000, imagePath:'uploads/products/fixture/can.webp', isDefault:false, sortOrder:1};
const pack = {...can, id:'pack', name:'Lốc 6 lon', multiplier:6, price:70700, oldPrice:0, imagePath:'uploads/products/fixture/pack.webp', isDefault:true, sortOrder:2};
const product = {id:'drink', name:'Red Bull fixture', category:'drinks', unit:can.name, price:can.price, oldPrice:can.oldPrice, imagePath:can.imagePath, active:true, brand:'DOP', inventory:{quantity:25,availableQuantity:25}, units:[can,pack]};
type Line = {id:string; productId:string; unitId:string; quantity:number; unitPrice:number; unitName:string; unitMultiplier:number; availableUnitStock:number; product:typeof product};
type Write = {unitId:string; quantity:number; expectedQuantity?:number};

async function fixture(page:Page, groupMode=false) {
  const personal:Line[] = [], group:Line[] = [];
  const personalWrites:Write[] = [], groupWrites:Write[] = [];
  const personalQuotes:string[][] = [], groupQuotes:string[][] = [];
  let status='OPEN', revision=0;
  await page.addInitScript(groupMode=>{
    localStorage.setItem('dop_customer_access_token','fixture-customer');
    if(groupMode) localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'lunch',mode:'group',target:'lunch'}));
    const original=window.fetch.bind(window);
    window.fetch=(input,init)=>{
      const url=input instanceof Request?input.url:String(input);
      if(!new URL(url,location.href).pathname.endsWith('/events'))return original(input,init);
      const signal=init?.signal;
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){
        if(signal?.aborted){controller.close();return;}
        controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));
        signal?.addEventListener('abort',()=>{try{controller.close()}catch{}},{once:true});
      }}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  },groupMode);
  function put(rows:Line[],body:Write){
    const unit=product.units.find(u=>u.id===body.unitId);
    if(!unit)throw Error('Fixture requires the explicit unit ID');
    const index=rows.findIndex(row=>row.unitId===unit.id);
    if(index>=0)rows.splice(index,1);
    if(body.quantity)rows.push({id:'drink:'+unit.id,productId:product.id,unitId:unit.id,
      quantity:body.quantity,unitPrice:unit.price,unitName:unit.name,unitMultiplier:unit.multiplier,
      availableUnitStock:Math.floor(25/unit.multiplier),product:{...product,price:unit.price,unit:unit.name,imagePath:unit.imagePath,oldPrice:unit.oldPrice}});
  }
  const total=(rows:Line[])=>rows.reduce((sum,row)=>sum+row.quantity*row.unitPrice,0);
  const snapshot=()=>({id:'group-1',inviteCode:'lunch',name:'Nhóm DOP',status,revision,expiresAt:new Date(Date.now()+300000).toISOString(),
    ownerId:'customer',owner:{id:'customer',name:'Người mua'},isOwner:true,isMember:true,
    members:[{id:'member',customerId:'customer',isMe:true,customer:{id:'customer',name:'Người mua'},items:group,readyAt:status==='LOCKED'?new Date().toISOString():null}],
    items:group,total:total(group),itemCount:group.reduce((sum,row)=>sum+row.quantity,0)});
  const quote=(rows:Line[])=>({subtotal:total(rows),shippingFee:0,merchandiseDiscount:0,shippingDiscount:0,discount:0,total:total(rows),reviewToken:'fixture-review'});
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.replace(/^\/api/,'');
    let json:unknown=[];
    if(path==='/products')json=[product];
    else if(path==='/products/drink')json=product;
    else if(path==='/categories')json=[{id:'drinks',name:'Đồ uống'}];
    else if(path==='/commerce/profile')json={id:'customer',name:'Người mua',email:'fixture@example.test',phone:'0901234567'};
    else if(path==='/commerce/addresses')json=[{id:'addr',recipient:'Người mua',phone:'0901234567',address:'Tầng 3, bàn A12'}];
    else if(path==='/commerce/wishlist')json=[{productId:product.id}];
    else if(path==='/commerce/cart')json=personal;
    else if(path==='/commerce/cart/drink'&&req.method()==='PUT'){const body=req.postDataJSON();personalWrites.push(body);put(personal,body);json={ok:true};}
    else if(path==='/commerce/group-orders/invite/lunch')json=snapshot();
    else if(path==='/commerce/group-orders/group-1/items/drink'&&req.method()==='PUT'){const body=req.postDataJSON();groupWrites.push(body);put(group,body);revision++;json=snapshot();}
    else if(path==='/commerce/quote'){const keys=req.postDataJSON().productIds??[];personalQuotes.push(keys);json=quote(personal.filter(row=>keys.includes(row.id)));}
    else if(path==='/commerce/group-orders/group-1/quote'){groupQuotes.push(group.map(row=>row.id));json=quote(group);}
    await route.fulfill({json});
  });
  await page.route('**/uploads/products/fixture/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>'}));
  return {personalWrites,groupWrites,personalQuotes,groupQuotes,lock(){status='LOCKED';revision++;}};
}

for(const ui of ['v1','v2','v3'] as const) {
  test.describe(ui,()=>{
    test('wishlist card, detail, personal basket and checkout retain the displayed pack',async({page})=>{
      const api=await fixture(page);
      await page.goto('/account?tab=wishlist&ui='+ui);
      await expect(page.locator('script[type=module][src*="/assets'+(ui==='v1'?'':'-'+ui)+'/"]')).toHaveCount(1);
      const card=page.locator('.customer212-wish-card .product-card');
      await expect(card).toHaveCount(1);
      await expect(card).toContainText('70.700đ');
      await expect(card).toContainText(pack.name);
      await expect(card).not.toContainText('12.500đ');
      await expect(card.locator('.product-media img')).toHaveAttribute('src',/\/pack\.webp$/);
      await card.locator('a.product-media').click();
      await expect(page).toHaveURL(/homeUnit=pack/);
      await expect(page.getByRole('radio',{name:/Lốc 6 lon/})).toHaveAttribute('aria-checked','true');
      await page.goto('/account?tab=wishlist');
      await card.locator('.cart-add-btn').click();
      await expect.poll(()=>api.personalWrites.map(row=>row.unitId)).toEqual(['pack']);
      await page.getByRole('button',{name:'Chọn món',exact:true}).click();
      await page.getByRole('checkbox',{name:'Chọn Red Bull fixture'}).check();
      await expect(page.locator('.customer212-selection')).toContainText('70.700đ');
      await page.getByRole('button',{name:'Thêm vào giỏ cá nhân',exact:true}).click();
      await expect.poll(()=>api.personalWrites).toEqual(ui==='v1'?[{unitId:'pack',quantity:1,expectedQuantity:0},{unitId:'pack',quantity:2,expectedQuantity:1}]:[{unitId:'pack',quantity:1},{unitId:'pack',quantity:2}]);
      await page.goto('/cart');
      const row=page.locator('.cart25-row');
      await expect(row).toHaveCount(1);
      await expect(row).toContainText(pack.name);
      await expect(row).toContainText('141.400đ');
      await expect(row.locator('.cart25-image img')).toHaveAttribute('src',/\/pack\.webp$/);
      if(ui==='v1')await expect(row.locator('.cart25-image')).toHaveAttribute('href',/homeUnit=pack/);
      await page.goto('/checkout');
      await expect(page.locator('.checkout25-order-item')).toContainText(pack.name);
      await expect(page.locator('.checkout25-order-item')).toContainText('141.400đ');
      await expect(page.locator('.checkout25-order-image img')).toHaveAttribute('src',/\/pack\.webp$/);
      await expect.poll(()=>api.personalQuotes.some(keys=>keys.length===1&&keys[0]==='drink:pack')).toBe(true);
      expect(api.groupWrites).toEqual([]);
    });

    test('wishlist group basket and locked group quote use the exact pack without a personal write',async({page})=>{
      const api=await fixture(page,true);
      await page.goto('/account?tab=wishlist&ui='+ui);
      await expect(page.locator('script[type=module][src*="/assets'+(ui==='v1'?'':'-'+ui)+'/"]')).toHaveCount(1);
      await expect(page.getByTestId('group-shopping-mode')).toHaveText('Đang mua cho nhóm');
      await page.getByRole('button',{name:'Chọn món',exact:true}).click();
      await page.getByRole('checkbox',{name:'Chọn Red Bull fixture'}).check();
      await page.getByRole('button',{name:'Thêm vào giỏ nhóm',exact:true}).click();
      await expect.poll(()=>api.groupWrites).toEqual([{unitId:'pack',quantity:1,expectedQuantity:0}]);
      await page.goto('/group-order/lunch');
      // The expanded member panel may retain a hidden read-only copy. Assert the actual visible editable line.
      const visibleLine = page.locator('.gs-line:visible');
      await expect(visibleLine).toHaveCount(1);
      await expect(visibleLine).toContainText(pack.name);
      await expect(visibleLine).toContainText('70.700đ');
      api.lock();
      await page.reload();
      await page.getByLabel('Người nhận').fill('Người mua');
      await page.getByLabel('Số điện thoại').fill('0901234567');
      await page.getByLabel('Địa chỉ giao hàng').fill('Tầng 3, bàn A12');
      await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
      await expect.poll(()=>api.groupQuotes).toContainEqual(['drink:pack']);
      await expect(page.getByTestId('group-payment-panel')).toBeVisible();
      expect(api.personalWrites).toEqual([]);
    });
  });
}

test('V1 buy now from a direct link quotes only the selected can while retaining the pack', async ({page}) => {
  const api = await fixture(page);
  await page.goto('/product?id=drink&ui=v1');
  await page.getByRole('radio', {name: /Lốc 6 lon/}).click();
  await page.getByRole('button', {name: 'Thêm vào giỏ', exact: true}).click();
  await expect.poll(() => api.personalWrites.map(row => row.unitId)).toEqual(['pack']);
  await page.getByRole('radio', {name: /Lon 250ml/}).click();
  await page.getByRole('button', {name: 'Mua ngay', exact: true}).click();
  await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
  await expect(page.locator('.checkout25-order-item')).toContainText('12.500đ');
  await expect.poll(() => api.personalQuotes.at(-1)).toEqual(['drink:can']);
  await page.goto('/cart');
  await expect(page.locator('.cart25-row')).toHaveCount(2);
});

test('V1 Back from partial checkout keeps both sale units and the selected line only',async({page})=>{
 const api=await fixture(page);
 await page.goto('/product?id=drink&ui=v1');
 for(const unit of [/Lốc 6 lon/,/Lon 250ml/]){
  await page.getByRole('radio',{name:unit}).click();
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
 }
 await expect.poll(()=>api.personalWrites.map(row=>row.unitId)).toEqual(['pack','can']);
 await page.goto('/cart?ui=v1');
 const packRow=page.locator('.cart25-row').filter({hasText:pack.name});
 const canRow=page.locator('.cart25-row').filter({hasText:can.name});
 await expect(packRow).toHaveCount(1);await expect(canRow).toHaveCount(1);
 await packRow.getByRole('checkbox').uncheck();
 await page.getByRole('button',{name:/^Thanh toán/}).click();
 await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
 await expect.poll(()=>api.personalQuotes.at(-1)).toEqual(['drink:can']);
 await page.goBack();
 await expect(packRow.getByRole('checkbox')).not.toBeChecked();
 await expect(canRow.getByRole('checkbox')).toBeChecked();
 expect(api.personalWrites).toHaveLength(2);
});

test('V1 historical order rows show only the matching recorded pack without substituting missing units',async({page})=>{
  await fixture(page);
  const order={id:'test-order',status:'completed',createdAt:new Date().toISOString(),total:90700,payment:'COD',
    items:[{productId:'drink',productNameAtSale:'Red Bull fixture',quantity:1,unitPrice:70700,unitId:'pack',unitName:pack.name,unitMultiplier:6},
      {productId:'drink',productNameAtSale:'Quy cách cũ',quantity:1,unitPrice:20000,unitId:'removed',unitName:'Thùng cũ',unitMultiplier:2}]};
  await page.route(url=>url.pathname==='/api/commerce/orders',route=>route.fulfill({json:{items:[order],total:1,counts:{all:1,delivered:1},activeCount:0}}));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/orders?ui=v1');
  await expect(page.locator('.customer26-order-product').first().locator('img')).toHaveAttribute('src',/\/pack\.webp$/);
  await expect(page.locator('.customer26-order-product').nth(1).locator('.artwork-empty')).toBeVisible();
  await page.getByRole('button',{name:'Chi tiết',exact:true}).first().click();
  const line=page.locator('.v1-order-item-row');
  await expect(line).toHaveCount(2);
  await expect(line.first().locator('.transaction-product-thumb img')).toHaveAttribute('src',/\/pack\.webp$/);
  await expect(line.first().getByRole('link',{name:'Red Bull fixture'})).toHaveAttribute('href',/homeUnit=pack/);
  await expect(line.first()).toContainText('70.700đ');
  await expect(line.nth(1).locator('.artwork-empty')).toBeVisible();
  await expect(line.nth(1)).toContainText('20.000đ');
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('V1 desktop smart cart buys exactly the existing selected quantity without adding twice',async({page})=>{
 const api=await fixture(page);
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/product?id=drink&homeUnit=pack&ui=v1');
 const rail=page.locator('.pdp25-actions'),step=rail.locator('.purchase-quantity');
 await rail.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
 await expect(step.locator('output')).toHaveText('1');
 await step.getByRole('button',{name:'Tăng số lượng trong giỏ'}).click();
 await expect(step.locator('output')).toHaveText('2');
 await expect(rail.locator('.pdp211-mobile-price strong')).toHaveText('141.400đ');
 await rail.getByRole('button',{name:'Mua ngay',exact:true}).click();
 await expect(page.locator('.checkout25-order-item')).toContainText('141.400đ');
 await expect.poll(()=>api.personalQuotes.at(-1)).toEqual(['drink:pack']);
 expect(api.personalWrites.map(x=>[x.unitId,x.quantity])).toEqual([['pack',1],['pack',2]]);
 expect(api.groupWrites).toEqual([]);
});

test('V1 desktop smart group basket uses the selected unit and never writes personal cart',async({page})=>{
 const api=await fixture(page,true);
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/product?id=drink&homeUnit=pack&ui=v1');
 await expect(page.getByTestId('group-shopping-mode')).toHaveText('Đang mua cho nhóm');
 const rail=page.locator('.pdp25-actions'),step=rail.locator('.purchase-quantity');
 await rail.getByRole('button',{name:'Thêm vào giỏ nhóm',exact:true}).click();
 await expect(step.locator('output')).toHaveText('1');
 await step.getByRole('button',{name:'Tăng số lượng trong giỏ nhóm'}).click();
 await expect(step.locator('output')).toHaveText('2');
 await step.getByRole('button',{name:'Giảm số lượng trong giỏ nhóm'}).click();
 await expect(step.locator('output')).toHaveText('1');
 await expect(rail.getByRole('link',{name:'Xem giỏ nhóm'})).toBeVisible();
 expect(api.groupWrites.map(x=>[x.unitId,x.quantity])).toEqual([['pack',1],['pack',2],['pack',1]]);
 expect(api.personalWrites).toEqual([]);
});

for(const width of [390,1366])test('V1 ORDER-01 unavailable historical unit has an explicit current-product link '+width,async({page})=>{
  await fixture(page);await page.setViewportSize({width,height:900});
  const order={id:'history-units',status:'completed',createdAt:new Date().toISOString(),total:194900,payment:'cod',items:[
    {productId:'drink',productNameAtSale:'Lốc đúng quy cách',quantity:1,unitPrice:70700,unitId:'pack',unitName:pack.name,unitMultiplier:6},
    {productId:'drink',productNameAtSale:'Thùng đã bỏ',quantity:1,unitPrice:20000,unitId:'removed',unitName:'Thùng cũ',unitMultiplier:2},
    {productId:'drink',productNameAtSale:'Lốc đổi kích cỡ',quantity:1,unitPrice:21000,unitId:'pack',unitName:pack.name,unitMultiplier:4},
    {productId:'drink',productNameAtSale:'Lốc lịch sử theo tên',quantity:1,unitPrice:70700,unitName:pack.name,unitMultiplier:6},
    {productId:'drink',productNameAtSale:'Dữ liệu thiếu quy cách',quantity:1,unitPrice:12500,unitMultiplier:1},
  ]};
  await page.route(url=>url.pathname==='/api/commerce/orders',route=>route.fulfill({json:{items:[order],total:1,counts:{all:1,delivered:1},activeCount:0}}));
  await page.goto('/orders?ui=v1&order='+order.id);
  const list=page.locator('.customer26-order-product'),detail=page.getByRole('region',{name:'Chi tiết đơn '+order.id});
  await expect(list.first()).toHaveAttribute('href',/homeUnit=pack/);
  for(const line of [list.nth(1),list.nth(2),detail.locator('.v1-order-item-row').nth(1),detail.locator('.v1-order-item-row').nth(2)]){
    await expect(line.getByText('Quy cách cũ không còn khả dụng.',{exact:true})).toBeVisible();
    const current=line.getByRole('link',{name:/Xem món hiện tại thay cho/});
    await expect(current).toHaveAttribute('href',/\/product\?id=drink$/);
    await expect(line.locator('.artwork-empty')).toBeVisible();
    await expect(line.getByRole('link')).toHaveCount(1);
  }
  await expect(detail.locator('.v1-order-item-row').nth(1)).toContainText('20.000đ');
  await expect(detail.locator('.v1-order-item-row').nth(2)).toContainText('21.000đ');
  await expect(detail.getByRole('link',{name:'Lốc lịch sử theo tên'})).toHaveAttribute('href',/homeUnit=pack/);
  await expect(detail.locator('.v1-order-item-row').last().getByRole('link',{name:/Xem món hiện tại thay cho/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
