import {expect,test,type Page} from '@playwright/test';
import {resolve} from 'node:path';
import {semanticColor,captureButtonSize,expectButtonSize,expectDialogCTA} from './visualFixture';
const product={id:'red',name:'Red Bull QA',price:12000,unit:'Lon',category:'drinks',brand:'QA',imagePath:'uploads/products/sku-04990/can.webp',active:true,inventory:{quantity:40},units:[{id:'u',name:'Lon',price:12000,multiplier:1,isDefault:true}]};
type Address={id:string;recipient:string;phone:string;address:string};
async function openProfileIfMobile(page:Page){if((page.viewportSize()?.width??1280)<768)await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();}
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
  if(path==='/api/commerce/notification-preferences')return route.fulfill({json:{news:false,promotions:false}});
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
 await page.locator('#account-settings-addresses').getByRole('button',{name:'Thử lại',exact:true}).click();await expect(page.getByText('Bàn QA',{exact:true})).toBeVisible();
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
 if(process.env.CAPTURE_ACCOUNT){await page.locator('.customer26-address-panel .customer26-address').first().waitFor();await page.screenshot({path:'/tmp/09-address-retry-'+process.env.CAPTURE_ACCOUNT+'-'+page.viewportSize()?.width+'.png',fullPage:true});}
 await expect(page.locator('.customer26-address-panel .customer26-address')).toHaveCount(1);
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
 await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
 const name=page.locator('#account-prof-name'), phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');await name.fill('QA saved');await phone.fill('+84 901-234-567');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();
 expect(state.profileWrites).toHaveLength(1);expect(state.profile.phone).toBe('+84 901-234-567');
 await page.reload();
 if((page.viewportSize()?.width??1280)<768){
  const summary=page.locator('.v1-profile-summary');
  await expect(summary).toContainText('QA saved');await expect(summary).toContainText('+84 901-234-567');
  await openProfileIfMobile(page);
 }
 await expect(name).toHaveValue('QA saved');await expect(phone).toHaveValue('+84 901-234-567');
});
test('V1 dropped profile write preserves the draft and waits for explicit retry',async({page})=>{
 const state=await fixture(page);state.profileFailure='drop';
 await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
 const name=page.locator('#account-prof-name'), phone=page.locator('#account-prof-phone');
 await expect(name).toHaveValue('QA');await name.fill('QA updated');await phone.fill('');
 const save=page.getByRole('button',{name:'Lưu thay đổi',exact:true});await save.click();
 await expect(page.getByText('Chưa xác nhận được thay đổi. Kiểm tra rồi lưu lại.',{exact:true})).toBeVisible();
 await expect(name).toHaveValue('QA updated');await expect(phone).toHaveValue('');
 expect(state.profileWrites).toHaveLength(1);expect(state.profile.name).toBe('QA');expect(state.profile.phone).toBe('0901234567');
 state.profileFailure='normal';await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await expect(page.getByText('Chưa thấy thay đổi đã lưu. Kiểm tra thông tin rồi lưu lại.')).toBeVisible();expect(state.profileWrites).toHaveLength(1);await save.click();await expect(page.getByText('Đã lưu thông tin cá nhân.',{exact:true})).toBeVisible();
 expect(state.profileWrites).toHaveLength(2);expect(state.profileWrites[1]?.phone).toBeNull();
 await page.reload();
 if((page.viewportSize()?.width??1280)<768){
  const summary=page.locator('.v1-profile-summary');
  await expect(summary).toContainText('QA updated');await expect(summary).toContainText('Chưa cập nhật');
  await openProfileIfMobile(page);
 }
 await expect(name).toHaveValue('QA updated');await expect(phone).toHaveValue('');
});
test('V1 profile recovery does not overwrite newer input typed while checking the save',async({page})=>{
 const state=await fixture(page);state.profileFailure='commit-lost';
 await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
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
 const row=page.locator('.customer26-address-panel .customer26-address');await expect(row).toContainText('Bàn mới');expect(state.addresses).toHaveLength(1);
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn đã sửa');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(row).toContainText('Bàn đã sửa');
 const remove=row.getByRole('button',{name:'Xóa',exact:true});await remove.click();
 const confirm=page.getByRole('dialog',{name:'Xóa địa chỉ này?'});await expect(confirm).toBeVisible();
 await expectDialogCTA(confirm,'Xác nhận');
 await expect(confirm.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(confirm.getByRole('button',{name:'Xác nhận',exact:true})).toBeFocused();
 await page.keyboard.press('Tab');await expect(confirm.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(confirm).toHaveCount(0);await expect(remove).toBeFocused();
 expect(state.addressMutations).toEqual(['POST','PATCH']);
 await remove.click();await expect(confirm).toBeVisible();await page.mouse.click(3,3);await expect(confirm).toHaveCount(0);await expect(remove).toBeFocused();
 expect(state.addressMutations).toEqual(['POST','PATCH']);
 await remove.click();await confirm.getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row).toHaveCount(0);await expect(page.getByText('Chưa lưu địa chỉ nào.')).toBeVisible();
 await expect(confirm).toHaveCount(0);await expect(page.getByRole('button',{name:'Thêm địa chỉ',exact:true})).toBeFocused();
 expect(state.addressMutations).toEqual(['POST','PATCH','DELETE']);expect(state.addresses).toHaveLength(0);
});
test('V1 a dropped create never mistakes an older identical address for the new intent',async({page})=>{
 const state=await fixture(page);state.addressWriteFailure='drop';state.addresses=[{id:'existing',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.goto('/account?tab=addresses&ui=v1');await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn QA');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(page.getByText('Chưa xác nhận được địa chỉ. Kiểm tra lại trước khi lưu.')).toBeVisible();await expect(page.locator('#account-addr-street')).toHaveValue('Bàn QA');expect(state.addresses).toHaveLength(1);
 state.addressWriteFailure='normal';await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();await expect(page.getByText('Chưa thấy thay đổi trong sổ địa chỉ. Kiểm tra rồi lưu lại.')).toBeVisible();expect(state.posts).toHaveLength(1);await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(page.locator('.customer26-address-panel .customer26-address')).toHaveCount(2);expect(state.posts[0]?.key).toBe(state.posts[1]?.key);
});
test('V1 acknowledged address mutations remain visible when the list refresh fails',async({page})=>{
 const state=await fixture(page);state.addressFailAfterWrite=true;
 await page.goto('/account?tab=addresses&ui=v1');await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn QA');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 const row=page.locator('.customer26-address-panel .customer26-address');await expect(row).toContainText('Bàn QA');await expect(page.getByText('Chưa tải được địa chỉ. Vui lòng thử lại.')).toBeVisible();
 await row.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();await page.locator('#account-addr-street').fill('Bàn mới');await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();await expect(row).toContainText('Bàn mới');
 await row.getByRole('button',{name:'Xóa',exact:true}).click();await page.getByRole('dialog',{name:'Xóa địa chỉ này?'}).getByRole('button',{name:'Xác nhận',exact:true}).click();await expect(row).toHaveCount(0);await expect(page.getByText('Chưa lưu địa chỉ nào.')).toHaveCount(0);
 expect(state.addressMutations).toEqual(['POST','PATCH','DELETE']);
});


test('V1 profile reviewed edit merges independent fields and preserves a conflicting draft',async({page})=>{
 const state=await fixture(page);await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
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
 await page.goto('/account?tab=addresses&ui=v1');const row=page.locator('.customer26-address-panel .customer26-address');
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
 await page.getByRole('dialog',{name:'Xóa địa chỉ này?'}).getByRole('button',{name:'Xác nhận',exact:true}).click();
 await expect(page.getByText('Địa chỉ vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi xóa.')).toBeVisible();
 expect(state.addresses).toHaveLength(1);await expect(row).toContainText('Bàn mới hơn');
});

test('V1 unknown profile write checks concurrent values before an intentional new save',async({page})=>{
 const state=await fixture(page);state.profileFailure='drop';
 await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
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
 await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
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
 if(page.viewportSize()!.width<768){await page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'}).getByRole('button',{name:'Hủy',exact:true}).click();await page.locator('#account-settings-addresses > summary').click();}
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
  await expect(panel.getByRole('heading',{level:2,name:'Hồ sơ của bạn'})).toBeVisible();
  await expect(panel.getByRole('heading',{level:2,name:'Bảo mật tài khoản'})).toBeVisible();
  await openProfileIfMobile(page);
  const name=panel.locator('#account-prof-name'),phone=panel.locator('#account-prof-phone'),email=panel.locator('#account-prof-email');
  const save=panel.getByRole('button',{name:'Lưu thay đổi',exact:true});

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
  if(width<768){await panel.getByRole('button',{name:'Đóng',exact:true}).click();await expect(panel.locator('.v1-profile-summary')).toContainText('Tên đúng');}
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
  const state=await fixture(page);await page.goto('/account?tab=profile&ui=v1');await openProfileIfMobile(page);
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


// Screen 02: verify the address-book design roles and real control geometry
// at every approved viewport; the fixture owns writes so no production data changes.
for(const width of [320,375,390,768,1366,1920]){
 test('V1 address book hierarchy, editor and validation '+width,async({page},testInfo)=>{
  await page.setViewportSize({width,height:900});
  const state=await fixture(page);state.addresses=[{id:'a',recipient:'Nguyễn Minh Anh',phone:'0901234567',address:'Bàn 25, khu làm việc A'},{id:'b',recipient:'Trần Phương Linh',phone:'+84 912 345 678',address:'Tầng 10, phòng họp 02, khu vực tiếp nhận bưu phẩm. Địa chỉ dài để kiểm tra xuống dòng.'}];
  await page.goto('/account?tab=addresses&ui=v1');
  const panel=page.locator('.customer26-address-panel');
  const header=panel.getByRole('heading',{level:2,name:'Địa chỉ nhận hàng'});
  const add=panel.getByRole('button',{name:'Thêm địa chỉ',exact:true});
  await expect(panel.locator('.customer26-address')).toHaveCount(2);
  await expect(header).toHaveCSS('font-size',(width<768?18:20)+'px');
  await expect(header.locator('svg.dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
  await semanticColor(header.locator('.dop-task-heading-label'),'color','--text-primary');
  await semanticColor(header.locator('svg.dop-task-heading-icon'),'color','--text-secondary');
  expect(await header.evaluate(e=>e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight))).toBeLessThanOrEqual(1.1);
  expect((await header.boundingBox())!.x).toBeLessThan((await add.boundingBox())!.x);
  await semanticColor(add,'background-color','--cta-primary-bg');
  await add.hover();await semanticColor(add,'background-color','--cta-primary-hover');
  const edit=panel.getByRole('button',{name:'Chỉnh sửa',exact:true}).first(),remove=panel.getByRole('button',{name:'Xóa',exact:true}).first();
  await semanticColor(edit,'color','--cta-ghost-text');await semanticColor(remove,'color','--status-danger-text');
  await edit.hover();await semanticColor(edit,'background-color','--cta-ghost-hover');
  await remove.hover();await semanticColor(remove,'background-color','--status-danger-bg');
  for(const c of [add,edit,remove]){const r=await c.boundingBox();expect(Math.min(r!.width,r!.height)).toBeGreaterThanOrEqual(44);}
  const capture=process.env.DOP_ADDRESS_PREVIEW&&[390,1366].includes(width);
  if(capture)await page.screenshot({path:testInfo.outputPath('address-book-'+width+'.png')});
  await edit.click();
  const editor=panel.getByRole('heading',{level:2,name:'Chỉnh sửa địa chỉ'});
  await expect(editor).toBeFocused();
  const sheet=panel.locator('.dop-responsive-form-host,.dop-responsive-form-sheet').filter({has:page.locator('#account-addr-street')});
  await expect(sheet).not.toHaveAttribute('data-sheet-preparing','true');
  await expect(sheet).not.toHaveAttribute('data-sheet-motion','enter');
  await expect(panel.locator('#acct-addresses-heading')).toBeHidden();
  await expect(panel.getByRole('heading',{name:'Chỉnh sửa địa chỉ',exact:true})).toHaveCount(1);
  await expect(panel.getByRole('heading',{name:'Địa chỉ nhận hàng',exact:true})).toHaveCount(0);
  if(width<768){
  }else{
   await expect(panel.locator('.v1-address-cancel')).toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
  }
  if(capture){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:testInfo.outputPath('address-editor-'+width+'.png')});}
  await expect(editor.locator('svg.dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
  const cancelControl=panel.locator('form').getByRole('button',{name:'Hủy',exact:true});
  const submitControl=panel.getByRole('button',{name:'Lưu địa chỉ',exact:true});
  expect((await cancelControl.boundingBox())!.x).toBeLessThan((await submitControl.boundingBox())!.x);
  expect(await cancelControl.evaluate(el=>!!(el.compareDocumentPosition(el.parentElement!.querySelector('[type=submit]')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(panel.locator('.v1-address-edit').last()).toBeDisabled();
  await expect(panel.locator('.customer26-address').last()).toBeHidden();
  await expect(page.locator('dialog.dop-responsive-form-sheet[open]')).toHaveCount(0);
  const name=panel.locator('#account-addr-name'),phone=panel.locator('#account-addr-phone'),street=panel.locator('#account-addr-street');
  await expect(name).toHaveValue('Nguyễn Minh Anh');
  await expect(name).toHaveAttribute('name','account-addr-name');
  await expect(phone).toHaveAttribute('type','tel');
  await expect(street).toHaveJSProperty('tagName','TEXTAREA');
  for(const field of ['name','phone','street']){
   const label=panel.locator('label[for="account-addr-'+field+'"]');
   await expect(label).toHaveCSS('font-size','13px');await expect(label.locator('.dop-field-required')).toBeVisible();
  }
  expect((await street.boundingBox())!.height).toBeGreaterThanOrEqual(88);
  await expect(panel.locator('.customer26-fields')).toHaveCSS('row-gap','12px');
  if(width<768){
    await expect.poll(()=>panel.evaluate(el=>{
      const control=(id:string)=>el.querySelector('#account-addr-'+id)!.getBoundingClientRect();
      const label=(id:string)=>el.querySelector('label[for="account-addr-'+id+'"]')!.getBoundingClientRect();
      return Math.max(Math.abs(label('phone').top-control('name').bottom-12),
        Math.abs(label('street').top-control('phone').bottom-12));
    })).toBeLessThanOrEqual(1);
  }
  const streetBox=(await street.boundingBox())!,gridBox=(await panel.locator('.customer26-form .customer26-fields').boundingBox())!;
  expect(Math.abs(streetBox.width-gridBox.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(streetBox.x-gridBox.x)).toBeLessThanOrEqual(2);
  await name.fill('');await phone.fill('abc');await street.fill('');
  await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
  await expect(name).toBeFocused();
  for(const field of [name,phone,street]){await expect(field).toHaveAttribute('aria-invalid','true');await semanticColor(field,'border-top-color','--status-danger-text');}
  expect(state.addressMutations).toHaveLength(0);
  await panel.locator('form').getByRole('button',{name:'Hủy',exact:true}).click();await expect(edit).toBeFocused();
  await add.click();await expect(panel.getByRole('heading',{level:2,name:'Thêm địa chỉ mới'})).toBeFocused();
  await street.fill('Địa chỉ mới QA');
  let release!:()=>void;const gate=new Promise<void>(r=>release=r);
  await page.route('**/api/commerce/addresses',async route=>{if(route.request().method()==='POST')await gate;return route.fallback();});
  try{
   await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
   const pending=panel.getByRole('button',{name:'Đang lưu…',exact:true});
   await expect(pending).toBeDisabled();await expect(name).toBeDisabled();await expect(phone).toBeDisabled();await expect(street).toBeDisabled();
   await semanticColor(pending,'background-color','--cta-primary-hover');
   await page.keyboard.press('Enter');
  }finally{release();}
  await expect(panel.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();
  await semanticColor(panel.getByText('Đã lưu địa chỉ',{exact:true}),'color','--status-success-text');
  await expect(panel.locator('.customer26-address')).toHaveCount(3);expect(state.posts).toHaveLength(1);
  await remove.click();const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:'Xóa địa chỉ này?'})).toBeVisible();
  await expectDialogCTA(dialog,'Xác nhận');
  await expect(dialog.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
  await dialog.getByRole('button',{name:'Hủy',exact:true}).click();await expect(remove).toBeFocused();
  expect(state.addressMutations).toEqual(['POST']);
  await remove.click();await dialog.getByRole('button',{name:'Xác nhận',exact:true}).click();
  await expect(panel.getByText('Đã xóa địa chỉ',{exact:true})).toBeVisible();
  await expect(dialog).toHaveCount(0);await expect(add).toBeFocused();
  await semanticColor(panel.getByText('Đã xóa địa chỉ',{exact:true}),'color','--status-success-text');
  expect(state.addressMutations).toEqual(['POST','DELETE']);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
}
test('V1 address retry remains visible and locked until the list is confirmed',async({page})=>{
 const state=await fixture(page);state.addressFailure=true;await page.goto('/account?tab=addresses&ui=v1');
 await expect(page.getByRole('button',{name:'Thử lại',exact:true})).toBeVisible();
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);let reads=0;
 await page.route('**/api/commerce/addresses',async r=>{if(r.request().method()==='GET'){reads++;await gate;}return r.fallback();});
 try{
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(page.getByRole('button',{name:'Đang tải…',exact:true})).toBeDisabled();
  await expect(page.getByText('Chưa lưu địa chỉ nào.',{exact:true})).toHaveCount(0);
  state.addressFailure=false;state.addresses=[{id:'qa',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 }finally{release();}
 await expect(page.getByText('Bàn QA',{exact:true})).toBeVisible();expect(reads).toBe(1);
});
test.describe('V1 address touch submission',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test('V1 address tap preserves submit after invalid street blur',async({page})=>{
  const state=await fixture(page);await page.goto('/account?tab=addresses&ui=v1');
  await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).tap();
  const name=page.locator('#account-addr-name'),phone=page.locator('#account-addr-phone'),street=page.locator('#account-addr-street');
  await name.fill('');await phone.fill('abc');await street.fill('');
  await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).tap();
  await expect(name).toBeFocused();await expect(street).toHaveAttribute('aria-invalid','true');
  expect(state.addressMutations).toHaveLength(0);
  await name.fill('QA');await phone.fill('0901234567');await street.fill('Bàn QA');
  await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).tap();
  await expect(page.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();expect(state.posts).toHaveLength(1);
 });
});

test('V1 address authoritative phone rejection stays inline and preserves the draft',async({page})=>{
 const state=await fixture(page);
 let reject=true;
 await page.route('**/api/commerce/addresses',r=>r.request().method()==='POST'&&reject?r.fulfill({status:400,json:{code:'INVALID_DELIVERY_PHONE',field:'phone',message:'Nhập số điện thoại người nhận hợp lệ.'}}):r.fallback());
 await page.goto('/account?tab=addresses&ui=v1');
 await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 const phone=page.locator('#account-addr-phone'),street=page.locator('#account-addr-street');
 await street.fill('Bàn QA');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(phone).toBeFocused();
 await expect(phone).toHaveAttribute('aria-invalid','true');
 await semanticColor(phone,'border-top-color','--status-danger-text');
 await expect(street).toHaveValue('Bàn QA');expect(state.posts).toHaveLength(0);
 reject=false;await phone.fill('+84 901-234-567');
 await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(page.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();expect(state.posts).toHaveLength(1);
});

test('V1 address legacy phone can be retained when editing another field but not replaced by an invalid value',async({page})=>{
 const state=await fixture(page);
 state.addresses=[{id:'a',recipient:'QA',phone:'legacy-number',address:'Bàn QA'}];
 await page.goto('/account?tab=addresses&ui=v1');
 const panel=page.locator('.customer26-address-panel');
 await panel.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
 const phone=panel.locator('#account-addr-phone'),street=panel.locator('#account-addr-street');
 await expect(phone).toHaveValue('legacy-number');
 await street.fill('Bàn mới');
 await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(panel.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();
 expect(state.addresses[0]).toMatchObject({phone:'legacy-number',address:'Bàn mới'});
 await panel.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
 await phone.fill('bad-number');
 await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(phone).toBeFocused();
 await expect(phone).toHaveAttribute('aria-invalid','true');
 expect(state.addressMutations).toEqual(['PATCH']);
});

test('V1 address mobile editor stays in expanded card, preserves draft and keyboard access',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:390,height:844});
 const state=await fixture(page);state.addresses=[{id:'a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.goto('/account?tab=addresses&ui=v1');
 const edit=page.getByRole('button',{name:'Chỉnh sửa',exact:true}),card=page.locator('#account-settings-addresses');
 await edit.click();
 const form=card.locator('form.customer26-form');
 await expect(form).toBeVisible();
 await expect(card).toHaveAttribute('open','');
 await expect(page.locator('dialog.dop-responsive-form-sheet[open]')).toHaveCount(0);
 await expect(card.locator('#acct-address-editor-heading')).toBeFocused();
 await expect(card.locator('form').getByRole('heading',{name:'Chỉnh sửa địa chỉ'})).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).overflow)).not.toBe('hidden');
 const street=form.locator('#account-addr-street'),save=form.getByRole('button',{name:'Lưu địa chỉ',exact:true});
 await street.fill('Địa chỉ chưa lưu');
 const cancel=form.getByRole('button',{name:'Hủy',exact:true});
 await semanticColor(cancel,'color','--cta-ghost-text');
 await cancel.hover();await semanticColor(cancel,'background-color','--cta-ghost-hover');
 await cancel.focus();
 await page.keyboard.press('Tab');await expect(save).toBeFocused();
 await page.keyboard.press('Tab');
 expect(await form.evaluate(el=>el.contains(document.activeElement))).toBe(false);
 await page.keyboard.press('Shift+Tab');await expect(save).toBeFocused();
 const original=await form.elementHandle();
 // Accordion collapse and responsive resize preserve the same form and draft.
 await card.locator('summary').click();await expect(card).not.toHaveAttribute('open');
 await card.locator('summary').click();await expect(street).toHaveValue('Địa chỉ chưa lưu');
 await page.setViewportSize({width:1366,height:768});await expect(street).toHaveValue('Địa chỉ chưa lưu');
 await page.setViewportSize({width:390,height:844});await expect(form).toBeVisible();
 expect(await form.evaluate((el,old)=>el===old,original)).toBe(true);
 await expect(street).toHaveValue('Địa chỉ chưa lưu');
 await save.scrollIntoViewIfNeeded();
 const button=await save.boundingBox();expect(button!.y+button!.height).toBeLessThanOrEqual(844);
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);
 await page.route('**/api/commerce/addresses/a',async r=>{if(r.request().method()==='PATCH')await gate;return r.fallback();});
 try{
   await save.click();await expect(form.getByRole('button',{name:'Đang lưu…',exact:true})).toBeDisabled();
   for(const id of ['name','phone','street']){
     const field=form.locator('#account-addr-'+id);
     await expect(field).toBeEnabled();
     await expect(field.locator('xpath=ancestor::*[@data-state][1]')).toHaveAttribute('data-state','pending');
   }
   await page.locator('#account-settings-addresses > summary').click();await expect(card).toHaveAttribute('open','');
   await form.dispatchEvent('keydown',{key:'Escape',bubbles:true});await expect(form).toBeVisible();
 }finally{release();}
 await expect(form).toHaveCount(0);await expect(edit).toBeFocused();
 expect(state.addressMutations).toEqual(['PATCH']);
});


test('V1 address empty state keeps one primary Add action on the right',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await fixture(page);
 await page.goto('/account?tab=addresses&ui=v1');
 const panel=page.locator('.customer26-address-panel');
 await expect(panel.getByText('Chưa lưu địa chỉ nào.',{exact:true})).toBeVisible();
 const add=panel.getByRole('button',{name:'Thêm địa chỉ',exact:true});
 await expect(add).toHaveCount(1);
 await expect(panel.locator('.customer26-section-heading').getByRole('button',{name:'Thêm địa chỉ',exact:true})).toBeVisible();
 await add.click();
 await expect(panel.getByRole('heading',{name:'Thêm địa chỉ mới'})).toBeVisible();
 await expect(page.locator('dialog.dop-responsive-form-sheet[open]')).toHaveCount(0);
});

test('V1 profile mobile summary opens one Reka bottom editor and reconciles an unknown save after reopening',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const state=await fixture(page);await page.goto('/account?tab=profile&ui=v1');
 const summary=page.locator('.v1-profile-summary'),edit=page.getByRole('button',{name:'Chỉnh sửa hồ sơ'});
 await expect(summary).toContainText('QA');await expect(page.locator('#account-prof-name')).toHaveCount(0);
 await edit.click();
 const dialog=page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'}),name=dialog.locator('#account-prof-name');
 await expect(dialog).toBeVisible();await expect(name).toHaveAttribute('name','account-prof-name');
 if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/profile-editor-sheet-390.png',animations:'disabled'});
 await name.fill('QA saved draft');
 state.profileFailure='drop';
 await dialog.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Kiểm tra lại',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Hủy',exact:true}).click();
 await expect(summary).toContainText('Chưa xác nhận được thay đổi');await expect(edit).toBeFocused();
 await edit.click();await expect(name).toHaveValue('QA saved draft');
 state.profileFailure='normal';await dialog.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Lưu thay đổi',exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
 await expect(dialog).toHaveCount(0);await expect(summary).toContainText('QA saved draft');await expect(edit).toBeFocused();
 expect(state.profileWrites).toHaveLength(2);
});
test('V1 overview error spans the reorder card and retry stays visible',async({page})=>{
 await page.setViewportSize({width:390,height:844});await fixture(page);
 const order={id:'qa-delivered',createdAt:'2026-12-24T08:00:00Z',status:'completed',total:12000,subtotal:12000,items:[{productId:'red',quantity:1,unitPrice:12000}]};
 let ready=false,hold:Promise<void>|undefined,release!:()=>void;
 await page.route('**/api/commerce/orders*',r=>new URL(r.request().url()).searchParams.has('status')?r.fulfill({json:[order]}):r.fulfill({json:{items:[order],total:1,counts:{all:1,completed:1,delivered:1},activeCount:0}}));
 await page.route('**/api/commerce/orders/rebuy-summary?*',async r=>{if(hold)await hold;return r.fulfill(ready?{json:{items:[],hasMore:false}}:{status:503,json:{}});});
 await page.goto('/account?ui=v1');
 const error=page.locator('.acct-reorder-feedback'),retry=error.getByRole('button',{name:'Thử lại',exact:true});
 await expect(error).toBeVisible();expect((await error.locator('p').boundingBox())!.width).toBeGreaterThan(140);
 hold=new Promise<void>(r=>release=r);
 try{await retry.click();await expect(error.getByRole('button',{name:'Đang tải…',exact:true})).toBeDisabled();ready=true;}finally{release();}
 await expect(error).toHaveCount(0);
});

test('V1 account mobile task headings retain semantic icon, single-line narrow greeting and menu actions',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await fixture(page);
 await page.goto('/account?ui=v1');
 const heading=page.getByRole('heading',{level:1,name:'Tài khoản của tôi'});
 await expect(heading.locator('svg.dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
 expect(await heading.evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight))).toBeLessThanOrEqual(1.1);
 await page.goto('/account?tab=vouchers&ui=v1');
 await expect(page.getByRole('heading',{level:1,name:'Kho mã ưu đãi'}).locator('svg')).toBeVisible();
 await expect(page.locator('.v1-wallet-links')).toHaveCount(0);
 await page.getByRole('button',{name:'Menu tài khoản'}).click();
 const menu=page.getByRole('dialog',{name:'Menu tài khoản'});
 const action=menu.getByRole('region',{name:'Tác vụ màn hình'}).getByRole('link',{name:'Khám phá ưu đãi'});
 await expect(action).toBeVisible();
 const [a,d]=await Promise.all([action.boundingBox(),menu.boundingBox()]);
 expect(a!.y+a!.height).toBeLessThanOrEqual(d!.y+d!.height);
 expect(a!.y).toBeGreaterThanOrEqual(d!.y);
 await expect(menu.getByRole('link',{name:'Thẻ trả trước',exact:true})).toHaveCount(1);
 if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/wallet-context-menu-320.png',animations:'disabled'});
 await menu.getByRole('button',{name:'Đóng menu tài khoản'}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

for (const width of [320,390,430]) {
  test('V1 unified account menu has one column and preserves every destination '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    await fixture(page);
    await page.goto('/account?tab=vouchers&ui=v1');
    await page.getByRole('button',{name:'Menu tài khoản'}).click();
    const menu=page.getByRole('dialog',{name:'Menu tài khoản'});
    const nav=menu.getByRole('navigation',{name:'Điều hướng tài khoản'});
    await expect(nav).toBeVisible();
    const links=nav.getByRole('link');
    const labels=await links.allTextContents();
    for(const label of ['Tổng quan','Đơn hàng','Gian hàng của tôi','Yêu thích','Mã ưu đãi','Thẻ trả trước','Hồ sơ & cài đặt']){
      expect(labels.some(s=>s.trim()===label)).toBe(true);
    }
    expect(new Set(labels).size).toEqual(labels.length);
    await expect.poll(()=>nav.evaluate(el=>{
      const rows=[...el.querySelectorAll('a')].map(link=>link.getBoundingClientRect());
      const grid=el.getBoundingClientRect();
      return rows.length===7 && rows.every((r,i)=>
        Math.abs(r.x-grid.x)<=1 && Math.abs(r.width-grid.width)<=1 &&
        r.height>=44 && (!i || r.y>=rows[i-1]!.bottom-1));
    })).toBe(true);
    await expect.poll(()=>menu.evaluate(el=>{const v=getComputedStyle(el).translate;return v==='none'||v.split(' ').every(x=>Number.parseFloat(x)===0);})).toBe(true);
    const current=nav.locator('[aria-current="page"]');
    await semanticColor(current,'background-color','--selection-bg');
    await semanticColor(current,'border-top-color','--selection-border');
    await semanticColor(current,'color','--selection-text');
    const normal=nav.getByRole('link',{name:'Đơn hàng',exact:true});
    await semanticColor(normal,'color','--text-primary');
    await normal.hover();
    await semanticColor(normal,'background-color','--cta-ghost-hover');
    expect(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/account-menu-'+width+'.png',animations:'disabled'});
    await nav.getByRole('link',{name:'Gian hàng của tôi',exact:true}).click();
    await expect(page).toHaveURL(/my-store/);
    await expect(menu).toHaveCount(0);
  });
}

test('V1 long unified account sheet keeps close and focus reachable at 320x568 enlarged text',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await fixture(page);
  await page.goto('/account?tab=vouchers&ui=v1');
  await page.addStyleTag({content:'html { font-size: 20px !important; }'});
  const opener=page.getByRole('button',{name:'Menu tài khoản',exact:true});
  await opener.click();
  const menu=page.getByRole('dialog',{name:'Menu tài khoản',exact:true});
  await expect(menu).toBeVisible();
  const background=await page.evaluate(()=>scrollY);
  const nav=menu.getByRole('navigation',{name:'Điều hướng tài khoản'});
  await nav.getByRole('link',{name:'Gian hàng của tôi',exact:true}).scrollIntoViewIfNeeded();
  await expect.poll(()=>menu.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  const close=menu.getByRole('button',{name:'Đóng menu tài khoản'});
  const [dialog,button]=await Promise.all([menu.boundingBox(),close.boundingBox()]);
  expect(button!.y).toBeGreaterThanOrEqual(dialog!.y-1);
  expect(button!.y+button!.height).toBeLessThanOrEqual(dialog!.y+dialog!.height+1);
  expect(await page.evaluate(()=>scrollY)).toBe(background);
  expect(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await close.click();
  await expect(menu).toBeHidden();
  await expect(opener).toBeFocused();
});

for(const width of [320,390,768,1024,1280,1366,1600,1920]){
 test('V1 combined settings section and legacy deep links '+width,async({page})=>{
  await page.setViewportSize({width,height:width<768?844:900});
  const state=await fixture(page);
  state.addresses=[{id:'a',recipient:'QA',phone:'0901234567',address:'Tầng 6, Bàn 25'}];
  await page.route('**/api/commerce/notification-preferences',r=>r.fulfill({json:{news:true,promotions:false}}));
  const content=page.locator('.v1-settings-workspace');
  for(const key of ['profile','addresses','payments','notifications']){
   await page.goto('/account?tab='+key+'&ui=v1');
   await expect(content.getByRole('heading',{level:1,name:'Hồ sơ & cài đặt'})).toBeVisible();
   await expect(content.locator('.v1-settings-item')).toHaveCount(4);
   if(width<768){
    await expect(content.locator('.v1-settings-item[open]')).toHaveCount(1);
    const active=content.locator('#account-settings-'+key);
    await expect(active).toHaveAttribute('open','');
    const title=await active.locator('summary h2').innerText();
    await expect(active.getByRole('heading',{name:title,exact:true})).toHaveCount(1);
   }else {
    await expect(content.locator('.v1-settings-item[open]')).toHaveCount(4);
    await expect(content.locator('#account-settings-profile').getByRole('button',{name:'Hủy',exact:true})).toHaveCount(0);
   }
   if(key!=='profile'){
    await expect.poll(async()=>{const b=await content.locator('#account-settings-'+key).boundingBox();return !!b&&b.y>=0&&b.y<page.viewportSize()!.height-44;}).toBe(true);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  await page.goto('/account?tab=profile&ui=v1');
  await expect(content.locator('.v1-settings-item')).toHaveCount(4);
  const panelOrder=await content.locator('.v1-settings-item').evaluateAll(items=>items.map(item=>item.id));
  expect(panelOrder).toEqual(['account-settings-profile','account-settings-addresses','account-settings-notifications','account-settings-payments']);
  if(width>=1024){
   // Wait until both asynchronous panels have settled before comparing row height.
   await expect(content.locator('#account-settings-notifications .preference-copy strong').first()).toBeVisible();
   await expect(content.locator('#account-settings-addresses .customer26-address-title strong')).toBeVisible();
   const [profile,address,notification,payment]=await Promise.all(panelOrder.map(id=>content.locator('#'+id).boundingBox()));
   expect(profile&&address&&notification&&payment).toBeTruthy();
   expect(Math.abs(profile!.y-address!.y)).toBeLessThan(2);
   expect(Math.abs(profile!.width-address!.width)).toBeLessThan(2);
   expect(Math.abs(profile!.height-address!.height)).toBeLessThan(2);
   expect(address!.x).toBeGreaterThan(profile!.x+profile!.width);
   expect(notification!.y).toBeGreaterThanOrEqual(profile!.y+profile!.height);
   expect(Math.abs(payment!.y-notification!.y)).toBeLessThan(2);
   expect(Math.abs(payment!.height-notification!.height)).toBeLessThan(2);
   expect(Math.abs(payment!.x-address!.x)).toBeLessThan(2);
   expect(Math.abs(notification!.x-profile!.x)).toBeLessThan(2);
   const addressTitle=content.locator('#acct-addresses-heading');
   const titleBox=await addressTitle.boundingBox();
   const titleLine=await addressTitle.evaluate(el=>parseFloat(getComputedStyle(el).lineHeight));
   expect(titleBox!.height).toBeLessThan(titleLine*1.5);
   expect((await content.getByRole('button',{name:'Thêm địa chỉ',exact:true}).boundingBox())!.width).toBeGreaterThanOrEqual(44);
   for(const selector of ['#account-settings-addresses .customer26-address-title strong','#account-settings-payments .customer26-address strong','#account-settings-profile .dop-field-label','#account-settings-notifications .preference-copy strong']){
    await expect(content.locator(selector).first()).toHaveCSS('font-weight','400');
   }
   await expect(content.getByRole('heading',{level:2,name:'Hồ sơ của bạn'})).toHaveCSS('font-weight','700');
   if(width>=1800){
    const fields=await Promise.all(['#account-prof-name','#account-prof-phone','#account-prof-email'].map(id=>content.locator(id).boundingBox()));
    expect(fields.every(box=>box&&Math.abs(box.y-fields[0]!.y)<2)).toBeTruthy();
   }
  }else if(width<768){
   await expect(content.locator('.v1-profile-summary dd').first()).toHaveCSS('font-weight','400');
   await expect(content.locator('.v1-profile-summary dt').first()).toHaveCSS('font-weight','400');
  }
  if(width<768){
   const address=content.locator('#account-settings-addresses > summary');
   await address.focus();await page.keyboard.press('Enter');
   await expect(content.locator('#account-settings-addresses')).toHaveAttribute('open','');
   await expect(content.locator('#account-settings-profile')).not.toHaveAttribute('open');
  }
  await content.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
  const editor=content.locator('#account-addr-street');
  await editor.fill('Địa chỉ mới');
  await content.locator('#account-addr-name').fill('QA');
  await content.locator('#account-addr-phone').fill('0901234567');
  await content.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
  await expect(content.locator('#account-settings-addresses')).toContainText('Địa chỉ mới');
  expect(state.posts).toHaveLength(1);
  if(width<768){
    await content.locator('#account-settings-profile > summary').click();
    await expect(content.locator('#account-settings-addresses')).not.toHaveAttribute('open');
    await openProfileIfMobile(page);
  }
  await content.locator('#account-prof-name').fill('QA cập nhật');
  await content.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
  await expect(content.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled();
  expect(state.profileWrites).toHaveLength(1);
  if(width<768)await page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'}).getByRole('button',{name:'Đóng',exact:true}).click();
  if(process.env.CAPTURE_ACCOUNT_PATTERN){await page.goto('/account?tab=profile&ui=v1');await expect(content.getByRole('heading',{level:1,name:'Hồ sơ & cài đặt'})).toBeVisible();await expect(content.locator('.v1-settings-item')).toHaveCount(4);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/account-settings-'+width+'.png',animations:'disabled',fullPage:true});}
 });
}

test('V1 settings collapse and resize preserve address editor and unsaved profile draft',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await fixture(page);await page.goto('/account?tab=profile&ui=v1');
 const profile=page.locator('#account-prof-name');
 await profile.fill('QA chưa lưu');
 await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 await page.locator('#account-addr-street').fill('Bàn mới');
 await page.setViewportSize({width:390,height:844});
 const editor=page.locator('#account-settings-addresses form.customer26-form');
 await expect(editor).toBeVisible();
 await expect(page.locator('dialog.dop-responsive-form-sheet[open]')).toHaveCount(0);
 await expect(page.locator('#account-addr-street')).toHaveValue('Bàn mới');
 await expect(page.locator('#account-settings-addresses')).toHaveAttribute('open','');
 await editor.getByRole('button',{name:'Hủy',exact:true}).click();
 await page.locator('#account-settings-profile > summary').click();
 await openProfileIfMobile(page);
 await expect(page.locator('#account-prof-name')).toHaveValue('QA chưa lưu');
 await page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'}).getByRole('button',{name:'Hủy',exact:true}).click();
 await expect(page.locator('.v1-profile-summary')).toContainText('QA');
});

test('V1 combined desktop saves show waiting only for the task in flight',async({page})=>{
 await page.setViewportSize({width:1366,height:900});
 const state=await fixture(page);
 let release!:()=>void;const hold=new Promise<void>(r=>{release=r;});
 const profileUrl='**/api/commerce/profile';
 await page.route(profileUrl,async r=>{
  if(r.request().method()!=='PATCH')return r.fallback();
  await hold;return r.fallback();
 });
 await page.goto('/account?tab=profile&ui=v1');
 const save=page.getByRole('button',{name:'Lưu thay đổi',exact:true});
 await page.locator('#account-prof-name').fill('QA pending');
 const size=await captureButtonSize(save),peer=page.getByRole('button',{name:'Thêm địa chỉ',exact:true}),peerSize=await captureButtonSize(peer);
 await save.click();
 const waiting=page.getByRole('button',{name:'Đang lưu…',exact:true});await expect(waiting).toHaveCount(1);await expectButtonSize(waiting,size);
 await expect(waiting).toBeDisabled();
 for(const id of ['name','phone']){
   const field=page.locator('#account-prof-'+id);
   await expect(field).toBeEnabled();
   await expect(field.locator('xpath=ancestor::*[@data-state][1]')).toHaveAttribute('data-state','pending');
 }
 await expect(peer).toBeDisabled();await expectButtonSize(peer,peerSize);
 release();
 const finished=page.getByRole('button',{name:'Đã lưu',exact:true});await expect(finished).toBeDisabled();await expectButtonSize(finished,size);
 expect(state.profileWrites).toHaveLength(1);
});

test('V1 responsive editor GSAP enter and leave retain native lock, focus and reduced motion',async({page},testInfo)=>{
 test.setTimeout(60000);
 const state=await fixture(page);state.addresses=[{id:'motion-a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 for(const [width,native] of [[390,true],[390,false],[1366,false]] as const)for(const mode of ['no-preference','reduce'] as const){
   await page.setViewportSize({width,height:844});
   await page.emulateMedia({reducedMotion:mode});
   await page.goto('/account?tab='+(native?'profile':'addresses')+'&ui=v1');
   const opener=page.getByRole('button',{name:native?'Chỉnh sửa hồ sơ':'Chỉnh sửa',exact:true});
   const headingId=native?'#acct-profile-editor-heading':'#acct-address-editor-heading';
   await expect(opener).toBeEnabled();
   // A slow first import is an allowed instant fallback. Scope frame checks
   // to a warm runtime; a separate test proves the cold failure path.
   await opener.click();
   await page.locator(headingId).waitFor();
   await page.getByRole('button',{name:'Hủy',exact:true}).click();
   await expect(page.locator(headingId)).toHaveCount(0);
   await expect(opener).toBeFocused();
   await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>/\/gsap(?:-[^/]+)?\.js(?:\?|$)/i.test(e.name)));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.evaluate(()=>{
     const w=window as any;w.sheetTrace=[];w.sheetTraceStop=false;
     const frame=()=>{
       const host=document.querySelector<HTMLElement>('[data-sheet-motion]');
       if(host){
         const native=host instanceof HTMLDialogElement;
         const panel=native?host:host.firstElementChild as HTMLElement;
         const css=getComputedStyle(panel),m=css.transform==='none'?new DOMMatrix():new DOMMatrix(css.transform);
         const fields=Array.from(host.querySelectorAll<HTMLElement>('.dop-field')).slice(0,2);
         w.sheetTrace.push({phase:host.dataset.sheetMotion,t:performance.now(),y:m.m42,scale:m.a,opacity:Number(css.opacity),
           backdrop:native?Number(getComputedStyle(host,'::backdrop').opacity):null,open:native?host.open:null,
           locked:getComputedStyle(document.body).overflow==='hidden',
           fieldOpacity:fields.map(field=>Number(getComputedStyle(field).opacity))});
       }
       if(!w.sheetTraceStop)requestAnimationFrame(frame);
     };requestAnimationFrame(frame);
   });
   await opener.click();
   const host=page.locator(native?'dialog.dop-responsive-form-sheet[open]':'#account-settings-addresses .dop-responsive-form-host').filter({has:page.locator(native?'#account-prof-name':'#account-addr-street')});
   if(native)await expect(host).toBeVisible();else await expect(host.locator('form')).toBeVisible();
   await expect(page.locator(headingId)).toBeFocused();
   await expect.poll(()=>page.evaluate(()=>(window as any).sheetTrace.filter((f:any)=>f.phase==='enter').length)).toBeGreaterThan(0);
   await expect(host).not.toHaveAttribute('data-sheet-motion','enter');
   if(process.env.DOP_SHEET_MOTION_PREVIEW&&mode==='no-preference')await page.screenshot({path:testInfo.outputPath((native?'profile-sheet-':'address-inline-')+width+'.png')});
   await page.locator(native?'#account-prof-name':'#account-addr-street').fill('Giữ draft motion');
   if(native){
     await expect(host).toHaveAttribute('aria-modal','true');
     await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).overflow)).toBe('hidden');
     await page.keyboard.press('Escape');
   }else await host.getByRole('button',{name:'Hủy',exact:true}).click();
   await expect.poll(()=>page.evaluate(()=>(window as any).sheetTrace.filter((f:any)=>f.phase==='leave').length)).toBeGreaterThan(0);
   await expect(host).toHaveCount(0);
   await expect(opener).toBeFocused();
   const trace=await page.evaluate(()=>{const w=window as any;w.sheetTraceStop=true;return w.sheetTrace as {phase:string;t:number;y:number;scale:number;opacity:number;backdrop:number|null;open:boolean|null;locked:boolean;fieldOpacity:number[]}[];});
   await testInfo.attach('sheet-frames-'+width+'-'+mode,{body:JSON.stringify(trace),contentType:'application/json'});
   const enter=trace.filter(f=>f.phase==='enter'),leave=trace.filter(f=>f.phase==='leave');
   expect(enter.length).toBeGreaterThan(0);expect(leave.length).toBeGreaterThan(0);
   if(native){
      expect(trace.every(f=>f.open&&f.locked)).toBe(true);
      expect(enter.some(f=>f.backdrop!==null&&f.backdrop<.9)).toBe(true);
      expect(leave.some(f=>f.backdrop!==null&&f.backdrop<.9)).toBe(true);
      await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).overflow)).not.toBe('hidden');
   }else{
      expect(trace.every(f=>f.backdrop===null&&!f.locked)).toBe(true);
      expect(trace.every(f=>Math.abs(f.scale-1)<.01)).toBe(true);
   }
   if(mode==='reduce'){
     expect(trace.every(f=>Math.abs(f.y)<.1&&Math.abs(f.scale-1)<.01)).toBe(true);
     expect(enter.some(f=>f.opacity<.9)).toBe(true);
   }else{
     expect(enter.some(f=>native?f.y>20:f.y>1)).toBe(true);
     if(native){
       expect(enter.some(f=>f.fieldOpacity.length>0&&f.fieldOpacity.some(alpha=>alpha<.95))).toBe(true);
       expect(enter.some(f=>f.fieldOpacity.length>=2&&f.fieldOpacity[0]!>f.fieldOpacity[1]!+.05)).toBe(true);
     }
     expect(leave.some(f=>native?f.y>20:f.y>1)).toBe(true);
   }
   expect(state.addressMutations).toEqual([]);
 }
});

test('V1 responsive editor interrupts GSAP enter without a stale modal or duplicate draft',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 const state=await fixture(page);state.addresses=[{id:'rapid-a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.goto('/account?tab=profile&ui=v1');
 const opener=page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true});
 await opener.click();
 const dialog=page.locator('dialog.dop-responsive-form-sheet[open]');
 await expect(dialog).toHaveAttribute('data-sheet-motion','enter');
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(opener).toBeFocused();
 await opener.click();
 await expect(dialog).toHaveCount(1);
 await expect(dialog).toHaveAttribute('data-sheet-motion','enter');
 await page.setViewportSize({width:1366,height:768});
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('#account-prof-name')).toHaveValue('QA');
 await page.setViewportSize({width:390,height:844});
 await expect(dialog).toHaveCount(1);
 await expect(dialog).not.toHaveAttribute('data-sheet-motion','enter');
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(opener).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).overflow)).not.toBe('hidden');
 expect(state.addressMutations).toEqual([]);
});


