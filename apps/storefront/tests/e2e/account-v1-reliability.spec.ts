import {expect,test,type Page} from '@playwright/test';
import {resolve} from 'node:path';
const product={id:'red',name:'Red Bull QA',price:12000,unit:'Lon',category:'drinks',brand:'QA',imagePath:'uploads/products/sku-04990/can.webp',active:true,inventory:{quantity:40},units:[{id:'u',name:'Lon',price:12000,multiplier:1,isDefault:true}]};
type Address={id:string;recipient:string;phone:string;address:string};
async function fixture(page:Page){
 await page.route('**/uploads/content/premium-snack-mobile.webp*',route=>route.fulfill({path:resolve('../api/uploads/content/premium-snack-mobile.webp')}));
 await page.route('**/uploads/products/sku-04990/can.webp*',route=>route.fulfill({path:resolve('../api/uploads/products/sku-04990/can.webp')}));
 const state={wishlistFailure:false,addressFailure:false,addresses:[] as Address[],wishes:[] as {productId:string}[],posts:[] as Record<string,string>[],loseFirstAddress:false,orders:[] as any[]};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();
  if(path==='/api/commerce/profile')return route.fulfill({json:{id:'fixture-customer',name:'QA',phone:'0901234567',email:'qa@example.test'}});
  if(path==='/api/products')return route.fulfill({json:[product]});
  if(path==='/api/commerce/orders')return route.fulfill({json:state.orders});
  if(path==='/api/commerce/wishlist')return route.fulfill(state.wishlistFailure?{status:503,json:{}}:{json:state.wishes});
  if(path==='/api/commerce/addresses'){
   if(method==='GET')return route.fulfill(state.addressFailure?{status:503,json:{}}:{json:state.addresses});
   const payload=route.request().postDataJSON();state.posts.push(payload);
   const id=payload.key||'address-'+state.posts.length;
   let row=state.addresses.find(a=>a.id===id);
   if(!row){row={id,recipient:payload.recipient,phone:payload.phone,address:payload.address};state.addresses.push(row);}
   if(state.loseFirstAddress&&state.posts.length===1)return route.abort('failed');
   return route.fulfill({status:201,json:row});
  }
  return route.fulfill({json:[]});
 });
 return state;
}
test('V1 wishlist read failure offers retry instead of false empty',async({page})=>{
 const state=await fixture(page);state.wishlistFailure=true;
 await page.goto('/account?tab=wishlist&ui=v1');
 await expect(page.getByText('Chưa tải được danh sách đã lưu.')).toBeVisible();
 if(process.env.CAPTURE_ACCOUNT) await page.screenshot({path:'/tmp/09-wishlist-'+process.env.CAPTURE_ACCOUNT+'-'+page.viewportSize()?.width+'.png',fullPage:true});
 await expect(page.getByText('Chưa có món yêu thích',{exact:true})).toHaveCount(0);
 state.wishlistFailure=false;state.wishes=[{productId:'red'}];
 await page.getByRole('button',{name:'Thử lại',exact:true}).click();
 await expect(page.locator('.customer212-wish-card')).toHaveCount(1);
 await expect(page.getByText('Chưa tải được danh sách đã lưu.')).toHaveCount(0);
});
test('V1 address outage is not a true empty state; reload restores the saved row',async({page})=>{
 const state=await fixture(page);state.addressFailure=true;
 await page.goto('/account?tab=addresses&ui=v1');
 await expect(page.getByText('Chưa tải được địa chỉ. Vui lòng thử lại.')).toBeVisible();
 if(process.env.CAPTURE_ACCOUNT) await page.screenshot({path:'/tmp/09-address-error-'+process.env.CAPTURE_ACCOUNT+'-'+page.viewportSize()?.width+'.png',fullPage:true});
 await expect(page.getByText('Chưa lưu địa chỉ nào.',{exact:true})).toHaveCount(0);
 state.addressFailure=false;state.addresses=[{id:'a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.getByRole('button',{name:'Thử lại',exact:true}).click();await expect(page.getByText('Bàn QA',{exact:true})).toBeVisible();
});
test('V1 address retry after a lost POST response reuses one creation key',async({page})=>{
 const state=await fixture(page);state.loseFirstAddress=true;
 await page.goto('/account?tab=addresses&ui=v1');
 await page.getByRole('button',{name:'Thêm địa chỉ'}).click();
 await page.locator('#account-addr-name').fill('QA');
 await page.locator('#account-addr-phone').fill('0901234567');
 await page.locator('#account-addr-street').fill('Bàn QA');
 await page.getByRole('button',{name:'Lưu địa chỉ'}).click();
 await expect(page.getByText('Không thể lưu địa chỉ. Vui lòng thử lại.')).toBeVisible();
 await page.getByRole('button',{name:'Lưu địa chỉ'}).click();
 if(process.env.CAPTURE_ACCOUNT){await page.locator('.customer26-address').first().waitFor();await page.screenshot({path:'/tmp/09-address-retry-'+process.env.CAPTURE_ACCOUNT+'-'+page.viewportSize()?.width+'.png',fullPage:true});}
 await expect(page.locator('.customer26-address')).toHaveCount(1);
 expect(state.posts).toHaveLength(2);expect(state.posts[0]!.key).toMatch(/^[a-f0-9-]{36}$/);
 expect(state.posts[1]!.key).toBe(state.posts[0]!.key);
});
test('V1 recent order amount distinguishes partial cancellation and original full cancellation',async({page})=>{
 const state=await fixture(page);
 const base={createdAt:'2026-12-27T12:00:00Z',status:'completed',total:24000,items:[{productId:'red',quantity:2,unitPrice:12000}]};
 state.orders=[{...base,id:'partial',sellerOrders:[{id:'s1',status:'completed',total:12000},{id:'s2',status:'cancelled',total:12000}]},{...base,id:'cancelled',status:'cancelled'},{...base,id:'control',total:12000}];
 await page.goto('/account?ui=v1');
 const row=(id:string)=>page.locator('.customer26-recent').filter({has:page.locator('[title="'+id+'"]')});
 if(process.env.CAPTURE_ACCOUNT){await row('partial').waitFor();await page.screenshot({path:'/tmp/09-recent-'+process.env.CAPTURE_ACCOUNT+'-'+page.viewportSize()?.width+'.png',fullPage:true});}
 await expect(row('partial')).toContainText('12.000đ');
 await expect(row('partial')).toContainText('Tổng phần đơn không hủy');
 await expect(row('partial')).toHaveAttribute('href',/order=partial/);
 await expect(row('cancelled')).toContainText('Giá trị trước khi hủy');
 await expect(row('cancelled')).toContainText('24.000đ');
 await expect(row('control')).toContainText('12.000đ');
});
test('V1 overview does not count a failed wishlist read as zero and restores the actual count',async({page})=>{
 const state=await fixture(page);state.wishlistFailure=true;state.wishes=[{productId:'red'}];
 await page.goto('/account?ui=v1');
 const metric=page.locator('[data-metric="wishlist"]');
 await expect(metric.locator('strong')).toHaveText('—');
 state.wishlistFailure=false;
 await metric.click();
 await expect(page.locator('.customer212-wish-card')).toHaveCount(1);
 await page.goBack();
 await expect(metric.locator('strong')).toHaveText('1');
});
test('V1 Account repeat row keeps a missing-product artwork fallback at compact order thumbnail size',async({page})=>{
 const state=await fixture(page);
 state.orders=[{id:'repeat-missing',createdAt:'2026-12-27T12:00:00Z',status:'completed',total:12000,items:[{productId:'red',quantity:1,unitPrice:12000,unitId:'u',unitName:'Lon',unitMultiplier:1}]}];
 await page.route('**/api/products',route=>route.fulfill({json:[{...product,imagePath:null}]}));
 await page.goto('/account?ui=v1');
 const art=page.locator('.acct-reorder .customer26-order-product > .artwork-empty');
 await expect(art).toBeVisible();
 const rect=await art.boundingBox();
 expect(rect!.width).toBeLessThanOrEqual(64);
 expect(rect!.height).toBeLessThanOrEqual(64);
 const name=page.locator(".acct-reorder .customer26-order-product strong");
 await expect(name).toHaveText(product.name);
 expect((await name.boundingBox())!.width).toBeGreaterThan(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
