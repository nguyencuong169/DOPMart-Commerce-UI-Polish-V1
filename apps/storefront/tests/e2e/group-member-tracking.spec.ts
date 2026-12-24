import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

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
async function fixture(page:Page,viewer=1,legacy=false,mode:'normal'|'legacy-partial'|'combo'|'mixed-cancelled'='normal',limit=members.length){
  const participants=members.slice(0,limit);
  const localSubtotal=participants.reduce((n,m)=>n+m.subtotal,0);
  const localOrder={...order,subtotal:localSubtotal,total:localSubtotal-15000,items:orderItems.filter(i=>participants.some(m=>m.items.some(it=>it.groupItemId===i.id))),
    sellerOrders:mode==='mixed-cancelled'?[{id:'seller-dop',sellerName:'DOP Mart',status:'confirmed',total:localSubtotal-115000,managedBySeller:false},{id:'seller-partner',sellerName:'Gian hàng liên kết',status:'cancelled',total:100000,managedBySeller:true}]:[]};
  const allocations=structuredClone(participants) as Array<any>;
  if(mode==='legacy-partial'){allocations[viewer].items[0].unitPrice=null;allocations[viewer].items[0].metadataAtSale=false;allocations[viewer].subtotal=null;}
  if(mode==='combo'){allocations[viewer].items.push({groupItemId:'saved-combo-item',productId:'combo:qa-combo',comboId:'qa-combo',productName:'Combo đã đặt',unitName:'Combo',unitMultiplier:1,quantity:2,unitPrice:25000,imagePath:null,components:[{productId:products[1]!.id,productName:products[1]!.name,unitName:'Lon',quantity:4,imagePath:products[1]!.imagePath},{productId:products[2]!.id,productName:products[2]!.name,unitName:'Hũ',quantity:2,imagePath:products[2]!.imagePath}]});allocations[viewer].subtotal+=50000;}
  const state={status:'ORDERED',orderStatus:'confirmed',cartCleared:false,checkoutCalls:0,cartReads:0};
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-member'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const snapshot={id:'fixture-group',inviteCode:'qa-group',name:'Đơn nhóm DOP Mart',status:state.status,ownerId:'customer-0',owner:{id:'customer-0',name:'Thanh'},createdAt:localOrder.createdAt,expiresAt:new Date(Date.now()+1200000).toISOString(),revision:state.checkoutCalls+1,isOwner:viewer===0,isMember:true,
      members:participants.map(m=>({id:m.memberId,customerId:m.customerId,customer:{id:m.customerId,name:m.customerName},isMe:m.customerId==='customer-'+viewer,readyAt:localOrder.createdAt,items:m.items.map(i=>({id:i.groupItemId,productId:i.productId,unitId:i.unitId,quantity:i.quantity,product:products.find(p=>p.id===i.productId)}))})),
      items:participants.flatMap(m=>m.items.map(i=>({id:i.groupItemId,productId:i.productId,unitId:i.unitId,quantity:i.quantity,product:products.find(p=>p.id===i.productId)}))),
      total:localOrder.total, itemCount:participants.reduce((n,m)=>n+m.items.reduce((s,i)=>s+i.quantity,0),0),
      orderId:state.status==='ORDERED'?localOrder.id:null,order:state.status==='ORDERED'?{...localOrder,status:state.orderStatus}:null,
      memberAllocations:state.status==='ORDERED'&&!legacy?allocations:null,allocationSource:legacy?'unavailable':mode==='legacy-partial'?'legacy':'snapshot'};
    let data:unknown=[];
    if(path.endsWith('/group-orders/invite/qa-group'))data=snapshot;
    else if(path.endsWith('/group-orders/fixture-group/quote'))data={...localOrder,reviewToken:'qa-token'};
    else if(path.endsWith('/group-orders/fixture-group/checkout')){state.checkoutCalls++;state.status='ORDERED';state.cartCleared=true;data=localOrder;}
    else if(path.endsWith('/commerce/orders'))data=viewer===0?[{...localOrder,status:state.orderStatus,groupOrder:{id:'fixture-group',inviteCode:'qa-group',ownerId:'customer-0',name:'Đơn nhóm DOP Mart',memberAllocations:legacy?null:allocations,allocationSource:legacy?'unavailable':mode==='legacy-partial'?'legacy':'snapshot'}}]:[];
    else if(path.endsWith('/commerce/group-orders'))data=[snapshot];
    else if(path.endsWith('/commerce/group-orders/active'))data=[];
    else if(path.endsWith('/commerce/profile'))data={id:'customer-'+viewer,name:participants[viewer]!.customerName,email:'qa@example.test'};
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
for(const design of ['v1','v3']){
  for(const width of [320,390,1440]){
    test(`${design} member tracking and horizontal columns at ${width}`,async({page})=>{
      await page.setViewportSize({width,height:width<700?844:900});await fixture(page);
      await page.goto('/group-order/qa-group?ui='+design);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
      await expect(page.getByTestId('group-order-status')).toBeVisible();
      if(process.env.GROUP_TRACK_BEFORE){
        await page.screenshot({path:`/tmp/group-track-before-${design}-${width}.png`});return;
      }
      const panel=page.getByTestId('group-member-allocations');
      await expect(panel).toBeVisible();
      await expect(panel.getByRole('article')).toHaveCount(5);
      await expect(panel.getByRole('article').first()).toHaveAttribute('aria-label','Phần hàng của Hương');
      await expect(panel.getByRole('article').first()).toContainText('Red Bull Extra');
      await expect(panel.getByRole('article').first()).toContainText('SL 3');
      await expect(panel.getByRole('article').filter({hasText:'Thanh'})).toContainText('Lốc 6 lon');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const rail=panel.getByLabel('Danh sách phần hàng của từng thành viên');
      expect(await rail.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
      if(width<700){
        const details=page.locator('.gs-placed-cost-detail');
        await expect(details).not.toHaveAttribute('open','');
        await details.locator('summary').click();
        await expect(details).toHaveAttribute('open','');
        await expect(details).toContainText('15.000đ');
        await details.locator('summary').click();
      }
      if(process.env.CAPTURE_GROUP_TRACK && width!==320){await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));await page.screenshot({path:`/tmp/group-track-after-${design}-${width}.png`});}
      await panel.getByRole('button',{name:'Thành viên tiếp theo'}).click();
      await expect.poll(()=>rail.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
      await panel.getByRole('button',{name:'Thành viên trước'}).click();
      await expect.poll(()=>rail.evaluate(el=>el.scrollLeft)).toBeLessThan(3);
      await expect(page.getByRole('link',{name:'Xem đơn hàng',exact:true})).toHaveCount(0);
    });
    test(`${design} owner order history has packing allocation at ${width}`,async({page})=>{
      await page.setViewportSize({width,height:width<700?844:900});await fixture(page,0);
      await page.goto('/orders?order='+order.id+'&ui='+design);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
      await expect(page.getByText('QA-GROUP-200',{exact:false}).first()).toBeVisible();
      if(process.env.GROUP_TRACK_BEFORE){
        await page.screenshot({path:`/tmp/group-history-before-${design}-${width}.png`,fullPage:true});return;
      }
      const panel=page.getByTestId('group-member-allocations');
      await expect(panel).toBeVisible();
      await expect(panel.getByRole('article').first()).toHaveAttribute('aria-label','Phần hàng của Thanh');
      await expect(panel.getByRole('article')).toHaveCount(5);
      await expect(panel.getByRole('article').filter({hasText:'Hương'})).toContainText('SL 3');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await panel.scrollIntoViewIfNeeded();
      if(process.env.CAPTURE_GROUP_TRACK && width!==320){await page.evaluate(()=>window.scrollTo(0,0));await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));await page.screenshot({path:`/tmp/group-history-after-${design}-${width}.png`,fullPage:true});}
      await expect(page.getByRole('link',{name:'Theo dõi đơn nhóm'})).toBeVisible();
    });
  }
  test(`${design} two-person receipt fits content, not whole desktop viewport`,async({page})=>{
    await page.setViewportSize({width:1440,height:900});await fixture(page,1,false,'normal',2);
    await page.goto('/group-order/qa-group?ui='+design);
    const board=page.locator('.gs-placed-board'),rail=page.getByLabel('Danh sách phần hàng của từng thành viên');
    await expect(page.getByTestId('group-member-allocations').getByRole('article')).toHaveCount(2);
    expect((await board.boundingBox())!.width).toBeLessThanOrEqual(1040);
    expect(await rail.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
    const cost=page.locator('.gs-placed-cost-detail');
    await expect(cost).not.toHaveAttribute('open','');
    if(process.env.CAPTURE_GROUP_TRACK){
      await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
      await page.screenshot({path:`/tmp/group-track-two-after-${design}-1440.png`});
    }
    await cost.locator('summary').click();await expect(cost).toHaveAttribute('open','');
    await expect(cost).toContainText('15.000đ');
    await cost.locator('summary').click();
    await page.setViewportSize({width:1920,height:1080});
    expect((await board.boundingBox())!.width).toBeLessThanOrEqual(1040);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
  test(`${design} paid-state strip makes cancelled amounts unambiguous`,async({page})=>{
    const state=await fixture(page,1);state.orderStatus='cancelled';
    await page.goto('/group-order/qa-group?ui='+design);
    const total=page.locator('.gs-placed-total');
    await expect(total).toContainText('Không cần thanh toán');
    await expect(total.locator('strong')).toHaveText('0đ');
    await page.locator('.gs-placed-cost-detail summary').click();
    await expect(page.locator('.gs-placed-cost-detail')).toContainText('296.900đ');
  });
  test(`${design} partial seller cancellation highlights remaining total`,async({page})=>{
    await fixture(page,1,false,'mixed-cancelled');
    await page.goto('/group-order/qa-group?ui='+design);
    await expect(page.getByTestId('group-non-cancelled-total')).toHaveText('196.900đ');
    await expect(page.locator('.gs-placed-total')).toContainText('Tổng phần đơn không hủy');
    await page.locator('.gs-placed-cost-detail summary').click();
    await expect(page.locator('.gs-placed-cost-detail')).toContainText('296.900đ');
  });
  test(`${design} legacy order remains truthful`,async({page})=>{
    await fixture(page,0,true);
    await page.goto('/orders?order='+order.id+'&ui='+design);
    await expect(page.getByText('Chưa có dữ liệu phân chia theo thành viên',{exact:false})).toBeVisible();
    await expect(page.getByTestId('group-member-allocations')).toHaveCount(0);
    await expect(page.locator('.customer26-order-detail')).toContainText('Red Bull');
  });
  test(`${design} legacy partial attribution never invents historical price`,async({page})=>{
    await fixture(page,1,false,'legacy-partial');
    await page.goto('/group-order/qa-group?ui='+design);
    const own=page.getByTestId('group-member-allocations').getByRole('article',{name:'Phần hàng của Hương'});
    await expect(own).toContainText('Thông tin đơn cũ chưa đối chiếu đủ');
    await expect(own).toContainText('SL 3');
    await expect(own).not.toContainText('33.600đ');
    await expect(own.getByText('Tạm tính',{exact:true})).toHaveCount(0);
  });
  test(`${design} preserves physical combo components for the receiving member`,async({page})=>{
    await fixture(page,1,false,'combo');
    await page.goto('/group-order/qa-group?ui='+design);
    const own=page.getByTestId('group-member-allocations').getByRole('article',{name:'Phần hàng của Hương'});
    await expect(own).toContainText('Combo đã đặt');
    const parts=own.getByLabel('Sản phẩm thành phần trong combo');
    await expect(parts).toContainText('Red Bull Extra');
    await expect(parts).toContainText('×4');
    await expect(parts).toContainText('×2');
  });
  test(`${design} member can reopen completed group from history`,async({page})=>{
    const state=await fixture(page,1);state.orderStatus='completed';
    await page.goto('/group-orders?ui='+design);
    const history=page.getByRole('region',{name:'Lịch sử đơn nhóm'});
    await expect(history).toBeVisible();
    await history.getByRole('link',{name:/Đơn nhóm DOP Mart/}).click();
    await expect(page.getByTestId('group-member-allocations').getByRole('article',{name:'Phần hàng của Hương'})).toBeVisible();
    await expect(page.getByTestId('group-order-status')).toContainText('Đã giao');
  });
  test(`${design} committed checkout refreshes personal cart`,async({page})=>{
    await page.setViewportSize({width:1440,height:900});const state=await fixture(page,0);state.status='LOCKED';
    await page.goto('/group-order/qa-group?ui='+design);
    await page.getByRole('textbox',{name:'Người nhận'}).fill('Thanh');
    await page.getByRole('textbox',{name:'Số điện thoại'}).fill('0900000000');
    await page.getByRole('textbox',{name:'Địa chỉ giao hàng'}).fill('Văn phòng DOP');
    await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
    const initialReads=state.cartReads;
    await page.getByRole('button',{name:'Xác nhận đặt hàng (COD)'}).click();
    await expect(page.getByTestId('group-member-allocations')).toBeVisible();
    expect(state.checkoutCalls).toBe(1);
    await expect.poll(()=>state.cartReads).toBeGreaterThan(initialReads);
    await expect(page.getByRole('link',{name:'Giỏ cá nhân, 0 sản phẩm'})).toBeVisible();
    await page.goto('/cart?ui='+design);
    await expect(page.getByRole('heading',{name:/Giỏ( hàng)? đang trống/})).toBeVisible();
  });
}