test('V1 responsive editor cold GSAP failure never blocks open or close',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 const state=await fixture(page);state.addresses=[{id:'cold-a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 let attempts=0;
 await page.route(/\/gsap(?:-[^/]+)?\.js(?:\?|$)/i,async route=>{attempts++;await route.abort('failed');});
 await page.goto('/account?tab=addresses&ui=v1');
 const opener=page.getByRole('button',{name:'Chỉnh sửa',exact:true});
 await opener.click();
 const editor=page.locator('#account-settings-addresses .dop-responsive-form-host').filter({has:page.locator('#account-addr-street')});
 await expect(editor.locator('form')).toBeVisible();
 await expect(page.locator('#acct-address-editor-heading')).toBeFocused();
 await expect(editor).not.toHaveAttribute('data-sheet-preparing','true');
 await expect.poll(()=>attempts).toBeGreaterThan(0);
 await page.locator('#account-addr-street').fill('Chưa lưu');
 await page.keyboard.press('Escape');
 await expect(editor).toHaveCount(0);
 await expect(opener).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).overflow)).not.toBe('hidden');
 expect(state.addressMutations).toEqual([]);
});

for(const width of [390,1440])test('V1 ADDRESS-01 formatted saved phone create and edit '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 const state=await fixture(page);
 await page.goto('/account?tab=addresses&ui=v1');
 const panel=page.locator('.customer26-address-panel');
 await panel.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
 const phone=panel.locator('#account-addr-phone'),street=panel.locator('#account-addr-street');
 await street.fill('Tầng 14');
 for(const invalid of ['12------','12345678901234567','090ABC123456']){
  await phone.fill(invalid);await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
  await expect(phone).toHaveAttribute('aria-invalid','true');await expect(phone).toBeFocused();
 }
 expect(state.addressMutations).toHaveLength(0);
 await phone.fill('(028) 1234 5678');
 await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(panel.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();
 expect(state.addresses).toHaveLength(1);expect(state.addresses[0]?.phone).toBe('(028) 1234 5678');
 const id=state.addresses[0]!.id;
 await panel.getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
 await phone.fill('+84 (28) 1234 5678');
 await panel.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
 await expect(panel.getByText('Đã lưu địa chỉ',{exact:true})).toBeVisible();
 expect(state.addresses).toHaveLength(1);expect(state.addresses[0]).toMatchObject({id,phone:'+84 (28) 1234 5678'});
 await page.reload();
 await expect(panel.getByText('+84 (28) 1234 5678',{exact:true})).toBeVisible();
 expect(state.addressMutations).toEqual(['POST','PATCH']);
});

