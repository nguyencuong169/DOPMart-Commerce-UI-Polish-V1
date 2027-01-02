import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { expectFullBleedCheckoutRail, expectCheckoutContentMeasure, expectVerticalRowGap, expectJoinedDisclosure } from './visualFixture';

const products = [
  {id:'sku-04990', name:'Red Bull', unit:'Lốc 6 lon 250ml', price:70700, imagePath:'uploads/products/sku-04990/pack.webp', category:'drinks'},
  {id:'sku-07617', name:'Red Bull Extra', unit:'Lon 250ml', price:11200, imagePath:'uploads/products/sku-07617/can.webp',category:'drinks'},
  {id:'sku-00341', name:'Lotte Xylitol chanh bạc hà',unit:'Hũ 55.1g',price:30600,imagePath:'uploads/products/sku-00341/studio-product.webp',category:'candy'},
  {id:'sku-00334', name:'Lotte Xylitol việt quất',unit:'Hũ 55.1g',price:27400,imagePath:'uploads/products/sku-00334/studio-product.webp',category:'candy'},
].map(p=>({...p,active:true,brand:'DOP',inventory:{quantity:80}, units:[]}));
const members = [
  {name:'Thanh',items:[[0,1],[1,2]]},
  {name:'Hương',items:[[1,3],[2,1]]},
  {name:'Cường',items:[[2,2],[3,1]]},
  {name:'Anh',items:[[1,1]]},
  {name:'Ngọc',items:[[3,2]]},
].map((m,n)=>({memberId:'member-'+n,customerId:'customer-'+n,customerName:m.name,
  items:m.items.map(([index,quantity],j)=>{const p=products[index]!; return {groupItemId:`m${n}-item${j}`,productId:p.id,unitId:index===0?'pack':'single',productName:p.name,unitName:p.unit,unitMultiplier:index===0?6:1,quantity,unitPrice:p.price,imagePath:p.imagePath,sellerStoreId:null,sellerName:'DOP Mart',sellerOrderId:'seller-dop'};}),
  subtotal:m.items.reduce((n,[index,quantity])=>n+products[index]!.price*quantity,0),
}));
const subtotal=members.reduce((sum,m)=>sum+m.subtotal,0),total=subtotal-15000;
const orderItems=members.flatMap(m=>m.items.map(i=>({id:i.groupItemId,productId:i.productId,productNameAtSale:i.productName,unitName:i.unitName,unitId:i.unitId,unitPrice:i.unitPrice,unitMultiplier:i.unitMultiplier,quantity:i.quantity,sellerOrderId:i.sellerOrderId})));
const order = {id:'QA-GROUP-200',createdAt:'2026-12-24T02:00:00Z',status:'confirmed',total,subtotal,shippingFee:0,merchandiseDiscount:15000,shippingDiscount:0,discount:15000,payment:'cod',recipient:'Thanh',address:'Văn phòng DOP',phone:'0900000000',items:orderItems,combos:[],sellerOrders:[]};
async function fixture(page:Page,viewer=1,legacy=false,mode:'normal'|'legacy-partial'|'combo'|'mixed-cancelled'|'uneven'|'many-items'|'voucher-mixed'='normal',limit=members.length){
  const participants=members.slice(0,limit).map((member,index)=>{
    if(mode==='many-items'&&index===viewer){
      const items=Array.from({length:9},(_,j)=>({...member.items[j%member.items.length]!,groupItemId:`many-item-${j}`,unitId:`fixture-unit-${j}`}));
      return {...member,items,subtotal:items.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0)};
    }
    if(mode!=='uneven'||index!==0)return member;
    const items=member.items.slice(0,1);
    return {...member,items,subtotal:items.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0)};
  });
  const localSubtotal=participants.reduce((n,m)=>n+m.subtotal,0);
  const localOrder={...order,subtotal:localSubtotal,total:localSubtotal-15000,items:participants.flatMap(m=>m.items.map(i=>({id:i.groupItemId,productId:i.productId,productNameAtSale:i.productName,unitName:i.unitName,unitId:i.unitId,unitPrice:i.unitPrice,unitMultiplier:i.unitMultiplier,quantity:i.quantity,sellerOrderId:i.sellerOrderId}))),
    sellerOrders:mode==='mixed-cancelled'?[{id:'seller-dop',sellerName:'DOP Mart',status:'confirmed',total:localSubtotal-115000,managedBySeller:false},{id:'seller-partner',sellerName:'Gian hàng liên kết',status:'cancelled',total:100000,managedBySeller:true}]:[]};
  const allocations=structuredClone(participants) as Array<any>;
  if(mode==='legacy-partial'){allocations[viewer].items[0].unitPrice=null;allocations[viewer].items[0].metadataAtSale=false;allocations[viewer].subtotal=null;}
  if(mode==='combo'){allocations[viewer].items.push({groupItemId:'saved-combo-item',productId:'combo:qa-combo',comboId:'qa-combo',productName:'Combo đã đặt',unitName:'Combo',unitMultiplier:1,quantity:2,unitPrice:25000,imagePath:null,components:[{productId:products[1]!.id,productName:products[1]!.name,unitName:'Lon',quantity:4,imagePath:products[1]!.imagePath},{productId:products[2]!.id,productName:products[2]!.name,unitName:'Hũ',quantity:2,imagePath:products[2]!.imagePath}]});allocations[viewer].subtotal+=50000;}
  const state={status:'ORDERED',orderStatus:'confirmed',cartCleared:false,checkoutCalls:0,checkoutRequests:[] as any[],cartReads:0,quoteRequests:[] as any[],quoteFail:false,checkoutFail:false,addresses:[] as {id:string;recipient:string;phone:string;address:string}[],priceOverrides:{} as Record<string,number>,changePricesOnQuote:false,partnerExpired:false,checkoutLost:false,readOffline:false};
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-member'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const currentProduct=(id:string)=>{const p=products.find(p=>p.id===id)!;return {...p,price:state.priceOverrides[id]??p.price,...(mode==='voucher-mixed'&&id===products[2]!.id?{partnerStoreId:'qa-seller',partnerStore:{id:'qa-seller',name:'Gian QA',voucherEligible:true,selfFulfilled:true}}:{})};};
    const snapshot={id:'fixture-group',inviteCode:'qa-group',name:'Đơn nhóm DOP Mart',status:state.status,ownerId:'customer-0',owner:{id:'customer-0',name:'Thanh'},createdAt:localOrder.createdAt,expiresAt:new Date(Date.now()+1200000).toISOString(),revision:state.checkoutCalls+1,isOwner:viewer===0,isMember:true,
      members:participants.map(m=>({id:m.memberId,customerId:m.customerId,customer:{id:m.customerId,name:m.customerName},isMe:m.customerId==='customer-'+viewer,readyAt:localOrder.createdAt,items:m.items.map(i=>({id:i.groupItemId,productId:i.productId,unitId:i.unitId,quantity:i.quantity,product:currentProduct(i.productId)}))})),
      items:participants.flatMap(m=>m.items.map(i=>({id:i.groupItemId,productId:i.productId,unitId:i.unitId,quantity:i.quantity,product:currentProduct(i.productId)}))),
      total:localOrder.total, itemCount:participants.reduce((n,m)=>n+m.items.reduce((s,i)=>s+i.quantity,0),0),
      orderId:state.status==='ORDERED'?localOrder.id:null,order:state.status==='ORDERED'?{...localOrder,status:state.orderStatus}:null,
      memberAllocations:state.status==='ORDERED'&&!legacy?allocations:null,allocationSource:legacy?'unavailable':mode==='legacy-partial'?'legacy':'snapshot'};
    let data:unknown=[];
    if(path.endsWith('/group-orders/invite/qa-group')){if(state.readOffline)return route.abort('failed');data=snapshot;}
    else if(path.endsWith('/group-orders/fixture-group/quote')){
      const body=route.request().postDataJSON();state.quoteRequests.push(body);
      if(state.quoteFail)return route.fulfill({status:409,json:{message:'Mã không áp dụng',code:'VOUCHER_NOT_FOUND'}});
      if(state.changePricesOnQuote){state.changePricesOnQuote=false;state.priceOverrides={[products[0]!.id]:73200,[products[1]!.id]:10700};}
      const dopDiscount=body.autoVoucher||body.code==='DOP15K'?15000:0;
      const partnerDiscount=mode==='voucher-mixed'&&body.sellerVoucherCodes?.['qa-seller']==='SHOP2K'?2000:0;
      if(state.partnerExpired&&partnerDiscount)return route.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',message:'Voucher của Gian QA đã hết hạn.',sellerStoreId:'qa-seller'}});
      const discount=dopDiscount+partnerDiscount;
      data={...localOrder,total:localSubtotal-discount,discount,merchandiseDiscount:discount,appliedVoucherCode:dopDiscount?'DOP15K':null,reviewToken:'qa-token',
        ...(mode==='voucher-mixed'?{sellerOrders:[{partnerStoreId:null,sellerName:'DOP Mart',subtotal:localSubtotal-30600,discount:dopDiscount,shippingFee:0,total:localSubtotal-30600-dopDiscount,voucherCode:dopDiscount?'DOP15K':null},{partnerStoreId:'qa-seller',sellerName:'Gian QA',subtotal:30600,discount:partnerDiscount,shippingFee:0,total:30600-partnerDiscount,voucherCode:partnerDiscount?'SHOP2K':null}]}:{}),
        ...(Object.keys(state.priceOverrides).length?{cartLines:participants.flatMap(m=>m.items.map(i=>({id:i.groupItemId,quantity:i.quantity,unitPrice:currentProduct(i.productId).price,unitName:i.unitName})))}:{})};
    }
    else if(path.endsWith('/group-orders/fixture-group/checkout')){state.checkoutCalls++;state.checkoutRequests.push(route.request().postDataJSON());if(state.partnerExpired&&route.request().postDataJSON().sellerVoucherCodes?.['qa-seller'])return route.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',message:'Voucher của Gian QA đã hết hạn.',sellerStoreId:'qa-seller'}});if(state.checkoutFail)return route.fulfill({status:503,json:{message:'Unavailable'}});state.status='ORDERED';state.cartCleared=true;if(state.checkoutLost){state.readOffline=true;return route.abort('failed');}data=localOrder;}
    else if(path.endsWith('/commerce/orders'))data=viewer===0?[{...localOrder,status:state.orderStatus,groupOrder:{id:'fixture-group',inviteCode:'qa-group',ownerId:'customer-0',name:'Đơn nhóm DOP Mart',memberAllocations:legacy?null:allocations,allocationSource:legacy?'unavailable':mode==='legacy-partial'?'legacy':'snapshot'}}]:[];
    else if(path.endsWith('/commerce/group-orders'))data=[snapshot];
    else if(path.endsWith('/commerce/group-orders/active'))data=[];
    else if(path.endsWith('/commerce/profile'))data={id:'customer-'+viewer,name:participants[viewer]!.customerName,email:'qa@example.test'};
    else if(path.endsWith('/commerce/addresses'))data=state.addresses;
    else if(path.endsWith('/commerce/cart')){state.cartReads++;data=state.cartCleared?[]:[{productId:products[1]!.id,quantity:2,unitPrice:11200,product:products[1]}];}
    else if(path.endsWith('/products'))data=products;
    else if(path.includes('/products/'))data=products.find(p=>p.id===path.split('/').at(-1))??{};
    else if(path.endsWith('/categories'))data=[{id:'drinks',name:'Đồ uống'},{id:'candy',name:'Bánh kẹo'}];
    await route.fulfill({json:data});
  });
  await page.route('**/uploads/**',async route=>{
    const rel=new URL(route.request().url()).pathname.replace(/^.*\/uploads\//,'uploads/');
    const file=resolve(process.cwd(),'apps/api',rel);
    const alternate=resolve(process.cwd(),'../api',rel);
    const found=existsSync(file)?file:existsSync(alternate)?alternate:null;
    return found?route.fulfill({path:found}):route.fulfill({status:404,body:''});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  return state;
}
const dir=process.env.ORDER_FIX_SHOTS;
async function shot(page:Page,label:string,width:number) {
  if(!dir)return;
  await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
  await page.evaluate(()=>scrollTo(0,0));
  await page.screenshot({path:dir+'/'+label+'-'+width+'.png',fullPage:true,animations:'disabled'});
}
for(const width of [320,390,768,1024,1366,1440,1920]){
 test('V1 group owner checkout detailed probe '+width,async({page})=>{
   await page.setViewportSize({width,height:width<700?844:900});
   const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
   await page.goto('/group-order/qa-group?ui=v1');
   const primary=page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:false});
   await expect(primary).toBeVisible();
   const overview=page.locator('.gs-overview');
   await expect(overview.locator('[aria-current=step]')).toHaveText('2Thanh toán');
   await expect(overview.locator('.gs-head').getByRole('link',{name:'Mua cá nhân'})).toBeVisible();
   await expect(overview.locator('.gs-steps').getByRole('link')).toHaveCount(0);
   const recipient=page.locator('#gs-recipient');
   await expect(recipient).toBeVisible();
   const result=async(stage:string)=>{
     const summary=page.getByRole('region',{name:'Đơn hàng nhóm'});
     const own=summary.locator('.gs-member').first();
     await expect(own).toContainText('Thanh');
     await expect(own).toContainText('Bạn');
     await expect(own).toContainText('Lốc 6 lon 250ml');
     await expect(own).toContainText('93.100đ');
     const art=own.locator('img[data-photo-calibrated][data-loaded]').first();
     await expect(art).toBeVisible();
     await expect(art).toHaveCSS('filter',/drop-shadow/);
     const lines=summary.locator('.gs-line');
     for(const [index,calc,amount] of [[0,'70.700đ × 1 =','70.700đ'],[1,'11.200đ × 2 =','22.400đ'],[2,'11.200đ × 3 =','33.600đ'],[3,'30.600đ × 1 =','30.600đ']] as const){
       const line=lines.nth(index);
       await expect(line.locator('.checkout-line-calculation:visible')).toBeVisible();
       await expect(line.locator('.checkout-line-calculation:visible')).toHaveText(calc);
       await expect(line.locator('.gs-line-price')).toHaveText(amount);
       await expect(line.locator('button')).toHaveCount(0);
     }
     await expect(summary.locator('.gs-member').nth(1)).toContainText('64.200đ');
     const rail=summary.locator('.gs-v1-review-rail');
     const a=(await rail.getByRole('button').boundingBox())!,r=(await rail.boundingBox())!;
     await expect(rail.locator('.purchase-rail-amount strong')).toHaveText(stage==='delivery'?'157.300đ':'142.300đ');
     expect(a.height).toBeGreaterThanOrEqual(44);
     expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
     if(width>=768){expect(a.width).toBeLessThanOrEqual(Math.min(320,r.width*.5)+1);expect(a.width).toBeLessThan(r.width);}
     if(width>=901){const left=(await page.locator('.gs-sections > .gs-desk').boundingBox())!,right=(await summary.boundingBox())!;expect(Math.abs(left.width-right.width)).toBeLessThanOrEqual(1);}
     if(width===1440){
       const metrics=await summary.locator('.gs-v1-review-items').evaluate(el=>({h:el.clientHeight,scroll:el.scrollHeight,style:getComputedStyle(el).cssText,max:getComputedStyle(el).maxHeight,overflow:getComputedStyle(el).overflowY,children:Array.from(el.children).map(c=>({h:c.getBoundingClientRect().height,top:c.getBoundingClientRect().top,bottom:c.getBoundingClientRect().bottom,margin:getComputedStyle(c).margin,rows:Array.from(c.querySelectorAll('.gs-line')).map(x=>({height:x.getBoundingClientRect().height,bottom:x.getBoundingClientRect().bottom,scroll:x.scrollHeight,client:x.clientHeight}))}))}));
       expect(metrics.scroll-metrics.h,JSON.stringify(metrics)).toBeLessThanOrEqual(1);
     }
     if([390,1440].includes(width))await shot(page,'group-'+stage,width);
   };
   await expect(page.locator('.gs-review-stage-label')).toHaveCount(0);
   await expect(page.getByRole('heading',{name:'Thông tin nhận hàng'})).toBeVisible();
   const shell=page.locator('.group-studio.gs-v1-review');
   const header=await shell.locator('.gs-overview').boundingBox();
   const body=await shell.locator('.gs-scroll').boundingBox();
   expect(Math.abs(header!.y+header!.height-body!.y)).toBeLessThanOrEqual(1);
   expect(Math.abs(header!.x-body!.x)).toBeLessThanOrEqual(1);
   expect(Math.abs(header!.width-body!.width)).toBeLessThanOrEqual(1);
   await expectFullBleedCheckoutRail(page,shell,shell.locator(".gs-scroll"));
   if(width>=768){await expectCheckoutContentMeasure(shell.locator(".gs-sections > .gs-desk"),560);await expectCheckoutContentMeasure(shell.locator(".gs-sections > .gs-roster"),640);}
   await expect(shell.locator('.gs-sections')).toHaveCSS('gap','0px');
   await expect(shell.locator('.gs-sections > .gs-desk')).toHaveCSS('box-shadow','none');
   await expect(shell.locator('.gs-roster')).toHaveCSS('box-shadow','none');
   const thumb=shell.locator('.gs-photo-tile').first();
   await expect(thumb).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   await expect(thumb).toHaveCSS('padding','0px');
   await expect(thumb).toHaveCSS('width',width<768?'64px':'72px');
   await result('delivery');
   await primary.click();
   await expect(page.getByRole('alert').filter({hasText:'Kiểm tra thông tin nhận hàng'})).toBeVisible();
   if([390,1440].includes(width))await shot(page,'group-invalid',width);
   await recipient.fill('Thanh');
   await page.locator('#gs-phone').fill('0900000000');
   await page.locator('#gs-address').fill('Văn phòng DOP');
   await page.locator('form#group-delivery details summary').click();
   const voucher=page.getByRole('textbox',{name:'Mã ưu đãi',exact:true});
   await voucher.fill('SAI');state.quoteFail=true;
   await primary.click();await expect(page.getByRole('alert').filter({hasText:/Mã không áp dụng|Chưa xác nhận/})).toBeVisible();
   state.quoteFail=false;
   await page.getByRole('button',{name:'Tự động chọn mã tốt nhất'}).click();
   await primary.click();await expect(page.getByTestId('group-payment-panel')).toBeVisible();
   expect(state.quoteRequests.at(-1).autoVoucher).toBe(true);
   await expect(page.locator('.gs-reviewed-delivery')).toContainText('Văn phòng DOP');
   await expect(recipient).toBeHidden();
   await expect(page.locator('.gs-review-stage-label')).toContainText('Đã kiểm tra tổng tiền');
   await result('payment');
   await page.getByRole('button',{name:'Sửa thông tin nhận hàng / voucher'}).click();
   await expect(primary).toBeVisible();
   if(!await page.locator('form#group-delivery details').evaluate(el=>(el as HTMLDetailsElement).open))await page.locator('form#group-delivery details summary').click();
   await page.getByRole('button',{name:'Không dùng voucher'}).click();await primary.click();
   await expect(page.getByTestId('group-payment-panel')).toBeVisible();
   expect(state.quoteRequests.at(-1).autoVoucher).toBe(false);
   const confirm=page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'});
   state.checkoutFail=true;await confirm.click();await expect(primary).toBeVisible();
   await expect(page.getByRole('alert').filter({hasText:/Unavailable|Chưa xác nhận/})).toBeVisible();
   state.checkoutFail=false;await primary.click();await confirm.click();
   await expect(page.getByTestId('group-member-allocations')).toBeVisible();
   expect(state.checkoutCalls).toBe(2);
   if([390,1440].includes(width))await shot(page,'group-completed',width);
 });
}
test('V1 group desktop short screen and form accessibility',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
 await page.goto('/group-order/qa-group?ui=v1');
 const button=page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:false});
 const cta=(await button.boundingBox())!;
 expect(cta.y+cta.height).toBeLessThanOrEqual(768);
 await button.click();
 await expect(page.getByRole('alert').filter({hasText:'Kiểm tra thông tin nhận hàng'})).toBeVisible();
 await expect(page.locator('#gs-recipient')).toHaveAttribute('aria-invalid','true');await expect(page.locator('#gs-recipient')).toHaveAttribute('aria-describedby','gs-err-name');await expect(page.locator('#gs-recipient')).toBeFocused();
 await page.locator('#gs-recipient').fill('Thanh');
 await page.locator('#gs-phone').fill('0900000000');
 await page.locator('#gs-address').fill('Văn phòng DOP');
 await button.focus();await button.press('Enter');
 const confirm=page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'});
 await expect(confirm).toBeVisible();
 const finalCta=(await confirm.boundingBox())!; expect(finalCta.y+finalCta.height).toBeLessThanOrEqual(768);
 await expect(page.locator('#gs-checkout-delivery-title')).toBeFocused();
 if(dir)await page.screenshot({path:dir+'/group-payment-1366x768.png',fullPage:false,animations:'disabled'});
});

