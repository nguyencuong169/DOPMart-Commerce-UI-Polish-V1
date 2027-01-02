import {captureButtonSize,expectButtonSize} from './visualFixture';
import {expect,test,type Page} from '@playwright/test';
import type {GuestAttempt,GuestLine} from '../../src/utils/guestCheckout';
import {enter,guestPartner,targets} from './guestCheckoutTargets';

const product={id:'guest-integrity',name:'Món QA',price:12000,category:'drinks',unit:'Lon',active:true,
  units:[{id:'guest-unit',name:'Lon',price:12000,multiplier:1,isDefault:true}],inventory:{quantity:40,availableQuantity:40}};
const basket=[{id:product.id+':guest-unit',productId:product.id,unitId:'guest-unit',qty:2,stock:40,checked:true},{id:'unchecked',productId:'unchecked',qty:1,stock:40,checked:false}];
async function fixture(page:Page,partner=false){
  const state={price:12000,invalidQuote:false,invalidReceipt:false,invalidStatus:false,status:'pending',posts:[] as GuestAttempt[],quotes:0};
  await page.addInitScript(rows=>{if(!sessionStorage.getItem('guest-integrity-init')){sessionStorage.setItem('guest-integrity-init','yes');localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));}
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied');}}});
    document.execCommand=()=>false; // Deny both native clipboard and shared legacy fallback.
  },basket);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;let data:unknown=[];
    if(path.includes('/guest/'))expect(route.request().headers().authorization).toBeUndefined();
    if(path==='/api/products')data=[partner?{...product,partnerStoreId:guestPartner.id,partnerStore:guestPartner}:product];
    if(path.endsWith('/guest/quote')){
      state.quotes++;
      const {lines}:{lines:GuestLine[]}=route.request().postDataJSON();
      expect(lines).toEqual([{productId:product.id,unitId:'guest-unit',quantity:2}]);
      const items=lines.map(line=>({...line,name:product.name,unitName:'Lon',unitPrice:state.price}));
      const subtotal=items.reduce((n,item)=>n+item.unitPrice*item.quantity,0);
      data={subtotal,total:subtotal,shippingFee:0,reviewToken:'qa-review',items:state.invalidQuote?[]:items};
    }
    if(path.endsWith('/guest/checkout')){
      const request=route.request().postDataJSON();state.posts.push(request);
      data=state.invalidReceipt?{status:'pending'}:{id:'order-integrity-qa',status:'pending',total:request.expectedTotal,method:request.delivery.method};
      state.invalidReceipt=false;
    }
    if(path.endsWith('/guest/status')){
      expect(route.request().postDataJSON()).toEqual({key:state.posts[0].key});
      data=state.invalidStatus?{id:'order-integrity-qa',status:state.status}:{id:'order-integrity-qa',status:state.status,total:24000,method:'pickup'};
    }
    return route.fulfill({json:data});
  });
  return state;
}
const submit=(page:Page)=>page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
const read=(page:Page)=>page.evaluate(()=>({cart:JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'),pending:JSON.parse(sessionStorage.getItem('dop_guest_checkout_pending_v1')||'null'),receipt:JSON.parse(sessionStorage.getItem('dop_guest_checkout_receipt_v1')||'null')}));
for(const {version,origin} of targets)for(const width of [390,1440])test.describe(version+' '+width,()=>{
  test.use({viewport:{width,height:width===390?844:900}});
  const v1=version==='v1';
  test('guest rejects a malformed quote and resumes with verified current price',async({page})=>{
    const s=await fixture(page);s.invalidQuote=true;
    await enter(page,version,origin);
    await expect(page.getByText('Chưa nhận được báo giá đầy đủ.',{exact:false})).toBeVisible();
    await expect(submit(page)).toBeDisabled();
    expect(s.posts).toHaveLength(0);s.invalidQuote=false;
    s.price=v1?12000:13000;
    await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
    if(v1){
      // Only V1 automatically refreshes a quote on reconnect.
      await expect(page.locator('.guest-totals')).toContainText('24.000đ');
      await expect(submit(page)).toBeEnabled();
      s.price=13000;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    }
    await expect(page.locator('.guest-grand')).toContainText('26.000đ');
    await expect(submit(page)).toBeEnabled();
    expect(s.posts).toHaveLength(0);
  });
  test('guest retains exact pending attempt on malformed committed receipt and verifies status',async({page})=>{
    const s=await fixture(page);s.invalidReceipt=true;
    await enter(page,version,origin);await submit(page).click();
    const retry=page.getByRole('button',{name:'Kiểm tra lại đơn'});
    await expect(retry).toBeVisible();
    const before=await read(page);
    expect(s.posts).toHaveLength(1);
    expect(before.pending).toEqual(s.posts[0]);
    expect(before.pending).toMatchObject({key:expect.stringMatching(/^[0-9a-f]{64}$/),expectedTotal:24000,
      reviewToken:'qa-review',delivery:{method:'pickup'},lines:[{productId:product.id,unitId:'guest-unit',quantity:2}]});
    expect(before.receipt).toBeNull();expect(before.cart).toMatchObject(basket);
    await page.reload();await expect(retry).toBeVisible();
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    expect(await read(page)).toEqual(before);
    expect(s.posts).toHaveLength(1);
    await retry.click();
    await expect(page.getByText('order-integrity-qa',{exact:true})).toBeVisible();
    expect(s.posts).toEqual([before.pending,before.pending]);
    const recovered=await read(page);
    expect(recovered.cart).toMatchObject([basket[1]]);
    expect(recovered.pending).toBeNull();
    expect(recovered.receipt).toMatchObject({id:'order-integrity-qa',status:'pending',total:24000,statusKey:before.pending.key});
    if(v1){
      await page.getByRole('button',{name:'Sao chép'}).click();await expect(page.getByText('Không sao chép được.',{exact:false})).toBeVisible();
      await page.locator('.guest-receipt-code strong').selectText();expect(await page.evaluate(()=>getSelection()?.toString())).toBe('order-integrity-qa');
    }
    s.invalidStatus=true;s.status='confirmed';await page.getByRole('button',{name:'Kiểm tra trạng thái'}).click();
    await expect(page.getByText('Chưa kiểm tra được trạng thái mới nhất.')).toBeVisible();
    expect(await read(page)).toEqual(recovered);
    s.invalidStatus=false;s.status='cancelled';
    await page.evaluate(event=>window.dispatchEvent(new Event(event)),v1?'focus':'online');
    await expect(page.getByRole('heading',{name:'Đơn đã bị hủy'})).toBeVisible();
    await expect(page.getByText('Tổng thanh toán khi nhận:',{exact:false})).toHaveCount(0);
    expect((await read(page)).receipt.status).toBe('cancelled');
    expect(s.posts).toHaveLength(2);
  });
  test('partner restriction offers login without guest quote or submit',async({page})=>{
    const s=await fixture(page,true);
    if(v1){
      await page.goto(origin+'/cart?ui=v1');
      await expect(page.locator('.cart25-guest-restricted')).toBeVisible();
      await expect(page.locator('.cart25-guest-restricted')).toContainText('Cần đăng nhập để đặt hàng.');
      await page.getByRole('button',{name:/^Thanh toán/}).click();
    }else await enter(page,version,origin);
    await expect(page.getByRole('heading',{name:'Món từ gian hàng liên kết'})).toBeVisible();
    const panel=page.locator('.guest-checkout-layout');
    await expect(panel.getByRole('button',{name:'Đăng nhập để đặt hàng'})).toBeVisible();
    if(v1)await expect(panel.getByRole('button',{name:/^Đăng nhập(?: để đặt hàng)?$/})).toHaveCount(1);
    await expect(submit(page)).toHaveCount(0);expect(s.quotes).toBe(0);expect(s.posts).toHaveLength(0);
  });
});

for(const width of [320,390]) test('V1 guest mobile review retains selected count, quoted amount and delivery guard at '+width,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});
  const s=await fixture(page);
  await enter(page,'v1',targets[0]!.origin);
  const review=page.getByRole('button',{name:/Xem đơn • 2 sản phẩm, Tổng thanh toán: 24.000đ/});
  await expect(review).toBeInViewport();
  await expect(review).toContainText('2 món');
  const reviewMoney = await review.locator('strong').boundingBox();
  const reviewCount = await review.locator('.checkout-v1-rail-count').boundingBox();
  expect(Math.abs(reviewMoney!.y+reviewMoney!.height/2-reviewCount!.y-reviewCount!.height/2)).toBeLessThanOrEqual(3);
  expect(await review.locator('strong').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return range.getClientRects().length;})).toBe(1);
  expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.guest-grand')).toBeHidden();
  await expect(submit(page)).toBeEnabled();
  if(process.env.CHECKOUT_COMPACT_SHOTS)await page.screenshot({path:process.env.CHECKOUT_COMPACT_SHOTS+'/guest-'+width+'.png',animations:'disabled'});
  await review.click();
  await expect(page.locator('#guest-products-panel-toggle')).toBeFocused();
  if(process.env.CHECKOUT_COMPACT_SHOTS)await page.screenshot({path:process.env.CHECKOUT_COMPACT_SHOTS+'/guest-review-'+width+'.png',animations:'disabled'});
  await expect(page.locator('#guest-products-panel-toggle')).toBeInViewport();
  const back=page.locator('.guest-summary > .guest-secondary');
  const backRect=(await back.boundingBox())!, summaryRect=(await page.locator('.guest-summary').boundingBox())!;
  expect(backRect.height).toBeGreaterThanOrEqual(44);expect(backRect.width).toBeLessThan(summaryRect.width-50);
  expect(s.posts).toHaveLength(0);
  await page.getByRole('radio',{name:/DOP giao hàng/}).check();
  await expect(submit(page)).toBeDisabled();
  await page.locator('#guest-name').fill('Đồng nghiệp QA');
  await page.getByRole('radio',{name:'Tầng 14',exact:true}).check();
  await expect(submit(page)).toBeEnabled();
  await review.focus();
  await review.press('Enter');
  await expect(page.locator('#guest-products-panel-toggle')).toBeFocused();
  expect(s.posts).toHaveLength(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('V1 guest quote retry locks its own action and coalesces same-basket online/focus',async({page})=>{
 const s=await fixture(page);s.invalidQuote=true;
 await enter(page,'v1',targets[0]!.origin);
 const retry=page.locator('.guest-summary button.dop-async-button').filter({hasText:'Kiểm tra lại'});
 await expect(retry).toBeVisible();
 s.invalidQuote=false;
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let retries=0;
 await page.route('**/api/commerce/guest/quote',async route=>{retries++;await gate;await route.fallback();});
 const action=page.locator('.guest-summary button.dop-async-button[data-phase="checking"]');
 const size=await captureButtonSize(retry);
 try{
  await retry.click();await expect.poll(()=>retries).toBe(1);
  await expect(action).toHaveText('Đang kiểm tra…');await expect(action).toHaveAttribute('aria-busy','true');await expectButtonSize(action,size);
  await expect(action).toBeDisabled();await expect(submit(page)).toBeDisabled();
  await page.evaluate(()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));});
  await action.dispatchEvent('click');
  expect(retries).toBe(1);
 }finally{release();}
 await expect(submit(page)).toBeEnabled();
 expect(retries).toBe(1);expect(s.posts).toHaveLength(0);
});

