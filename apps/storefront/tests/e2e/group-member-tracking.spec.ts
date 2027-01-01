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
async function fixture(page:Page,viewer=1,legacy=false,mode:'normal'|'legacy-partial'|'combo'|'mixed-cancelled'|'uneven'|'many-items'='normal',limit=members.length){
  const sixth={...members[4]!,memberId:'member-5',customerId:'customer-5',customerName:'Nguyễn Thị Minh Anh kiểm thử',items:members[4]!.items.map(item=>({...item,groupItemId:'m5-item0'}))};
  const participants=[...members,sixth].slice(0,limit).map((member,index)=>{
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
    test(`${design} member tracking and design-specific navigation at ${width}`,async({page})=>{
      await page.setViewportSize({width,height:width<700?844:900});await fixture(page);
      await page.goto('/group-order/qa-group?ui='+design);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
      await expect(page.getByTestId('group-order-status')).toBeVisible();
      if(design==='v1'&&width<768){
        const nav=page.getByRole('navigation',{name:'Điều hướng di động'});
        await expect(nav.locator('.bnav-group-accessory')).toHaveCount(0);
        await expect(nav).not.toHaveClass(/mobile-bnav--accessory/);
        await nav.getByRole('button',{name:'Menu cộng đồng',exact:true}).click();
        const menu=page.locator('#mobile-community-menu');
        await expect(menu.getByRole('link',{name:'Theo dõi đơn nhóm',exact:true})).toHaveAttribute('aria-current','page');
        await expect(menu.locator('[aria-current="page"]')).toHaveCount(1);
        if(process.env.CAPTURE_ORDERED_DOCK)await page.screenshot({path:process.env.CAPTURE_ORDERED_DOCK+'/community-'+width+'.png'});
        await menu.getByRole('button',{name:'Đóng menu cộng đồng'}).click();
        if(process.env.CAPTURE_ORDERED_DOCK)await page.screenshot({path:process.env.CAPTURE_ORDERED_DOCK+'/tracking-'+width+'.png'});
      }
      if(process.env.GROUP_TRACK_BEFORE){
        await page.screenshot({path:`/tmp/group-track-before-${design}-${width}.png`});return;
      }
      const panel=page.getByTestId('group-member-allocations');
      await expect(panel).toBeVisible();
      await expect(panel.getByRole('article')).toHaveCount(5);
      await expect(panel.getByRole('article').first()).toHaveAttribute('aria-label','Phần hàng của Hương');
      await expect(panel.getByRole('article').first()).toContainText('Red Bull Extra');
      const own=panel.getByRole('article').first();
      const host=panel.getByRole('article',{name:'Phần hàng của Thanh'});
      if(design==='v1'){
        await expect(own.getByRole('button',{name:/Hương/})).toHaveAttribute('aria-expanded','true');
        await expect(own.getByText('11.200đ × 3',{exact:true})).toBeVisible();
        await expect(own.getByText('= 33.600đ',{exact:true})).toBeVisible();
        await expect(host.getByRole('button',{name:/Thanh/})).toHaveAttribute('aria-expanded','false');
        await expect(host.getByText('Lốc 6 lon 250ml',{exact:true})).toHaveCount(0);
        await host.getByRole('button',{name:/Thanh/}).click();
        await expect(host.getByRole('button',{name:/Thanh/})).toHaveAttribute('aria-expanded','true');
        await expect(host).toContainText('Lốc 6 lon');
        await expect(own.getByRole('button',{name:/Hương/})).toHaveAttribute('aria-expanded','true');
      }else{
        await expect(own).toContainText('SL 3');
        await expect(host).toContainText('Lốc 6 lon');
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const rail=panel.getByLabel('Danh sách phần hàng của từng thành viên');
      if(design==='v3')expect(await rail.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
      if(width<700){
        const details=page.locator('.gs-placed-cost-detail');
        await expect(details).not.toHaveAttribute('open','');
        await details.locator('summary').click();
        await expect(details).toHaveAttribute('open','');
        await expect(details).toContainText('15.000đ');
        await details.locator('summary').click();
      }
      if(process.env.CAPTURE_GROUP_TRACK && width!==320){await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));await page.screenshot({path:`/tmp/group-track-after-${design}-${width}.png`});}
      if(design==='v1'){
        const toggle=host.getByRole('button',{name:/Thanh/});
        await toggle.focus();await page.keyboard.press('Enter');
        await expect(toggle).toHaveAttribute('aria-expanded','false');
        await expect(toggle).toBeFocused();
        await expect(own.getByRole('button',{name:/Hương/})).toHaveAttribute('aria-expanded','true');
        const products=own.getByRole('region',{name:'Sản phẩm của Hương'});
        const productTrack=products.locator('.dop-carousel-track');
        if(await productTrack.evaluate(el=>el.scrollWidth-el.clientWidth>12)){
          if(width>=768){
            await products.getByRole('button',{name:'Cuộn sang phải'}).click();
            await expect.poll(()=>productTrack.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
            await products.getByRole('button',{name:'Cuộn sang trái'}).click();
          }else{
            // Mobile uses native swipe; mouse drag is the carousel's desktop equivalent.
            await productTrack.scrollIntoViewIfNeeded();
            const box=(await productTrack.boundingBox())!;
            await page.mouse.move(box.x+box.width*.75,box.y+30);
            await page.mouse.down();await page.mouse.move(box.x+box.width*.2,box.y+30,{steps:8});await page.mouse.up();
            await expect.poll(()=>productTrack.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
            await page.mouse.move(box.x+box.width*.2,box.y+30);
            await page.mouse.down();await page.mouse.move(box.x+box.width*.75,box.y+30,{steps:8});await page.mouse.up();
          }
          await expect.poll(()=>productTrack.evaluate(el=>el.scrollLeft)).toBeLessThan(3);
        }
      }else{
        await panel.getByRole('button',{name:'Thành viên tiếp theo'}).click();
        await expect.poll(()=>rail.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
        await panel.getByRole('button',{name:'Thành viên trước'}).click();
        await expect.poll(()=>rail.evaluate(el=>el.scrollLeft)).toBeLessThan(3);
      }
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
      if(design==='v1')await expect(panel.getByRole('article').first()).toHaveCSS('border-top-width','2px');
      await expect(panel.getByRole('article')).toHaveCount(5);
      const member=panel.getByRole('article',{name:'Phần hàng của Hương'});
      if(design==='v1'){
        await member.getByRole('button',{name:/Hương/}).click();
        await expect(member.getByText('11.200đ × 3',{exact:true})).toBeVisible();
      }else await expect(member).toContainText('SL 3');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await panel.scrollIntoViewIfNeeded();
      if(process.env.CAPTURE_GROUP_TRACK && width!==320){await page.evaluate(()=>window.scrollTo(0,0));await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));await page.screenshot({path:`/tmp/group-history-after-${design}-${width}.png`,fullPage:true});}
      await expect(page.getByRole('link',{name:'Theo dõi đơn nhóm'})).toBeVisible();
    });
  }
  test(`${design} two-person receipt follows design width`,async({page})=>{
    await page.setViewportSize({width:1440,height:900});await fixture(page,1,false,'normal',2);
    await page.goto('/group-order/qa-group?ui='+design);
    const board=page.locator('.gs-placed-board'),rail=page.getByLabel('Danh sách phần hàng của từng thành viên');
    await expect(page.getByTestId('group-member-allocations').getByRole('article')).toHaveCount(2);
    if(design==='v1')expect((await board.boundingBox())!.width).toBeCloseTo((await page.locator('.gs-inner').boundingBox())!.width,0);
    else expect((await board.boundingBox())!.width).toBeLessThanOrEqual(1040);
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
    if(design==='v1')expect((await board.boundingBox())!.width).toBeCloseTo((await page.locator('.gs-inner').boundingBox())!.width,0);
    else expect((await board.boundingBox())!.width).toBeLessThanOrEqual(1040);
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
    await expect(page.getByRole('heading',{name:/Giỏ(?: hàng| cá nhân)? đang trống/})).toBeVisible();
  });
}

// The V1 order receipt follows the normal page content edges regardless of
// member count. Highlight uses a real, uniform border that child backgrounds
// cannot cover; V3 keeps its compact receipt layout and palette.
for (const width of [390,1440,1920]) {
  test(`v1 full-width receipt and intact own-card border at ${width}`,async({page})=>{
    await page.setViewportSize({width,height:width<700?844:900});
    await fixture(page,1,false,'uneven',2);
    await page.goto('/group-order/qa-group?ui=v1');
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');
    const panel=page.getByTestId('group-member-allocations');
    const cards=panel.getByRole('article');
    await expect(cards).toHaveCount(2);
    const own=panel.locator('.gma-member[data-own="true"]');
    await expect(own).toContainText('Bạn');
    await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
    const board=page.locator('.gs-placed-board');
    const container=page.locator('.group-studio .gs-inner');
    const geometry=await own.evaluate(el=>{
      const s=getComputedStyle(el);
      return {widths:[s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth],colors:[s.borderTopColor,s.borderRightColor,s.borderBottomColor,s.borderLeftColor],shadow:s.boxShadow};
    });
    const bounds=(await board.boundingBox())!;
    const outer=(await container.boundingBox())!;
    console.log(JSON.stringify({width,board:bounds.width,container:outer.width,geometry}));
    if(process.env.CAPTURE_V1_GROUP_RECEIPT){
      await page.screenshot({path:`/tmp/v1-group-receipt-${process.env.CAPTURE_V1_GROUP_RECEIPT}-${width}.png`,fullPage:false});
      if(width<700&&process.env.CAPTURE_V1_GROUP_RECEIPT!=='before'){
        await own.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        await page.screenshot({path:`/tmp/v1-group-receipt-${process.env.CAPTURE_V1_GROUP_RECEIPT}-detail-${width}.png`});
      }
    }
    if(process.env.CAPTURE_V1_GROUP_RECEIPT==='before')return;
    expect(Math.abs(bounds.x-outer.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(bounds.width-outer.width)).toBeLessThanOrEqual(1);
    expect(geometry.widths).toEqual(['2px','2px','2px','2px']);
    expect(new Set(geometry.colors).size).toBe(1);
    expect(geometry.shadow).toBe('none');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const list=panel.getByLabel('Danh sách phần hàng của từng thành viên');
    expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
    const products=own.getByRole('region',{name:'Sản phẩm của Hương'});
    const track=products.locator('.dop-carousel-track');
    expect(await track.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
    const toggle=panel.getByRole('article',{name:'Phần hàng của Thanh'}).getByRole('button',{name:/Thanh/});
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await expect(toggle).toContainText('70.700đ');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    if(process.env.CAPTURE_V1_GROUP_RECEIPT){
      await page.evaluate(()=>scrollTo(0,0));
      await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
      await page.screenshot({path:`/tmp/v1-group-receipt-${process.env.CAPTURE_V1_GROUP_RECEIPT}-both-${width}.png`,fullPage:true});
    }
  });
}

for(const width of [390,1440]){
  test(`v1 long product rail scrolls inside expanded member at ${width}`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await fixture(page,1,false,'many-items',2);
    await page.goto('/group-order/qa-group?ui=v1');
    const own=page.getByRole('article',{name:'Phần hàng của Hương'});
    const products=own.getByRole('region',{name:'Sản phẩm của Hương'});
    const track=products.locator('.dop-carousel-track');
    await expect(products.locator('.gma-v1-item')).toHaveCount(9);
    expect(await track.evaluate(el=>el.scrollWidth>el.clientWidth+12)).toBe(true);
    if(width>=768){
      await products.getByRole('button',{name:'Cuộn sang phải'}).click();
      await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
      await products.getByRole('button',{name:'Cuộn sang trái'}).click();
      await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeLessThan(3);
    }else{
      await track.scrollIntoViewIfNeeded();
      const box=(await track.boundingBox())!;
      await page.mouse.move(box.x+box.width*.8,box.y+30);
      await page.mouse.down();await page.mouse.move(box.x+box.width*.2,box.y+30,{steps:8});await page.mouse.up();
      await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await own.getByRole('button',{name:/Hương/}).click();
    await expect(products).toHaveCount(0);
    await own.getByRole('button',{name:/Hương/}).click();
    await expect(products.locator('.gma-v1-item')).toHaveCount(9);
  });
}

for(const width of [320,390,768,1440,1920,2560]){
  test(`v1 order workspace header alignment and sidebar at ${width}`,async({page})=>{
    await page.setViewportSize({width,height:900});
    await fixture(page,1,false,'uneven',2);
    await page.goto('/group-order/qa-group?ui=v1');
    const member=page.getByRole('article',{name:'Phần hàng của Hương'});
    const toggle=member.getByRole('button',{name:/Hương/});
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    const summary=page.getByRole('region',{name:'Thông tin đơn nhóm'});
    const main=page.locator('.gs-placed-left');
    await expect(main.locator('.gs-placed-title')).toBeVisible();
    await expect(main.getByTestId('group-member-allocations')).toBeVisible();
    for(const prop of ['background-color','border-top-width','border-top-color','border-top-left-radius','padding-top','padding-left']){
      expect(await main.evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),prop)).toEqual(await summary.evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),prop));
    }
    await expect(summary).toContainText('119.900đ');
    await expect(summary).toHaveCSS('border-top-width','1px');
    await expect(summary.locator('.customer212-tracking')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(summary.locator('.gs-placed-payment')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(summary.locator('.gs-placed-payment')).toHaveCSS('border-top-width','1px');
    await expect(summary.getByRole('link',{name:'Tiếp tục mua sắm',exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:'Tiếp tục mua sắm',exact:true})).toHaveCount(1);
    const geometry=await toggle.evaluate(el=>{
      const avatar=el.querySelector('.gma-avatar')!.getBoundingClientRect();
      const copy=el.querySelector('.gma-person-copy')!.getBoundingClientRect();
      const name=el.querySelector('.gma-v1-name strong')!.getBoundingClientRect();
      const amount=el.querySelector('.gma-v1-total')!.getBoundingClientRect();
      const arrow=el.querySelector('.gma-v1-chevron')!.getBoundingClientRect();
      const header=el.getBoundingClientRect();
      return {nameLeft:name.left,avatarRight:avatar.right,copyRight:copy.right,amountLeft:amount.left,amountRight:amount.right,arrowLeft:arrow.left,arrowRight:arrow.right,headerRight:header.right,display:getComputedStyle(el).display};
    });
    expect(geometry.display).toBe('grid');
    expect(geometry.nameLeft-geometry.avatarRight).toBeGreaterThanOrEqual(0);
    expect(geometry.nameLeft-geometry.avatarRight).toBeLessThanOrEqual(16);
    expect(geometry.copyRight).toBeLessThanOrEqual(geometry.amountLeft);
    expect(geometry.amountRight).toBeLessThanOrEqual(geometry.arrowLeft);
    expect(geometry.arrowRight).toBeLessThan(geometry.headerRight);
    const s=(await summary.boundingBox())!,m=(await main.boundingBox())!;
    if(width>900){
      expect(s.x).toBeGreaterThanOrEqual(m.x+m.width);
      expect(Math.abs(s.y-m.y)).toBeLessThanOrEqual(1);
      expect(s.width).toBeLessThanOrEqual(396);
    }else{
      expect(Math.abs(s.x-m.x)).toBeLessThanOrEqual(1);
      expect(m.y+m.height).toBeLessThanOrEqual(s.y);
    }
    await summary.getByText('Chi tiết chi phí',{exact:false}).click();
    await expect(summary).toContainText('15.000đ');
    await summary.getByText('Chi tiết chi phí',{exact:false}).click();
    await expect(page.getByTestId('group-order-status')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(process.env.CAPTURE_GROUP_REDESIGN && [390,1440,1920].includes(width)){
      await page.locator('img:visible').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode().catch(()=>{}))));
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:`/tmp/group-redesign-${process.env.CAPTURE_GROUP_REDESIGN}-open-${width}.png`});
      if(width===390){
        await member.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
        await page.screenshot({path:`/tmp/group-redesign-${process.env.CAPTURE_GROUP_REDESIGN}-detail-${width}.png`});
      }
    }
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(process.env.CAPTURE_GROUP_REDESIGN && [390,1440,1920].includes(width)){
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:`/tmp/group-redesign-${process.env.CAPTURE_GROUP_REDESIGN}-closed-${width}.png`});
    }
  });
}