for (const width of [320,390,1440]) {
 test('V1 locked member header marks step two without checkout permission '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await fixture(page,1,false,'normal',2);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  const overview=page.locator('.gs-overview');
  const current=overview.locator('[aria-current=step]');
  await expect(current).toHaveText('2Chờ trưởng nhóm đặt đơn');
  await expect(overview.locator('.gs-steps li').first()).toHaveAttribute('data-complete','true');
  await expect(overview.getByText('Đã chốt nhóm')).toBeVisible();
  await expect(overview.getByRole('link',{name:'Mua cá nhân'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Kiểm tra tổng tiền|Xác nhận đặt hàng/})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await shot(page,'group-member-locked',width);
 });
}

test('V1 group delivery saved address uses common select and fills the existing form',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
 await page.route('**/api/commerce/addresses',r=>r.fulfill({json:[{id:'qa-address',recipient:'Thanh QA',phone:'0900000000',address:'Bàn QA tầng 14'}]}));
 await page.goto('/group-order/qa-group?ui=v1');
 const dropdown=page.getByRole('button',{name:/^Địa chỉ đã lưu:/});
 await expect(dropdown).toBeVisible();
 const label=page.locator('.gs-address-choice .dop-select-label'),name=page.locator('label[for="gs-recipient"]');
 const l=(await label.boundingBox())!,d=(await dropdown.boundingBox())!,n=(await name.boundingBox())!;
 expect(Math.abs(d.y-l.y-l.height-8)).toBeLessThanOrEqual(1);
 expect(Math.abs(n.y-d.y-d.height-12)).toBeLessThanOrEqual(1);
 await dropdown.click();
 await page.getByRole('option',{name:'Bàn QA tầng 14'}).click();
 await expect(page.locator('#gs-recipient')).toHaveValue('Thanh QA');
 await expect(page.locator('#gs-address')).toHaveValue('Bàn QA tầng 14');
 await expect(dropdown).toHaveAccessibleName(/Bàn QA tầng 14/);
 expect(state.checkoutCalls).toBe(0);
});


