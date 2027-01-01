import { expect, test } from '@playwright/test';
import { mockVisualApi, product } from './visualFixture';

const store={id:'visual-store',name:'Gian hàng kiểm thử',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true,previewProducts:[product],activeProductCount:1,inStockProductCount:1,availableProductCount:1};

test('V1 market handles a null list before and after a valid snapshot',async({page})=>{
  await mockVisualApi(page);
  let rows:unknown=null;
  await page.route('**/api/partner-stores',r=>r.fulfill({json:rows}));
  await page.goto('/partner-stores?ui=v1');
  await expect(page.getByText('Chưa tải được danh sách gian hàng. Vui lòng thử lại.')).toBeVisible();
  await expect(page.getByText('Hiện chưa có gian hàng liên kết nào mở kệ.')).toHaveCount(0);
  rows=[store];
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  const booth=page.locator('[data-store-id="visual-store"]');
  await expect(booth).toBeVisible();
  rows=null;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByText(/Chưa xác nhận được tình trạng của quầy/)).toBeVisible();
  await expect(booth).toBeVisible();
  await expect(booth.locator('[data-market-pick]')).toBeDisabled();
  rows=[];
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(page.getByText('Hiện chưa có gian hàng liên kết nào mở kệ.')).toBeVisible();
});

test('V1 market refreshes booth status immediately on reconnect and focus',async({page})=>{
  await mockVisualApi(page);
  let open=true;
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{...store,isOpenNow:open,availability:open?'open':'paused',status:open?'ACTIVE':'PAUSED'}]}));
  await page.goto('/partner-stores?ui=v1');
  const booth=page.locator('[data-store-id="visual-store"]');
  await expect(booth.getByText('Đang nhận đơn',{exact:true})).toBeVisible();
  open=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(booth.getByText('Đang tạm nghỉ',{exact:true})).toBeVisible({timeout:2500});
  await expect(booth.locator('[data-market-pick]')).toBeDisabled();
  open=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(booth.getByText('Đang nhận đơn',{exact:true})).toBeVisible({timeout:2500});
  await expect(booth.locator('[data-market-pick]')).toBeEnabled();
});

test('V1 market reports initial voucher outage once and restores only the issuing booth on retry',async({page})=>{
  await mockVisualApi(page);
  let offline=true;
  const other={...store,id:'other-store',name:'Gian hàng khác',previewProducts:[]};
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[store,other]}));
  await page.route('**/api/commerce/partner-voucher-catalog*',r=>offline?r.fulfill({status:503,json:{message:'QA unavailable'}}):r.fulfill({json:[{id:'market-code',code:'QA-VOUCHER',kind:'fixed',value:2000,minimum:10000,status:'available',endsAt:null,partnerStoreId:store.id,issuerName:store.name,storeOpen:true}]}));
  await page.goto('/partner-stores?ui=v1');
  const error=page.getByText('Chưa tải được voucher gian hàng.',{exact:false});
  await expect(error).toHaveCount(1);
  await expect(error).toBeVisible();
  offline=false;
  await error.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(error).toHaveCount(0);
  await expect(page.locator('[data-store-id="visual-store"]').getByText('QA-VOUCHER',{exact:true})).toBeVisible();
  await expect(page.locator('[data-store-id="other-store"]').getByText('QA-VOUCHER',{exact:true})).toHaveCount(0);
});

test('V1 market adds and removes a genuine unitless legacy product',async({page})=>{
  await mockVisualApi(page);
  const legacy={...product,units:[],partnerStoreId:store.id};
  await page.route('**/api/products',r=>r.fulfill({json:[legacy]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{...store,previewProducts:[legacy]}]}));
  await page.goto('/partner-stores?ui=v1');
  const card=page.locator('[data-market-dish]');
  const add=card.locator('[data-market-pick]');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(card.locator('output')).toHaveText('1');
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual([expect.objectContaining({productId:legacy.id,unitId:'',qty:1,unitPrice:12000})]);
  await card.getByRole('button',{name:/Xóa .* khỏi giỏ/}).click();
  await expect(card.locator('output')).toHaveCount(0);
  await expect(add).toBeEnabled();
});

