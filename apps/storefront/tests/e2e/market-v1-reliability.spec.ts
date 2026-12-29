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
