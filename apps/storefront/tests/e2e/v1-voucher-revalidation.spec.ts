import {test,expect} from '@playwright/test';
const stale={code:'STALE',kind:'fixed',value:5000,minimum:20000};
const good={code:'GOOD',kind:'fixed',value:3000,minimum:20000};
for(const unavailable of [true,false]) test('V1 rejected voucher save '+(unavailable?'refreshes expired quota':'retains offers on refresh failure'),async({page})=>{
 let reads=0;
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
 await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/api/commerce/profile')return route.fulfill({json:{id:'fixture',name:'QA',email:'fixture@example.test'}});
  if(p==='/api/promotions'){
   reads++;
   if(reads>1&&!unavailable) return route.fulfill({status:503,json:{message:'Unavailable'}});
   return route.fulfill({json:reads===1?[stale,good]:[good]});
  }
  if(p.endsWith('/commerce/saved-vouchers/STALE'))return route.fulfill({status:409,json:{message:'Not available'}});
  return route.fulfill({json:[]});
 });
 await page.goto('/deals?ui=v1');
 const button=page.getByRole('button',{name:'Lưu mã STALE',exact:true});
 await expect(button).toBeVisible();
 await button.click();
 await expect.poll(()=>reads).toBeGreaterThanOrEqual(2);
 await expect(page.getByRole('button',{name:'Lưu mã GOOD',exact:true})).toBeVisible();
 if(unavailable)await expect(button).toHaveCount(0);
 else { await expect(button).toHaveCount(0); await expect(page.getByRole('button',{name:'Thử lại STALE',exact:true})).toBeDisabled(); await expect(page.locator('#deals-vouchers').getByRole('button',{name:'Thử lại',exact:true})).toBeEnabled(); }
});
