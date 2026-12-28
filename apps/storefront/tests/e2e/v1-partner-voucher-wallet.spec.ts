import {expect,test} from '@playwright/test';
const code='SAME10';
const stores=['shop-a','shop-b'].map((id,i)=>({id,name:'Gian hàng '+(i?'B':'A'),logoPath:null,tagline:'Món ngon',description:'',ownerName:'QA',contactInfo:'',themeTone:'orange',status:'ACTIVE',sortOrder:i,availability:'open',isOpenNow:true,selfFulfilled:true,voucherEligible:true,activeProductCount:1,availableProductCount:1,inStockProductCount:1}));
const products=[
 {id:'dop-test',name:'Món DOP',price:50000,unit:'Gói',category:'dry',active:true,inventory:{quantity:20,availableQuantity:20},imagePath:'uploads/products/qa/test.webp'},
 ...stores.map((s,i)=>({id:'product-'+s.id,name:'Món '+s.name,price:20000,unit:'Gói',category:'dry',active:true,inventory:{quantity:20,availableQuantity:20},partnerStoreId:s.id,partnerStore:s,imagePath:'uploads/products/qa/test.webp',units:[{id:'unit-'+i,name:'Gói',price:20000,multiplier:1,isDefault:true}]})),
];
const offers=stores.map((s,i)=>({id:'voucher-'+i,code,kind:'fixed',value:i?3000:2000,minimum:0,accountLimit:1,startsAt:null,endsAt:null as string|null,status:'available',partnerStoreId:s.id,issuerName:s.name,storeOpen:true,saved:false,ownUses:0}));
test('V1 partner issuer wallet, shop discovery and targeted checkout recovery',async({page})=>{
 const rows=offers.map(p=>({...p}));let dopSaved=false,expired=false,walletOffline=false;
 const quotes:any[]=[];
 const cart=products.slice(0,2).map(p=>({productId:p.id,quantity:1,unitId:(p as any).units?.[0]?.id,unitName:p.unit,unitPrice:p.price,availableUnitStock:20,product:p}));
 await page.addInitScript(()=>{if(!sessionStorage.getItem('qa-initial-login')){localStorage.setItem('dop_customer_access_token','fixture-partner-wallet');sessionStorage.setItem('qa-initial-login','1');}});
 await page.context().route('**/uploads/products/qa/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="100"><rect width="80" height="100" fill="#dc2626"/></svg>'}));
 await page.context().route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname,method=r.request().method();let json:unknown=[];
  const other=r.request().headers().authorization==='Bearer fixture-other';
  if(walletOffline&&['/api/commerce/saved-vouchers','/api/commerce/partner-voucher-catalog'].includes(path))return r.abort('failed');
  if(path==='/api/commerce/profile')json={id:other?'qa-other':'qa-customer',name:other?'QA khác':'QA',email:'qa@example.test'};
  if(path==='/api/commerce/addresses')json=[{id:'office',recipient:'QA',phone:'0900000000',address:'Bàn QA'}];
  if(path==='/api/products')json=products;
  if(path==='/api/categories')json=[{id:'dry',name:'Đồ khô'}];
  if(path==='/api/partner-stores')json=stores.map((s,i)=>({...s,previewProducts:[products[i+1]]}));
  if(path==='/api/promotions')json=[{code,kind:'fixed',value:1000,minimum:0,accountLimit:1}];
  if(path==='/api/commerce/saved-vouchers')json=dopSaved&&!other?[{promotionCode:code}]:[];
  if(path==='/api/commerce/voucher-catalog')json={offers:[{code,kind:'fixed',value:1000,minimum:0,status:'available',saved:dopSaved&&!other,ownUses:0}]};
  if(path==='/api/commerce/partner-voucher-catalog')json=rows.map(o=>({...o,saved:!other&&o.saved}));
  if(path==='/api/commerce/saved-vouchers/'+code){dopSaved=method==='PUT';json={ok:true};}
  if(path.startsWith('/api/commerce/saved-partner-vouchers/')){
   const id=path.split('/').at(-1);const offer=rows.find(o=>o.id===id)!;offer.saved=method==='PUT';json={ok:true};
  }
  if(path==='/api/commerce/cart')json=cart;
  if(path==='/api/commerce/quote'){
   const b=r.request().postDataJSON();quotes.push(b);
   if(expired&&b.sellerVoucherCodes?.['shop-a'])return r.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',sellerStoreId:'shop-a',message:'Voucher của Gian hàng A đã hết hạn.'}});
   const d=b.code===code?1000:0,p=b.sellerVoucherCodes?.['shop-a']===code?2000:0;
   const total=70000-d-p;
   json={subtotal:70000,shippingFee:0,shippingDiscount:0,merchandiseDiscount:d+p,discount:d+p,total,appliedVoucherCode:d?code:null,reviewToken:'qa-'+total,
    prepaid:{balance:0,eligible:50000-d,applied:0,remaining:0},amountDue:total,voucherEligibleSubtotal:50000,
    sellerOrders:[{partnerStoreId:null,sellerName:'DOP Mart',subtotal:50000,shippingFee:0,discount:d,total:50000-d,voucherCode:d?code:null},
    {partnerStoreId:'shop-a',sellerName:'Gian hàng A',subtotal:20000,shippingFee:0,discount:p,total:20000-p,voucherCode:p?code:null,voucherEligibleSubtotal:20000}]};
  }
  await r.fulfill({json});
 });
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
  await expect(menu.getByRole('link')).toHaveCount(4);
  for(const link of await menu.getByRole('link').all())expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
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
  await expect(page.locator('.mobile-bnav').getByRole('link',{name:'Ưu đãi',exact:true})).toBeVisible();
  await page.locator('.mobile-bnav').getByRole('link',{name:'Ưu đãi',exact:true}).click();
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
 await expect(page.getByRole('button',{name:'Đã lưu '+code,exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Lưu mã '+code+' · Gian hàng A'}).click();
 await expect(page.getByRole('button',{name:'Đã lưu '+code+' · Gian hàng A'})).toBeDisabled();
 await expect(second.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(2);
 await page.goto('/partner-stores?shop=shop-b&ui=v1');
 await page.getByRole('button',{name:'Lưu mã '+code+' · Gian hàng B'}).click();
 await expect(page.getByRole('button',{name:'Đã lưu '+code+' · Gian hàng B'})).toBeDisabled();
 await expect(second.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(3);
 await page.goto('/account?tab=vouchers&ui=v1');
 await expect(page.locator('.customer212-voucher').filter({hasText:code})).toHaveCount(3);
 await expect(page.getByRole('button',{name:'Khả dụng (3)'})).toBeVisible();
 await expect(page.locator('.customer212-voucher[data-voucher-issuer="dop"]')).toHaveCount(1);
 await expect(page.locator('.customer212-voucher[data-voucher-issuer="partner"]')).toHaveCount(2);
 if(page.viewportSize()!.width<768){
  for(const control of await page.locator('.v1-wallet-toolbar button,.v1-wallet-links a,.customer216-voucher-actions button').all()){
    const box=await control.boundingBox();expect(box?.height).toBeGreaterThanOrEqual(47.5);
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
 await expect(page.getByText('Đã áp dụng '+code,{exact:true})).toBeVisible();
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
 await expect(page.locator('#checkout-voucher')).toHaveValue(code);
 await expect(page.getByLabel('Voucher · Gian hàng A')).toHaveValue(code);
 await expect(page.getByText('Đã áp dụng '+code+' · giảm 2.000đ')).toBeVisible();
 expect(quotes.length).toBeGreaterThan(quoteCount);
 expired=true;rows[0].status='expired';
 // Re-quote the same selection; the error belongs to A, not to DOP.
 await page.getByRole('button',{name:'Bỏ mã gian hàng này'}).click();
 await page.getByLabel('Voucher · Gian hàng A').fill(code);
 await page.getByRole('button',{name:'Kiểm tra voucher gian hàng'}).click();
 await expect(page.getByRole('alert').filter({hasText:'Voucher của Gian hàng A đã hết hạn'})).toBeVisible();
 await expect(page.locator('#checkout-voucher')).toHaveValue(code);
 await page.getByRole('button',{name:'Bỏ mã gian hàng này'}).click();
 await expect(page.getByText('Đã áp dụng '+code,{exact:true})).toBeVisible();
 expect(quotes.at(-1).code).toBe(code);expect(quotes.at(-1).sellerVoucherCodes).toBeUndefined();
 await page.goto('/account?tab=vouchers&partnerVoucher=voucher-0&ui=v1');
 await expect(page.locator('#partner-voucher-voucher-0')).toContainText('Đã hết hạn');
 await expect(page.getByRole('button',{name:'Chọn mã '+code+' · Gian hàng A'})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 // A cold API failure is not an empty wallet; reconnect retains the true list.
 walletOffline=true;
 const third=await page.context().newPage();
 await third.goto('/account?tab=vouchers&ui=v1');
 await expect(third.getByText('Chưa tải được mã đã lưu.',{exact:false})).toBeVisible();
 await expect(third.getByText('Chưa có mã khả dụng',{exact:true})).toHaveCount(0);
 await expect(third.getByRole('button',{name:'Khả dụng (—)'})).toBeVisible();
 walletOffline=false;await third.evaluate(()=>window.dispatchEvent(new Event('online')));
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
