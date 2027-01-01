import { expect, test, type Page } from '@playwright/test';

const store={id:'qa-seller-recovery',name:'Quầy kiểm thử',status:'ACTIVE',operationsContact:'Liên hệ QA',ownerPaused:false};
const part={id:'part-1',orderId:'ORDER-1',sellerName:store.name,status:'completed',subtotal:12000,shippingFee:0,discount:0,total:12000,createdAt:'2026-12-28T05:00:00Z',items:[]};
async function setup(page:Page) {
  let shop={...store}, failHistory=true, failStats=true, commitProfile=true;
  const requests:string[]=[];
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-seller-recovery'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**', async route=>{
    const url=new URL(route.request().url()),path=url.pathname;
    if(path==='/api/seller/profile'&&route.request().method()==='PATCH'){
      if(commitProfile)shop={...shop,...route.request().postDataJSON()};
      return route.abort('failed');
    }
    if(path==='/api/seller/orders/history'){
      const page=Number(url.searchParams.get('page')||1);requests.push('history:'+page);
      if(page===2&&failHistory){failHistory=false;return route.fulfill({status:503,json:{}});}
      return route.fulfill({json:{page,pageSize:20,total:21,items:[{...part,id:'part-'+page,orderId:'ORDER-'+page}]}});
    }
    if(path==='/api/seller/statistics'){
      const page=Number(url.searchParams.get('page')||1);requests.push('stats:'+page);
      if(page===2&&failStats){failStats=false;return route.fulfill({status:503,json:{}});}
      return route.fulfill({json:{period:'today',from:'2026-12-28T00:00:00Z',to:'2026-12-29T00:00:00Z',page,pageSize:20,totalProducts:21,totals:{completedOrders:1,baseUnits:2,netMerchandiseRevenue:12000},products:[{productId:'P-'+page,name:'Món '+page,baseUnits:2,units:[{name:'Gói',multiplier:1,quantity:2}]}]}});
    }
    const data=path==='/api/seller'?{store:shop,products:[],vouchers:[]}
      :path==='/api/commerce/profile'?{id:'qa-seller-owner',name:'Chủ quầy QA',email:'qa@example.test'}
      :path==='/api/seller/orders/queue'?{pending:0,open:0}
      :path.endsWith('/notifications')?{items:[],unreadCount:0}:path.endsWith('/events')?{}:[];
    return route.fulfill({json:data});
  });
  await page.goto('/my-store?ui=v1');
  await expect(page.getByRole('heading',{name:store.name,exact:true})).toBeVisible();
  const tab=(name:RegExp)=>page.locator('.seller-workspace-tabs').getByRole('button',{name});
  return {tab,requests,shop:()=>shop,preventCommit:()=>{commitProfile=false;}};
}
test('V1 seller retries the requested history page after a network error',async({page},info)=>{
  const {tab,requests}=await setup(page);
  await tab(/Đơn của quầy/).click();await page.getByRole('button',{name:'Lịch sử đơn'}).click();
  await expect(page.getByText('Đơn ORDER-1',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page.getByText('Không tải được lịch sử đơn. Thử lại.')).toBeVisible();
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await page.screenshot({path:info.outputPath('history-retry.png')});
  await expect(page.getByText('Đơn ORDER-2',{exact:true})).toBeVisible();
  expect(requests.slice(-2)).toEqual(['history:2','history:2']);
});
test('V1 seller retries the requested statistics page after a network error',async({page},info)=>{
  const {tab,requests}=await setup(page);
  await tab(/Thống kê/).click();await expect(page.getByText('Món 1',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page.getByText('Không tải được thống kê. Vui lòng thử lại.')).toBeVisible();
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await page.screenshot({path:info.outputPath('statistics-retry.png')});
  await expect(page.getByText('Món 2',{exact:true})).toBeVisible();
  expect(requests.slice(-2)).toEqual(['stats:2','stats:2']);
});
test('V1 seller reconciles a profile that was saved before acknowledgement was lost',async({page},info)=>{
  const {tab,shop}=await setup(page);
  await tab(/Hồ sơ/).click();
  await page.locator('#seller-profile-name').fill('Quầy đã lưu QA');
  await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await expect(page.getByRole('button',{name:'Tải lại dữ liệu'})).toBeVisible();
  expect(shop().name).toBe('Quầy đã lưu QA');
  await page.getByRole('button',{name:'Tải lại dữ liệu'}).click();
  await expect(page.getByRole('heading',{name:'Quầy đã lưu QA',exact:true})).toBeVisible();
  await tab(/Sản phẩm/).click();
  await page.screenshot({path:info.outputPath('profile-recovered.png')});
  await expect(tab(/Sản phẩm/)).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('V1 seller preserves an unsaved draft when the failed request never reached the server',async({page})=>{
  const {tab,shop,preventCommit}=await setup(page);preventCommit();
  await tab(/Hồ sơ/).click();
  await page.locator('#seller-profile-name').fill('Quầy chưa lưu QA');
  await page.getByRole('button',{name:'Lưu hồ sơ'}).click();
  await page.getByRole('button',{name:'Tải lại dữ liệu'}).click();
  await expect(page.locator('#seller-profile-name')).toHaveValue('Quầy chưa lưu QA');
  expect(shop().name).toBe(store.name);
  await expect(page.getByRole('button',{name:'Lưu hồ sơ'})).toBeEnabled();
  await tab(/Sản phẩm/).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(tab(/Hồ sơ/)).toHaveAttribute('aria-pressed','true');
});

test('V1 seller retains a conflicting profile draft until explicitly discarding and reviewing the latest data',async({page})=>{
  const {tab}=await setup(page);
  await tab(/Hồ sơ/).click();
  const name=page.locator('#seller-profile-name');
  await name.fill('Tên từ bản đang sửa');
  let writes=0;
  await page.route('**/api/seller/profile',async route=>{
    if(route.request().method()!=='PATCH')return route.fallback();
    writes++;
    const body=route.request().postDataJSON();
    expect(body.expected.name).toBe(store.name);
    expect(body.name).toBe('Tên từ bản đang sửa');
    await route.fulfill({status:409,json:{code:'SELLER_EDIT_CHANGED',message:'Thông tin bạn đang sửa đã thay đổi trên thiết bị khác. Tải lại dữ liệu và kiểm tra trước khi lưu.'}});
  });
  await page.getByRole('button',{name:'Lưu hồ sơ',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:'thiết bị khác'})).toBeVisible();
  await expect(name).toHaveValue('Tên từ bản đang sửa');
  await expect(page.getByRole('button',{name:'Lưu hồ sơ',exact:true})).toBeDisabled();
  const reload=page.getByRole('button',{name:'Tải lại dữ liệu',exact:true});
  await reload.click();
  await page.getByRole('button',{name:'Tiếp tục chỉnh sửa',exact:true}).click();
  await expect(name).toHaveValue('Tên từ bản đang sửa');
  await page.route('**/api/seller',route=>route.fulfill({json:{store:{...store,name:'Tên mới trên máy khác'},products:[],vouchers:[]}}));
  await reload.click();
  await page.getByRole('button',{name:'Bỏ thay đổi',exact:true}).click();
  await expect(name).toHaveValue('Tên mới trên máy khác');
  await expect(page.getByRole('button',{name:'Lưu hồ sơ',exact:true})).toBeEnabled();
  expect(writes).toBe(1);
});

// M15: a disconnected seller remains in the same workspace and can retain
// local edits. An authoritative reread, never a replayed mutation, unlocks it.
test('M15 offline keeps profile draft, locks write and reconnect rereads before manual save',async({page,context})=>{
  let current={...store}, writes=0, reads=0, rejectRead=false;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m15-owner'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/seller/profile'&&r.request().method()==='PATCH'){
      writes++;const body=r.request().postDataJSON();current={...current,...body};return r.fulfill({json:{}});
    }
    if(path==='/api/seller'){reads++;return r.fulfill(rejectRead?{status:503,json:{}}:{json:{store:current,products:[],vouchers:[]}});}
    if(path==='/api/commerce/profile')return r.fulfill({json:{id:'m15-owner',name:'QA',email:'qa@example.test'}});
    if(path==='/api/seller/orders/queue')return r.fulfill({json:{pending:0,open:0}});
    return r.fulfill({json:[]});
  });
  await page.goto('/my-store?ui=v1');
  await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Hồ sơ/}).click();
  const name=page.locator('#seller-profile-name'),save=page.getByRole('button',{name:'Lưu hồ sơ',exact:true});
  await expect(save).toBeEnabled();
  await name.fill('M15 draft');
  await context.setOffline(true);
  await expect(save).toBeDisabled();await expect(name).toHaveValue('M15 draft');
  await name.fill('M15 draft 2');
  expect(writes).toBe(0);rejectRead=true;const before=reads;
  await context.setOffline(false);
  await expect.poll(()=>reads).toBeGreaterThan(before);
  await expect(save).toBeDisabled();await expect(name).toHaveValue('M15 draft 2');
  rejectRead=false;
  await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
  await expect(save).toBeEnabled();expect(writes).toBe(0);
  await save.click();await expect.poll(()=>writes).toBe(1);
  expect(current.name).toBe('M15 draft 2');
});

