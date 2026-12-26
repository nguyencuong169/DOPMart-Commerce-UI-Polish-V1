// Opt in only on the isolated guest-checkout.fixture.mjs database, with one Playwright worker.
import {expect, test, type Page} from '@playwright/test';
import {PrismaClient} from '@prisma/client';
import {createHash} from 'node:crypto';

const env=process.env;
const admin='http://127.0.0.1:5174';
const productId='GUEST-QA';
const basket=[
  {id:productId+':guest-unit',productId,unitId:'guest-unit',qty:2,stock:40,unitPrice:12000,unitName:'Lon',checked:true},
  {id:'GUEST-OTHER:guest-other-unit',productId:'GUEST-OTHER',unitId:'guest-other-unit',qty:1,stock:40,unitPrice:12000,unitName:'Lon',checked:false},
];

async function openBasket(page:Page,version:string,origin:string){
  await page.addInitScript(rows=>{
    if(localStorage.getItem('dop_remote_guest_cart')===null)
      localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
  },basket);
  await page.goto(origin+(version==='v43'?'/#gio-hang':'/cart?ui='+version),{waitUntil:'domcontentloaded'});
  if(version!=='v43')await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith('/commerce/guest/quote')),
    page.getByRole('button',{name:version==='v43'?/^Tiếp tục$/:/^Thanh toán/}).click(),
  ]);
  expect(response.request().headers().authorization).toBeUndefined();
  expect(await response.json()).toMatchObject({total:24000,shippingFee:0,items:[{productId,quantity:2,unitPrice:12000}]});
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng'})).toBeEnabled();
}

async function openReview(staff:Page,id:string,label:string){
  const dialog=staff.getByRole('dialog').filter({has:staff.locator('.order-confirm-summary')});
  // A background refresh can disable the action between pointer down and up.
  // Only reopening a read-only dialog is safe to retry. Never retry a PATCH.
  await expect(async()=>{
    if(!await dialog.isVisible()){
      await staff.locator('.pos-right-panel').getByRole('button',{name:label,exact:true}).click();
    }
    await expect(dialog).toBeVisible({timeout:1500});
  }).toPass({timeout:6000});
  await expect(dialog.locator('.order-confirm-summary')).toContainText(id);
  return dialog.getByRole('button',{name:label,exact:true});
}

async function transition(staff:Page,id:string,label:string){
  const action=staff.locator('.pos-right-panel').getByRole('button',{name:label,exact:true});
  const commit=label==='Xác nhận đơn'?action:await openReview(staff,id,label);
  const [response]=await Promise.all([
    staff.waitForResponse(r=>r.url().endsWith('/admin/orders/'+id)&&r.request().method()==='PATCH'),
    commit.click(),
  ]);
  expect(response.ok()).toBe(true);
  await expect(action).toHaveCount(0);
}