test('V1 market queues a fresh booth read when reconnect arrives during an older request',async({page})=>{
  await mockVisualApi(page);
  let open=true,hold=false,started=false;
  let release=()=>{};
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/partner-stores',async r=>{
    const seen=open;
    if(hold&&!started){started=true;await gate;}
    await r.fulfill({json:[{...store,isOpenNow:seen,status:seen?'ACTIVE':'PAUSED',availability:seen?'open':'paused'}]});
  });
  await page.goto('/partner-stores?ui=v1');
  const booth=page.locator('[data-store-id="visual-store"]');
  await expect(booth.getByText('Đang nhận đơn',{exact:true})).toBeVisible();
  hold=true;
  try{
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>started).toBe(true);
    open=false;
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  }finally{release();}
  await expect(booth.getByText('Đang tạm nghỉ',{exact:true})).toBeVisible({timeout:2500});
  await expect(booth.locator('[data-market-pick]')).toBeDisabled();
});

const sellerProduct={...product,partnerStoreId:store.id};
const sellerBooth={...store,previewProducts:[sellerProduct],voucherEligible:true};
const voucher={id:'market-code',code:'QA-VOUCHER',kind:'fixed',value:2000,minimum:10000,status:'available',endsAt:null,partnerStoreId:store.id,issuerName:store.name,storeOpen:true};
const guestBasket=(page:import('@playwright/test').Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
for(const width of [390,1440])test('V1 market locks both cart directions and wishlist offline, then reads fresh booth and price '+width,async({page,context})=>{
  await mockVisualApi(page);
  let fresh=sellerProduct;
  await page.route('**/api/products',r=>r.fulfill({json:[fresh]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{...sellerBooth,previewProducts:[fresh]}]}));
  await page.setViewportSize({width,height:900});
  await page.goto('/partner-stores?ui=v1');
  const card=page.locator('[data-market-dish]'),add=card.locator('[data-market-pick]');
  await expect(add).toBeEnabled();
  if(process.env.CAPTURE_MARKET_QA)await page.screenshot({path:process.env.CAPTURE_MARKET_QA+'/market-fixed-online-'+width+'.png',animations:'disabled'});
  await context.setOffline(true);
  await expect(page.locator('.dop-offline-banner')).toContainText('Mất kết nối mạng');
  await expect(add).toBeDisabled();
  await expect(card.locator('.wish-btn')).toBeDisabled();
  expect(await guestBasket(page)).toEqual([]);
  if(process.env.CAPTURE_MARKET_QA)await page.screenshot({path:process.env.CAPTURE_MARKET_QA+'/market-fixed-offline-'+width+'.png',animations:'disabled'});
  fresh={...sellerProduct,price:13000,units:[{...sellerProduct.units[0]!,price:13000}]};
  await context.setOffline(false);
  await expect(add).toBeEnabled();
  await expect(card).toContainText('13.000');
  expect(await guestBasket(page)).toEqual([]);
  await add.click();
  await expect.poll(()=>guestBasket(page)).toMatchObject([{productId:product.id,unitId:'visual-unit',qty:1,unitPrice:13000}]);
  await context.setOffline(true);
  await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
  await expect(card.getByRole('button',{name:/Xóa .* khỏi giỏ/})).toBeDisabled();
  await context.setOffline(false);
  await expect(card.getByRole('button',{name:/Xóa .* khỏi giỏ/})).toBeEnabled();
  await card.getByRole('button',{name:/Xóa .* khỏi giỏ/}).click();
  await expect.poll(()=>guestBasket(page)).toEqual([]);
});