const m15Product={id:'m15-product',name:'Snack QA',category:'snacks',price:10000,unit:'Gói',active:true,brand:'',desc:'',oldPrice:null,inventory:{quantity:8,reservedQuantity:0},units:[]};
for(const outcome of ['not-committed','committed','committed-edited','conflict'] as const)test('M15 '+outcome+' product mutation restores or preserves exactly the edited draft',async({page})=>{
  let current={...m15Product},writes=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m15-owner'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/seller/products/m15-product'&&r.request().method()==='PATCH'){
      writes++;const body=r.request().postDataJSON();
      if(writes===1){
        if(outcome==='committed'||outcome==='committed-edited')current={...current,name:body.name};
        if(outcome==='conflict')current={...current,name:'Đổi trên thiết bị khác'};
        return r.abort('failed');
      }
      current={...current,name:body.name};return r.fulfill({json:{}});
    }
    if(path==='/api/seller')return r.fulfill({json:{store,products:[current],vouchers:[]}});
    if(path==='/api/commerce/profile')return r.fulfill({json:{id:'m15-owner',name:'QA',email:'qa@example.test'}});
    if(path==='/api/seller/orders/queue')return r.fulfill({json:{pending:0,open:0}});
    if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
    return r.fulfill({json:[]});
  });
  await page.goto('/my-store?ui=v1');
  await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Sản phẩm/}).click();
  if((page.viewportSize()?.width??1440)<768){
    await page.locator('summary[aria-label="Thao tác Snack QA"]').click();
    await page.locator('.seller-action-pop button').filter({hasText:'Sửa'}).click();
  }else await page.locator('.seller-product-row').getByRole('button',{name:'Sửa',exact:true}).click();
  const name=page.locator('#seller-product-name'),save=page.getByRole('button',{name:'Lưu sản phẩm',exact:true});
  await name.fill('Bản nháp sản phẩm M15');
  await save.click();
  await expect(save).toBeDisabled();await expect(name).toHaveValue('Bản nháp sản phẩm M15');expect(writes).toBe(1);
  if(outcome==='committed-edited')await name.fill('Nháp tiếp theo');
  await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
  if(outcome==='committed'){
    await expect(name).toHaveCount(0);
    await expect(page.getByText('Bản nháp sản phẩm M15',{exact:true})).toBeVisible();
  }else if(outcome==='committed-edited'){
    await expect(save).toBeEnabled();await expect(name).toHaveValue('Nháp tiếp theo');
    expect(writes).toBe(1);await save.click();await expect.poll(()=>writes).toBe(2);
    await expect(name).toHaveCount(0);expect(current.name).toBe('Nháp tiếp theo');
  }else if(outcome==='conflict'){
    await expect(save).toBeDisabled();await expect(name).toHaveValue('Bản nháp sản phẩm M15');
    await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
    await page.getByRole('button',{name:'Tiếp tục chỉnh sửa',exact:true}).click();
    await expect(name).toHaveValue('Bản nháp sản phẩm M15');
    await expect(save).toBeDisabled();
  }else{
    await expect(save).toBeEnabled();
    await expect(name).toHaveValue('Bản nháp sản phẩm M15');
    expect(writes).toBe(1);
    await save.click();await expect.poll(()=>writes).toBe(2);
    await expect(name).toHaveCount(0);expect(current.name).toBe('Bản nháp sản phẩm M15');
  }
  expect(writes).toBe(outcome==='not-committed'||outcome==='committed-edited'?2:1);
});