test('V1 guest form fields surface inline validation and autofocus the invalid field',async({page})=>{
 const s=await fixture(page);
 await enter(page,'v1',targets[0]!.origin);
 await page.getByRole('radio',{name:/DOP giao hàng/}).check();
 const name=page.locator('#guest-name'),phone=page.locator('#guest-phone');
 await name.focus();await name.blur();
 await expect(name).toHaveAttribute('aria-invalid','true');
 await expect(page.locator('#guest-name-error')).toHaveAttribute('role','alert');
 await name.fill('Đồng nghiệp QA');
 await name.press('Enter');
 await expect(phone).toBeFocused();
 await phone.fill('123');await phone.blur();
 await expect(phone).toHaveAttribute('aria-invalid','true');
 await expect(phone).toHaveAttribute('aria-describedby','guest-phone-error');
 await expect(page.locator('#guest-phone-error')).toHaveAttribute('role','alert');
 await expect(submit(page)).toBeDisabled();
 await page.locator('form#guest-order-form').dispatchEvent('submit');
 await expect(phone).toBeFocused();
 await phone.fill('0900000000');
 await expect(phone).not.toHaveAttribute('aria-invalid','true');
 await page.getByRole('radio',{name:'Tầng 14',exact:true}).check();
 await expect(submit(page)).toBeEnabled();
 expect(s.posts).toHaveLength(0);
});