test.describe('guest → admin → PostgreSQL',()=>{
  test.skip(env.DOP_GUEST_LIVE!=='1','Requires a dedicated local PostgreSQL fixture');
  for(const version of ['v1','v3','v43'])test(version,async({browser})=>{
    test.setTimeout(120000);
    expect(env.DOP_GUEST_FIXTURE).toBe('1');
    const url=new URL(env.DATABASE_URL!);
    expect(url.protocol).toBe('postgresql:');
    expect(url.hostname).toBe('127.0.0.1');
    expect(url.pathname).toMatch(/^\/dopmart_qa_guest_[a-z0-9_]+$/);
    expect(url.search).toBe('');
    const origin=env['DOP_GUEST_'+version.toUpperCase()+'_ORIGIN']!;
    expect(origin).toBe('http://127.0.0.1:'+(version==='v43'?5175:5173));
    const db=new PrismaClient();
    const staff=await browser.newPage({viewport:{width:1440,height:900}});
    const stock=()=>db.inventory.findUniqueOrThrow({where:{productId}});
    try {
      // The remaining unchecked line has a real explicit sale unit. This protects
      // the shared checkout callback from consuming it as if it were purchased.
      await db.productUnit.upsert({where:{id:'guest-other-unit'},create:{id:'guest-other-unit',productId:'GUEST-OTHER',name:'Lon',price:12000,isDefault:true},update:{}});
      await staff.goto(admin+'/login');
      await staff.locator('input[type=email]').fill(env.DOP_GUEST_STAFF_EMAIL!);
      await staff.locator('input[type=password]').fill(env.DOP_GUEST_STAFF_PASSWORD!);
      await staff.locator('button[type=submit]').click();
      await staff.waitForURL(admin+'/');
      const {access,refresh}=await staff.evaluate(()=>({access:localStorage.dopmart_access,refresh:localStorage.dopmart_refresh}));
      const refreshHash=createHash('sha256').update(refresh).digest('hex');
      expect(await db.staffSession.count({where:{refreshHash,staffId:'qa-staff'}})).toBe(1);
      const range=new URLSearchParams({from:new Date(Date.now()-3600000).toISOString(),to:new Date(Date.now()+3600000).toISOString()});
      const finance=async()=>{
        const r=await staff.request.get(admin+'/api/admin/reports/revenue?'+range,{headers:{Authorization:'Bearer '+access}});
        expect(r.ok()).toBe(true);
        return (await r.json()).summary;
      };
      for(const scenario of ['pickup','delivery','cancelled']){
        const before=await finance(),initial=await stock(),count=await db.order.count();
        const held=initial.reservedQuantity;
        const width=scenario==='pickup'?1440:scenario==='delivery'?390:320;
        const page=await browser.newPage({viewport:{width,height:width===320?568:width===390?844:900}});
        try {
          const checkout='**/api/commerce/guest/checkout';
          const cancelled=scenario==='cancelled',delivery=scenario==='delivery';
          // Lose only the first RESPONSE after the real API commits, then recover after reload.
          let lostId='';
          if(!delivery)await page.route(checkout,async route=>{
            const response=await route.fetch();
            expect(response.ok()).toBe(true);
            lostId=(await response.json()).id;
            await route.abort('failed');
          },{times:1});
          await openBasket(page,version,origin);
          if(delivery){
            await page.getByRole('radio',{name:/DOP giao hàng/}).check();
            await page.getByLabel('Tên người nhận').fill('QA');
            await page.getByRole('radio',{name:'Tầng 20',exact:true}).check();
          }
          const submit=page.getByRole('button',{name:'Xác nhận đặt hàng'});
          await expect(submit).toBeEnabled();
          await page.screenshot({path:test.info().outputPath(scenario+'.png')});
          const request=page.waitForRequest(checkout);
          await submit.press('Enter');
          const sent=await request;
          expect(sent.headers().authorization).toBeUndefined();
          if(!delivery){
            await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
            await page.reload({waitUntil:'domcontentloaded'});
            await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
          }else await expect(page.locator('.guest-receipt-code strong')).toBeVisible();
          const id=lostId||await page.locator('.guest-receipt-code strong').innerText();
          expect(await db.order.count()).toBe(count+1);
          expect(await stock()).toMatchObject({quantity:initial.quantity,reservedQuantity:held+2});
          await staff.goto(admin+'/orders?order='+id);
          const panel=staff.locator('.pos-right-panel');
          await expect(panel).toContainText(delivery?'Tầng 20':'Tự đến lấy tại DOP Mart');
          await transition(staff,id,'Xác nhận đơn');
          if(delivery)await transition(staff,id,'Chuyển sang đang giao');
          else {
            await expect(panel.getByRole('button',{name:'Xác nhận khách đã lấy'})).toBeEnabled();
            await expect(panel.getByRole('button',{name:'Chuyển sang đang giao'})).toHaveCount(0);
          }
          expect(await stock()).toMatchObject({quantity:initial.quantity,reservedQuantity:held+2});
          expect(await finance()).toEqual(before);
          if(cancelled){
            await openReview(staff,id,'Hủy đơn');
            await staff.keyboard.press('Escape');
            await expect(staff.locator('.order-confirm-summary')).toHaveCount(0);
            expect((await db.order.findUniqueOrThrow({where:{id}})).status).toBe('confirmed');
            await transition(staff,id,'Hủy đơn');
          }
          if(!delivery){
            const replay=page.waitForResponse(checkout);
            await page.getByRole('button',{name:'Kiểm tra lại đơn'}).click();
            const r=await replay;
            expect(r.request().postDataJSON()).toEqual(sent.postDataJSON());
            expect(await r.json()).toMatchObject({id,status:cancelled?'cancelled':'confirmed'});
          }
          if(cancelled){
            await expect(page.locator('.guest-checkout-layout').getByRole('alert')).toContainText('đã bị hủy');
            await expect(submit).toBeEnabled();
            await expect(page.locator('.guest-receipt-code')).toHaveCount(0);
            await page.locator('.guest-summary .guest-error').scrollIntoViewIfNeeded();
            await page.screenshot({path:test.info().outputPath('recovered.png')});
            expect(await finance()).toEqual(before);
          }else{
            await expect(page.locator('.guest-receipt-code strong')).toHaveText(id);
            await transition(staff,id,delivery?'Xác nhận đã giao':'Xác nhận khách đã lấy');
            expect(await finance()).toMatchObject({completedOrders:before.completedOrders+1,
              completedOrderRevenue:before.completedOrderRevenue+24000,completedOrderNetProfit:before.completedOrderNetProfit+10000});
          }
          expect(await db.order.count()).toBe(count+1);
          expect(await stock()).toMatchObject({quantity:initial.quantity-(cancelled?0:2),reservedQuantity:held});
          const remaining=await page.evaluate(()=>JSON.parse(localStorage.dop_remote_guest_cart).map((r:{productId:string})=>r.productId));
          expect(remaining).toEqual(cancelled?[productId,'GUEST-OTHER']:['GUEST-OTHER']);
          expect(await page.evaluate(()=>JSON.parse(localStorage.dop_remote_guest_cart).find((r:{productId:string})=>r.productId==='GUEST-OTHER'))).toMatchObject({unitId:'guest-other-unit',qty:1,checked:false});
          console.log(version,scenario,id,'OK');
        } finally {await page.close();}
      }
    } finally {await staff.close();await db.$disconnect();}
  });
});