test('V1 group saved addresses identify same desk and clear the old recipient for new delivery',async({page})=>{
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
  state.addresses=[{id:'a',recipient:'QA A',phone:'0900000001',address:'Bàn QA'},{id:'b',recipient:'QA B',phone:'0900000002',address:'Bàn QA'}];
  await page.goto('/group-order/qa-group?ui=v1');
  const select=page.getByRole('button',{name:/^Địa chỉ đã lưu:/});
  await select.click();await page.getByRole('option',{name:/Bàn QA.*QA B.*0002/}).click();
  await expect(page.locator('#gs-recipient')).toHaveValue('QA B');
  await select.click();await page.getByRole('option',{name:'Nhập địa chỉ mới'}).click();
  for(const id of ['recipient','phone','address'])await expect(page.locator('#gs-'+id)).toHaveValue('');
  await expect(page.locator('#gs-recipient')).toBeFocused();
});

test('V1 group requires a fresh review when member line prices change without changing the total',async({page})=>{
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';state.changePricesOnQuote=true;
  await page.goto('/group-order/qa-group?ui=v1');
  await page.locator('#gs-recipient').fill('QA');await page.locator('#gs-phone').fill('0900000000');await page.locator('#gs-address').fill('Bàn QA');
  const review=page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true});
  const checkout=page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true});
  await review.click();
  await expect(page.getByRole('alert').filter({hasText:'Giá hoặc quy cách trong nhóm vừa thay đổi'})).toBeVisible();
  await expect(checkout).toHaveCount(0);
  await expect(page.locator('#group-cart-items .gs-line').filter({hasText:'Lốc 6 lon 250ml'})).toContainText('73.200đ');
  expect(state.checkoutCalls).toBe(0);
  await review.click();await expect(checkout).toBeEnabled();
  state.priceOverrides={[products[0]!.id]:70700,[products[1]!.id]:11200};
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(checkout).toHaveCount(0);
  await expect(review).toBeEnabled();
  expect(state.checkoutCalls).toBe(0);
});