for(const width of [320,390,1440]) test('V1 guest flow preserves selection, payment, processing and receipt '+width,async({page})=>{
 await page.setViewportSize({width,height:width<768?844:900});
 const state=await fixture(page);
 await enter(page,'v1',targets[0]!.origin);
 if(width===320)await page.evaluate(()=>document.documentElement.style.fontSize='125%');
 const delivery=page.getByRole('radio',{name:/DOP giao hàng/});
 await delivery.check();
 await expect(delivery).toBeChecked();
 await expect(page.locator('.guest-methods label[data-selected="true"]')).toHaveCount(1);
 await page.getByRole('radio',{name:/Tự đến lấy hàng/}).check();
 await expect(submit(page)).toBeEnabled();
 const total=width<768?page.locator('.guest-v1-rail-amount strong'):page.locator('.guest-grand strong');
 await expect(total).toBeVisible();
 const ctaSize=await captureButtonSize(submit(page));
 expect(ctaSize.height).toBeGreaterThanOrEqual(44);
 let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);let requests=0;
 await page.route('**/api/commerce/guest/checkout',async route=>{requests++;await gate;await route.fallback();});
 try{
  await submit(page).click();await expect.poll(()=>requests).toBe(1);
  const waiting=page.getByRole('button',{name:'Đang kiểm tra…',exact:true});
  await expect(waiting).toBeDisabled();
  await expect(waiting).toHaveAttribute('aria-busy','true');
  expect(await waiting.evaluate(e=>{const copy=e.querySelector<HTMLElement>('.dop-action-copy');return e.getBoundingClientRect().height>=44&&(!copy||copy.scrollWidth<=copy.clientWidth+1)&&document.documentElement.scrollWidth<=innerWidth+1})).toBe(true);
 }finally{release();}
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
 expect(state.posts).toHaveLength(1);
});

