// Opt in only on the isolated guest-checkout.fixture.mjs database, with one Playwright worker.
import {expect, test, type Page} from '@playwright/test';
import {PrismaClient} from '@prisma/client';
import {createHash,randomUUID} from 'node:crypto';

const env=process.env;
const admin='http://127.0.0.1:5174';
const productId='GUEST-QA';
const basket=[
  {id:productId+':guest-unit',productId,unitId:'guest-unit',qty:2,stock:40,unitPrice:12000,unitName:'Lon',checked:true},
  {id:'GUEST-OTHER:guest-other-unit',productId:'GUEST-OTHER',unitId:'guest-other-unit',qty:1,stock:40,unitPrice:12000,unitName:'Lon',checked:false},
];

async function openV1Product(page:Page,origin:string){
  await page.goto(origin+'/?ui=v1',{waitUntil:'domcontentloaded'});
  await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');
  if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('Red Bull');
  const popup=page.locator('#commerce28-search-suggestions');
  await expect(popup.locator('.v1-search-result-main').filter({hasText:'Red Bull 250ml'})).toBeVisible();
  await popup.getByRole('button',{name:/Xem tất cả kết quả/}).click();
  await expect(page).toHaveURL(/\/products/);
  const card=page.locator('.commerce-product-card').filter({hasText:'Red Bull 250ml'}).first();
  await expect(card).toBeVisible();
  await card.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/product\?id=GUEST-QA/);
  await expect(page.getByRole('heading',{name:'Red Bull 250ml',exact:true})).toBeVisible();
}

async function openBasket(page:Page,version:string,origin:string){
  if(version==='v1'){
    // Real V1 journey; no state seeding or mock response.
    await openV1Product(page,origin);
    const actions=page.locator('.pdp25-actions');
    await actions.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
    await expect(actions.getByRole('group',{name:'Số lượng trong giỏ'}).getByRole('status')).toHaveText('1');
    await actions.getByRole('button',{name:'Tăng số lượng trong giỏ',exact:true}).click();
    await expect(actions.getByRole('group',{name:'Số lượng trong giỏ'}).getByRole('status')).toHaveText('2');
    // Add one more product through the search results and deselect it in cart.
    if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
    await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('Món chưa chọn');
    const other=page.locator('#commerce28-search-suggestions').locator('.v1-search-result-row').filter({hasText:'Món chưa chọn'});
    await other.getByRole('button',{name:/^\+ Thêm/}).click();
    await expect(other.locator('.card-qty-value')).toHaveText('1');
    await page.keyboard.press('Escape');
    await page.locator('a[href="/cart"]:visible').first().click();
    await expect(page).toHaveURL(/\/cart/);
    await page.getByRole('checkbox',{name:'Chọn Món chưa chọn',exact:true}).uncheck();
    await expect(page.getByRole('checkbox',{name:'Chọn Red Bull 250ml',exact:true})).toBeChecked();
  }else{
    await page.addInitScript(rows=>{
      if(localStorage.getItem('dop_remote_guest_cart')===null)
        localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
    },basket);
    await page.goto(origin+(version==='v43'?'/#gio-hang':'/cart?ui='+version),{waitUntil:'domcontentloaded'});
    if(version!=='v43')await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
  }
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
  const versions=env.DOP_GUEST_V1_ONLY==='1'?['v1']:['v1','v3','v43'];
  for(const version of versions)for(const scenario of ['pickup','delivery','cancelled'])test(version+' '+scenario,async({browser})=>{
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
    expect(await db.staff.count({where:{id:'qa-staff',email:env.DOP_GUEST_STAFF_EMAIL!}})).toBe(1);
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
    } finally {await staff.close();await db.$disconnect();}
  });
});

