import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { semanticColor, expectFullBleedCheckoutRail, expectCheckoutContentMeasure, expandCheckoutPanel, expectVerticalRowGap } from './visualFixture';

const catalog = [
  {id:'sku-07617',name:'Red Bull Extra',price:11200,unit:'Lon 250ml',category:'drinks',imagePath:'uploads/products/sku-07617/packshot.webp',qty:2},
  {id:'sku-00058',name:'TH true MILK không đường',price:11500,unit:'Hộp 180ml',category:'drinks',imagePath:'uploads/products/sku-00058/box.webp',qty:1},
  {id:'sku-00341',name:'Lotte Xylitol chanh bạc hà',price:30600,unit:'Hũ 55.1g',category:'candy',imagePath:'uploads/products/sku-00341/studio-product.webp',qty:1}
].map(p=>({...p,active:true,inventory:{quantity:30,availableQuantity:30}}));
const subtotal=catalog.reduce((sum,p)=>sum+p.qty*p.price,0);
async function setup(page:Page, balance=100_000, limited=false) {
 const requests:any[]=[];
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-checkout-workspace'));
 for(const product of catalog)await page.route('**/'+product.imagePath+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+product.imagePath,import.meta.url))}));
 await page.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   let json:unknown=[];
   if(path==='/api/commerce/profile')json={id:'fixture-customer',name:'Nguyễn Minh Anh',email:'fixture@example.test',phone:'0900000000'};
   if(path==='/api/commerce/addresses')json=[{id:'office',recipient:'Nguyễn Minh Anh',phone:'0900000000',address:'Bàn A12 · Tầng 3'}];
   if(path==='/api/products')json=catalog;
   if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'},{id:'candy',name:'Kẹo'}];
   if(path==='/api/commerce/cart')json=catalog.map(product=>({productId:product.id,quantity:product.qty,unitName:product.unit,unitPrice:product.price,availableUnitStock:30,product}));
   if(path==='/api/commerce/quote'){
     const b=route.request().postDataJSON();requests.push(b);
     if(b.usePrepaid){expect(b.autoVoucher).toBe(false);expect(b.code).toBeUndefined();expect(b.sellerVoucherCodes).toBeUndefined();}
     const discount=b.code==='ONCE12K'?12000:b.autoVoucher||b.code==='DOP5K'?5000:0;
     const total=subtotal-discount,applied=b.usePrepaid?Math.min(balance,total):0;
     json={subtotal,shippingFee:0,shippingDiscount:0,merchandiseDiscount:discount,discount,total,appliedVoucherCode:discount===12000?'ONCE12K':discount?'DOP5K':null,
       ...(limited&&b.includeVoucherRecommendation?{voucherRecommendation:{code:'ONCE12K',discount:12000,total:subtotal-12000,requiresConfirmation:true}}:{}),
       reviewToken:'qa-'+total+'-'+applied,amountDue:total-applied,prepaid:{balance,eligible:total,applied,remaining:balance-applied}};
   }
   await route.fulfill({json});
 });
 return requests;
}