test('V1 group restores explicit voucher on refresh without restoring a quote or recipient',async({page})=>{
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  await page.locator('#gs-recipient').fill('QA');await page.locator('#gs-phone').fill('0900000000');await page.locator('#gs-address').fill('Bàn QA');
  await page.locator('#group-delivery details > summary').click();
  await page.getByRole('textbox',{name:'Mã ưu đãi',exact:true}).fill('DOP15K');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button',{name:'Kiểm tra tổng tiền'})).toBeVisible();
  await page.locator('#group-delivery details > summary').click();
  await expect(page.getByRole('textbox',{name:'Mã ưu đãi',exact:true})).toHaveValue('DOP15K');
  await expect(page.locator('#gs-recipient')).toHaveValue('');
  expect(state.quoteRequests).toHaveLength(1);expect(state.checkoutCalls).toBe(0);
});

for(const width of [320,1440])test('V1 group mixed voucher refresh, issuer totals and expiry '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const state=await fixture(page,0,false,'voucher-mixed',2);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  const open=()=>page.locator('#group-delivery details.gs-compact-summary > summary').click();
  const delivery=async()=>{await page.locator('#gs-recipient').fill('QA');await page.locator('#gs-phone').fill('0900000000');await page.locator('#gs-address').fill('Bàn QA');};
  const dop=page.getByRole('textbox',{name:'Voucher DOP Mart'}),seller=page.getByRole('textbox',{name:'Voucher · Gian QA'});
  await delivery();await open();await dop.fill('DOP15K');await seller.fill('SHOP2K');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await expect(page.locator('.gs-v1-review-costs')).toContainText('Ưu đãi sản phẩm');
  await expect(page.locator('.gs-v1-seller-costs')).toContainText('DOP15K · giảm 15.000đ');
  await expect(page.locator('.gs-v1-seller-costs')).toContainText('SHOP2K · giảm 2.000đ');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.reload();await delivery();await open();
  await expect(dop).toHaveValue('DOP15K');await expect(seller).toHaveValue('SHOP2K');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();state.partnerExpired=true;
  await page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'}).click();
  await expect(page.getByRole('alert').filter({hasText:'Voucher của Gian QA đã hết hạn.'})).toHaveCount(1);
  await expect(seller).toHaveValue('');await expect(dop).toHaveValue('DOP15K');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  expect(state.quoteRequests.at(-1).code).toBe('DOP15K');expect(state.quoteRequests.at(-1).sellerVoucherCodes).toBeUndefined();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'})).toBeVisible();
});

