import { expect, test, type Page } from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {enter,guestPartner,targets} from './guestCheckoutTargets';
import { expectFullBleedCheckoutRail, expectCheckoutContentMeasure, expectVerticalRowGap } from './visualFixture';
const product={id:'guest-qa',name:'Red Bull 250ml',price:12000,unit:'Lon',category:'drinks',brand:'Red Bull',active:true,imagePath:'uploads/products/sku-04990/can.webp',inventory:{quantity:12,availableQuantity:12},units:[{id:'guest-unit',name:'Lon',price:12000,multiplier:1,isDefault:true,imagePath:'uploads/products/sku-04990/can.webp'}]};
const other={...product,id:'guest-other',name:'Món chưa chọn',units:[]};
async function fixture(page:Page,partner=false,uncertain=false,cancelled=false,statusAfter?:()=>string, selectOther=false){
 const requests:any[]=[];
 const productRows=[partner?{...product,partnerStoreId:guestPartner.id,partnerStore:guestPartner}:product,other];
 await page.addInitScript(({rows})=>{
  if(!sessionStorage.getItem('guest-fixture-init')){
   sessionStorage.setItem('guest-fixture-init','yes');
   localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
  }
 },{rows:[{id:'guest-qa:guest-unit',productId:'guest-qa',unitId:'guest-unit',qty:2,stock:12,unitPrice:12000,unitName:'Lon',checked:true},{id:'guest-other',productId:'guest-other',qty:1,stock:12,unitPrice:12000,checked:selectOther}]});
 await page.route(url=>url.pathname==='/'+product.imagePath,route=>route.fulfill({path:fileURLToPath(new URL('../../../api/uploads/products/sku-04990/can.webp',import.meta.url))}));
 await page.route(url=>url.pathname.startsWith('/api/'),async route=>{
  const p=new URL(route.request().url()).pathname;let json:unknown=[];
  if(p==='/api/products')json=productRows;
  if(p==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
  if(p==='/api/commerce/guest/quote'){
   expect(route.request().headers().authorization).toBeUndefined();
   const b=route.request().postDataJSON();
   const expected=[{productId:'guest-qa',unitId:'guest-unit',quantity:2},...(selectOther?[{productId:'guest-other',unitId:'',quantity:1}]:[])];
   expect(b.lines).toEqual(expected);
   const total=selectOther?36000:24000;
   json={subtotal:total,shippingFee:0,total,reviewToken:'fixture-review',items:b.lines.map((line:any)=>({...line,name:line.productId===product.id?product.name:other.name,unitName:'Lon',unitPrice:12000}))};
  }
  if(p==='/api/commerce/guest/checkout'){
   expect(route.request().headers().authorization).toBeUndefined();
   const b=route.request().postDataJSON();requests.push(b);
   if(uncertain&&requests.length===1)return route.abort('failed');
   json={id:'guest-order-demo-1234',total:24000,status:cancelled?'cancelled':'pending',method:b.delivery.method};
  }
  if(p==='/api/commerce/guest/status'){
   expect(route.request().headers().authorization).toBeUndefined();
   expect(route.request().postDataJSON()).toEqual({key:requests.at(-1)?.key});
   json={id:'guest-order-demo-1234',total:24000,status:statusAfter?.()??'pending',method:requests.at(-1)?.delivery.method,expiresAt:new Date(Date.now()+60*60_000).toISOString()};
  }
  await route.fulfill({json});
 });
 return requests;
}
for(const {version,origin} of targets)test.describe(version,()=>{
 for(const width of (version==='v1'?[390,768,1440,1920]:[390,1440]))test('pickup and delivery options at '+width,async({page})=>{
  const requests=await fixture(page);
  await page.setViewportSize({width,height:900});
  await enter(page,version,origin);
  const panel=page.locator('.guest-checkout-layout'),submit=page.getByRole('button',{name:'Xác nhận đặt hàng'});
  if(version==='v1'&&width<768){
   const b=await panel.boundingBox();expect(b?.x).toBeCloseTo(0,0);expect(b?.width).toBeCloseTo(width,0);
  }
  await expect(submit).toBeEnabled();
  if(version==='v1'){
    const art=panel.locator('.guest-items img[data-photo-calibrated][data-loaded]').first();
    await expect(art).toBeVisible();
    await expect(art).toHaveCSS('filter',/drop-shadow/);
    const row=panel.locator('.guest-items li').first();
    const thumb=row.locator('.transaction-product-thumb');
    await expect(thumb).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(thumb).toHaveCSS('width',width<768?'64px':'72px');
    await expect(thumb).toHaveCSS('padding','0px');
    await expect(row.locator('.checkout-line-calculation')).toHaveText('12.000đ × 2 =');
    await expect(row.locator('strong')).toHaveText('24.000đ');
    await expect(row.locator('button')).toHaveCount(0);
    await expect(panel).toHaveCSS('gap','0px');
    await expect(panel.locator('.guest-kicker')).toHaveCount(0);
    await expect(panel.locator('.guest-checkout-banner h1')).toHaveCount(1);
    await expect(panel.locator('.guest-summary')).toHaveCSS('box-shadow','none');
    const header=(await panel.locator('.guest-checkout-banner').boundingBox())!, layout=(await panel.boundingBox())!;
    expect(Math.abs(header.width-(layout.width-2))).toBeLessThanOrEqual(1);
    await expectFullBleedCheckoutRail(page,page.locator(".guest-checkout-page > .container"),panel);
    if(width>=768){
      await expectCheckoutContentMeasure(panel.locator("#guest-order-form"),520);
      await expectCheckoutContentMeasure(panel.locator(".guest-summary"),560);
      const form=(await panel.locator('#guest-order-form').boundingBox())!,order=(await panel.locator('.guest-summary').boundingBox())!;
      expect(Math.abs(form.width-order.width)).toBeLessThanOrEqual(1);
      if(width>=960) expect(Math.abs(form.x+form.width-order.x)).toBeLessThanOrEqual(1);
      else {
        expect(Math.abs(form.x-order.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(form.y+form.height-order.y)).toBeLessThanOrEqual(1);
      }
      const confirm=(await submit.boundingBox())!;
      expect(confirm.width).toBeLessThanOrEqual(Math.min(320,order.width*.5)+1);
      expect(Math.abs((confirm.x+confirm.width/2)-(order.x+order.width/2))).toBeLessThanOrEqual(2);
      expect(confirm.height).toBeGreaterThanOrEqual(44);
    }
  }
  await expect(panel.getByLabel('Tên người nhận')).toHaveCount(0);
  await page.screenshot({path:test.info().outputPath('pickup.png')});
  await panel.getByRole('radio',{name:/DOP giao hàng/}).check();
  await expect(submit).toBeDisabled();
  await panel.getByLabel('Tên người nhận').fill('Khách QA');
  await panel.getByRole('radio',{name:'Tầng 14',exact:true}).check();
  await expect(submit).toBeEnabled();
  await panel.getByLabel('Số điện thoại').fill('abc');await expect(submit).toBeDisabled();
  await panel.getByLabel('Số điện thoại').fill('');
  await panel.getByLabel('Ghi chú').fill('Bàn QA');
  await expect(submit).toBeEnabled();
  await page.screenshot({path:test.info().outputPath('delivery.png')});
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await submit.click();await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  expect(requests).toHaveLength(1);expect(requests[0].delivery).toEqual({method:'delivery',name:'Khách QA',phone:'',floor:'14',note:'Bàn QA'});
  const remaining=await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]'));
  expect(remaining.map((r:any)=>r.productId)).toEqual(['guest-other']);
  await page.screenshot({path:test.info().outputPath('success.png')});
 });
 test('unknown pickup result retries same capability and retains unchecked basket',async({page})=>{
  const requests=await fixture(page,false,true);await enter(page,version,origin);
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
  await page.reload();await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
  await page.getByRole('button',{name:'Kiểm tra lại đơn'}).click();
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  expect(requests).toHaveLength(2);expect(requests[0]).toEqual(requests[1]);expect(requests[0].delivery).toEqual({method:'pickup'});
  await page.reload();await expect(page.getByText('guest-order-demo-1234',{exact:true})).toBeVisible();
 });
 test('cancelled replay keeps basket and requires a new reviewed attempt',async({page})=>{
  const requests=await fixture(page,false,true,true);
  await enter(page,version,origin);
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  await page.getByRole('button',{name:'Kiểm tra lại đơn'}).click();
  await expect(page.locator('.guest-checkout-layout').getByRole('alert')).toContainText('đã bị hủy');
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]'))).toHaveLength(2);
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  await expect.poll(()=>requests.length).toBe(3);
  expect(requests[1]).toEqual(requests[0]);
  expect(requests[2].key).not.toBe(requests[0].key);
 });
 for(const trigger of ['manual','reconnect'])test('confirmed receipt '+trigger+' refresh shows server cancellation without collecting COD',async({page})=>{
  let status='pending';
  const requests=await fixture(page,false,false,false,()=>status);
  await enter(page,version,origin);
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  await expect(page.getByText(/Có thể tự hủy nếu chưa xác nhận/)).toBeVisible();
  // Reconnect after the order expires while the browser was offline.
  if(trigger==='reconnect')await page.context().setOffline(true);
  status='cancelled';
  if(trigger==='reconnect')await page.context().setOffline(false);
  else await page.getByRole('button',{name:'Kiểm tra trạng thái'}).click();
  await expect(page.getByRole('heading',{name:'Đơn đã bị hủy'})).toBeVisible();
  await page.screenshot({path:test.info().outputPath('expired-receipt.png')});
  await expect(page.getByText('Tổng thanh toán khi nhận:',{exact:false})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toHaveCount(0);
  expect(requests).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Đơn đã bị hủy'})).toBeVisible();
 });
 test('linked store cannot be sent through DOP guest fulfillment',async({page})=>{
  const requests=await fixture(page,true);await enter(page,version,origin);
  await expect(page.getByRole('heading',{name:'Món từ gian hàng liên kết'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng'})).toHaveCount(0);
  expect(requests).toHaveLength(0);
 });
});


test('V1 guest mobile checkout gives two product images breathing room',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const requests=await fixture(page,false,false,false,undefined,true);
  await enter(page,'v1',targets[0]!.origin);
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
  const rows=page.locator('.guest-items li .transaction-product-thumb');
  await expect(rows).toHaveCount(2);
  await expectVerticalRowGap(rows,16);
  await expect(page.locator('.guest-v1-rail-amount strong')).toHaveText('36.000đ');
  expect(requests).toHaveLength(0);
});
