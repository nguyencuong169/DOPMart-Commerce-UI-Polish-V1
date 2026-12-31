import { expandCheckoutPanel } from './visualFixture';
import {expect,test,type Page} from '@playwright/test';
const code='SAME10';
const stores=['shop-a','shop-b'].map((id,i)=>({id,name:'Gian hàng '+(i?'B':'A'),logoPath:null,tagline:'Món ngon',description:'',ownerName:'QA',contactInfo:'',themeTone:'orange',status:'ACTIVE',sortOrder:i,availability:'open',isOpenNow:true,selfFulfilled:true,voucherEligible:true,activeProductCount:1,availableProductCount:1,inStockProductCount:1}));
const products=[
 {id:'dop-test',name:'Món DOP',price:50000,unit:'Gói',category:'dry',active:true,inventory:{quantity:20,availableQuantity:20},imagePath:'uploads/products/qa/test.webp'},
 ...stores.map((s,i)=>({id:'product-'+s.id,name:'Món '+s.name,price:20000,unit:'Gói',category:'dry',active:true,inventory:{quantity:20,availableQuantity:20},partnerStoreId:s.id,partnerStore:s,imagePath:'uploads/products/qa/test.webp',units:[{id:'unit-'+i,name:'Gói',price:20000,multiplier:1,isDefault:true}]})),
];
const offers=stores.map((s,i)=>({id:'voucher-'+i,code,kind:'fixed',value:i?3000:2000,minimum:0,accountLimit:1,startsAt:null,endsAt:null as string|null,status:'available',partnerStoreId:s.id,issuerName:s.name,storeOpen:true,saved:false,ownUses:0}));
async function fixture(page:Page,dopSaved=false){
 const state={expired:false,full:false,walletOffline:false,groupOpen:false,holdSave:null as Promise<void>|null};
 const rows=offers.map(p=>({...p}));
 const quotes:any[]=[],submitted:any[]=[];
 const cart=products.slice(0,2).map(p=>({productId:p.id,quantity:1,unitId:(p as any).units?.[0]?.id,unitName:p.unit,unitPrice:p.price,availableUnitStock:20,product:p}));
 await page.addInitScript(()=>{if(!sessionStorage.getItem('qa-initial-login')){localStorage.setItem('dop_customer_access_token','fixture-partner-wallet');sessionStorage.setItem('qa-initial-login','1');}});
 await page.context().route('**/uploads/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#dc2626"/></svg>'}));
 await page.context().route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname,method=r.request().method();let json:unknown=[];
  if(path==='/api/commerce/notifications')json={unreadCount:1,items:[{id:'notice-a',kind:'voucher_expiring',title:'Voucher gian A',body:code,createdAt:new Date().toISOString(),readAt:null,href:'/account?tab=vouchers&partnerVoucher=voucher-0'}]};
  if(path.endsWith('/notifications/notice-a/read'))json={ok:true};
  const other=r.request().headers().authorization==='Bearer fixture-other';
  if(state.walletOffline&&['/api/commerce/saved-vouchers','/api/commerce/partner-voucher-catalog'].includes(path))return r.abort('failed');
  if(path==='/api/commerce/profile')json={id:other?'qa-other':'qa-customer',name:other?'QA khác':'QA',email:'qa@example.test'};
  if(path==='/api/commerce/addresses')json=[{id:'office',recipient:'QA Buyer',phone:'0900000000',address:'Bàn QA'}];
  if(path==='/api/products')json=products;
  if(path==='/api/categories')json=[{id:'dry',name:'Đồ khô'}];
  if(path==='/api/partner-stores')json=stores.map((s,i)=>({...s,previewProducts:[products[i+1]]}));
  if(path==='/api/promotions')json=[{code,kind:'fixed',value:1000,minimum:0,accountLimit:1}];
  if(path==='/api/commerce/saved-vouchers')json=dopSaved&&!other?[{promotionCode:code}]:[];
  if(path==='/api/commerce/voucher-catalog')json={signedIn:true,offers:[{code,kind:'fixed',value:1000,minimum:0,status:'available',saved:dopSaved&&!other,ownUses:0}]};
  if(path==='/api/commerce/partner-voucher-catalog')json=rows.map(o=>({...o,saved:!other&&o.saved}));
  if(path==='/api/commerce/saved-vouchers/'+code){dopSaved=method==='PUT';json={ok:true};}
  if(path.startsWith('/api/commerce/saved-partner-vouchers/')){
   if(method==='PUT'&&state.holdSave)await state.holdSave;
   if(state.full&&method==='PUT')return r.fulfill({status:409,json:{code:'VOUCHER_WALLET_LIMIT',message:'Kho đã đủ 30 voucher khả dụng.'}});
   const id=path.split('/').at(-1);const offer=rows.find(o=>o.id===id)!;offer.saved=method==='PUT';json={ok:true};
  }
  if(path==='/api/commerce/cart')json=cart;
  if(['/api/commerce/group-orders/invite/qa-group','/api/commerce/group-orders/fixture-group'].includes(path)){
   const items=cart.map((line,i)=>({...line,id:'line-'+i}));
   const owner={id:'qa-customer',name:'QA Buyer'};
   json={id:'fixture-group',inviteCode:'qa-group',name:'Nhóm QA',status:state.groupOpen?'OPEN':'LOCKED',ownerId:owner.id,owner,
    createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+1200000).toISOString(),revision:1,isOwner:true,isMember:true,checkoutInProgress:false,
    members:[{id:'member',customerId:owner.id,customer:owner,isMe:true,readyAt:state.groupOpen?null:new Date().toISOString(),items}],items,itemCount:2,total:70000};
  }
  if(path==='/api/commerce/group-orders/fixture-group/checkout'||path==='/api/commerce/checkout'){
   submitted.push(r.request().postDataJSON());
   state.expired=true;rows[0].status='expired';
   return r.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',sellerStoreId:'shop-a',message:'Voucher của Gian hàng A đã hết hạn.'}});
  }
  if(path==='/api/commerce/quote'||path==='/api/commerce/group-orders/fixture-group/quote'){
   const b=r.request().postDataJSON();quotes.push(b);
   if(state.expired&&b.sellerVoucherCodes?.['shop-a'])return r.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',sellerStoreId:'shop-a',message:'Voucher của Gian hàng A đã hết hạn.'}});
   const d=b.code===code?1000:0,p=b.sellerVoucherCodes?.['shop-a']===code?2000:0;
   const total=70000-d-p;
   json={subtotal:70000,shippingFee:0,shippingDiscount:0,merchandiseDiscount:d+p,discount:d+p,total,appliedVoucherCode:d?code:null,reviewToken:'qa-'+total,
    prepaid:{balance:0,eligible:50000-d,applied:0,remaining:0},amountDue:total,voucherEligibleSubtotal:50000,
    sellerOrders:[{partnerStoreId:null,sellerName:'DOP Mart',subtotal:50000,shippingFee:0,discount:d,total:50000-d,voucherCode:d?code:null},
    {partnerStoreId:'shop-a',sellerName:'Gian hàng A',voucherEligible:true,subtotal:20000,shippingFee:0,discount:p,total:20000-p,voucherCode:p?code:null,voucherEligibleSubtotal:20000}]};
  }
  await r.fulfill({json});
 });
 return {state,rows,quotes,submitted};
}
test('V1 partner issuer wallet, shop discovery and targeted checkout recovery',async({page})=>{
 const {state,rows,quotes}=await fixture(page);
 await page.goto('/deals?ui=v1');
 await expect(page.locator('.voucher-ticket[data-voucher-issuer="dop"]')).toHaveCount(1);
 await expect(page.locator('.voucher-ticket[data-voucher-issuer="partner"]')).toHaveCount(2);
 const partnerRail=page.getByRole('region',{name:'Danh sách voucher gian hàng liên kết'});
 await expect(partnerRail).toBeVisible();
 const accent=await page.locator('.voucher-ticket').evaluateAll(els=>els.map(e=>getComputedStyle(e).getPropertyValue('--voucher-accent').trim()));
 expect(accent[0]).not.toBe(accent[1]);expect(accent[1]).toBe(accent[2]);
 if(page.viewportSize()!.width<768){
  const trigger=page.getByRole('button',{name:'Menu ưu đãi'});
  const menu=page.getByRole('dialog',{name:'Ưu đãi'});
  await expect(trigger).toBeVisible();
  await trigger.click();await expect(menu).toBeVisible();
  await expect(menu.getByRole('link')).toHaveCount(5);
  for(const link of await menu.getByRole('link').all())expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');await expect(menu).toBeHidden();await expect(trigger).toBeFocused();
  await trigger.click();await menu.getByRole('link',{name:'Voucher gian hàng liên kết'}).click();
  await expect(page).toHaveURL(/#deals-partner-vouchers$/);await expect(menu).toBeHidden();
  await expect(page.locator('#deals-partner-vouchers h3[tabindex]')).toBeFocused();
  await trigger.click();await menu.getByRole('link',{name:'Voucher DOP Mart'}).click();
  await expect(page).toHaveURL(/#deals-vouchers$/);
  await trigger.click();await menu.getByRole('link',{name:'Món giảm giá'}).click();
  await expect(page).toHaveURL(/#deals-hot-shelf$/);
  await trigger.click();await menu.getByRole('link',{name:'DOP Gift'}).click();
  await expect(page).toHaveURL(/\/prepaid/);
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(menu).toBeVisible();
  await menu.getByRole('link',{name:'Tất cả ưu đãi',exact:true}).click();
  await expect(trigger).toBeVisible();
  await partnerRail.scrollIntoViewIfNeeded();
  // Pointer gesture through Chromium touch input, not a programmatic horizontal scroll.
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const box=(await partnerRail.boundingBox())!;const y=Math.min(box.y+30,page.viewportSize()!.height-90);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width-24,y}]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width-24-(box.width-50)*i/8,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>partnerRail.evaluate(el=>el.scrollLeft)).toBeGreaterThan(20);
  await cdp.detach();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 const second=await page.context().newPage();
 await second.goto('/account?tab=vouchers&ui=v1');
 await expect(second.getByRole('button',{name:'Khả dụng (0)'})).toBeVisible();
 await page.getByRole('button',{name:'Lưu mã '+code,exact:true}).click();
 await expect(page.getByRole('button',{name:'Sử dụng '+code,exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A'}).click();
 await expect(page.getByRole('button',{name:'Sử dụng '+code+' · Gian hàng A'})).toBeEnabled();
 await expect(second.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(2);
 await page.goto('/partner-stores?shop=shop-b&ui=v1');
 await page.getByRole('button',{name:'Lưu mã '+code+' · Gian hàng B'}).click();
 await expect(page.getByRole('button',{name:'Sử dụng '+code+' · Gian hàng B'})).toBeEnabled();
 await expect(second.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(3);
 await page.goto('/account?tab=vouchers&ui=v1');
 await expect(page.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(3);
 await expect(page.getByRole('button',{name:'Khả dụng (3)'})).toBeVisible();
 await expect(page.locator('.customer212-voucher[data-voucher-issuer="dop"]')).toHaveCount(1);
 await expect(page.locator('.customer212-voucher[data-voucher-issuer="partner"]')).toHaveCount(2);
 if(page.viewportSize()!.width<768){
  for(const control of await page.locator('.v1-wallet-toolbar button,.v1-wallet-links a,.customer216-voucher-actions button').all()){
    const box=await control.boundingBox();expect(box?.height).toBeGreaterThanOrEqual(44);
  }
 }
 const filter=page.getByRole('button',{name:/^Bên phát hành:/});
 await expect(filter).toBeVisible();
 await filter.click();await page.getByRole('option',{name:'Gian hàng liên kết'}).click();
 await expect(page.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(2);
 await filter.click();await page.getByRole('option',{name:'Tất cả bên phát hành'}).click();
 await expect(page.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(3);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Chọn mã '+code,exact:true}).click();
 await page.getByRole('button',{name:/^Thanh toán/}).click();
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 1.000đ',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Voucher · Gian hàng A')).toBeVisible();
 const ratio=await page.locator('div.market-seller-voucher-slot').evaluate(el=>el.getBoundingClientRect().width/(el.parentElement?.getBoundingClientRect().width??1));
 expect(ratio).toBeGreaterThan(.85);
 await expect(page.getByLabel('Voucher · Gian hàng B')).toHaveCount(0);
 await page.getByText('Chọn voucher của gian hàng (1)',{exact:true}).click();
 await page.getByRole('button',{name:/SAME10 · giảm 2.000đ · Đã lưu/}).click();
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ')).toBeVisible();
 expect(quotes.at(-1).sellerVoucherCodes).toEqual({'shop-a':code});
 const quoteCount=quotes.length;
 await page.reload();
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 await expect(page.locator('#checkout-voucher')).toHaveValue(code);
 await expect(page.getByLabel('Voucher · Gian hàng A')).toHaveValue(code);
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ')).toBeVisible();
 expect(quotes.length).toBeGreaterThan(quoteCount);
 state.expired=true;rows[0].status='expired';
 // Re-quote the same selection; the error belongs to A, not to DOP.
 await page.getByRole('button',{name:'Bỏ mã gian hàng này'}).click();
 await page.getByLabel('Voucher · Gian hàng A').fill(code);
 await page.getByRole('button',{name:'Kiểm tra voucher gian hàng'}).click();
 await expect(page.getByRole('alert').filter({hasText:'Voucher của Gian hàng A đã hết hạn'})).toBeVisible();
 await expect(page.locator('#checkout-voucher')).toHaveValue(code);
 await page.getByRole('button',{name:'Bỏ mã gian hàng này'}).click();
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 1.000đ',{exact:true})).toBeVisible();
 expect(quotes.at(-1).code).toBe(code);expect(quotes.at(-1).sellerVoucherCodes).toBeUndefined();
 await page.goto('/account?tab=vouchers&partnerVoucher=voucher-0&ui=v1');
 await expect(page.locator('#partner-voucher-voucher-0')).toContainText('Đã hết hạn');
 await expect(page.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A'})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 // A cold API failure is not an empty wallet; reconnect retains the true list.
 state.walletOffline=true;
 const third=await page.context().newPage();
 await third.goto('/account?tab=vouchers&ui=v1');
 await expect(third.getByText('Chưa tải được mã đã lưu.',{exact:false})).toBeVisible();
 await expect(third.getByText('Chưa có mã khả dụng',{exact:true})).toHaveCount(0);
 await expect(third.getByRole('button',{name:'Khả dụng (—)'})).toBeVisible();
 state.walletOffline=false;await third.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(third.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(2);
 // Switching authenticated user in one tab invalidates every old tab and old
 // session-scoped voucher choices; no wallet details are passed in storage.
 await third.evaluate(()=>localStorage.setItem('dop_customer_access_token','fixture-other'));
 await expect(second.getByRole('button',{name:'Khả dụng (0)'})).toBeVisible();
 await expect(second.locator('.customer212-voucher')).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBe('fixture-other');
 // A newer tab's logout must remove old private data without a manual refresh.
 await third.evaluate(()=>localStorage.removeItem('dop_customer_access_token'));
 await expect(second).toHaveURL(/\/login/);
 await expect(second.locator('.customer212-voucher')).toHaveCount(0);
 await third.close();await second.close();
});

const v43=process.env.DOP_WALLET_V43_ORIGIN;
for(const version of ['v3',...(v43?['v43']:[])]){
 test(version+' saves, targets and removes only the intended issuer',async({page})=>{
  const {rows,state,quotes}=await fixture(page);
  const native=version==='v43';
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto(native?v43+'/#voucher':'/deals?ui=v3');
  for(const suffix of ['',' · Gian hàng A',' · Gian hàng B']){
   await button('Lưu mã '+code+suffix).click();
   await expect(button((native?'Bỏ lưu ':'Đã lưu ')+code+suffix)).toBeVisible();
  }
  const wallet=native?v43+'/#vi-voucher?partnerVoucher=voucher-0':'/account?tab=vouchers&partnerVoucher=voucher-0&ui=v3';
  rows[0].status='expired';
  await page.goto(wallet);
  const target=page.locator('#partner-voucher-voucher-0');
  await expect(target).toContainText(/hết hạn/i);
  await expect(target).toBeFocused();
  await expect(target.getByRole('button',{name:/Chọn mã|Dùng mã/})).toHaveCount(0);
  await page.reload();
  await expect(target).toBeFocused();
  if(native)await expect(page.locator('.customer-wallet-card')).toHaveCount(3);
  else {
   await expect(page.locator('.customer212-voucher')).toHaveCount(1);
   await page.getByRole('button',{name:/^Bên phát hành:/}).click();
   await page.getByRole('option',{name:'Tất cả bên phát hành'}).click();
   await button('Khả dụng (2)').click();
   await expect(page.locator('.customer212-voucher')).toHaveCount(2);
  }
  await button('Bỏ lưu '+code+' · Gian hàng B').click();
  await expect(page.locator('#partner-voucher-voucher-1')).toHaveCount(0);
  await expect(button('Bỏ lưu '+code)).toBeVisible();
  if(!native)await button('Hết hiệu lực (1)').click();
  await expect(target).toBeVisible();
  state.full=true;
  await page.goto(native?v43+'/#voucher':'/deals?ui=v3');
  await button('Lưu mã '+code+' · Gian hàng B').click();
  await expect(page.getByText(/Kho đã đủ 30 voucher/).first()).toBeVisible();
  expect(rows[1].saved).toBe(false);
  rows[0].status='available';
  await page.goto(wallet);
  await button((native?'Dùng mã ':'Chọn mã ')+code+' · Gian hàng A').click();
  if(!native)await page.getByRole('button',{name:/Thanh toán/}).first().click();
  await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toEqual({'shop-a':code});
  expect(quotes.at(-1).code).toBeUndefined();
 });
}

for(const version of ['v1','v3',...(v43?['v43']:[])]){
 test(version+' expires a saved voucher while its wallet is open',async({page})=>{
  const {rows}=await fixture(page,true);
  const now=Date.now();
  await page.clock.install({time:new Date(now)});
  rows[0].saved=true;
  rows[0].endsAt=new Date(now+10000).toISOString();
  rows[1].saved=true;
  await page.goto(version==='v43'?v43+'/#vi-voucher':'/account?tab=vouchers&ui='+version);
  const action=(name:string)=>page.getByRole('button',{name:(version==='v43'?'Dùng mã ':'Chọn mã ')+code+' · Gian hàng '+name,exact:true});
  // Wait for both catalogues and stay below the 15s HTTP deadline when advancing the clock.
  const dop=page.getByRole('button',{name:(version==='v43'?'Dùng mã ':'Chọn mã ')+code,exact:true});
  await expect(dop).toBeVisible();
  await expect(action('A')).toBeVisible();
  await expect(action('B')).toBeVisible();
  await page.clock.fastForward(11000);
  await expect(dop).toBeVisible();
  await expect(action('A')).toHaveCount(0);
  await expect(action('B')).toBeVisible();
  if(version!=='v43')await page.getByRole('button',{name:'Hết hiệu lực (1)'}).click();
  await expect(page.locator('#partner-voucher-voucher-0')).toContainText(/hết hạn/i);
 });
 test(version+' opens a partner reminder from the inbox',async({page})=>{
  const {rows}=await fixture(page);
  for(const row of rows)row.saved=true;
  await page.goto(version==='v43'?v43+'/#voucher':'/deals?ui='+version);
  await page.getByRole('button',{name:'Thông báo, 1 chưa đọc'}).first().click();
  const action=page.getByRole('link',{name:/Mở ví voucher.*Voucher gian A/});
  await expect(action).toHaveAttribute('href',/partnerVoucher=voucher-0/);
  await action.press('Enter');
  await expect(page.locator('#partner-voucher-voucher-0')).toBeFocused();
  await expect(page).toHaveURL(/partnerVoucher=voucher-0/);
  await page.reload();
  await expect(page.locator('#partner-voucher-voucher-0')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#partner-voucher-voucher-0')).toHaveCount(0);
 });
 test(version+' group checkout retains DOP after seller expires',async({page})=>{
  const {rows,quotes,submitted}=await fixture(page);
  rows[0].saved=true;
  const native=version==='v43';
  await page.goto(native?v43+'/#dat-nhom/qa-group/nhan-hang':'/group-order/qa-group?ui='+version);
  const form=page.locator(native?'#v43-group-delivery':'#group-delivery');
  await form.getByLabel(/Người nhận/).fill('QA Buyer');
  await form.getByLabel(/Số điện thoại/).fill('0900000000');
  await form.getByLabel(/Địa chỉ giao hàng/).fill('Tầng 14 QA');
  await form.locator('summary').filter({hasText:'Mã ưu đãi'}).click();
  await form.getByLabel(native?'Mã ưu đãi':'Voucher DOP Mart',{exact:true}).fill(code);
  const review=page.getByRole('button',{name:/Kiểm tra tổng tiền/}).first();
  if(native){
   await review.click();
   await page.locator('#checkout-offers-toggle').click();
  }
  await page.getByText(/Chọn voucher của gian hàng/).click();
  await page.getByRole('button',{name:/SAME10 .*2.000đ.*Đã lưu/}).click();
  if(native)await page.getByRole('button',{name:'Áp dụng mã gian hàng'}).click();
  else await review.click();
  await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toEqual({'shop-a':code});
  await page.getByRole('button',{name:/Xác nhận đặt hàng/}).first().click();
  await expect(page.getByText(/Voucher của Gian hàng A đã hết hạn/).first()).toBeVisible();
  expect(submitted).toHaveLength(1);
  expect(submitted[0]).toMatchObject({code,sellerVoucherCodes:{'shop-a':code},expectedTotal:67000,reviewToken:'qa-67000'});
  if(!native)await expect(form.getByLabel('Voucher · Gian hàng A')).toHaveValue('');
  await review.click();
  await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toBeUndefined();
  expect(quotes.at(-1).code).toBe(code);
  expect(submitted).toHaveLength(1);
 });
}

for(const version of ['v1','v3',...(v43?['v43']:[])]){
 test(version+' personal checkout re-quotes without the expired seller only',async({page})=>{
  const {rows,quotes,submitted}=await fixture(page);
  rows[0].saved=true;
  const native=version==='v43';
  await page.goto(native?v43+'/#nhan-hang':'/checkout?ui='+version);
  if(native){
   await page.getByRole('button',{name:'Đến thanh toán'}).click();
   await page.locator('#checkout-offers-toggle').click();
   await page.locator('.payment-voucher-manual > summary').click();
   await page.locator('#live-voucher input').fill(code);
   await page.locator('#live-voucher input').press('Enter');
  }else{
   await expandCheckoutPanel(page,'checkout-voucher-panel');
   await page.locator('#chk-name').fill('QA Buyer');
   await page.locator('#chk-phone').fill('0900000000');
   await page.locator('#chk-street').fill('Tầng 14 QA');
   await page.locator('#checkout-voucher').fill(code);
   await page.locator('#checkout-voucher').press('Enter');
  }
  await expect.poll(()=>quotes.at(-1)?.code).toBe(code);
  await page.getByText(/Chọn voucher của gian hàng/).click();
  await page.getByRole('button',{name:/SAME10 .*2.000đ.*Đã lưu/}).click();
  if(native)await page.getByRole('button',{name:'Áp dụng mã gian hàng'}).click();
  await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toEqual({'shop-a':code});
  if(version==='v3')await page.getByRole('button',{name:/Kiểm tra đơn hàng/}).click();
  await page.getByRole('button',{name:/Xác nhận đặt hàng/}).first().click();
  await expect(page.getByText(/Voucher của Gian hàng A đã hết hạn/).first()).toBeVisible();
  expect(submitted[0]).toMatchObject({code,sellerVoucherCodes:{'shop-a':code},expectedTotal:67000,reviewToken:'qa-67000'});
  if(!native)await page.getByRole('button',{name:'Bỏ mã gian hàng này'}).click();
  await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toBeUndefined();
  expect(quotes.at(-1).code).toBe(code);
  expect(submitted).toHaveLength(1);
 });
}

test('V1 saved voucher confirms green then offers golden next action; use reads exact issuer without consuming it',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const {rows,state,submitted,quotes}=await fixture(page);
 let release=()=>{};state.holdSave=new Promise<void>(r=>{release=r});
 let writes=0;page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/saved-partner-vouchers/'))writes++;});
 await page.goto('/deals?ui=v1');
 const card=page.locator('.voucher-ticket[data-voucher-issuer="partner"]').filter({hasText:'Gian hàng A'});
 const button=card.locator('button.dop-async-button');
 await card.scrollIntoViewIfNeeded();
 const preview=process.env.DOP_SMART_PREVIEW_DIR;
 if(preview)await card.screenshot({path:preview+'/voucher-idle.png'});
 await card.getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A'}).click();
 await expect(button).toHaveAttribute('data-phase','pending');
 await expect(button).toBeDisabled();
 await expect(button).toHaveAttribute('aria-busy','true');
 await expect.poll(()=>writes).toBe(1);
 // Direct clicks and keyboard submissions cannot start a duplicate while the response is withheld.
 await button.evaluate(el=>(el as HTMLButtonElement).click());
 expect(writes).toBe(1);
 if(preview)await card.screenshot({path:preview+'/voucher-pending.png'});
 // Keep the pointer on the held control: reduced-motion hover must preserve state colors.
 release();
 await expect(button).toHaveAttribute('data-phase','success');
 await expect(button).toBeDisabled();
 expect(await button.evaluate(el=>{const probe=document.createElement('span');probe.style.color='var(--status-success-text)';el.append(probe);const value=getComputedStyle(probe).color;probe.remove();return getComputedStyle(el).backgroundColor===value;})).toBe(true);
 if(preview)await card.screenshot({path:preview+'/voucher-success.png'});
 const use=card.getByRole('button',{name:'Sử dụng '+code+' · Gian hàng A'});
 await expect(use).toBeEnabled();await expect(use).toHaveAttribute('data-phase','next');
 const hoverGold=await use.evaluate(el=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
  return Array.from(ctx.getImageData(0,0,1,1).data);
 });
 expect(hoverGold?.[0]).toBeGreaterThan(200);expect(hoverGold?.[1]).toBeGreaterThan(140);expect(hoverGold?.[2]).toBeLessThan(100);
 await page.mouse.move(0,0);
 await expect.poll(()=>use.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(255, 197, 49)');
 if(preview)await card.screenshot({path:preview+'/voucher-next.png'});
 expect(rows[0].saved).toBe(true);expect(rows[1].saved).toBe(false);expect(writes).toBe(1);
 await page.reload();await expect(use).toBeEnabled();
 await use.click();await expect(page).toHaveURL(/\/cart(?:[?#]|$)/);
 expect(writes).toBe(1);expect(submitted).toHaveLength(0);
 await page.getByRole('button',{name:/^Thanh toán/}).click();
 await expect(page.getByLabel('Voucher · Gian hàng A')).toHaveValue(code);
 await expect.poll(()=>quotes.at(-1)?.sellerVoucherCodes).toEqual({'shop-a':code});
 expect(submitted).toHaveLength(0);
});

test('V1 voucher next action ignores an unselected qualifying partner item',async({page})=>{
 const {rows,submitted}=await fixture(page);rows[0].saved=true;
 await page.goto('/cart?ui=v1');
 const selected=page.getByRole('checkbox',{name:'Chọn Món Gian hàng A',exact:true});
 await expect(selected).toBeChecked();await selected.uncheck();await expect(selected).not.toBeChecked();
 // Keep the current in-app basket selection. A cold reload intentionally reads a fresh cart.
 await page.getByRole('link',{name:'Xem ưu đãi',exact:true}).first().click();
 await expect(page).toHaveURL(/\/deals/);
 const use=page.getByRole('button',{name:'Sử dụng '+code+' · Gian hàng A'});
 await expect(use).toBeEnabled();await use.click();
 await expect(page).toHaveURL(/partner-stores\?[^#]*shop=shop-a/);
 expect(submitted).toHaveLength(0);
});


test('V1 DOP voucher keeps semantic green and gold even with reduced-motion hover on mobile',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await fixture(page);await page.goto('/deals?ui=v1');
 const card=page.locator('.voucher-ticket[data-voucher-issuer="dop"]').filter({hasText:code});
 const button=card.locator('button.dop-async-button');
 await card.getByRole('button',{name:'Lưu mã '+code,exact:true}).click();
 await expect(button).toHaveAttribute('data-phase','success');
 expect(await button.evaluate(el=>{const probe=document.createElement('span');probe.style.color='var(--status-success-text)';el.append(probe);const value=getComputedStyle(probe).color;probe.remove();return getComputedStyle(el).backgroundColor===value;})).toBe(true);
 await expect(button).toHaveAttribute('data-phase','next');await expect(button).toBeEnabled();
 // Hover styling may darken the gold token slightly, but may never become inherited white.
 const rgb=await button.evaluate(el=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle=getComputedStyle(el).backgroundColor;ctx.fillRect(0,0,1,1);
  return Array.from(ctx.getImageData(0,0,1,1).data);
 });
 expect(rgb?.[0]).toBeGreaterThan(200);expect(rgb?.[1]).toBeGreaterThan(140);expect(rgb?.[2]).toBeLessThan(100);
});

test('V1 wallet uses the same selected-cart eligibility as the offers shelf',async({page})=>{
 const {rows,submitted}=await fixture(page);rows[0].saved=true;
 await page.goto('/cart?ui=v1');
 const selected=page.getByRole('checkbox',{name:'Chọn Món Gian hàng A',exact:true});
 await expect(selected).toBeChecked();await selected.uncheck();await expect(selected).not.toBeChecked();
 if(page.viewportSize()!.width<768){
  // The mobile purchase rail replaces the dock on /cart. Navigate
  // through the live home link, not a full reload which refreshes selection.
  await page.getByRole('link',{name:'DOP Mart — Trang chủ',exact:true}).click();
  await page.getByRole('button',{name:'Menu tài khoản'}).click();
 }else{
  await page.locator('#hdr-account-btn').click();
  // Desktop opens a popover; the compact tablet header routes directly.
  const accountLinks=page.locator('#storefront-account-links').getByRole('link',{name:'Thông tin cá nhân'});
  const compactMenu=page.getByRole('button',{name:'Menu tài khoản'});
  await expect(accountLinks.or(compactMenu)).toBeVisible();
  if(await accountLinks.isVisible())await accountLinks.click();
  else await compactMenu.click();
 }
 await page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Mã ưu đãi'}).click();
 await page.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A',exact:true}).click();
 await expect(page).toHaveURL(/partner-stores\?[^#]*shop=shop-a/);
 expect(submitted).toHaveLength(0);
});

test('V1 wallet pending removal locks the exact card and reads unknown results without replay',async({page})=>{
 const {rows,state}=await fixture(page,true);rows[0].saved=true;rows[1].saved=true;
 await page.goto('/account?tab=vouchers&ui=v1');
 const card=page.locator('.customer212-voucher').filter({hasText:'Gian hàng A'});
 const next=card.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A',exact:true});
 await expect(next).toHaveAttribute('data-phase','next');
 const accent=await next.evaluate(el=>{const temp=document.createElement('span');temp.style.backgroundColor='var(--accent)';el.append(temp);const color=getComputedStyle(temp).backgroundColor;temp.remove();return color});
 await expect(next).toHaveCSS('background-color',accent);

 const remove=card.getByRole('button',{name:'Bỏ lưu '+code+' · Gian hàng A',exact:true});
 const choose=card.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A',exact:true});
 const initialWidth=(await remove.boundingBox())!.width;
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let deletes=0;
 await page.route('**/api/commerce/saved-partner-vouchers/voucher-0',async route=>{
  if(route.request().method()!=='DELETE')return route.fallback();
  deletes++;await gate;
  // Write committed but response lost and wallet read-back unavailable.
  rows[0].saved=false;state.walletOffline=true;return route.abort('failed');
 });
 await remove.click();
 try{
  await expect.poll(()=>deletes).toBe(1);
  await expect(remove).toBeDisabled();await expect(remove).toHaveAttribute('aria-busy','true');
  await expect(remove).toContainText('Đang bỏ lưu');
  expect(Math.abs((await remove.boundingBox())!.width-initialWidth)).toBeLessThan(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  await expect(choose).toBeDisabled();await choose.evaluate(el=>(el as HTMLButtonElement).click());
  expect(deletes).toBe(1);
 }finally{release();}
 await expect(remove).toHaveAttribute('data-phase','recovery');
 await expect(remove).toContainText('Kiểm tra lại');await expect(choose).toBeDisabled();
 state.walletOffline=false;await remove.click();
 await expect(card).toHaveCount(0);expect(deletes).toBe(1);
 await expect(page.getByRole('button',{name:'Bỏ lưu '+code+' · Gian hàng B',exact:true})).toBeEnabled();
 await expect(page.getByRole('button',{name:'Bỏ lưu '+code,exact:true})).toBeEnabled();
});

test('V1 wallet opens the selected group and never changes a personal voucher draft',async({page})=>{
 const {rows,state,submitted}=await fixture(page,true);rows[0].saved=true;state.groupOpen=true;
 await page.addInitScript(()=>{
  localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa-group',mode:'group',target:'qa-group'}));
  sessionStorage.setItem('dopmart.checkout.vouchers.v1.qa-customer',JSON.stringify({mode:'manual',code:'SAME10',gift:false}));
 });
 await page.goto('/account?tab=vouchers&ui=v1');
 await expect(page.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A',exact:true}).click();
 await expect(page).toHaveURL(/\/group-order\/qa-group/);
 const selection=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('dopmart.checkout.vouchers.v1.qa-customer')||'null'));
 expect(selection.code).toBe('SAME10');expect(selection.sellers).toBeUndefined();
 expect(submitted).toHaveLength(0);
});

test('V1 checkout quote shows pending only on the triggering issuer and prevents competing actions',async({page})=>{
 const {quotes}=await fixture(page,true);
 await page.goto('/checkout?ui=v1');
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 const dopInput=page.locator('#checkout-voucher');
 const dopButton=page.locator('.checkout25-voucher button').first();
 const sellerInput=page.getByLabel('Voucher · Gian hàng A',{exact:true});
 await expect(dopButton).toBeEnabled();await expect(sellerInput).toBeEnabled();
 // Enter before clicking any partner voucher, then apply DOP's own code.
 await dopInput.fill(code);
 let release!:()=>void;let gate=new Promise<void>(resolve=>{release=resolve;});
 let requests=0;let target:'dop'|'seller'='dop';
 await page.route('**/api/commerce/quote',async route=>{
  const body=route.request().postDataJSON();
  if((target==='dop'&&body.code===code)||(target==='seller'&&body.sellerVoucherCodes?.['shop-a']===code)){
   requests++;await gate;
  }
  await route.fallback();
 });
 try{
  await dopButton.click();
  await expect.poll(()=>requests).toBe(1);
  await expect(dopButton).toHaveAttribute('aria-busy','true');
  await expect(dopButton).toHaveText('Đang kiểm tra…');
  await expect(sellerInput).toBeDisabled();
  await expect(page.getByRole('button',{name:'Xóa mã',exact:true})).toBeDisabled();
  await dopButton.dispatchEvent('click');
  expect(requests).toBe(1);
 }finally{release();}
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 1.000đ',{exact:true})).toBeVisible();
 await expect(dopButton).toBeEnabled();
 target='seller';requests=0;gate=new Promise<void>(resolve=>{release=resolve;});
 await sellerInput.fill(code);
 const sellerButton=page.locator('button.dop-async-button.market-seller-voucher-slot');
 try{
  await sellerButton.click();
  await expect.poll(()=>requests).toBe(1);
  await expect(sellerButton).toHaveAttribute('aria-busy','true');
  await expect(sellerButton).toHaveText('Đang kiểm tra voucher gian hàng…');
  await expect(sellerButton).toBeDisabled();
  await expect(dopButton).toBeDisabled();
  await expect(dopButton).toHaveText('Áp dụng');
  await expect(dopButton).not.toHaveAttribute('aria-busy','true');
  await expect(page.getByRole('button',{name:'Xóa mã',exact:true})).toBeDisabled();
  await sellerButton.dispatchEvent('click');await dopButton.dispatchEvent('click');
  expect(requests).toBe(1);
 }finally{release();}
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ',{exact:true})).toBeVisible();
 await expect(dopButton).toBeEnabled();
 expect(quotes.at(-1).code).toBe(code);
 expect(quotes.at(-1).sellerVoucherCodes).toEqual({'shop-a':code});
});

test('V1 checkout saved partner chooser keeps its exact pending control while checking',async({page})=>{
 const {rows}=await fixture(page);
 rows[0].saved=true;
 await page.goto('/checkout?ui=v1');
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 const field=page.getByLabel('Voucher · Gian hàng A',{exact:true});
 await expect(field).toBeEnabled();
 const group=page.locator('div.market-seller-voucher-slot');
 await group.getByText('Chọn voucher của gian hàng (1)',{exact:true}).click();
 const chooser=group.locator('details button').first();
 await expect(chooser).toBeEnabled();
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let requests=0;
 await page.route('**/api/commerce/quote',async route=>{
  if(route.request().postDataJSON().sellerVoucherCodes?.['shop-a']===code){requests++;await gate;}
  await route.fallback();
 });
 try{
  await chooser.click();
  await expect.poll(()=>requests).toBe(1);
  await expect(chooser).toBeDisabled();
  await expect(chooser).toHaveAttribute('aria-busy','true');
  await expect(chooser).toContainText('Đang kiểm tra…');
  await expect(group.getByRole('button',{name:'Bỏ mã gian hàng này'})).toBeDisabled();
  await expect(page.locator('.checkout25-voucher button').first()).toHaveText('Áp dụng');
  await expect(page.locator('.checkout25-voucher button').first()).not.toHaveAttribute('aria-busy','true');
 }finally{release();}
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ',{exact:true})).toBeVisible();
 expect(requests).toBe(1);
});

test('V1 checkout normalized unchanged seller code does not quote again on Enter',async({page})=>{
 const {quotes}=await fixture(page);
 await page.goto('/checkout?ui=v1');
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 const sellerInput=page.getByLabel('Voucher · Gian hàng A',{exact:true});
 await expect(sellerInput).toBeEnabled();await sellerInput.fill(code);
 await page.getByRole('button',{name:'Kiểm tra voucher gian hàng',exact:true}).click();
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ',{exact:true})).toBeVisible();
 await expect(sellerInput).toBeEnabled();
 const count=quotes.length;
 await sellerInput.fill('  '+code.toLowerCase()+'  ');
 await sellerInput.press('Enter');
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ',{exact:true})).toBeVisible();
 expect(quotes).toHaveLength(count);
});

test('V1 wallet keeps one prepaid destination and a reachable offers action', async ({page}) => {
  await fixture(page,true);
  await page.setViewportSize({width:1366,height:768});
  await page.goto('/account?tab=vouchers&ui=v1');
  await expect(page.locator('.v1-wallet-links').getByRole('link',{name:'Khám phá ưu đãi'})).toBeVisible();
  await expect(page.locator('.v1-wallet-links a[href="/prepaid"]')).toHaveCount(0);
  await expect(page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Thẻ trả trước'})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('.v1-wallet-links')).toHaveCount(0);
  await page.getByRole('button',{name:'Menu tài khoản'}).click();
  const menu=page.getByRole('dialog',{name:'Menu tài khoản'});
  await expect(menu.getByRole('link',{name:'Thẻ trả trước'})).toBeVisible();
  await expect(menu.getByRole('link',{name:'Khám phá ưu đãi'})).toBeVisible();
});

const dopCard=(page:Page)=>page.locator('.voucher-ticket[data-voucher-issuer="dop"]').first();
const partnerCard=(page:Page,name='Gian hàng A')=>page.locator('.voucher-ticket[data-voucher-issuer="partner"]').filter({hasText:name});
for(const width of [390,1366])test('V1 Deals malformed DOP and partner promotion terms do not replace verified snapshot '+width,async({page})=>{
 await fixture(page);
 await page.setViewportSize({width,height:width===390?844:768});
 await page.goto('/deals?ui=v1');await expect(dopCard(page)).toBeVisible();await expect(partnerCard(page)).toBeVisible();
 await expect(dopCard(page)).toContainText('1.000đ');
 await expect(partnerCard(page)).toContainText('2.000đ');
 // HTTP 200 alone is not a valid snapshot: retain the last verified rows.
 await page.route('**/api/promotions',r=>r.fulfill({json:[{code:'BAD-DOP',kind:'percent',value:999,minimum:-10}]}));
 await page.route('**/api/commerce/partner-voucher-catalog',r=>r.fulfill({json:[{...offers[0],code:'BAD-PARTNER',kind:'percent',value:999,minimum:-10}]}));
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();await expect(page.getByText('Chưa tải được voucher gian hàng.')).toBeVisible();
 await expect(dopCard(page)).toContainText('1.000đ');await expect(partnerCard(page)).toContainText('2.000đ');
 await expect(dopCard(page).getByRole('button',{name:'Lưu mã '+code,exact:true})).toBeDisabled();await expect(partnerCard(page).getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A',exact:true})).toBeDisabled();
 await page.locator('#deals-vouchers').scrollIntoViewIfNeeded();
 if(process.env.CAPTURE_DEALS_RECOVERY)await page.screenshot({path:process.env.CAPTURE_DEALS_RECOVERY+'/deals-fixed-malformed-'+width+'.png',animations:'disabled'});
 await expect(page.getByText('BAD-DOP',{exact:true})).toHaveCount(0);
 await expect(page.getByText('BAD-PARTNER',{exact:true})).toHaveCount(0);
});
for(const width of [390,1366])test('V1 Deals partner retry prevents simultaneous repeated requests '+width,async({page})=>{
 await fixture(page);
 await page.setViewportSize({width,height:width===390?844:768});
 await page.goto('/deals?ui=v1');await expect(partnerCard(page).getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A',exact:true})).toBeEnabled();
 await expect(page.locator('#hdr-account-btn')).toHaveClass(/is-signed-in/);
 await page.route('**/api/commerce/partner-voucher-catalog',r=>r.fulfill({status:503,json:{}}));
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 const shelf=page.locator('#deals-partner-vouchers');
 await expect(shelf.getByText('Chưa tải được voucher gian hàng.')).toBeVisible();
 let resolve=()=>{},reads=0;const tokens:string[]=[];const gate=new Promise<void>(r=>resolve=r);
 await page.route('**/api/commerce/partner-voucher-catalog',async r=>{reads++;tokens.push(r.request().method()+':'+(r.request().headers().authorization||'guest'));await gate;return r.fulfill({json:offers});});
 const retry=shelf.getByRole('button',{name:'Thử lại',exact:true});
 await expect(retry).toBeEnabled();
 try{
   await retry.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});
   await expect.poll(()=>reads).toBeGreaterThan(0);await page.waitForTimeout(250);
   expect(reads,JSON.stringify(tokens)).toBe(1);const waiting=shelf.getByRole('button',{name:'Đang tải…',exact:true});await expect(waiting).toBeDisabled();await expect(waiting).toHaveAttribute('aria-busy','true');
 }finally{resolve();}
});
for(const width of [390,1366])test('V1 Deals offline voucher action stays locked until refresh '+width,async({page,context})=>{
 await fixture(page);await page.setViewportSize({width,height:844});let writes=0;page.on('request',r=>{if(r.method()==='PUT'&&/saved-(?:partner-)?vouchers\//.test(r.url()))writes++;});await page.goto('/deals?ui=v1');
 const dop=dopCard(page).getByRole('button',{name:'Lưu mã '+code,exact:true});
 const seller=partnerCard(page).getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A',exact:true});
 await expect(dop).toBeEnabled();await expect(seller).toBeEnabled();
 await context.setOffline(true);
 await expect(dop).toBeDisabled();await expect(seller).toBeDisabled();
 await dop.evaluate(el=>(el as HTMLButtonElement).click());await seller.evaluate(el=>(el as HTMLButtonElement).click());
 await context.setOffline(false);await expect(dop).toBeEnabled();await expect(seller).toBeEnabled();expect(writes).toBe(0);
});
test('V1 Deals two tabs synchronize exact issuer independently',async({page,context})=>{
 const {rows}=await fixture(page);
 await page.goto('/deals?ui=v1');
 const other=await context.newPage();await other.goto('/deals?ui=v1');
 let writes=0;context.on('request',r=>{if(r.method()==='PUT'&&/saved-(?:partner-)?vouchers\//.test(r.url()))writes++;});
 const saveDop=(p:Page)=>dopCard(p).getByRole('button',{name:'Lưu mã '+code,exact:true});
 const saveA=(p:Page)=>partnerCard(p).getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A',exact:true});
 await expect(saveDop(page)).toBeEnabled();await expect(saveDop(other)).toBeEnabled();
 await saveDop(page).click();await expect(dopCard(other).getByRole('button',{name:'Sử dụng '+code,exact:true})).toBeEnabled();
 await expect(saveA(other)).toBeEnabled();await saveA(page).click();
 await expect(partnerCard(other).getByRole('button',{name:'Sử dụng '+code+' · Gian hàng A',exact:true})).toBeEnabled();
 await expect(partnerCard(other,'Gian hàng B').getByRole('button',{name:'Lưu mã '+code+' · Gian hàng B',exact:true})).toBeEnabled();
 expect(rows[0].saved).toBe(true);expect(rows[1].saved).toBe(false);expect(writes).toBe(2);
 // Account replacement in the other tab must discard this account's wallet.
 await other.evaluate(()=>localStorage.setItem('dop_customer_access_token','fixture-other'));
 await expect(saveDop(page)).toBeEnabled();
 await expect(saveA(page)).toBeEnabled();
 expect(writes).toBe(2);
 await other.close();
});

// The extracted wallet must still receive the individual V2 and V3 page styles.
for (const design of ['v2','v3'] as const) for (const width of [390,1440]) {
 test(`${design} extracted wallet retains voucher row hierarchy at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await fixture(page,true);
  await page.goto('/account?tab=vouchers&ui='+design);
  await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
  const panel=page.locator('.account-vouchers-panel');
  await expect(panel.getByRole('heading',{name:'Kho mã ưu đãi'})).toBeVisible();
  await expect(panel.locator('.customer26-section-heading')).toHaveCSS('column-gap','16px');
  const row=panel.locator('.customer212-voucher').filter({hasText:code}).first();
  await expect(row).toBeVisible();
  await expect(row).toHaveCSS('border-top-style','dashed');
  await expect(row.locator(':scope > svg')).toHaveCSS('box-sizing','content-box');
  await expect(row.locator('.customer216-voucher-actions .purchase-text-link').first()).toHaveCSS('min-height','44px');
  if(design==='v3') await expect(panel.locator('.v1-wallet-toolbar')).toHaveCSS('display','grid');
 });
}