test('V1 publishes voucher invalidation after a lost checkout response and delayed room recovery',async({page})=>{
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';state.checkoutLost=true;
  await page.goto('/group-order/qa-group?ui=v1');
  await page.locator('#gs-recipient').fill('QA');await page.locator('#gs-phone').fill('0900000000');await page.locator('#gs-address').fill('Bàn QA');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'}).click();
  await expect(page.getByRole('alert').filter({hasText:'Chưa xác nhận được kết quả đặt hàng'})).toBeVisible();
  const key='dopmart.voucher-wallet.changed.v1';
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  state.readOffline=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('group-member-allocations')).toBeVisible();
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k),key)).not.toBeNull();
  expect(state.checkoutCalls).toBe(1);
});

test('V1 group checkout invalidates a reviewed quote offline and requires a fresh review',async({page,context})=>{
 const s=await fixture(page,0,false,'normal',2);s.status='LOCKED';
 await page.goto('/group-order/qa-group?ui=v1');
 await page.locator('#gs-recipient').fill('Thanh');await page.locator('#gs-phone').fill('0900000000');await page.locator('#gs-address').fill('Văn phòng DOP');
 const review=page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true});
 await review.click();
 const confirm=page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true});
 await expect(confirm).toBeEnabled();const count=s.quoteRequests.length;
 await context.setOffline(true);
 await expect(page.getByText('Mất kết nối mạng.',{exact:false})).toBeVisible();
 await expect(review).toBeDisabled();await expect(confirm).toHaveCount(0);
 expect(s.checkoutCalls).toBe(0);
 await context.setOffline(false);await expect(review).toBeEnabled();await review.click();
 await expect(confirm).toBeEnabled();expect(s.quoteRequests.length).toBeGreaterThan(count);
 expect(s.checkoutCalls).toBe(0);
});