test('M15 voucher edit lost acknowledgement reconciles exact values without a second PATCH',async({page})=>{
  let voucher={id:'m15-voucher',code:'QA15',kind:'fixed',value:1000,minimum:10000,quantityLimit:4,accountLimit:1,active:true,startsAt:null,endsAt:null,usedCount:0};
  let writes=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m15-owner'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/seller/vouchers/m15-voucher'&&r.request().method()==='PATCH'){
      writes++;const body=r.request().postDataJSON();voucher={...voucher,value:body.value};return r.abort('failed');
    }
    if(path==='/api/seller')return r.fulfill({json:{store,products:[],vouchers:[voucher]}});
    if(path==='/api/commerce/profile')return r.fulfill({json:{id:'m15-owner',name:'QA',email:'qa@example.test'}});
    if(path==='/api/seller/orders/queue')return r.fulfill({json:{pending:0,open:0}});
    if(path==='/api/seller/vouchers/usage')return r.fulfill({json:{usage:[{id:voucher.id,usedCount:0}]}});
    return r.fulfill({json:[]});
  });
  await page.goto('/my-store?ui=v1');
  await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Voucher/}).click();
  await page.getByRole('button',{name:'Sửa voucher QA15'}).click();
  const value=page.locator('#seller-voucher-value'),save=page.getByRole('button',{name:'Lưu voucher',exact:true});
  await value.fill('1500');await save.click();await expect(save).toBeDisabled();await expect(value).toHaveValue('1500');
  expect(writes).toBe(1);
  await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
  await expect(value).toHaveCount(0);await expect(page.locator('.seller-voucher-value')).toContainText('1.500đ');
  expect(writes).toBe(1);
});