test.describe('signed V1 → admin → PostgreSQL',()=>{
  test.skip(env.DOP_GUEST_LIVE!=='1','Requires a dedicated local PostgreSQL fixture');
  for(const multi of [false,true])test(multi?'multi-tab and lost response':'normal checkout',async({browser})=>{
    test.setTimeout(120000);
    expect(env.DOP_GUEST_FIXTURE).toBe('1');
    const url=new URL(env.DATABASE_URL!);
    expect(url.hostname).toBe('127.0.0.1');
    expect(url.protocol).toBe('postgresql:');
    expect(url.search).toBe('');
    expect(env.DOP_GUEST_V1_ORIGIN).toBe('http://127.0.0.1:5173');
    expect(url.pathname).toMatch(/^\/dopmart_qa_guest_[a-z0-9_]+$/);
    const db=new PrismaClient();
    expect(await db.staff.count({where:{id:'qa-staff',email:env.DOP_GUEST_STAFF_EMAIL!}})).toBe(1);
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const page=await context.newPage();
    const staff=await browser.newPage({viewport:{width:1440,height:900}});
    const stock=()=>db.inventory.findUniqueOrThrow({where:{productId}});
    const email='qa-journey-'+randomUUID()+'@example.test';
    try {
      await page.goto('http://127.0.0.1:5173/register?ui=v1');
      await page.locator('#auth-name').fill('QA người mua');
      await page.locator('#auth-contact').fill(email);
      await page.locator('#auth-pass').fill('QA-browser-0101!safe');
      const registered=page.waitForResponse(r=>r.url().endsWith('/customer/register')&&r.request().method()==='POST');
      await page.locator('#login-view .v1-login-card').getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
      expect((await registered).ok()).toBe(true);
      await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem('dop_customer_access_token'))).toBe(true);
      const customer=await db.customer.findFirstOrThrow({where:{email}});
      const peer=multi?await context.newPage():null;
      if(peer){
        await peer.goto('http://127.0.0.1:5173/cart?ui=v1');
        await expect(peer.locator('.cart-empty-panel')).toBeVisible();
        await page.bringToFront();
      }
      const initial=await stock();
      const count=await db.order.count();
      await openV1Product(page,env.DOP_GUEST_V1_ORIGIN!);
      await page.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
      await expect(page.locator('.pdp25-actions').getByRole('group',{name:'Số lượng trong giỏ'}).getByRole('status')).toHaveText('1');
      await expect.poll(async()=>await db.cartItem.count({where:{customerId:customer.id,productId}})).toBe(1);
      if(peer){
        await peer.bringToFront();
        await expect(peer.locator('.cart25-row').filter({hasText:'Red Bull 250ml'})).toBeVisible();
        await page.bringToFront();
      }
      await page.locator('a[href="/cart"]:visible').first().click();
      await page.getByRole('button',{name:/^Thanh toán/}).click();
      await expect(page).toHaveURL(/\/checkout/);
      await page.locator('#chk-name').fill('QA người mua');
      await page.locator('#chk-phone').fill('0900000001');
      await page.locator('#chk-street').fill('Tầng 14, bàn QA');
      const submit=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
      await expect(submit).toBeEnabled();
      await page.screenshot({path:test.info().outputPath('signed-checkout-390.png'),fullPage:true});
      let id='';let writes=0;
      page.on('request',r=>{if(r.url().endsWith('/commerce/checkout')&&r.method()==='POST')writes++});
      if(peer){
        await page.route('**/api/commerce/checkout',async route=>{
          const response=await route.fetch();expect(response.ok()).toBe(true);
          id=(await response.json()).id;await route.abort('failed');
        },{times:1});
        await submit.click();
        await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
        await expect.poll(()=>db.order.count()).toBe(count+1);
        expect(id).not.toBe('');
        await peer.bringToFront();
        await expect(peer.locator('.cart25-row').filter({hasText:'Red Bull 250ml'})).toHaveCount(0);
        await page.bringToFront();
        await page.reload();
      }else{
        const [response]=await Promise.all([
          page.waitForResponse(r=>r.url().endsWith('/commerce/checkout')&&r.request().method()==='POST'),
          submit.click(),
        ]);
        expect(response.ok()).toBe(true);
        id=(await response.json()).id;
      }
      await expect(page).toHaveURL(/\/orders.*created=1/);
      expect(writes).toBe(1);
      expect((await db.order.findUniqueOrThrow({where:{id}})).customerId).toBe(customer.id);
      const receipt=page.getByRole('region',{name:'Xác nhận đơn hàng',exact:true});
      await expect(receipt).toContainText('12.000đ');
      await expect.poll(()=>db.order.count()).toBe(count+1);
      expect(await stock()).toMatchObject({quantity:initial.quantity,reservedQuantity:initial.reservedQuantity+1});
      expect(await db.cartItem.count({where:{customerId:customer.id}})).toBe(0);
      await page.screenshot({path:test.info().outputPath('signed-receipt-390.png'),fullPage:true});
      await staff.goto(admin+'/login');
      await staff.locator('input[type=email]').fill(env.DOP_GUEST_STAFF_EMAIL!);
      await staff.locator('input[type=password]').fill(env.DOP_GUEST_STAFF_PASSWORD!);
      await staff.locator('button[type=submit]').click();
      await staff.waitForURL(admin+'/');
      await staff.goto(admin+'/orders?order='+id);
      const panel=staff.locator('.pos-right-panel');
      await expect(panel).toContainText('QA người mua');
      await transition(staff,id,'Xác nhận đơn');
      await transition(staff,id,'Chuyển sang đang giao');
      await transition(staff,id,'Xác nhận đã giao');
      expect(await stock()).toMatchObject({quantity:initial.quantity-1,reservedQuantity:initial.reservedQuantity});
      expect((await db.order.findUniqueOrThrow({where:{id}})).status).toBe('completed');
      await page.reload();
      await expect(page.getByRole('region',{name:'Xác nhận đơn hàng',exact:true})).toContainText('Đơn đã giao');
      await page.getByRole('button',{name:'Xem chi tiết đơn',exact:true}).click();
      await expect(page.locator('#order-detail-'+id)).toContainText('Red Bull 250ml');
      await page.screenshot({path:test.info().outputPath('signed-completed-390.png'),fullPage:true});
      console.log('SIGNED V1',multi?'multi-tab/lost response':'normal checkout',id,'OK');
      await peer?.close();
    } finally {await context.close();await staff.close();await db.$disconnect();}
  });
});
