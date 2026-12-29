import { test, expect, type Page } from '@playwright/test';
import type { Product } from '../../src/types';
const deal: Product = {id:'sale-1',name:'QA Món giảm giá',category:'snacks',price:10000,oldPrice:15000,badge:'',isNew:false,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20},imagePath:null};
const coupon=(code:string,endsAt:string|null=null)=>({code,kind:'fixed',value:3000,minimum:10000,endsAt});
async function fixture(page:Page, options:{signedIn?:boolean; expiry?:string; failedSave?:boolean; dropFirstRequest?:boolean}={}) {
  let products=[deal], coupons=[coupon('GOOD'),coupon('SOON',options.expiry??null)], saved:string[]=[];
  let productError=false,couponError=false,voucherWrites=0;
  if(options.signedIn) await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(path==='/api/commerce/profile')return route.fulfill({json:{id:'fixture',name:'QA',email:'qa@example.test'}});
    if(path==='/api/products')return productError?route.fulfill({status:503,json:{}}):route.fulfill({json:products});
    if(path==='/api/categories')return route.fulfill({json:[{id:'snacks',name:'Snack'}]});
    if(path==='/api/promotions')return couponError?route.fulfill({status:503,json:{}}):route.fulfill({json:coupons.filter(p=>!p.endsAt||Date.parse(p.endsAt)>Date.now())});
    if(path==='/api/commerce/saved-vouchers')return route.fulfill({json:saved.map(promotionCode=>({promotionCode}))});
    if(path==='/api/commerce/voucher-catalog')return route.fulfill({json:{offers:coupons.map(p=>({...p,status:'available',saved:saved.includes(p.code)}))}});
    if(path==='/api/commerce/saved-vouchers/GOOD'&&req.method()==='PUT'){
      voucherWrites++; if(options.dropFirstRequest && voucherWrites===1)return route.abort('failed'); saved=['GOOD']; if(options.failedSave)return route.abort('failed');return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:[]});
  });
  return {setProducts:(v:Product[])=>products=v,setCoupons:(v:ReturnType<typeof coupon>[])=>coupons=v,failProducts:(v:boolean)=>productError=v,failCoupons:(v:boolean)=>couponError=v,writes:()=>voucherWrites};
}
const save=(page:Page,code:string)=>page.getByRole('button',{name:'Lưu mã '+code,exact:true});
test('V1 expired voucher disappears while the user stays on deals',async({page})=>{
  const now=Date.now(),end=new Date(now+60000).toISOString();
  await page.clock.install({time:new Date(now)});
  const f=await fixture(page,{expiry:end});await page.goto('/deals?ui=v1');
  await expect(save(page,'SOON')).toBeVisible();
  f.setCoupons([coupon('GOOD')]);
  await page.clock.fastForward(61000);
  await expect(save(page,'SOON')).toHaveCount(0,{timeout:9000});
  await expect(save(page,'GOOD')).toBeEnabled();
});
test('V1 resume refreshes sale prices and available coupons',async({page})=>{
  const f=await fixture(page);await page.goto('/deals?ui=v1');
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  await expect(save(page,'GOOD')).toBeVisible();
  f.setProducts([{...deal,oldPrice:null}]);f.setCoupons([coupon('NEW')]);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(0);
  await expect(save(page,'GOOD')).toHaveCount(0);
  await expect(save(page,'NEW')).toBeEnabled();
});
test('V1 failed refresh preserves snapshot but labels stale products and vouchers',async({page})=>{
  const f=await fixture(page);await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeVisible();
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  f.failProducts(true);f.failCoupons(true);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Chưa cập nhật được sản phẩm mới.')).toBeVisible();
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();
  await expect(save(page,'GOOD')).toBeVisible();
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  f.failProducts(false);f.failCoupons(false);
  await page.locator('#deals-hot-shelf').getByRole('button',{name:'Thử lại'}).click();
  await page.locator('#deals-vouchers').getByRole('button',{name:'Thử lại'}).click();
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toHaveCount(0);
  await expect(page.getByText('Chưa cập nhật được sản phẩm mới.')).toHaveCount(0);
});
test('V1 committed voucher save with lost response reconciles without another write',async({page})=>{
  const f=await fixture(page,{signedIn:true,failedSave:true});await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeEnabled();await save(page,'GOOD').click();
  await expect(page.getByRole('button',{name:'Đã lưu GOOD',exact:true})).toBeDisabled();
  expect(f.writes()).toBe(1);
});

test('V1 lost voucher request never claims success and only explicit retry writes',async({page})=>{
  const f=await fixture(page,{signedIn:true,dropFirstRequest:true});await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeEnabled();await save(page,'GOOD').click();
  await expect(page.getByRole('alert').getByText('Chưa xác nhận được mã đã lưu.',{exact:false})).toBeVisible();
  const check=page.getByRole('button',{name:'Kiểm tra lại GOOD',exact:true});
  await expect(check).toBeEnabled();
  await expect(save(page,'GOOD')).toHaveCount(0);
  expect(f.writes()).toBe(1);
  await check.click();
  await expect(save(page,'GOOD')).toBeEnabled();
  expect(f.writes()).toBe(1); // A read must never replay the uncertain write.
  await save(page,'GOOD').click();
  await expect(page.getByRole('button',{name:'Đã lưu GOOD',exact:true})).toBeDisabled();
  expect(f.writes()).toBe(2);
});
test('V1 local expiry removes stale voucher even when server refresh fails',async({page})=>{
  const now=Date.now(),end=new Date(now+60000).toISOString();
  await page.clock.install({time:new Date(now)});
  const f=await fixture(page,{expiry:end});
  await page.goto('/deals?ui=v1');await expect(save(page,'SOON')).toBeVisible();
  f.failCoupons(true);
  await page.clock.fastForward(61000);
  await expect(save(page,'SOON')).toHaveCount(0,{timeout:9000});
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();
  await expect(save(page,'GOOD')).toBeVisible();
});
