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