test('V1 group mobile independent panels keep member products and validate closed delivery',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  const delivery=page.locator('#gs-delivery-panel-toggle'),payment=page.locator('#gs-payment-panel-toggle'),products=page.locator('#group-cart-items-toggle');
  await expect(delivery).toBeVisible();await expect(payment).toHaveAttribute('aria-expanded','false');
  await expect(products).toHaveAttribute('aria-expanded','true');
  await expectJoinedDisclosure(page,'gs-delivery-panel');
  await expectJoinedDisclosure(page,'group-cart-items');
  await delivery.click();await expect(page.locator('#gs-recipient')).toBeHidden();
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await expect(delivery).toHaveAttribute('aria-expanded','true');await expect(page.locator('#gs-recipient')).toBeFocused();
  await page.locator('#gs-recipient').fill('Thanh');
  await page.locator('#gs-phone').fill('0900000000');
  await page.locator('#gs-address').fill('Văn phòng DOP');
  await delivery.click();await payment.click();await expect(page.locator('#gs-payment-panel')).toBeVisible();await expectJoinedDisclosure(page,'gs-payment-panel');await payment.click();
  await products.click();await expect(page.locator('#group-cart-items')).toBeHidden();await products.click();
  await expect(page.locator('#group-cart-items .gs-member')).toHaveCount(2);
  for(const member of await page.locator('#group-cart-items .gs-member').all())await expectVerticalRowGap(member.locator('.gs-photo-tile'),16);
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'})).toBeEnabled();
  await expect(delivery).toHaveAccessibleDescription('Đã kiểm tra tổng tiền');
  const reviewedVoucher=page.locator('#gs-reviewed-voucher-panel-toggle');
  await expect(reviewedVoucher).toHaveAttribute('aria-expanded','false');
  await reviewedVoucher.click();await expect(page.locator('#gs-reviewed-voucher-panel')).toBeVisible();
  await reviewedVoucher.click();

  if(process.env.CHECKOUT_PANEL_SHOTS){
    await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CHECKOUT_PANEL_SHOTS+'/group-compact.png',fullPage:true,animations:'disabled'});
  }
  await delivery.click();await expect(page.locator('.gs-reviewed-delivery')).toContainText('Văn phòng DOP');
  await reviewedVoucher.click();await page.getByRole('button',{name:'Sửa voucher',exact:true}).click();
  await expect(page.locator('#group-delivery .gs-v1-voucher-disclosure summary')).toBeFocused();
  await expect(page.locator('#group-delivery .gs-v1-voucher-disclosure')).toHaveJSProperty('open',true);
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await page.setViewportSize({width:1440,height:900});await expect(delivery).toBeHidden();await expect(page.locator('.gs-reviewed-delivery')).toBeVisible();
});