for(const width of [320,390,768,1024,1366,1440,1920]){
 test('V1 checkout two-panel workspace '+width,async({page})=>{
   await page.setViewportSize({width,height:width===1366?768:900});
   const requests=await setup(page);
   await page.goto('/checkout?ui=v1');
   await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');
   await page.locator('#chk-name').fill('Nguyễn Minh Anh');
   await page.locator('#chk-phone').fill('0900000000');
   await page.locator('#chk-street').fill('Bàn A12 · Tầng 3');
   await page.locator('#chk-street').blur();
   await expect(page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
   const before=!!process.env.CHECKOUT_BASELINE;
   if(!before){await expandCheckoutPanel(page,'checkout-payment-panel');await expandCheckoutPanel(page,'checkout-voucher-panel');}
   const gift=page.getByRole(before?'checkbox':'radio',{name:'Dùng số dư Thẻ DOP Mart'});
   if(!before){
     await expect(gift).toBeChecked();
     await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
     await expect(page.locator('#checkout-voucher')).toHaveCount(0);
     await page.getByRole('radio',{name:'COD và voucher'}).check();
   }
   await expect(gift).not.toBeChecked();
   const snapshot=async(name:string)=>{
     if(!process.env.CHECKOUT_SHOTS||![390,1440].includes(width))return;
     await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
     await page.evaluate(()=>scrollTo(0,0));
     await page.screenshot({path:process.env.CHECKOUT_SHOTS+'/'+name+'-'+width+'.png',fullPage:true,animations:'disabled'});
   };
   await expect(page.locator('.checkout25-voucher-status').filter({hasText:'Tự động áp dụng DOP5K'})).toContainText('DOP5K · giảm 5.000đ');
   await snapshot('voucher');
   const order=page.getByRole('complementary',{name:'Đơn hàng của bạn'});
   await expect(order.locator('.checkout25-order-item')).toHaveCount(3);
   if(!before){
     const art=order.locator('.checkout25-order-image img[data-photo-calibrated][data-loaded]').first();
     await expect(art).toBeVisible();
     await expect(art).toHaveCSS('filter',/drop-shadow/);
     const first = order.locator('.checkout25-order-item').first();
     const calc = first.locator('.checkout-line-calculation:visible');
     await expect(calc).toHaveCount(1);
     await expect(calc).toHaveText('11.200đ × 2 =');
     await expect(first.locator('.checkout25-order-price')).toHaveText('22.400đ');
     await expect(first.locator('button')).toHaveCount(0);
     const bounds=await first.boundingBox(), amount=await first.locator('.checkout25-order-price').boundingBox();
     expect(amount!.x+amount!.width).toBeLessThanOrEqual(bounds!.x+bounds!.width+1);
   }
   if(!before){
     await semanticColor(page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}),'background-color','--cta-primary-bg');
     await semanticColor(page.locator('.checkout-v1-tender[data-selected="true"]'),'background-color','--selection-bg');
     const form=page.locator('.checkout-v1-workspace');
     await expect(form.getByRole('heading',{name:'Thông tin giao hàng'})).toBeVisible();
     await expect(form.getByRole('heading',{name:'Phương thức thanh toán'})).toBeVisible();
     // Section headers must read as a higher tier than form elements; the
     // selected tender remains unique.
     for(const heading of ['Thông tin giao hàng','Phương thức thanh toán','Voucher']){
       const title=form.getByRole('heading',{name:heading,exact:true});
       await expect(title).toHaveCSS('font-size',(width<768?18:20)+'px');
       await expect(title).toHaveCSS('font-weight','800');
     }
     await expect(form.locator('.checkout-v1-tender[data-selected="true"]')).toHaveCount(1);
     await expect(form.getByRole('radio')).toHaveCount(2);
     await expect(order.getByRole('radio')).toHaveCount(0);
     for(const prop of ['padding-top','border-top-left-radius','background-color']){
       expect(await form.evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),prop)).toEqual(await order.evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),prop))
     }
     const stepHeader=page.locator('#checkout-view .purchase-page-header');
     const workspace=page.locator('#checkout-view .purchase-layout');
     await expect(stepHeader).toHaveCount(1);
     await expect(stepHeader).toHaveCSS('margin-bottom','0px');
     await expect(workspace).toHaveCSS('gap','0px');
     await expect(form).toHaveCSS('box-shadow','none');
     await expect(order).toHaveCSS('box-shadow','none');
     if(width<960)await expect(order).toHaveCSS('border-top-width','1px');
     else await expect(form).toHaveCSS('border-right-width','1px');
     const h=(await stepHeader.boundingBox())!,w=(await workspace.boundingBox())!;
     expect(Math.abs(h.y+h.height-w.y)).toBeLessThanOrEqual(1);
     expect(Math.abs(h.x-w.x)).toBeLessThanOrEqual(1);
     expect(Math.abs(h.width-w.width)).toBeLessThanOrEqual(1);
     await expectFullBleedCheckoutRail(page,page.locator("#checkout-view > .container"),workspace);
     if(width>=768){await expectCheckoutContentMeasure(form,560);await expectCheckoutContentMeasure(order,640);}
     const f=(await form.boundingBox())!,o=(await order.boundingBox())!;
     const thumb=order.locator('.checkout25-order-image').first();
     await expect(thumb).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
     await expect(thumb).toHaveCSS('padding','0px');
     await expect(thumb).toHaveCSS('width',width<768?'64px':'72px');
     const cta=order.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
     const rail=order.locator('.purchase-action-bar');
     if(width>=768){
       const a=(await cta.boundingBox())!,r=(await rail.boundingBox())!;
       const amount=rail.locator('.purchase-rail-amount');
       await expect(amount).toBeVisible();
       await expect(order.locator('.summary-total-row')).toBeHidden();
       const money=(await amount.boundingBox())!;
       expect(a.width).toBeLessThanOrEqual(Math.min(320,r.width*.5)+1);
       expect(a.width).toBeLessThan(r.width);
       expect(a.height).toBeGreaterThanOrEqual(44);
       expect(a.x).toBeGreaterThanOrEqual(money.x+money.width);
       expect(Math.abs(a.y+a.height/2-money.y-money.height/2)).toBeLessThanOrEqual(2);
       expect(Math.abs(a.x+a.width-r.x-r.width)).toBeLessThanOrEqual(2);
     }
     if(width>=960){
       expect(Math.abs(o.x-f.x-f.width)).toBeLessThanOrEqual(1);expect(Math.abs(o.y-f.y)).toBeLessThanOrEqual(1);
       expect(Math.abs(f.width-o.width)).toBeLessThanOrEqual(1);
       await expect(order.locator('.checkout25-order-item').first().locator('.checkout25-order-price')).toHaveText('22.400đ');
       const options=form.locator('.checkout-v1-tender');
       const option1=(await options.nth(0).boundingBox())!,option2=(await options.nth(1).boundingBox())!;
       expect(Math.abs(option1.width-option2.width)).toBeLessThanOrEqual(1);
       expect(Math.abs(option1.height-option2.height)).toBeLessThanOrEqual(1);
       expect(option1.height).toBeGreaterThanOrEqual(44);
       const voucherInput=(await form.locator('#checkout-voucher').boundingBox())!;
       const apply=(await form.getByRole('button',{name:'Áp dụng',exact:true}).boundingBox())!;
       expect(Math.abs(voucherInput.height-apply.height)).toBeLessThanOrEqual(1);
       if(width>=1200){
         expect(Math.abs(option1.y-option2.y)).toBeLessThanOrEqual(1);
         await expect(order.locator('.checkout-v1-line-calc').first()).toBeVisible();
         await expect(order.locator('.checkout-v1-line-calc').first()).toHaveText('11.200đ × 2 =');
         await expect(order.locator('.checkout-v1-compact-qty').first()).toBeHidden();
       }
     }
     else {expect(Math.abs(o.x-f.x)).toBeLessThanOrEqual(1);expect(Math.abs(o.y-f.y-f.height)).toBeLessThanOrEqual(1)}
     if(width===1366){
       await page.evaluate(()=>scrollTo(0,0));
       const action=(await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).boundingBox())!;
       expect(action.y+action.height).toBeLessThanOrEqual(768);
     }
   }
   await gift.check();
   await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
   await expect(page.locator('#checkout-voucher')).toHaveCount(0);
   await expect(page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toHaveCount(1);
   if(!before && [1366,1440].includes(width)){
     await page.evaluate(()=>scrollTo(0,0));
     const action=(await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).boundingBox())!;
     expect(action.y+action.height).toBeLessThanOrEqual(width===1366?768:900);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await snapshot('gift');
   if(before)await gift.uncheck();else await page.getByRole('radio',{name:'COD và voucher'}).check();
   await expect(page.locator('.purchase-rail-amount strong')).toHaveText((subtotal-5000).toLocaleString('vi-VN')+'đ');
   expect(requests.some(r=>r.usePrepaid)).toBe(true);
   expect(requests.some(r=>r.autoVoucher&&!r.usePrepaid)).toBe(true);
 });
}
test('V1 no balance remains ordinary COD, no fake chooser',async({page})=>{
 await setup(page,0);await page.goto('/checkout?ui=v1');
 await expandCheckoutPanel(page,'checkout-payment-panel');await expandCheckoutPanel(page,'checkout-voucher-panel');
 await expect(page.locator('.checkout-v1-tender-static')).toBeVisible();
 await expect(page.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'})).toHaveCount(0);
 await expect(page.locator('#checkout-voucher')).toBeVisible();
});

for (const width of [320,390,1024,1440,1920]) {
  test('V1 cart payment action '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    await setup(page);
    await page.goto('/cart?ui=v1');
    const summary=page.getByRole('complementary',{name:'Tóm tắt đơn hàng'});
    const action=summary.getByRole('button',{name:/^Thanh toán/});
    await expect(action).toBeEnabled();
    if(process.env.CHECKOUT_SHOTS && [390,1440].includes(width)){
      await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
      await page.screenshot({path:process.env.CHECKOUT_SHOTS+'/cart-'+width+'.png',fullPage:true,animations:'disabled'});
    }
    if(process.env.CTA_BASELINE)return;
    await semanticColor(action,'background-color','--cta-primary-bg');
    const thumb=page.locator('.cart25-image').first();
    await expect(thumb).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(thumb).toHaveCSS('padding','0px');
    const size=(await thumb.boundingBox())!;
    expect(size.width).toBeGreaterThanOrEqual(width<768?78:width<1200?76:88);
    expect(Math.abs(size.width-size.height)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    const a=(await action.boundingBox())!;
    const rail=(await summary.locator('.purchase-action-bar').boundingBox())!;
    expect(a.height).toBeGreaterThanOrEqual(44);
    if(width<768){
      await expect(summary.locator('.purchase-estimate')).toBeHidden();
      await expect(summary.locator('.purchase-rail-amount strong')).toHaveText('64.500đ');
      const first=page.locator('.cart25-row').first().locator('.cart25-mobile-price');
      await expect(first).toBeVisible();
      await expect(first.locator('small')).toHaveText('11.200đ × 2 =');
      await expect(first.locator('strong')).toHaveText('22.400đ');
      await expect(page.locator('.cart25-row').nth(1).locator('.cart25-mobile-price strong')).toHaveText('11.500đ');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    if(width>=768){
      expect(a.width).toBeLessThanOrEqual(Math.min(320,rail.width*.5)+1);
      expect(a.width).toBeLessThan(rail.width);
      await expect(summary.locator('.purchase-rail-amount')).toBeVisible();
      await expect(summary.locator('.purchase-estimate')).toBeHidden();
    }
    await page.getByRole('checkbox',{name:/Chọn tất cả/}).uncheck();
    await expect(action).toBeDisabled();
    await page.getByRole('checkbox',{name:/Chọn tất cả/}).check();
    await expect(action).toBeEnabled();
    await action.focus();
    await expect(action).toBeFocused();
    await action.press('Enter');
    await expect(page).toHaveURL(/checkout/);
  });
}

test('V1 personal checkout saved address uses common select',async({page})=>{
 await page.setViewportSize({width:390,height:900});await setup(page);
 await page.goto('/checkout?ui=v1');
 const dropdown=page.getByRole('button',{name:/^Địa chỉ đã lưu:/});
 await dropdown.click();
 await page.getByRole('option',{name:'Bàn A12 · Tầng 3'}).click();
 await expect(page.locator('#chk-name')).toHaveValue('Nguyễn Minh Anh');
 await expect(page.locator('#chk-street')).toHaveValue('Bàn A12 · Tầng 3');
 await expect(dropdown).toHaveAccessibleName(/Bàn A12/);
});

for(const {width,height} of [{width:1366,height:768},{width:1024,height:600}]) test('V1 short desktop keeps pending and quoted totals with CTA '+width,async({page})=>{
  await page.setViewportSize({width,height});
  await setup(page);
  let quoteAvailable=false;
  await page.route('**/api/commerce/quote',route=>quoteAvailable?route.fallback():route.fulfill({status:503,json:{message:'Thử lại'}}));
  await page.goto('/checkout?ui=v1');
  const summary=page.getByRole('complementary',{name:'Đơn hàng của bạn'});
  const rail=summary.locator('.purchase-action-bar');
  const body=summary.locator('.checkout-v1-summary-body');
  await expect(rail.locator('.purchase-rail-amount')).toContainText('Tạm tính');
  await expect(rail.locator('.purchase-rail-amount strong')).toHaveText('64.500đ');
  if(process.env.AUDIT_SHOTS)await page.screenshot({path:test.info().outputPath('pending.png'),animations:'disabled'});
  await expect(summary.locator('.purchase-estimate')).toBeHidden();
  await expect(body).toHaveCSS('overflow-y','auto');
  expect(await body.evaluate(e=>e.scrollHeight>e.clientHeight)).toBe(true);
  await expect(body).toHaveAttribute('tabindex','0');
  await expect(body).toHaveAccessibleName('Chi tiết đơn hàng và ưu đãi');
  await body.focus();
  await expect(body).toBeFocused();
  await body.evaluate(e=>{e.scrollTop=0});
  await page.keyboard.press('ArrowDown');
  await expect.poll(()=>body.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  function visibleInViewport(){return rail.evaluate(el=>{const r=el.getBoundingClientRect();return r.y>=0&&r.bottom<=innerHeight+1})}
  await expect.poll(visibleInViewport).toBe(true);
  const retry=summary.getByRole('button',{name:'Kiểm tra tổng tiền'});
  await retry.scrollIntoViewIfNeeded();
  await expect(retry).toBeInViewport();
  const retryRect=await retry.boundingBox();
  expect(await retry.evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})).toBe(true);
  expect(retryRect).not.toBeNull();
  await expect.poll(visibleInViewport).toBe(true);
  await expect(summary.locator('.purchase-summary-foot')).toBeInViewport();
  quoteAvailable=true;
  await page.locator('#chk-name').fill('Nguyễn Minh Anh');
  await page.locator('#chk-phone').fill('0900000000');
  await page.locator('#chk-street').fill('Bàn A12 · Tầng 3');
  await page.locator('#chk-street').blur();
  if(await retry.isVisible()&&await retry.isEnabled())await retry.click();
  await expect(summary.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
  await expect(rail.locator('strong')).toHaveText('0đ');
  await expect(rail.locator('.purchase-rail-amount')).not.toContainText('Tạm tính');
  await page.getByRole('radio',{name:'COD và voucher'}).check();
  await expect(rail.locator('strong')).toHaveText('59.500đ');
  await page.evaluate(()=>scrollTo(0,0));
  await expect.poll(visibleInViewport).toBe(true);
});

test('V1 limited voucher is a suggestion until clicked, then can be removed without silently reapplying',async({page})=>{
 const req=await setup(page,100000,true);
 await page.goto('/checkout?ui=v1');
 await expandCheckoutPanel(page,'checkout-payment-panel');
 await expect(page.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'})).toBeChecked();
 await page.getByRole('radio',{name:'COD và voucher'}).check();
 await expandCheckoutPanel(page,'checkout-voucher-panel');
 await expect(page.getByText('Tự động áp dụng DOP5K')).toBeVisible();
 await expect(page.getByRole('button',{name:'Dùng mã này'})).toBeVisible();
 expect(req.some(r=>r.code==='ONCE12K')).toBe(false);
 await page.getByRole('button',{name:'Dùng mã này'}).click();
 await expect(page.getByText('Đã áp dụng ONCE12K')).toBeVisible();
 expect(req.at(-1).code).toBe('ONCE12K');
 await page.getByRole('button',{name:'Xóa mã'}).click();
 await expect(page.locator('#checkout-voucher')).toHaveValue('');
 await expect(page.getByRole('button',{name:'Dùng mã này'})).toHaveCount(0);
 expect(req.at(-1).autoVoucher).toBe(false);
});

for(const width of [320,390]) test('V1 mobile compact order review keeps a single authoritative amount at '+width,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await setup(page);
  let quoteAvailable=false, orderWrites=0;
  await page.route('**/api/commerce/quote',route=>quoteAvailable?route.fallback():route.fulfill({status:503,json:{message:'Thử lại'}}));
  await page.route('**/api/commerce/checkout',route=>{orderWrites++;return route.fulfill({status:500,json:{message:'Không đặt trong kiểm thử review'}});});
  await page.goto('/checkout?ui=v1');
  const summary=page.getByRole('complementary',{name:'Đơn hàng của bạn'});
  const review=summary.getByRole('button',{name:/Xem đơn • 4 sản phẩm/});
  const cta=summary.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  const heading=summary.getByRole('button',{name:'Đơn hàng của bạn',exact:true});
  await page.locator('#chk-name').fill('Nguyễn Minh Anh');
  await page.locator('#chk-phone').fill('0900000000');
  await page.locator('#chk-street').fill('Bàn A12 · Tầng 3');
  await page.locator('#chk-street').blur();
  await expect(review).toHaveAccessibleName(/Tạm tính: 64.500đ/);
  await expect(review).toContainText('4 món');
  await expect(cta).toBeDisabled();
  await page.evaluate(()=>scrollTo(0,0));
  await expect(review).toBeInViewport();
  await expect(cta).toBeInViewport();
  expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await review.click();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const retry=summary.getByRole('button',{name:'Kiểm tra tổng tiền'});
  quoteAvailable=true;
  if(await retry.isEnabled())await retry.click();
  await expect(cta).toBeEnabled();
  await expect(review).toHaveAccessibleName(/Không thu COD: 0đ/);
  await expandCheckoutPanel(page,'checkout-payment-panel');
  await page.getByRole('radio',{name:'COD và voucher'}).check();
  await expect(review).toHaveAccessibleName(/Tổng thanh toán: 59.500đ/);
  const reviewMoney = await review.locator('strong').boundingBox();
  const reviewCount = await review.locator('.checkout-v1-rail-count').boundingBox();
  expect(Math.abs(reviewMoney!.y+reviewMoney!.height/2-reviewCount!.y-reviewCount!.height/2)).toBeLessThanOrEqual(3);
  expect(await review.locator('strong').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getClientRects().length;})).toBe(1);
  await expect(summary.locator('.summary-total-row')).toBeHidden();
  await expect(summary.locator('.checkout25-order-item')).toHaveCount(3);
  if(process.env.CHECKOUT_COMPACT_SHOTS){
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:process.env.CHECKOUT_COMPACT_SHOTS+'/checkout-'+width+'.png',animations:'disabled'});
    await review.click();
    await page.screenshot({path:process.env.CHECKOUT_COMPACT_SHOTS+'/checkout-review-'+width+'.png',animations:'disabled'});
  }
  await expandCheckoutPanel(page,'checkout-payment-panel');
  await page.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'}).check();
  await expect(review).toHaveAccessibleName(/Không thu COD: 0đ/);
  await expect(cta).toBeEnabled();
  await review.focus();
  await review.press('Enter');
  await expect(heading).toBeFocused();
  await expect(summary.getByTestId('prepaid-applied')).toBeVisible();
  expect(orderWrites).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:1440,height:900});
  await expect(review).toHaveCount(0);
  await expect(summary.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  await expect(cta).toBeEnabled();
});

