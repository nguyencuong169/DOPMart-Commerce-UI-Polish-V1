import { expect, test, type Page } from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {enter,guestPartner,targets} from './guestCheckoutTargets';
import { expectFullBleedCheckoutRail, expectCheckoutContentMeasure, expectVerticalRowGap, expectJoinedDisclosure } from './visualFixture';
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

test('V1 checkout entry has a desktop breadcrumb outside the semantic guest card, hidden on mobile', async ({page}) => {
  await fixture(page);
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'v1','');
  const entry=page.locator('.guest-checkout-page');
  const card=entry.locator('.guest-checkout-layout');
  const breadcrumb=entry.locator('.container > nav[aria-label="Đường dẫn"]');
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng'})).toBeEnabled();
  await expect(breadcrumb).toBeVisible();
  await expect(breadcrumb.getByRole('link',{name:'Giỏ hàng'})).toHaveAttribute('href','/cart');
  await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText('Thanh toán');
  async function checkSurface(){
    const colors=await entry.evaluate(el=>{
      const probe=document.createElement('div'); el.append(probe);
      const token=(value:string)=>{probe.style.backgroundColor='var('+value+')';return getComputedStyle(probe).backgroundColor;};
      const out={canvas:getComputedStyle(el).backgroundColor,expectedCanvas:token('--bg-canvas'),
        surface:getComputedStyle(el.querySelector('.guest-checkout-layout')!).backgroundColor,expectedSurface:token('--bg-surface')};
      probe.remove();return out;
    });
    expect(colors.canvas).toBe((page.viewportSize()?.width??1440)<768?colors.expectedSurface:colors.expectedCanvas);
    expect(colors.surface).toBe(colors.expectedSurface);
  }
  await checkSurface();
  const nav=(await breadcrumb.boundingBox())!, panel=(await card.boundingBox())!;
  const top=(await entry.boundingBox())!.y;
  const stepsBox=(await entry.getByRole('navigation',{name:'Tiến trình đặt hàng'}).boundingBox())!;
  // Breadcrumb belongs outside the checkout workspace, with the shared page
  // entry measure and equal compact gaps above and below the breadcrumb.
  expect(Math.abs(nav.y-top-8)).toBeLessThanOrEqual(1);
  expect(Math.abs(stepsBox.y-nav.y-nav.height-8)).toBeLessThanOrEqual(1);
  expect(Math.abs(nav.x-panel.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(nav.width-panel.width)).toBeLessThanOrEqual(1);
  expect(nav.y+nav.height).toBeLessThanOrEqual(panel.y);
  for(const width of [390,320]){
    await page.setViewportSize({width,height:844});
    await expect(breadcrumb).toBeHidden();
    await checkSurface();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});

test('V1 guest checkout recovery stays full width and does not mark an unknown order complete',async({page})=>{
  await fixture(page,false,true);
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'v1','');
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  await expect(page.getByRole('button',{name:'Kiểm tra lại đơn'})).toBeVisible();
  const entry=page.locator('.guest-checkout-page');
  const breadcrumb=entry.locator('.container > nav[aria-label="Đường dẫn"]');
  const card=entry.locator('.guest-checkout-success');
  const steps=entry.getByRole('navigation',{name:'Tiến trình đặt hàng'});
  await expect(steps.locator('[aria-current="step"]')).toContainText('Thanh toán');
  await expect(breadcrumb).toBeVisible();
  const nav=(await breadcrumb.boundingBox())!, panel=(await card.boundingBox())!;
  const top=(await entry.boundingBox())!.y;
  const stepsBox=(await entry.getByRole('navigation',{name:'Tiến trình đặt hàng'}).boundingBox())!;
  // Breadcrumb belongs outside the checkout workspace, with the shared page
  // entry measure and equal compact gaps above and below the breadcrumb.
  expect(Math.abs(nav.y-top-8)).toBeLessThanOrEqual(1);
  expect(Math.abs(stepsBox.y-nav.y-nav.height-8)).toBeLessThanOrEqual(1);
  expect(Math.abs(nav.x-panel.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(nav.width-panel.width)).toBeLessThanOrEqual(1);
  expect(nav.y+nav.height).toBeLessThanOrEqual(panel.y);
  await page.setViewportSize({width:390,height:844});
  const mobile=(await card.boundingBox())!;
  expect(Math.abs(mobile.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(mobile.width-390)).toBeLessThanOrEqual(1);
  await expect(breadcrumb).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('V1 guest checkout keeps the same full-bleed workspace through confirmation',async({page})=>{
  const requests=await fixture(page);
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'v1','');
  const entry=page.locator('.guest-checkout-page'),steps=entry.getByRole('navigation',{name:'Tiến trình đặt hàng'});
  const form=entry.locator('.guest-checkout-layout');
  const widthByViewport=new Map<number,{x:number;width:number}>();
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    const box=(await form.boundingBox())!;
    widthByViewport.set(width,{x:box.x,width:box.width});
    await page.screenshot({path:test.info().outputPath("guest-form-"+width+".png"),animations:"disabled"});
  }
  await expect(steps.locator('[aria-current="step"]')).toContainText('Thanh toán');
  await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  await expect(page).toHaveURL(/\/checkout(?:\?.*)?$/);
  await expect(steps.locator('[aria-current="step"]')).toContainText('Hoàn tất');
  await expect(steps.locator('.step-complete')).toHaveCount(2);
  const receipt=entry.locator('.guest-checkout-success');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    const box=(await receipt.boundingBox())!,nav=(await steps.boundingBox())!,baseline=widthByViewport.get(width)!;
    expect(Math.abs(box.x-baseline.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.width-baseline.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(nav.x-box.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(nav.width-box.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(nav.y+nav.height-box.y)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await expect(receipt.getByText('guest-order-demo-1234',{exact:true})).toBeVisible();
  }
  expect(requests).toHaveLength(1);
});

test('V1 guest success and unresolved checkout fill available height without hiding actions',async({page})=>{
  const requests=await fixture(page,false,true);
  const entry=page.locator('.guest-checkout-page'),card=entry.locator('.guest-checkout-success');
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'v1','');
  await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  const retry=page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true});
  await expect(retry).toBeVisible();
  async function check(label:string){
    for(const width of [1440,390,320]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>window.scrollTo(0,0));
      const m=await card.evaluate(el=>{
        const main=el.closest('.guest-checkout-page')!,rect=el.getBoundingClientRect(),outer=main.getBoundingClientRect();
        const pad=parseFloat(getComputedStyle(main).paddingBottom);
        const footer=document.querySelector('.site-footer'),dock=document.querySelector('.mobile-bnav');
        const dockVisible=dock&&getComputedStyle(dock).display!=='none';
        return {cardBottom:rect.bottom,mainBottom:outer.bottom,pad,footerTop:footer?.getBoundingClientRect().top,
          dockTop:dockVisible?dock!.getBoundingClientRect().top:null,viewport:innerHeight,scroll:document.documentElement.scrollHeight};
      });
      console.log('guest-height',label,width,JSON.stringify(m));
      await page.screenshot({path:test.info().outputPath('guest-'+label+'-'+width+'.png'),animations:'disabled'});
      expect(Math.abs(m.cardBottom-(m.mainBottom-m.pad))).toBeLessThanOrEqual(2);
      if(width>=768)expect(m.mainBottom-m.cardBottom).toBeLessThanOrEqual(24);
      else if(m.dockTop!==null&&m.cardBottom<=m.viewport) {
        expect(Math.abs(m.cardBottom-m.dockTop)).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
  await check('unknown');
  await retry.click();
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  await check('receipt');
  await page.setViewportSize({width:320,height:640});
  const browse=page.getByRole('button',{name:'Tiếp tục mua sắm'});
  await browse.scrollIntoViewIfNeeded();await expect(browse).toBeInViewport();
  const box=(await browse.boundingBox())!,dock=(await page.locator('.mobile-bnav').boundingBox())!;
  expect(box.y+box.height).toBeLessThanOrEqual(dock.y+1);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  const last=(await page.getByRole('button',{name:'Về giỏ hàng',exact:true}).boundingBox())!;
  expect(last.y+last.height).toBeLessThanOrEqual(dock.y+1);
  const end=(await card.boundingBox())!;
  expect(Math.abs(end.y+end.height-dock.y)).toBeLessThanOrEqual(1);
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
});

test('V1 guest receipt and recovery use one title, accessible compact copy, and clear amount/action hierarchy',async({page})=>{
  const requests=await fixture(page,false,true);
  await page.setViewportSize({width:1440,height:900});
  await enter(page,'v1','');
  const shell=page.locator('.guest-checkout-page');
  await expect(shell.locator('.guest-checkout-main h2.dop-checkout-desktop-heading').first().locator('.guest-section-icon')).toBeVisible();
  await expect(shell.locator('.guest-checkout-main h2 .guest-step')).toHaveCount(0);
  await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  const result=shell.locator('.guest-checkout-success');
  const retry=page.getByRole('button',{name:'Kiểm tra lại đơn'});
  await expect(retry).toBeEnabled();
  await expect(result.locator('.guest-kicker')).toHaveCount(0);
  await expect(result.locator('.guest-recovery-mark svg')).toBeVisible();
  await expect(result.getByRole('heading',{level:1})).toHaveCount(1);
  await retry.click();
  await expect(result.getByRole('heading',{name:'Đã nhận đơn của bạn!',exact:true})).toBeVisible();
  await expect(result.locator('.guest-kicker')).toHaveCount(0);
  const copy=result.getByRole('button',{name:'Sao chép',exact:true});
  await expect(copy).toHaveAttribute('data-width-contract','icon');
  const code=result.locator('.guest-receipt-code strong'),amount=result.locator('.guest-receipt-total strong');
  await expect(code).toHaveText('guest-order-demo-1234');await expect(amount).toHaveText('24.000đ');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    const c=(await copy.boundingBox())!,id=(await code.boundingBox())!,money=(await amount.boundingBox())!;
    expect(Math.abs(c.width-44)).toBeLessThanOrEqual(1);expect(Math.abs(c.height-44)).toBeLessThanOrEqual(1);
    expect(id.x+id.width).toBeLessThanOrEqual(c.x+1);
    const fontsize=await amount.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));
    expect(fontsize).toBeGreaterThanOrEqual(18);
    expect(money.y).toBeLessThan((await result.getByRole('button',{name:'Tiếp tục mua sắm'}).boundingBox())!.y);
    await expect(result.locator('.guest-receipt-state svg')).toBeVisible();
    const main=result.getByRole('button',{name:'Tiếp tục mua sắm'}),back=result.getByRole('button',{name:'Về giỏ hàng'});
    await expect(main).toHaveCSS('gap','6px');
    await expect(result.getByRole('button',{name:'Kiểm tra trạng thái'})).toHaveCSS('border-top-color','rgba(0, 0, 0, 0)');
    const a=(await main.boundingBox())!,b=(await back.boundingBox())!;
    if(width>=390){expect(Math.abs(a.y-b.y)).toBeLessThanOrEqual(1);expect(a.x).toBeGreaterThan(b.x);}
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  expect(requests[0]).toEqual(requests[1]);expect(requests).toHaveLength(2);
});


for(const width of [320,390])test('V1 guest disclosures are one contiguous card '+width,async({page})=>{
  await page.setViewportSize({width,height:900});await fixture(page);await enter(page,'v1',targets[0]!.origin);
  await expectJoinedDisclosure(page,'guest-method-panel');
  await expectJoinedDisclosure(page,'guest-products-panel');
  await page.getByRole('radio',{name:/DOP giao hàng/}).check();
  await expectJoinedDisclosure(page,'guest-delivery-panel');
  await page.locator('#guest-payment-panel-toggle').click();
  await expectJoinedDisclosure(page,'guest-payment-panel');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
