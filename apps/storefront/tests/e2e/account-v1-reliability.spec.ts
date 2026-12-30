import {expect,test,type Page} from '@playwright/test';
import {resolve} from 'node:path';
import {semanticColor} from './visualFixture';
const product={id:'red',name:'Red Bull QA',price:12000,unit:'Lon',category:'drinks',brand:'QA',imagePath:'uploads/products/sku-04990/can.webp',active:true,inventory:{quantity:40},units:[{id:'u',name:'Lon',price:12000,multiplier:1,isDefault:true}]};
type Address={id:string;recipient:string;phone:string;address:string};
function reviewed<T extends Record<string,unknown>>(current:T,payload:Record<string,any>,keys:string[]){
 const expected=payload.expected;
 const changed=keys.filter(key=>!expected||payload[key]!==expected[key]);
 if(expected&&changed.some(key=>current[key]!==expected[key]&&current[key]!==payload[key]))return false;
 for(const key of changed)(current as Record<string,unknown>)[key]=payload[key];
 return true;
}
async function fixture(page:Page){
 await page.route('**/uploads/content/premium-snack-mobile.webp*',route=>route.fulfill({path:resolve('../api/uploads/content/premium-snack-mobile.webp')}));
 await page.route('**/uploads/products/sku-04990/can.webp*',route=>route.fulfill({path:resolve('../api/uploads/products/sku-04990/can.webp')}));
 const state={wishlistFailure:false,addressFailure:false,addresses:[] as Address[],wishes:[] as {productId:string}[],posts:[] as Record<string,string>[],loseFirstAddress:false,addressLookupFailure:false,addressWriteFailure:'normal' as 'normal'|'commit-lost'|'drop',addressFailAfterWrite:false,addressMutations:[] as string[],orders:[] as any[],profile:{id:'fixture-customer',name:'QA',phone:'0901234567' as string|null,email:'qa@example.test'},profileWrites:[] as {name:string;phone:string|null}[],profileFailure:'normal' as 'normal'|'commit-lost'|'drop'};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();
  if(path==='/api/commerce/profile'){
   if(method==='PATCH'){
    const payload=route.request().postDataJSON();state.profileWrites.push(payload);
    if(state.profileFailure==='drop')return route.abort('failed');
    if(!reviewed(state.profile,payload,['name','phone']))return route.fulfill({status:409,json:{code:'PROFILE_CHANGED'}});
    if(state.profileFailure==='commit-lost')return route.abort('failed');
   }
   return route.fulfill({json:state.profile});
  }
  if(path==='/api/products')return route.fulfill({json:[product]});
  if(path==='/api/commerce/orders')return route.fulfill({json:state.orders});
  if(path==='/api/commerce/wishlist')return route.fulfill(state.wishlistFailure?{status:503,json:{}}:{json:state.wishes});
  if(path==='/api/commerce/addresses'||path.startsWith('/api/commerce/addresses/')){
   if(method==='GET'){
    const key=new URL(route.request().url()).searchParams.get('creationKey');
    return route.fulfill((key?state.addressLookupFailure:state.addressFailure)?{status:503,json:{}}:{json:key?state.addresses.filter(a=>a.id===key):state.addresses});
   }
   state.addressMutations.push(method);
   if(method==='POST'){
    const payload=route.request().postDataJSON();state.posts.push(payload);
    if(state.addressWriteFailure==='drop')return route.abort('failed');
    const id=payload.key||'address-'+state.posts.length;
    let row=state.addresses.find(a=>a.id===id);
    if(!row){row={id,recipient:payload.recipient,phone:payload.phone,address:payload.address};state.addresses.push(row);}
    if(state.addressFailAfterWrite)state.addressFailure=true;
    if(state.addressWriteFailure==='commit-lost'||(state.loseFirstAddress&&state.posts.length===1))return route.abort('failed');
    return route.fulfill({status:201,json:row});
   }
   if(state.addressWriteFailure==='drop')return route.abort('failed');
   const id=path.split('/').at(-1);
   const row=state.addresses.find(a=>a.id===id);
   if(method==='PATCH'){
    if(!row)return route.fulfill({status:404,json:{}});
    if(!reviewed(row,route.request().postDataJSON(),['recipient','phone','address']))return route.fulfill({status:409,json:{code:'ADDRESS_CHANGED'}});
   }
   if(method==='DELETE'){
    const expected=route.request().postDataJSON()?.expected;
    if(row&&expected&&(['recipient','phone','address'] as const).some(key=>row[key]!==expected[key]))return route.fulfill({status:409,json:{code:'ADDRESS_CHANGED'}});
    state.addresses=state.addresses.filter(a=>a.id!==id);
   }
   if(state.addressFailAfterWrite)state.addressFailure=true;
   if(state.addressWriteFailure==='commit-lost')return route.abort('failed');
   return route.fulfill({json:method==='PATCH'?{ok:true,...row}:{ok:true}});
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
 await expect(page.locator('.v1-wish-count')).toHaveCount(0);
 state.wishlistFailure=false;state.wishes=[{productId:'red'}];
 await page.getByRole('button',{name:'Thử lại',exact:true}).click();
 await expect(page.locator('.customer212-wish-card')).toHaveCount(1);
 await expect(page.getByText('Chưa tải được danh sách đã lưu.')).toHaveCount(0);
 await expect(page.locator('.v1-wish-count')).toHaveText('1 món');
 state.wishlistFailure=true;await page.getByRole('button',{name:'Làm mới',exact:true}).click();
 await expect(page.getByText('Chưa tải được danh sách đã lưu.')).toBeVisible();
 await expect(page.locator('.v1-wish-count')).toHaveCount(0);
 await expect(page.locator('.customer212-wish-card')).toHaveCount(1);
 state.wishlistFailure=false;await page.getByRole('button',{name:'Thử lại',exact:true}).click();
 await expect(page.locator('.v1-wish-count')).toHaveText('1 món');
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
 const state=await fixture(page);state.loseFirstAddress=true;state.addressLookupFailure=true;
 await page.goto('/account?tab=addresses&ui=v1');
 await page.getByRole('button',{name:'Thêm địa chỉ'}).click();
 await page.locator('#account-addr-name').fill('QA');
 await page.locator('#account-addr-phone').fill('0901234567');
 await page.locator('#account-addr-street').fill('Bàn QA');
 await page.getByRole('button',{name:'Lưu địa chỉ'}).click();
 await expect(page.getByText('Chưa xác nhận được địa chỉ. Kiểm tra lại trước khi lưu.')).toBeVisible();
 await page.getByRole('button',{name:'Hủy',exact:true}).click();await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 await page.locator('#account-addr-name').fill('QA');await page.locator('#account-addr-phone').fill('0901234567');await page.locator('#account-addr-street').fill('Bàn QA');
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
 expect(rect!.width).toBeLessThanOrEqual(64.1);
 expect(rect!.height).toBeLessThanOrEqual(64.1);
 const name=page.locator(".acct-reorder .customer26-order-product strong");
 await expect(name).toHaveText(product.name);
 expect((await name.boundingBox())!.width).toBeGreaterThan(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});


test('V1 profile reconciles a committed lost response without repeating the write',async({page})=>{
 const state=await fixture(page);state.profileFailure='commit-lost';
 await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name'), phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');await name.fill('QA saved');await phone.fill('+84 901-234-567');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();
 expect(state.profileWrites).toHaveLength(1);expect(state.profile.phone).toBe('+84 901-234-567');
 await page.reload();await expect(name).toHaveValue('QA saved');await expect(phone).toHaveValue('+84 901-234-567');
});
test('V1 dropped profile write preserves the draft and waits for explicit retry',async({page})=>{
 const state=await fixture(page);state.profileFailure='drop';
 await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name'), phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');await name.fill('QA updated');await phone.fill('');
 const save=page.getByRole('button',{name:'Lưu thay đổi',exact:true});await save.click();
 await expect(page.getByText('Chưa xác nhận được thay đổi. Kiểm tra rồi lưu lại.',{exact:true})).toBeVisible();
 await expect(name).toHaveValue('QA updated');await expect(phone).toHaveValue('');
 expect(state.profileWrites).toHaveLength(1);expect(state.profile.name).toBe('QA');expect(state.profile.phone).toBe('0901234567');
 state.profileFailure='normal';await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await expect(page.getByText('Chưa thấy thay đổi đã lưu. Kiểm tra thông tin rồi lưu lại.')).toBeVisible();expect(state.profileWrites).toHaveLength(1);await save.click();await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();
 expect(state.profileWrites).toHaveLength(2);expect(state.profileWrites[1]?.phone).toBeNull();
 await page.reload();await expect(name).toHaveValue('QA updated');await expect(phone).toHaveValue('');
});
test('V1 profile recovery does not overwrite newer input typed while checking the save',async({page})=>{
 const state=await fixture(page);state.profileFailure='commit-lost';
 await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name');await expect(name).toHaveValue('QA');
 let release!:()=>void;const blocked=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/commerce/profile',async route=>{
  if(route.request().method()!=='GET'||!state.profileWrites.length)return route.fallback();
  await blocked;return route.fallback();
 });
 await name.fill('QA saved');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 try{await expect.poll(()=>state.profileWrites.length).toBe(1);await name.fill('QA newer draft');}finally{release();}
 await expect(page.getByText('Đã lưu thông tin trước đó. Nội dung mới chưa được lưu.',{exact:true})).toBeVisible();
 await expect(name).toHaveValue('QA newer draft');expect(state.profile.name).toBe('QA saved');expect(state.profileWrites).toHaveLength(1);
});