test('V1 desktop group review exposes more rows and explains the remaining scroll', async ({page}) => {
  await page.setViewportSize({width:1366,height:768});
  const state=await fixture(page,0,false,'many-items',5);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  const list=page.locator('.gs-v1-review-items');
  await expect(list.locator('.gs-member')).toHaveCount(5);
  const hint=page.locator('#gs-review-scroll-hint');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('5 thành viên');
  await expect(list).toHaveAttribute('aria-describedby','gs-review-scroll-hint');
  await expect(list).toHaveAttribute('tabindex','0');
  const metrics=await list.evaluate(el=>({height:el.clientHeight,scroll:el.scrollHeight}));
  expect(metrics.height).toBeGreaterThan(198);
  const cta=(await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).boundingBox())!;
  expect(cta.y+cta.height).toBeLessThanOrEqual(768);
  expect(metrics.scroll).toBeGreaterThan(metrics.height);
  await list.focus();
  await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await expect.poll(()=>list.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await expect(list.locator('.gs-member').last()).toBeVisible();
  await expect(page.getByRole('button',{name:'Kiểm tra tổng tiền'})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(hint).toHaveCount(0);
  await expect(list).not.toHaveAttribute('tabindex','0');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

// GROUP-01: match the same formatted-address contract as personal checkout.
for(const width of [390,1440])test('V1 group accepts formatted saved phone and submits canonical phone '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
  const formatted='+84 (28) 1234 5678';
  state.addresses=[{id:'fmt',recipient:'Thanh QA',phone:formatted,address:'Bàn QA'}];
  await page.goto('/group-order/qa-group?ui=v1');
  await page.getByRole('button',{name:/^Địa chỉ đã lưu:/}).click();
  await page.getByRole('option',{name:'Bàn QA'}).click();
  const phone=page.locator('#gs-phone');
  await expect(phone).toHaveValue(formatted);
  await page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true}).click();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true})).toBeEnabled();
  await expect(page.locator('.gs-reviewed-delivery')).toContainText(formatted);
  await page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true}).click();
  await expect(page.locator('.gs-placed-board')).toBeVisible();
  expect(state.quoteRequests).toHaveLength(1);
  expect(state.checkoutRequests).toHaveLength(1);
  expect(state.checkoutRequests[0]).toMatchObject({recipient:'Thanh QA',phone:'+842812345678',address:'Bàn QA',payment:'cod'});
  expect(state.addresses[0].phone).toBe(formatted);
});
test('V1 group invalid phone still blocks quote and focuses the field',async({page})=>{
  const state=await fixture(page,0,false,'normal',2);state.status='LOCKED';
  await page.goto('/group-order/qa-group?ui=v1');
  await page.locator('#gs-recipient').fill('QA');
  await page.locator('#gs-phone').fill('09abc000000');
  await page.locator('#gs-address').fill('Tầng 14');
  await page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true}).click();
  await expect(page.locator('#gs-err-phone')).toContainText('Nhập số điện thoại hợp lệ');
  await expect(page.locator('#gs-phone')).toBeFocused();
  expect(state.quoteRequests).toHaveLength(0);expect(state.checkoutCalls).toBe(0);
});
for(const width of [390,1440])test('V1 group voucher intent is locked during quote and unlocks on failure '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await fixture(page,0,false,'voucher-mixed',2);state.status='LOCKED';
  // Hold the first response until we have checked all visible controls.
  let release!:()=>void;const held=new Promise<void>(resolve=>release=resolve);
  let started=false;
  await page.route('**/api/commerce/group-orders/fixture-group/quote',async r=>{if(!started){started=true;await held;}await r.fallback();});
  state.quoteFail=true;
  await page.goto('/group-order/qa-group?ui=v1');
  await page.locator('#gs-recipient').fill('QA');
  await page.locator('#gs-phone').fill('0900000000');
  await page.locator('#gs-address').fill('Bàn QA');
  await page.locator('#group-delivery details > summary').click();
  const dop=page.getByRole('textbox',{name:'Voucher DOP Mart'}),partner=page.getByRole('textbox',{name:'Voucher · Gian QA'});
  await dop.fill('DOP15K');await partner.fill('SHOP2K');
  const preview=page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true});
  await preview.click();await expect.poll(()=>started).toBe(true);
  await expect(dop).toHaveJSProperty('readOnly',true);await expect(partner).toHaveJSProperty('readOnly',true);
  await expect(page.getByRole('button',{name:'Không dùng voucher',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Không dùng voucher',exact:true})).toHaveCSS('cursor','not-allowed');
  await expect(page.getByRole('button',{name:'Tự động chọn mã tốt nhất',exact:true})).toBeDisabled();
  expect(state.checkoutCalls).toBe(0);
  release();
  await expect(preview).toBeEnabled();
  await expect(dop).toBeEditable();await expect(partner).toBeEditable();
  await expect(page.getByRole('button',{name:'Tự động chọn mã tốt nhất',exact:true})).toBeEnabled();
  state.quoteFail=false;
  await dop.fill('DOP15K');await page.getByRole('button',{name:'Không dùng voucher',exact:true}).click();
  await expect(dop).toHaveValue('');
  await preview.click();
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true})).toBeEnabled();
  expect(state.quoteRequests.at(-1)).toMatchObject({autoVoucher:false,sellerVoucherCodes:{'qa-seller':'SHOP2K'}});
  expect(state.quoteRequests.at(-1).code).toBeUndefined();
  await expect(page.locator('.gs-v1-seller-costs')).not.toContainText('DOP15K');
  await page.getByRole('button',{name:'Xác nhận đặt hàng (COD)',exact:true}).click();
  await expect(page.locator('.gs-placed-board')).toBeVisible();
  expect(state.checkoutRequests).toHaveLength(1);
  expect(state.checkoutRequests[0].code).toBeUndefined();
  expect(state.checkoutRequests[0].sellerVoucherCodes).toEqual({'qa-seller':'SHOP2K'});
});