test('V1 market discards a preflight started before disconnect; refreshed closed booth cannot receive a replay',async({page,context})=>{
  await mockVisualApi(page);
  await page.route('**/api/products',r=>r.fulfill({json:[sellerProduct]}));
  let hold=false,started=false,open=true,release=()=>{};
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/partner-stores',async r=>{
    const seen=open;
    if(hold&&!started){started=true;await gate;}
    await r.fulfill({json:[{...sellerBooth,isOpenNow:seen,availability:seen?'open':'paused',status:seen?'ACTIVE':'PAUSED'}]}).catch(()=>{});
  });
  await page.goto('/partner-stores?ui=v1');
  const add=page.locator('[data-market-pick]');
  await expect(add).toBeEnabled();hold=true;
  try{
    await add.click();await expect.poll(()=>started).toBe(true);
    await context.setOffline(true);await expect(add).toBeDisabled();
    open=false;
    await context.setOffline(false);
  }finally{release();}
  await expect(page.locator('[data-store-id="'+store.id+'"]').getByText('Đang tạm nghỉ',{exact:true})).toBeVisible();
  await expect(add).toBeDisabled();expect(await guestBasket(page)).toEqual([]);
  open=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(add).toBeEnabled();expect(await guestBasket(page)).toEqual([]);
  await add.click();await expect.poll(()=>guestBasket(page)).toMatchObject([{qty:1}]);
});

test('V1 market voucher Save is disabled offline and never replays a lost response',async({page,context})=>{
  await mockVisualApi(page);await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','market-voucher-qa'));
  await page.route('**/api/products',r=>r.fulfill({json:[sellerProduct]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[sellerBooth]}));
  let saved=false,writes=0;
  await page.route('**/api/commerce/partner-voucher-catalog*',r=>r.fulfill({json:[{...voucher,saved}]}));
  await page.route('**/api/commerce/saved-partner-vouchers/*',async r=>{ if(r.request().method()==='PUT'){writes++;saved=true;return r.abort('failed');}return r.fulfill({json:[]}); });
  await page.goto('/partner-stores?ui=v1');
  const save=page.getByRole('button',{name:'Lưu mã QA-VOUCHER · Gian hàng kiểm thử',exact:true});
  await expect(save).toBeEnabled();
  await context.setOffline(true);await expect(save).toBeDisabled();expect(writes).toBe(0);
  await context.setOffline(false);await expect(save).toBeEnabled();expect(writes).toBe(0);
  await save.click();
  await expect(page.getByRole('button',{name:'Sử dụng QA-VOUCHER · Gian hàng kiểm thử',exact:true})).toBeEnabled();
  expect(writes).toBe(1);
});

test('V1 market stale Use GET cannot choose an expired issuer or substitute another issuer after reconnect',async({page,context})=>{
  await mockVisualApi(page);await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','market-voucher-qa'));
  const other={...sellerBooth,id:'other-store',name:'Quầy B',previewProducts:[],activeProductCount:0};
  const otherVoucher={...voucher,id:'other-code',partnerStoreId:'other-store',issuerName:'Quầy B',saved:true};
  await page.route('**/api/products',r=>r.fulfill({json:[sellerProduct]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[sellerBooth,other]}));
  let expired=false,hold=false,started=false,release=()=>{};
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/commerce/partner-voucher-catalog*',async r=>{
    const rows=[{...voucher,saved:true,status:expired?'expired':'available'},otherVoucher];
    if(hold&&!started){started=true;await gate;}
    await r.fulfill({json:rows}).catch(()=>{});
  });
  await page.goto('/partner-stores?ui=v1');
  const useA=page.getByRole('button',{name:'Sử dụng QA-VOUCHER · Gian hàng kiểm thử',exact:true});
  const useB=page.getByRole('button',{name:'Sử dụng QA-VOUCHER · Quầy B',exact:true});
  await expect(useA).toBeEnabled(); await expect(useB).toBeEnabled();
  hold=true;
  try{
    await useA.click();await expect.poll(()=>started).toBe(true);
    await context.setOffline(true);await expect(useB).toBeDisabled();
    expired=true;await context.setOffline(false);
    await expect(useB).toBeDisabled();
  }finally{release();}
  await expect(useA).toHaveCount(0); await expect(useB).toBeEnabled();
  expect(new URL(page.url()).searchParams.get('shop')).toBeNull();
  const draft=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('dopmart.checkout.vouchers.v1.visual-user')||'{}'));
  expect((await draft()).sellers).toBeUndefined();
  await useB.click();
  await expect(page).toHaveURL(/shop=other-store/);
  await expect.poll(draft).toMatchObject({sellers:{'other-store':'QA-VOUCHER'}});
  expect((await draft()).sellers[store.id]).toBeUndefined();
});