for (const width of [1440,1920]) {
  test('V1 cart to checkout keeps the same full-bleed rail '+width,async({page})=>{
    await page.setViewportSize({width,height:900});await setup(page);
    await page.goto('/cart?ui=v1');
    const cartAction=page.getByRole('complementary',{name:'Tóm tắt đơn hàng'}).getByRole('button',{name:/^Thanh toán/});
    await expect(cartAction).toBeEnabled();
    const cart=(await page.locator('#cart-view .purchase-layout').boundingBox())!;
    await cartAction.click();
    const workspace=page.locator('#checkout-view .purchase-layout');
    await expect(workspace).toBeVisible();
    const checkout=(await workspace.boundingBox())!;
    expect(Math.abs(cart.x-checkout.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(cart.width-checkout.width)).toBeLessThanOrEqual(2);
  });
}

for(const width of [320,375,390,430]) test('V1 mobile checkout independent disclosure panels '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const requests=await setup(page);
  await page.goto('/checkout?ui=v1');
  const toggle=(name:string)=>page.locator('#checkout-'+name+'-panel-toggle');
  const body=(name:string)=>page.locator('#checkout-'+name+'-panel');
  await expect(toggle('delivery')).toHaveAttribute('aria-expanded','true');
  await expect(toggle('payment')).toHaveAttribute('aria-expanded','false');
  await expect(toggle('voucher')).toHaveAttribute('aria-expanded','false');
  await expect(toggle('products')).toHaveAttribute('aria-expanded','true');
  await expect(body('voucher')).toBeHidden();
  // The profile can prefill the name; explicitly invalidate the field under test.
  await page.locator('#chk-name').fill('');
  await toggle('delivery').click();
  await expect(body('delivery')).toBeHidden();
  await page.getByRole('button',{name:'Bổ sung thông tin',exact:true}).click();
  await expect(toggle('delivery')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('#chk-name')).toBeFocused();
  await page.locator('#chk-name').fill('Nguyễn Minh Anh');
  await page.locator('#chk-phone').fill('0900000000');
  await page.locator('#chk-street').fill('Bàn A12 · Tầng 3');
  await page.locator('#chk-street').blur();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
  const count=requests.length;
  await toggle('delivery').click(); await expect(body('delivery')).toBeHidden();
  await toggle('payment').click(); await expect(body('payment')).toBeVisible();
  await toggle('payment').click();
  await toggle('voucher').click(); await expect(body('voucher')).toBeVisible();
  await toggle('voucher').click();
  await toggle('products').click();await expect(body('products')).toBeHidden();
  expect(requests.length).toBe(count);
  const review=page.getByRole('button',{name:/Xem đơn •/});
  await review.click();await expect(body('products')).toBeVisible();await expect(toggle('products')).toBeFocused();
  await expect(toggle('delivery')).toHaveAttribute('aria-expanded','false');
  await expectVerticalRowGap(body('products').locator('.checkout25-order-image'),16);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(process.env.CHECKOUT_PANEL_SHOTS&&width===390){
    await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CHECKOUT_PANEL_SHOTS+'/personal-compact.png',fullPage:true,animations:'disabled'});
    await toggle('delivery').click();await toggle('payment').click();await toggle('voucher').click();
    await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CHECKOUT_PANEL_SHOTS+'/personal-expanded.png',fullPage:true,animations:'disabled'});
  }
  await page.setViewportSize({width:1440,height:900});
  for(const name of ['delivery','payment','voucher','products']){await expect(toggle(name)).toBeHidden();await expect(body(name)).toBeVisible();}
  await expect(page.locator('#chk-name')).toHaveValue('Nguyễn Minh Anh');
});

