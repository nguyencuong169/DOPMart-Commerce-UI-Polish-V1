import { expect, test, type Page } from '@playwright/test';

const product = {id:'qa-ux',name:'Món kiểm thử',category:'drinks',unit:'Lon',brand:'DOP',active:true,price:12000,
  inventory:{quantity:20,availableQuantity:20},units:[{id:'u-1',productId:'qa-ux',name:'Lon',multiplier:1,price:12000,isDefault:true}]};
const profile = {id:'qa-ux-user',name:'Nguyễn Minh Anh',phone:'0900000000',email:'qa@example.test'};
const store = {id:'qa-ux-store',name:'Quầy kiểm thử',themeTone:'green',status:'ACTIVE',isOpenNow:true,availability:'open',previewProducts:[product],activeProductCount:1,inStockProductCount:1,availableProductCount:1};
const line = {id:'qa-line',productId:product.id,unitId:'u-1',quantity:2,unitName:'Lon',unitPrice:12000,availableUnitStock:20,product};
const room = {id:'qa-room',name:'Nhóm kiểm thử',inviteCode:'qa-room',status:'OPEN',revision:1,ownerId:profile.id,isOwner:true,isMember:true,
  expiresAt:new Date(Date.now()+3600000).toISOString(),members:[{id:'me',customerId:profile.id,customer:profile,isMe:true,items:[line],readyAt:null}],items:[line],total:24000,itemCount:2};
const notice = {id:'qa-notice',kind:'order_confirmed',title:'Đã xác nhận đơn',body:'Đã nhận đơn kiểm thử.',href:'/orders',createdAt:new Date().toISOString(),readAt:null};
async function fixture(page:Page, guest=false) {
  const state={quoteFail:false,read:false,cartEmpty:false};
  await page.addInitScript(({guest,line})=>{
    if(!guest)localStorage.setItem('dop_customer_access_token','qa-ux');
    else if(!sessionStorage.getItem('ux-init')){sessionStorage.setItem('ux-init','yes');localStorage.setItem('dop_remote_guest_cart', JSON.stringify([{id:line.productId+':'+line.unitId,productId:line.productId,unitId:line.unitId,qty:2,stock:20,unitPrice:12000,unitName:'Lon',checked:true}]));}
  },{guest,line});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',async route=>{
    const p=new URL(route.request().url()).pathname;
    if(p.endsWith('/events'))return route.fulfill({status:503,json:{}});
    if(p.endsWith('/guest/quote')&&state.quoteFail)return route.fulfill({status:503,json:{message:'Thử lại'}});
    if(p.endsWith('/notifications/read-all')){state.read=true;return route.fulfill({json:{ok:true}});}
    const json=p==='/api/products'?[product]:p==='/api/categories'?[{id:'drinks',name:'Đồ uống'}]
      :p==='/api/commerce/profile'?profile
      :p==='/api/commerce/cart'?(state.cartEmpty?[]:[line])
      :p==='/api/commerce/wishlist'?[{productId:product.id}]
      :p==='/api/partner-stores'?[store]
      :p==='/api/seller'?{store,products:[product],vouchers:[]}
      :p.endsWith('/seller/orders/queue')?{open:1,pending:1}
      :p.endsWith('/group-orders/invite/qa-room')?room
      :p.endsWith('/notifications')?{items:[{...notice,readAt:state.read?new Date().toISOString():null}],unreadCount:state.read?0:1}
      :p.endsWith('/classifieds')?{entries:[],mine:[],hiddenCount:0}
      :p.endsWith('/guest/quote')?{subtotal:24000,shippingFee:0,total:24000,reviewToken:'qa',items:[{productId:product.id,unitId:'u-1',quantity:2,name:product.name,unitName:'Lon',unitPrice:12000}]}
      :p.endsWith('/commerce/quote')?{subtotal:24000,shippingFee:0,discount:0,total:24000,reviewToken:'qa',amountDue:24000,prepaid:{balance:0,eligible:0,applied:0,remaining:0}}:[];
    return route.fulfill({json});
  });
  return state;
}