for(const width of [320,390,768,960,1024,1366,1920])test('V1 ADDRESS-01 long recipient stays inside record '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 const state=await fixture(page);
 const records=[{id:'a',recipient:'Nguyễn Minh Anh Phương Linh',phone:'0901234567',address:'Tầng 14, bàn A12'}, {id:'b',recipient:'Nguyễn Văn '+'A'.repeat(180),phone:'0901234567',address:'Bàn '+'B'.repeat(490)}];
 state.addresses=records;
 await page.goto('/account?tab=addresses&ui=v1');
 const panel=page.locator('.customer26-address-panel'),rows=panel.locator('.customer26-address');
 await expect(rows).toHaveCount(2);
 await expect(rows.last().locator('.customer26-address-title strong')).toHaveText(records[1]!.recipient);
 await expect.poll(()=>rows.last().evaluate(row=>{
  const box=row.getBoundingClientRect(),title=row.querySelector('.customer26-address-title strong')!.getBoundingClientRect();
  return title.left>=box.left-1&&title.right<=box.right+1&&document.documentElement.scrollWidth<=innerWidth+1;
 })).toBe(true);
 const remove=rows.last().getByRole('button',{name:'Xóa',exact:true});
 await remove.scrollIntoViewIfNeeded();
 await expect(remove).toBeInViewport();
 expect(Math.min((await remove.boundingBox())!.width,(await remove.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
 expect(state.addressMutations).toHaveLength(0);
});

for(const width of [320,390,768,1440])test('V1 ADDRESS-01 last delete focus and busy state '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.emulateMedia({reducedMotion:width===390?'reduce':'no-preference',forcedColors:width===320?'active':'none'});
 const state=await fixture(page);
 state.addresses=[{id:'a',recipient:'QA',phone:'0901234567',address:'Bàn QA'}];
 await page.goto('/account?tab=addresses&ui=v1');
 const panel=page.locator('.customer26-address-panel');
 const remove=panel.getByRole('button',{name:'Xóa',exact:true}),add=panel.getByRole('button',{name:'Thêm địa chỉ',exact:true});
 await remove.click();const dialog=page.getByRole('dialog',{name:'Xóa địa chỉ này?'});
 await expect(dialog.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(remove).toBeFocused();
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);
 await page.route('**/api/commerce/addresses/a',async r=>{if(r.request().method()==='DELETE')await gate;return r.fallback();});
 try{
  await remove.click();await dialog.getByRole('button',{name:'Xác nhận',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'Đang xử lý…',exact:true})).toBeDisabled();
  await expect(dialog.getByRole('button',{name:'Hủy',exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');await expect(dialog).toBeVisible();
 }finally{release();}
 await expect(dialog).toHaveCount(0);
 await expect(panel.getByText('Chưa lưu địa chỉ nào.',{exact:true})).toBeVisible();
 await expect(add).toBeFocused();
 expect(state.addressMutations).toEqual(['DELETE']);
});