test('V1 lost address create, edit and delete reconcile exact persisted rows without repeat writes',async({page})=>{
 const state=await fixture(page);state.addressWriteFailure='commit-lost';
 await page.goto('/account?tab=addresses&ui=v1');
 await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 await page.locator('#account-addr-name').fill('QA receiver');await page.locator('#account-addr-phone').fill('0901234567');await page.locator('#account-addr-street').fill('Bàn mới');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 const row=page.locator('.customer26-address');await expect(row).toContainText('Bàn mới');expect(state.addresses).toHaveLength(1);
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn đã sửa');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(row).toContainText('Bàn đã sửa');
 const remove=row.getByRole('button',{name:'Xóa',exact:true});await remove.click();
 const confirm=page.getByRole('dialog',{name:'Xóa địa chỉ này?'});await expect(confirm).toBeVisible();
 await expect(confirm.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(confirm.getByRole('button',{name:'Xác nhận',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');await expect(confirm.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(confirm).toHaveCount(0);await expect(remove).toBeFocused();
 expect(state.addressMutations).toEqual(['POST','PATCH']);
 await remove.click();await expect(confirm).toBeVisible();await page.mouse.click(3,3);await expect(confirm).toHaveCount(0);await expect(remove).toBeFocused();
 expect(state.addressMutations).toEqual(['POST','PATCH']);
 await remove.click();await confirm.getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row).toHaveCount(0);await expect(page.getByText('Chưa lưu địa chỉ nào.')).toBeVisible();
 expect(state.addressMutations).toEqual(['POST','PATCH','DELETE']);expect(state.addresses).toHaveLength(0);
});
test('V1 a dropped create never mistakes an older identical address for the new intent',async({page})=>{
 const state=await fixture(page);state.addressWriteFailure='drop';state.addresses=[{id:'existing',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.goto('/account?tab=addresses&ui=v1');await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn QA');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(page.getByText('Chưa xác nhận được địa chỉ. Kiểm tra lại trước khi lưu.')).toBeVisible();await expect(page.locator('#account-addr-street')).toHaveValue('Bàn QA');expect(state.addresses).toHaveLength(1);
 state.addressWriteFailure='normal';await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await expect(page.getByText('Chưa thấy thay đổi trong sổ địa chỉ. Kiểm tra rồi lưu lại.')).toBeVisible();expect(state.posts).toHaveLength(1);await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(page.locator('.customer26-address')).toHaveCount(2);expect(state.posts[0]?.key).toBe(state.posts[1]?.key);
});
test('V1 acknowledged address mutations remain visible when the list refresh fails',async({page})=>{
 const state=await fixture(page);state.addressFailAfterWrite=true;
 await page.goto('/account?tab=addresses&ui=v1');await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn QA');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 const row=page.locator('.customer26-address');await expect(row).toContainText('Bàn QA');await expect(page.getByText('Chưa tải được địa chỉ. Vui lòng thử lại.')).toBeVisible();
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn mới');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(row).toContainText('Bàn mới');
 await row.getByRole('button',{name:'Xóa',exact:true}).click();await row.getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row).toHaveCount(0);await expect(page.getByText('Chưa lưu địa chỉ nào.')).toHaveCount(0);
 expect(state.addressMutations).toEqual(['POST','PATCH','DELETE']);
});


test('V1 profile reviewed edit merges independent fields and preserves a conflicting draft',async({page})=>{
 const state=await fixture(page);await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name'),phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');
 state.profile.name='QA by another device';
 await phone.fill('0909999999');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(name).toHaveValue('QA by another device');expect(state.profile.phone).toBe('0909999999');
 state.profile.name='QA newer device';
 await name.fill('QA my draft');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByText(/Giá trị hiện tại: Họ và tên: QA newer device/)).toBeVisible();
 await expect(name).toHaveValue('QA my draft');expect(state.profile.name).toBe('QA newer device');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();expect(state.profile.name).toBe('QA my draft');
});

test('V1 address reviewed edit merges independent fields, surfaces conflict, blocks stale deletion',async({page})=>{
 const state=await fixture(page);state.addresses=[{id:'a',recipient:'QA',phone:'0901234567',address:'Bàn cũ'}];
 await page.goto('/account?tab=addresses&ui=v1');const row=page.locator('.customer26-address');
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
 state.addresses[0]!.recipient='QA thiết bị khác';
 await page.locator('#account-addr-street').fill('Bàn mới');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(row).toContainText('Bàn mới');expect(state.addresses[0]!.recipient).toBe('QA thiết bị khác');
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
 state.addresses[0]!.address='Bàn trên thiết bị khác';
 await page.locator('#account-addr-street').fill('Bàn bản nháp');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(page.getByText(/Giá trị hiện tại: Địa chỉ: Bàn trên thiết bị khác/)).toBeVisible();
 await expect(page.locator('#account-addr-street')).toHaveValue('Bàn bản nháp');
 expect(state.addresses[0]!.address).toBe('Bàn trên thiết bị khác');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(row).toContainText('Bàn bản nháp');
 await row.getByRole('button',{name:'Xóa',exact:true}).click();state.addresses[0]!.address='Bàn mới hơn';
 await row.getByRole('button',{name:'Xác nhận',exact:true}).click();
 await expect(page.getByText('Địa chỉ vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi xóa.')).toBeVisible();
 expect(state.addresses).toHaveLength(1);await expect(row).toContainText('Bàn mới hơn');
});

test('V1 unknown profile write checks concurrent values before an intentional new save',async({page})=>{
 const state=await fixture(page);state.profileFailure='drop';
 await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name');await expect(name).toHaveValue('QA');
 await name.fill('QA my draft');await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 const check=page.getByRole('button',{name:'Kiểm tra lại',exact:true});await expect(check).toBeVisible();
 state.profile.name='QA newer device';state.profileFailure='normal';
 await check.click();
 await expect(page.getByText(/Giá trị hiện tại: Họ và tên: QA newer device/)).toBeVisible();
 await expect(name).toHaveValue('QA my draft');
 expect(state.profileWrites).toHaveLength(1);expect(state.profile.name).toBe('QA newer device');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();
 expect(state.profileWrites).toHaveLength(2);expect(state.profile.name).toBe('QA my draft');
});

test('V1 account common fields expose inline validation, focus first error and retain readonly email',async({page})=>{
 const state=await fixture(page);
 await page.goto('/account?tab=profile&ui=v1');
 const name=page.locator('#account-prof-name'),phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');
 await expect(name.locator('xpath=ancestor::*[contains(@class,"dop-field")][1]')).toBeVisible();
 await name.fill('');await phone.fill('abc');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(name).toBeFocused();await expect(name).toHaveAttribute('aria-invalid','true');
 await expect(page.locator('#account-prof-name-err')).toHaveText('Nhập họ và tên hợp lệ.');
 expect(state.profileWrites).toHaveLength(0);
 await name.fill('QA');await phone.fill('');
 await expect(name).not.toHaveAttribute('aria-invalid','true');
 await expect(phone).not.toHaveAttribute('aria-invalid','true');
 await expect(page.locator('#account-prof-email')).toHaveAttribute('readonly','');
 if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Menu tài khoản'}).click();
 await page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Sổ địa chỉ'}).click();
 await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 const address=page.locator('#account-addr-street');
 await page.locator('#account-addr-name').fill('QA');await page.locator('#account-addr-phone').fill('0901234567');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(address).toBeFocused();await expect(address).toHaveAttribute('aria-invalid','true');
 await expect(page.locator('#account-addr-street-err')).toHaveText('Nhập địa chỉ nhận hàng đầy đủ.');
 expect(state.posts).toHaveLength(0);
});

test('V1 account highlights one next action, with secondary glance shortcuts',async({page})=>{
 const state=await fixture(page);
 const base={createdAt:'2026-12-27T12:00:00Z',total:24000,items:[{productId:'red',quantity:2,unitPrice:12000,unitId:'u',unitName:'Lon',unitMultiplier:1}]};
 state.orders=[{...base,id:'active-retail',status:'shipping'},{...base,id:'repeat-retail',status:'completed'}];
 await page.goto('/account?ui=v1');
 const focus=page.locator('.acct-focus');
 await expect(focus.locator('.acct-active .purchase-btn-primary')).toHaveText(/Xem chi tiết đơn hàng/);
 await expect(focus.locator('.acct-reorder .purchase-btn-outline')).toHaveText(/Chọn món mua lại/);
 await expect(focus.locator('.purchase-btn-primary')).toHaveCount(1);
 await expect(focus.locator('.acct-active-amount')).toContainText('24.000đ');
 state.orders=[state.orders[1]];
 await page.reload();
 await expect(focus.locator('.acct-active')).toHaveCount(0);
 await expect(focus.locator('.acct-reorder .purchase-btn-primary')).toHaveText(/Chọn món mua lại/);
});


// Screen-level design acceptance. Passkey is enabled in a fixture to exercise
// both task zones without creating or revoking a real device credential.
for(const width of [320,375,390,768,1366,1920]){
 test('V1 profile semantic states and security hierarchy '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await fixture(page);
  await page.route('**/api/customer/auth-methods',r=>r.fulfill({json:{passkey:true,origin:new URL(page.url()).origin}}));
  await page.route('**/api/customer/auth-methods/passkeys',r=>r.fulfill({json:[{id:'qa-key',label:'Điện thoại cá nhân',createdAt:'2026-12-28',lastUsedAt:null}]}));
  await page.goto('/account?tab=profile&ui=v1');
  const panel=page.locator('.customer26-profile-panel');
  const name=panel.locator('#account-prof-name'),phone=panel.locator('#account-prof-phone'),email=panel.locator('#account-prof-email');
  const save=panel.getByRole('button',{name:'Lưu thay đổi',exact:true});
  await expect(panel.getByRole('heading',{level:1,name:'Hồ sơ của bạn'})).toBeVisible();
  await expect(panel.getByRole('heading',{level:2,name:'Bảo mật tài khoản'})).toBeVisible();
  await expect(panel.locator('label[for="account-prof-name"]')).toHaveCSS('font-size','13px');
  await expect(panel.locator('label[for="account-prof-name"] .dop-field-required')).toBeVisible();
  await expect(email).toHaveAttribute('readonly','');
  await semanticColor(email,'background-color','--bg-subtle');
  await semanticColor(save,'background-color','--cta-primary-bg');
  await save.hover();await semanticColor(save,'background-color','--cta-primary-hover');
  await name.fill('');await phone.fill('abc');await save.click();
  await expect(name).toBeFocused();await expect(phone).toHaveAttribute('aria-invalid','true');
  await semanticColor(name,'border-top-color','--status-danger-text');
  await semanticColor(phone,'border-top-color','--status-danger-text');
  expect(state.profileWrites).toHaveLength(0);
  await name.fill('Tên đúng');await phone.fill('0900000001');await save.click();
  await expect(panel.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled();
  await semanticColor(panel.getByRole('button',{name:'Đã lưu',exact:true}),'background-color','--status-success-text');
  await panel.getByRole('button',{name:'Gỡ',exact:true}).click();
  const revoke=panel.getByRole('button',{name:'Xác nhận gỡ'});
  await expect(revoke).toHaveClass(/dop-action-danger/);
  await expect(revoke).not.toHaveClass(/purchase-btn-primary/);
  await panel.getByRole('button',{name:'Hủy',exact:true}).click();
  await panel.getByRole('button',{name:'Thêm Passkey'}).click();
  await semanticColor(panel.getByRole('button',{name:'Tạo Passkey'}),'background-color','--cta-primary-bg');
  for(const control of await panel.locator('button:visible,input:visible').all()){
    const box=await control.boundingBox();expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
}


test.describe('V1 profile touch submission',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test('V1 profile tap cannot lose the submit after inline validation shifts the form',async({page})=>{
  const state=await fixture(page);await page.goto('/account?tab=profile&ui=v1');
  const name=page.locator('#account-prof-name'),phone=page.locator('#account-prof-phone');
  await expect(name).toHaveValue('QA');await name.fill('');await phone.fill('abc');
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).tap();
  await expect(name).toBeFocused();await expect(phone).toHaveAttribute('aria-invalid','true');
  expect(state.profileWrites).toHaveLength(0);
  await name.fill('Tên hợp lệ');await phone.fill('0900000001');
  await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).tap();
  await expect(page.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled();
  expect(state.profileWrites).toHaveLength(1);
 });
});