test('V1 guest checkout blocks offline and verifies fresh prices before allowing submit',async({page,context})=>{
 const s=await fixture(page);await enter(page,'v1','');await expect(submit(page)).toBeEnabled();
 const count=s.quotes;await context.setOffline(true);
 await expect(page.getByText('Mất kết nối mạng.',{exact:false})).toBeVisible();
 await expect(submit(page)).toBeDisabled();expect(s.posts).toHaveLength(0);
 await context.setOffline(false);await expect.poll(()=>s.quotes).toBeGreaterThan(count);
 await expect(submit(page)).toBeEnabled();expect(s.posts).toHaveLength(0);
});

test('V1 guest mobile collapses panels without losing delivery or submitting',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const s=await fixture(page);
  await enter(page,'v1','');
  const toggle=(name:string)=>page.locator('#guest-'+name+'-panel-toggle');
  const body=(name:string)=>page.locator('#guest-'+name+'-panel');
  await expect(toggle('method')).toBeVisible();
  await expect(toggle('payment')).toHaveAttribute('aria-expanded','false');
  await page.getByRole('radio',{name:/DOP giao hàng/}).check();
  await page.locator('#guest-name').fill('QA đồng nghiệp');
  await page.locator('#guest-floor-14').check();
  await expect(submit(page)).toBeEnabled();
  await toggle('method').click();await expect(body('method')).toBeHidden();
  await toggle('delivery').click();await expect(body('delivery')).toBeHidden();
  await toggle('products').click();await expect(body('products')).toBeHidden();
  await page.getByRole('button',{name:/Xem đơn •/}).click();
  await expect(body('products')).toBeVisible();await expect(toggle('products')).toBeFocused();
  await expect(submit(page)).toBeEnabled();
  expect(s.posts).toHaveLength(0);
  if(process.env.CHECKOUT_PANEL_SHOTS){
    await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CHECKOUT_PANEL_SHOTS+'/guest-compact.png',fullPage:true,animations:'disabled'});
  }
  await toggle('delivery').click();await expect(page.locator('#guest-name')).toHaveValue('QA đồng nghiệp');
  await expect(page.locator('#guest-floor-14')).toBeChecked();
  await page.setViewportSize({width:1440,height:900});await expect(toggle('payment')).toBeHidden();await expect(body('payment')).toBeVisible();
});