for(const width of [320,390,1440]) test('V1 checkout labels and disclosures use shared semantic roles '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await setup(page);await page.goto('/checkout?ui=v1');
  await expect(page.locator('#chk-name')).toBeVisible();
  for(const id of ['chk-name','chk-phone','chk-street']){
    const label=page.locator('label[for="'+id+'"]');
    await semanticColor(label.locator('span > span').first(),'color','--text-primary');
    await semanticColor(label.locator('.dop-field-required'),'color','--text-secondary');
  }
  const brand=await page.locator('html').evaluate(el=>{
    const sample=(token:string)=>{const probe=document.createElement('span');probe.style.color='var('+token+')';el.append(probe);const color=getComputedStyle(probe).color;probe.remove();return color;};
    return [sample('--commerce-action'),sample('--cta-primary-bg'),sample('--v1-brand'),sample('--cta-secondary-text')];
  });
  expect(new Set(brand).size).toBe(1);
  if(width<768){
    const delivery=page.locator('#checkout-delivery-panel-toggle'), payment=page.locator('#checkout-payment-panel-toggle');
    await expect(delivery).toHaveAttribute('aria-expanded','true');
    await semanticColor(delivery,'background-color','--selection-bg');
    await semanticColor(delivery.locator('xpath=../..'),'border-top-color','--cta-secondary-border');
    await semanticColor(delivery.locator('.dop-checkout-disclosure-icon'),'color','--text-secondary');
    await expect(payment).toHaveAttribute('aria-expanded','false');
    await semanticColor(payment,'background-color','--bg-surface');
    await payment.click();await expect(payment).toHaveAttribute('aria-expanded','true');
    await semanticColor(payment,'background-color','--selection-bg');
    const bounds=(await payment.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    await delivery.click();await expect(delivery).toHaveAttribute('aria-expanded','false');
    await semanticColor(delivery,'background-color','--bg-surface');
    await expect(page.locator('#chk-name')).toBeHidden();
    await delivery.click();await expect(page.locator('#chk-name')).toBeVisible();
    // Every visible disclosure title fits one line at standard mobile text size.
    for(const title of await page.locator('.dop-checkout-disclosure-title:visible').all()){
      const geometry=await title.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        const rect=range.getBoundingClientRect(), box=el.getBoundingClientRect();
        return {lines:range.getClientRects().length,right:rect.right,limit:box.right};
      });
      expect(geometry.lines).toBe(1);
      expect(geometry.right).toBeLessThanOrEqual(geometry.limit+1);
    }
    // Expanded control and body must be contained in the same bordered card.
    for(const id of ['checkout-delivery-panel','checkout-payment-panel']){
      const header=page.locator('#'+id+'-toggle'),body=page.locator('#'+id),card=header.locator('xpath=../..');
      await expect(card).toHaveClass(/dop-checkout-card/);
      const h=(await header.boundingBox())!,b=(await body.boundingBox())!,c=(await card.boundingBox())!;
      expect(Math.abs(h.y+h.height-b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(h.x-b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(h.width-b.width)).toBeLessThanOrEqual(1);
      expect(c.y).toBeLessThan(h.y);
      expect(c.y+c.height).toBeGreaterThan(b.y+b.height);
    }
  } else {
    await semanticColor(page.locator('.checkout-v1-delivery .checkout25-heading > svg'),'color','--text-secondary');
  }
  await page.locator('#chk-phone').fill('9');await page.locator('#chk-phone').blur();
  await expect(page.locator('#chk-phone')).toHaveAttribute('aria-invalid','true');
  await semanticColor(page.locator('#chk-phone-error'),'color','--status-danger-text');
  await semanticColor(page.locator('label[for="chk-phone"] span > span').first(),'color','--text-primary');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});

for(const width of [320,390]) test('V1 delivery field rhythm is uniform across address select and text fields '+width,async({page})=>{
  await page.setViewportSize({width,height:900});await setup(page);
  await page.goto('/checkout?ui=v1');
  const fields=[
    [page.locator('.checkout-v1-delivery .dop-form-select .dop-select-label'),page.locator('#checkout-saved-address')],
    [page.locator('label[for="chk-name"]'),page.locator('#chk-name')],
    [page.locator('label[for="chk-phone"]'),page.locator('#chk-phone')],
    [page.locator('label[for="chk-street"]'),page.locator('#chk-street')]
  ] as const;
  for(let i=0;i<fields.length;i++){
    const [label,input]=fields[i];
    await expect(label).toBeVisible();await expect(input).toBeVisible();
    const l=(await label.boundingBox())!,a=(await input.boundingBox())!;
    expect(Math.abs(a.y-l.y-l.height-8)).toBeLessThanOrEqual(1);
    if(i>0){
      const before=(await fields[i-1][1].boundingBox())!;
      expect(Math.abs(l.y-before.y-before.height-12)).toBeLessThanOrEqual(1);
    }
  }
  await expect(page.locator('.checkout25-fields')).toHaveCSS('row-gap','12px');
});