test('V1 market unit picker locks all exact-pack controls during offline and rechecks changed pack price',async({page,context})=>{
  await mockVisualApi(page);
  let fresh={...sellerProduct,units:[sellerProduct.units[0]!,{...sellerProduct.units[0]!,id:'visual-pack',name:'Lốc 4',multiplier:4,price:43000,isDefault:false}]};
  await page.route('**/api/products',r=>r.fulfill({json:[fresh]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{...sellerBooth,previewProducts:[fresh]}]}));
  await page.setViewportSize({width:390,height:900});
  await page.goto('/partner-stores?ui=v1');
  const card=page.locator('[data-market-dish]'),add=card.locator('[data-market-pick]');
  await expect(add).toBeEnabled();await add.click();
  const picker=page.getByRole('dialog',{name:/Chọn quy cách/});
  const pack=picker.locator('.smart-unit-option').filter({hasText:'Lốc 4'});
  await expect(pack).toBeVisible();await pack.getByRole('button',{name:/Thêm Lốc 4/}).click();
  await expect.poll(()=>guestBasket(page)).toMatchObject([{unitId:'visual-pack',qty:1,unitPrice:43000}]);
  await context.setOffline(true);
  await expect(pack.getByRole('button',{name:/Xóa Lốc 4 khỏi giỏ/})).toBeDisabled();
  await expect(pack.getByRole('button',{name:/Tăng số lượng Lốc 4/})).toBeDisabled();
  fresh={...fresh,units:[fresh.units[0]!,{...fresh.units[1]!,price:45000}]};
  await context.setOffline(false);
  await expect(pack).toContainText('45.000');
  expect(await guestBasket(page)).toMatchObject([{unitId:'visual-pack',qty:1,unitPrice:43000}]);
  await expect(pack.getByRole('button',{name:/Xóa Lốc 4 khỏi giỏ/})).toBeEnabled();
  await pack.getByRole('button',{name:/Xóa Lốc 4 khỏi giỏ/}).click();
  await expect.poll(()=>guestBasket(page)).toEqual([]);
});

test('V1 market reconnect reconciles a committed Save without resending while the response is lost',async({page,context})=>{
  await mockVisualApi(page);await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','market-voucher-qa'));
  await page.route('**/api/products',r=>r.fulfill({json:[sellerProduct]}));
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[sellerBooth]}));
  let saved=false,writes=0,release=()=>{};
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.route('**/api/commerce/partner-voucher-catalog*',r=>r.fulfill({json:[{...voucher,saved}]}));
  await page.route('**/api/commerce/saved-partner-vouchers/*',async r=>{
    if(r.request().method()==='PUT'){writes++;saved=true;await gate;return r.abort('failed').catch(()=>{});}
    return r.fulfill({json:[]});
  });
  await page.goto('/partner-stores?ui=v1');
  const save=page.getByRole('button',{name:'Lưu mã QA-VOUCHER · Gian hàng kiểm thử',exact:true});
  await expect(save).toBeEnabled();
  try{
    await save.click();await expect.poll(()=>writes).toBe(1);
    await context.setOffline(true);
    await expect(page.locator('.partner-voucher-shelf .btn-save-code')).toBeDisabled();
  }finally{release();}
  await context.setOffline(false);
  const button=page.locator('.partner-voucher-shelf .btn-save-code');
  await expect(button).toBeEnabled();
  // A reconciliation read may already have proved the saved state. If
  // uncertain, the explicit next control must read only, never send a PUT.
  if((await button.getAttribute('aria-label'))?.startsWith('Kiểm tra lại'))await button.click();
  await expect(page.getByRole('button',{name:'Sử dụng QA-VOUCHER · Gian hàng kiểm thử',exact:true})).toBeEnabled();
  expect(writes).toBe(1);
});