for(const width of [320,390,1440])test('V1 six-member allocation stays attributable and reachable '+width,async({page})=>{
  await page.setViewportSize({width,height:width<700?844:900});
  await fixture(page,5,false,'many-items',6);
  await page.goto('/group-order/qa-group?ui=v1');
  const panel=page.getByTestId('group-member-allocations');
  const cards=panel.getByRole('article');
  await expect(cards).toHaveCount(6);
  const own=cards.first();
  await expect(own).toHaveAttribute('aria-label','Phần hàng của Nguyễn Thị Minh Anh kiểm thử');
  await expect(own).toContainText('Bạn');
  await expect(own.getByRole('button',{name:/Nguyễn Thị Minh Anh kiểm thử/})).toHaveAttribute('aria-expanded','true');
  await expect(own.locator('.gma-v1-item')).toHaveCount(9);
  const track=own.locator('.dop-carousel-track');
  expect(await track.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
  await track.evaluate(el=>el.scrollLeft=el.scrollWidth-el.clientWidth);
  await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  for(const card of (await cards.all()).slice(1)){
    const toggle=card.getByRole('button').first();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(toggle).toBeFocused();
    await expect(card.locator('.gma-v1-equation').first()).toBeVisible();
    expect(await toggle.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  }
  await expect(own.getByRole('button',{name:/Nguyễn Thị Minh Anh kiểm thử/})).toHaveAttribute('aria-expanded','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await panel.screenshot({path:test.info().outputPath('six-members.png')});
});