test('M15 ambiguous product create keeps draft locked and never replays a second create',async({page})=>{
  let rows:any[]=[],writes=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m15-owner'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/seller/products'&&r.request().method()==='POST'){
      writes++;const body=r.request().postDataJSON();rows=[{...m15Product,id:'m15-new',name:body.name,unit:body.unit,price:body.price,active:false}];return r.abort('failed');
    }
    if(path==='/api/seller')return r.fulfill({json:{store,products:rows,vouchers:[]}});
    if(path==='/api/commerce/profile')return r.fulfill({json:{id:'m15-owner',name:'QA',email:'qa@example.test'}});
    if(path==='/api/seller/orders/queue')return r.fulfill({json:{pending:0,open:0}});
    if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
    return r.fulfill({json:[]});
  });
  await page.goto('/my-store?ui=v1');
  await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Sản phẩm/}).click();
  await page.getByRole('button',{name:'Thêm sản phẩm',exact:true}).click();
  const name=page.locator('#seller-product-name'),save=page.getByRole('button',{name:'Lưu sản phẩm',exact:true});
  await name.fill('M15 Nháp mới');
  await page.locator('#seller-product-unit').fill('Gói');
  await page.locator('#seller-product-price').fill('12000');
  await save.click();await expect(save).toBeDisabled();await expect(name).toHaveValue('M15 Nháp mới');expect(writes).toBe(1);
  await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
  await expect(save).toBeDisabled();await expect(name).toHaveValue('M15 Nháp mới');expect(writes).toBe(1);
  await page.getByRole('button',{name:'Tải lại dữ liệu',exact:true}).click();
  await page.getByRole('button',{name:'Bỏ thay đổi',exact:true}).click();
  await expect(name).toHaveCount(0);await expect(page.locator('.seller-product-row').filter({hasText:'M15 Nháp mới'})).toBeVisible();
  expect(writes).toBe(1);
});