for(const width of [320,390]) test('V1 unclipped account and active group nav '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await fixture(page);
  await page.goto('/account?ui=v1');
  const labels=page.locator('.acct-glance-label');
  await expect(labels).toHaveCount(4);
  expect(await labels.evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1))).toBe(true);
  await page.goto('/group-order/qa-room?ui=v1');
  const nav=page.locator('.mobile-bnav--group-active .bnav-label');
  await expect(nav).toHaveCount(5);
  await expect(nav.first()).toBeHidden();
  const activeDock=page.locator('.mobile-bnav--group-active');
  const groupTab=activeDock.getByRole('link',{name:/Giỏ nhóm,/});
  const track=activeDock.locator('.bnav-active-track');
  await expect(groupTab).toHaveClass(/bnav-item--selected/);
  await expect.poll(async()=>Math.abs((await track.boundingBox())!.x+(await track.boundingBox())!.width/2-(await groupTab.boundingBox())!.x-(await groupTab.boundingBox())!.width/2)).toBeLessThan(2);
  await expect(activeDock.getByRole('button',{name:'Menu tài khoản'})).toBeVisible();
  expect(await page.locator('.mobile-bnav--group-active .bnav-item').evaluateAll(els=>els.every(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;}))).toBe(true);
  await page.goto('/my-store?ui=v1');
  const tab=page.locator('.seller-workspace-tabs');
  await expect(tab.getByRole('button',{name:'Thống kê'})).toBeVisible();
  expect(await tab.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
for(const width of [390,1366]) test('V1 visible label and semantic list '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await fixture(page);
  await page.goto('/account?tab=wishlist&ui=v1');
  await expect(page.getByRole('button',{name:/^Lọc yêu thích:.*Bộ lọc/})).toBeVisible();
  await page.locator('.commerce-notification-trigger').click();
  const dialog=page.getByRole('dialog',{name:'Thông báo'});
  const readAll=dialog.getByRole('button',{name:width===390?'Đọc hết':'Đánh dấu tất cả đã đọc',exact:true});
  await expect(readAll).toBeVisible();
  await readAll.click();await expect(readAll).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/rao-vat?ui=v1');
  await expect(page.getByRole('list',{name:'Lọc theo chuyên mục'})).toBeVisible();
  await expect(page.getByRole('list',{name:'Lọc theo chuyên mục'}).getByRole('listitem').first()).toBeVisible();
  await page.goto('/partner-stores?ui=v1');
  if(width===390){
    const filter=page.getByRole('button',{name:/^Lọc trạng thái gian hàng:/});
    await filter.click();
    await expect(page.getByRole('listbox',{name:'Lọc trạng thái gian hàng'}).getByRole('option',{name:/Đang nhận đơn · 1/})).toBeVisible();
    await page.keyboard.press('Escape');
  } else {
    const filters=page.getByRole('group',{name:'Lọc trạng thái gian hàng'});
    await expect(filters.getByRole('button',{name:/Đang nhận đơn · 1/})).toBeVisible();
  }
});
test('V1 mobile auth slogan contrast remains readable after removing the desktop fascia',async({page})=>{
  await page.setViewportSize({width:1366,height:768});await fixture(page,true);
  await page.goto('/login?ui=v1');
  await expect(page.locator('.v1-store-header,.v1-store-awning')).toHaveCount(0);
  await page.setViewportSize({width:375,height:812});
  const text=page.locator('.v1-mobile-slogan-cutout .v1-cutout-gold');
  await expect(text).toBeVisible();
  const ratio=await text.evaluate(e=>{
    const ctx=document.createElement('canvas').getContext('2d')!;
    function rgb(value:string){ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);}
    function luminance(v:number[]){return v.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);}
    const s=getComputedStyle(e);
    // Resolve the custom property through a temporary paint probe, not CSS string parsing.
    const probe=document.createElement('i');probe.style.color='var(--commerce-paper)';e.append(probe);
    const bg=getComputedStyle(probe).color;probe.remove();
    const a=luminance(rgb(s.color)),b=luminance(rgb(bg));
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});
for(const width of [320,390]) test('V1 guest has one reachable quote rail and invalid delivery cannot submit '+width,async({page})=>{
  await page.setViewportSize({width,height:844});const state=await fixture(page,true);
  await page.goto('/checkout?ui=v1');
  const button=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  const rail=page.locator('.guest-confirm-rail.purchase-mobile-rail');
  await expect(button).toHaveCount(1);
  await expect(rail).toBeVisible();await expect(button).toBeEnabled();
  await expect(rail.locator('strong')).toHaveText('24.000đ');
  if(process.env.AUDIT_SHOTS)await page.screenshot({path:test.info().outputPath('pickup.png'),animations:'disabled'});
  const box=(await button.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.y+box.height).toBeLessThanOrEqual(844);
  await expect(page.locator('.mobile-bnav')).toBeHidden();
  await page.getByRole('radio',{name:/DOP giao hàng/}).check();await expect(button).toBeDisabled();
  await page.getByLabel('Tên người nhận').fill('Khách QA');
  await page.getByRole('radio',{name:'Tầng 14',exact:true}).check();
  await expect(button).toBeEnabled();
  state.quoteFail=true;await page.reload();
  await expect(button).toBeDisabled();await expect(rail).toHaveCount(0);
});
test('V1 cart keeps group creation as secondary action',async({page})=>{
  await page.setViewportSize({width:390,height:844});await fixture(page);
  await page.goto('/cart?ui=v1');
  const group=page.getByRole('button',{name:'Tạo nhóm',exact:true});
  await expect(group).toBeVisible();
  const button=page.getByRole('button',{name:/Thanh toán/}).first();
  await expect(button).toBeVisible();
  expect(await group.evaluate(e=>getComputedStyle(e).backgroundColor)).not.toEqual(await button.evaluate(e=>getComputedStyle(e).backgroundColor));
  expect((await group.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});


for (const width of [390,1440]) test('V1 market stepper edits only the showcased unit and revalidates increases at '+width+'px', async ({page}) => {
  await page.setViewportSize({width,height:844});
  await fixture(page);
  const offer = {...product, partnerStoreId:store.id, units:[
    {...product.units[0],isDefault:false},
    {id:'u-6',productId:product.id,name:'Lốc 6',multiplier:6,price:69000,isDefault:true},
  ]};
  const bulk = {...line,id:'qa-bulk',unitId:'u-6',unitName:'Lốc 6',unitPrice:69000,unitMultiplier:6,quantity:1,product:offer};
  let quantity=0, stalePrice=false, isOpen=true;
  let marketReads=0;
  const writes:Array<{quantity:number;unitId:string}>=[];
  await page.route('**/api/products',r=>r.fulfill({json:[offer]}));
  await page.route('**/api/partner-stores',r=>{
    marketReads++;
    const shown=stalePrice?{...offer,units:[{...offer.units[0],price:12500},offer.units[1]]}:offer;
    return r.fulfill({json:[{...store,isOpenNow:isOpen,availability:isOpen?'open':'outside_hours',previewProducts:[shown]}]});
  });
  await page.route('**/api/commerce/cart',r=>r.fulfill({json:[
    bulk,...(quantity?[{...line,quantity,unitMultiplier:1,product:offer}]:[]),
  ]}));
  await page.route('**/api/commerce/cart/'+product.id,r=>{
    const write=r.request().postDataJSON();
    writes.push(write);
    expect(write.unitId).toBe('u-1');
    quantity=write.quantity;
    return r.fulfill({json:[]});
  });
  await page.goto('/partner-stores?ui=v1');
  const card=page.locator('.market-v1 [data-market-dish]').first();
  const summary=card.locator('.card-unit-summary');
  const picker=card.getByRole('dialog',{name:/Chọn quy cách/});
  const row=picker.locator('.card-unit-option').filter({hasText:'Lon'});
  const selected=row.locator('.card-qty-stepper');
  const plus=selected.getByRole('button',{name:/Tăng số lượng/});
  const minus=selected.getByRole('button',{name:/Giảm số lượng/});
  // Large pack is already selected; do not show a misleading single-unit stepper.
  await expect(summary).toHaveText('1 lốc 6');
  await expect(card.locator('.product-bottom .card-qty-stepper')).toHaveCount(0);
  await summary.click();
  await expect(picker).toBeVisible();
  const readsBeforeAdd=marketReads;
  await row.getByRole('button',{name:/Thêm Lon/}).click();
  await expect(selected.locator('output')).toHaveText('1');
  expect(marketReads).toBeGreaterThan(readsBeforeAdd);
  await plus.click();
  await expect(selected.locator('output')).toHaveText('2');
  expect(writes).toEqual([{quantity:1,unitId:'u-1',expectedQuantity:0},{quantity:2,unitId:'u-1',expectedQuantity:1}]);
  stalePrice=true;
  await plus.click();
  await expect(page.getByText('Món, giá hoặc quy cách vừa thay đổi. Xem lại kệ trước khi thêm.')).toBeVisible();
  expect(writes).toHaveLength(2);
  stalePrice=false;
  isOpen=false;
  await page.reload();
  await summary.click();
  await expect(selected.locator('output')).toHaveText('2');
  await expect(plus).toBeDisabled();
  await expect(minus).toBeEnabled();
  for(const button of [plus,minus]){
    const rect=await button.boundingBox();
    expect(rect!.height).toBeGreaterThanOrEqual(44);
    expect(rect!.width).toBeGreaterThanOrEqual(44);
  }
  await minus.click();
  await expect(selected.locator('output')).toHaveText('1');
  await minus.click();
  await expect(selected).toHaveCount(0);
  await expect(row.getByRole('button',{name:/Thêm Lon/})).toBeDisabled();
  await expect(summary).toHaveText('1 lốc 6');
  expect(writes).toEqual([
    {quantity:1,unitId:'u-1',expectedQuantity:0},{quantity:2,unitId:'u-1',expectedQuantity:1},
    {quantity:1,unitId:'u-1',expectedQuantity:2},{quantity:0,unitId:'u-1',expectedQuantity:1},
  ]);
});
