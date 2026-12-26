// Opt in only on a freshly seeded dedicated guest-checkout.fixture.mjs PostgreSQL.
// Browser faults intercept one guest POST or its response, never replay automatically.
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
const env=process.env,sku='GUEST-QA',unit='guest-unit',origin='http://127.0.0.1:5173',api='http://127.0.0.1:3000/api';
const basket=[{id:sku+':'+unit,productId:sku,unitId:unit,qty:2,stock:40,unitPrice:12000,unitName:'Lon',checked:true},{id:'GUEST-OTHER',productId:'GUEST-OTHER',qty:1,stock:40,checked:false}];
async function req(path:string,body:unknown,token?:string,method='POST'){
 const r=await fetch(api+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 expect(r.ok).toBe(true);return r.json();
}
test.describe('V1 guest login recovery → API → PostgreSQL',()=>{
 test.skip(env.DOP_GUEST_RECOVERY_LIVE!=='1','Requires a dedicated local PostgreSQL fixture');
 for(const fault of ['response-lost','request-lost','cancelled'] as const){
  test(fault,async({page})=>{
   test.setTimeout(120000);
   expect(env.DOP_GUEST_FIXTURE).toBe('1');
   const url=new URL(env.DATABASE_URL!);
   expect(url.protocol).toBe('postgresql:');expect(url.hostname).toBe('127.0.0.1');
   expect(url.pathname).toMatch(/^\/dopmart_qa_guest_[a-z0-9_]+$/);expect(url.search).toBe('');
   const db=new PrismaClient();
   const stock=()=>db.inventory.findUniqueOrThrow({where:{productId:sku}});
   try{
    const profile={name:'Guest recovery QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
    const {id}=await req('/customer/register',profile);
    const {token}=await req('/customer/login',profile);
    await req('/commerce/cart/'+sku,{unitId:unit,quantity:3},token,'PUT');
    const existing=()=>db.cartItem.findMany({where:{customerId:id},orderBy:{productId:'asc'}});
    const initialOrders=await db.order.count(),initialStock=await stock();
    await page.addInitScript(rows=>{
     if(!sessionStorage.getItem('guest-recovery-live-init')){
      sessionStorage.setItem('guest-recovery-live-init','yes');localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
     }
    },basket);
    let firstId='',posts:unknown[]=[];
    await page.route('**/api/commerce/guest/checkout',async route=>{
     posts.push(route.request().postDataJSON());
     if(posts.length!==1)return route.continue();
     if(fault!=='request-lost'){
      const response=await route.fetch();expect(response.ok()).toBe(true);firstId=(await response.json()).id;
     }
     await route.abort('failed');
    });
    await page.setViewportSize({width:390,height:844});
    await page.goto(origin+'/checkout?ui=v1');
    await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
    await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
    expect(await db.order.count()).toBe(initialOrders+(fault==='request-lost'?0:1));
    if(fault==='cancelled'){
     const {accessToken}=await req('/auth/login',{email:env.DOP_GUEST_STAFF_EMAIL,password:env.DOP_GUEST_STAFF_PASSWORD});
     await req('/admin/orders/'+firstId,{status:'cancelled',expectedStatus:'pending'},accessToken,'PATCH');
    }
    await page.evaluate(()=>{
     const rows=JSON.parse(localStorage.getItem('dop_remote_guest_cart')!);rows[0].qty=4;
     localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
    });
    await page.goto(origin+'/login?redirect=/checkout');
    await page.locator('#auth-contact').fill(profile.email);await page.locator('#auth-pass').fill(profile.password);
    await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
    await expect(page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true})).toBeVisible();
    expect((await existing()).map(x=>[x.productId,x.quantity])).toEqual([[sku,3]]);
    expect(posts).toHaveLength(1);
    await page.reload();
    await expect(page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true})).toBeVisible();
    await page.screenshot({path:test.info().outputPath('pending.png'),fullPage:true});
    await page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true}).click();
    if(fault==='cancelled')await expect(page.locator('.guest-checkout-success').getByRole('alert')).toContainText('đã bị hủy');
    else await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
    expect(posts).toHaveLength(2);expect(posts[1]).toEqual(posts[0]);
    expect(await db.order.count()).toBe(initialOrders+1);
    expect(await stock()).toMatchObject({quantity:initialStock.quantity,reservedQuantity:initialStock.reservedQuantity+(fault==='cancelled'?0:2)});
    expect((await existing()).map(x=>[x.productId,x.quantity])).toEqual([[sku,3]]);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')!).map((x:any)=>[x.productId,x.qty,x.checked]))).toEqual([[sku,fault==='cancelled'?4:2,true],['GUEST-OTHER',1,false]]);
    await page.screenshot({path:test.info().outputPath('resolved.png'),fullPage:true});
    await page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
    await expect(page).toHaveURL(/\/cart/);
    expect((await existing()).map(x=>[x.productId,x.quantity])).toEqual([['GUEST-OTHER',1],[sku,fault==='cancelled'?7:5]]);
    expect(await db.order.count({where:{customerId:id}})).toBe(0);
    expect(await db.order.count()).toBe(initialOrders+1);
    await expect(page.getByRole('checkbox',{name:/Món chưa chọn/})).not.toBeChecked();
    await page.screenshot({path:test.info().outputPath('account-cart.png'),fullPage:true});
    console.log('V1 guest recovery',fault,'one order, exact remaining quantity, account checkout not posted');
   }finally{await db.$disconnect();}
  });
 }
});