for(const width of [320,390,1440]) test('V1 guest quote refresh keeps stable confirmation rail at '+width,async({page,context})=>{
  await page.setViewportSize({width,height:844});
  const s=await fixture(page);
  await enter(page,'v1',targets[0]!.origin);
  await page.getByRole('radio',{name:/DOP giao hàng/}).check();
  await page.locator('#guest-name').fill('Đồng nghiệp QA');
  await page.locator('#guest-floor-14').check();
  await page.locator('#guest-note').fill('Bàn A12');
  await page.locator('#guest-note').blur();
  const action=submit(page), rail=page.locator('.guest-confirm-rail');
  const amount=width<768?rail.locator('strong'):page.locator('.guest-grand strong');
  await expect(action).toBeEnabled();await expect(amount).toHaveText('24.000đ');
  if(width<768)await expect(rail).toHaveCSS('position','fixed');
  const before=await action.boundingBox();expect(before).not.toBeNull();
  const samePosition=async()=>{
    await expect(action).toHaveCount(1);
    const current=await action.boundingBox();expect(current).not.toBeNull();
    for(const key of ['x','y','width','height'] as const)expect(Math.abs(current![key]-before![key])).toBeLessThanOrEqual(1);
    if(width<768)await expect(rail).toHaveCSS('position','fixed');
  };
  let fail=true, release!:()=>void, reads=0;
  const gate=new Promise<void>(r=>release=r);
  await page.route('**/api/commerce/guest/quote',async route=>{reads++;if(reads===1){await gate;if(fail)return route.fulfill({status:503,json:{message:'Chưa kết nối được để kiểm tra giá.'}});}return route.fallback();});
  try{
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>reads).toBe(1);await expect(action).toBeDisabled();
    await expect(amount).toHaveText('—');await samePosition();
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    expect(reads).toBe(1);expect(s.posts).toHaveLength(0);
  }finally{release();}
  await expect(page.getByText('Chưa kết nối được để kiểm tra giá.',{exact:true})).toBeVisible();
  await expect(action).toBeDisabled();await samePosition();
  await context.setOffline(true);await expect(action).toBeDisabled();await samePosition();
  fail=false;s.price=13000;
  await context.setOffline(false);await expect(amount).toHaveText('26.000đ');
  await expect(action).toBeEnabled();await samePosition();
  await expect(page.locator('#guest-name')).toHaveValue('Đồng nghiệp QA');await expect(page.locator('#guest-floor-14')).toBeChecked();
  await expect(page.locator('#guest-note')).toHaveValue('Bàn A12');expect(s.posts).toHaveLength(0);
  await action.click();await expect(page.getByText('order-integrity-qa',{exact:true})).toBeVisible();
  expect(s.posts).toHaveLength(1);
  expect(s.posts[0]).toMatchObject({expectedTotal:26000,delivery:{method:'delivery',name:'Đồng nghiệp QA',floor:'14',note:'Bàn A12'}});
});

for(const width of [320,390,768,1440]) test('V1 guest keyboard Next and radio Enter never submit before explicit confirmation at '+width,async({page})=>{
  await page.setViewportSize({width,height:width<768?844:900});
  const s=await fixture(page);
  await enter(page,'v1',targets[0]!.origin);
  const pickup=page.getByRole('radio',{name:/Tự đến lấy hàng/});
  const delivery=page.getByRole('radio',{name:/DOP giao hàng/});
  const action=submit(page);
  await expect(action).toBeEnabled();
  // Pickup is already complete, but Enter on the method radio isn't consent.
  await pickup.press('Enter');
  await expect(pickup).toBeChecked();expect(s.posts).toHaveLength(0);
  await pickup.press('ArrowRight');await expect(delivery).toBeChecked();
  const name=page.locator('#guest-name'),phone=page.locator('#guest-phone');
  const floor14=page.locator('#guest-floor-14'),floor20=page.locator('#guest-floor-20');
  const note=page.locator('#guest-note');
  await name.fill('Đồng nghiệp QA');await name.press('Enter');await expect(phone).toBeFocused();
  // Blank phone remains optional; Next focuses the first unselected floor.
  await phone.press('Enter');await expect(floor14).toBeFocused();
  await expect(floor14).not.toBeChecked();await expect(action).toBeDisabled();
  await floor14.press('Space');await expect(floor14).toBeChecked();
  await floor14.press('ArrowRight');await expect(floor20).toBeChecked();
  await expect(action).toBeEnabled();
  // Reproduce the original defect: name and floor valid before phone Next.
  await phone.fill('0912345678');await phone.press('Enter');await expect(floor20).toBeFocused();
  await floor20.press('Enter');await expect(floor20).toBeFocused();
  await delivery.press('Enter');await expect(delivery).toBeChecked();
  await note.fill('Bàn A12');await note.press('Enter');await note.press('End');await note.press('B');
  await expect(note).toHaveValue('Bàn A12\nB');
  expect(s.posts).toHaveLength(0);
  await expect(action).toBeEnabled();
  // Intentional activation by keyboard or pointer still creates one order.
  if(width===320)await action.press('Space');
  else if(width===390)await action.press('Enter');
  else await action.click();
  await expect(page.getByText('order-integrity-qa',{exact:true})).toBeVisible();
  expect(s.posts).toHaveLength(1);
  expect(s.posts[0]).toMatchObject({expectedTotal:24000,delivery:{method:'delivery',name:'Đồng nghiệp QA',phone:'0912345678',floor:'20',note:'Bàn A12\nB'}});
});
