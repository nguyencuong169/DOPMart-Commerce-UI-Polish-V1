import { expect, test, type Page } from '@playwright/test';

const products = [{
  id:'pair-snack', name:'Snack QA', category:'snacks', brand:'DOP', price:12500, unit:'Gói', baseUnit:'gói', active:true,
  inventory:{quantity:40}, imagePath:'uploads/products/fixture/snack.webp',
  units:[{id:'single',name:'Gói',multiplier:1,price:12500,isDefault:true},{id:'pack',name:'Lốc 4',multiplier:4,price:48000}],
}, {
  id:'pair-water', name:'Nước QA', category:'drinks', brand:'DOP', price:10000, unit:'Lon', baseUnit:'lon', active:true,
  inventory:{quantity:30},imagePath:'uploads/products/fixture/water.webp',
  units:[{id:'can',name:'Lon',multiplier:1,price:10000,isDefault:true}],
}];
type Write = { productId:string; unitId:string; quantity:number; expectedQuantity:number };
type Scenario = 'first-denied' | 'second-denied' | 'second-ack-lost' | 'second-network-failed' | 'stock-after-first';
async function fixture(page: Page, scenario: Scenario) {
  const writes: Write[] = [], cart = new Map<string,Write>();
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','pdp-pair-fixture'));
  await page.route('**/api/**', async route => {
    const req=route.request(), path=new URL(req.url()).pathname;
    let json:unknown=[];
    if(path==='/api/products') json=products.map(p=>scenario==='stock-after-first'&&cart.size&&p.id==='pair-water'?{...p,inventory:{quantity:0}}:p);
    else if(path.startsWith('/api/products/')) json=products.find(p=>p.id===path.split('/').at(-1));
    else if(path==='/api/categories') json=[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'}];
    else if(path==='/api/commerce/profile') json={id:'pair-owner',name:'Khách QA',email:'pair@example.test'};
    else if(path==='/api/commerce/cart') json=[...cart.values()].map(row=>{
      const product=products.find(p=>p.id===row.productId)!;
      const unit=product.units.find(u=>u.id===row.unitId)!;
      return {id:row.productId+':'+row.unitId,productId:row.productId,unitId:row.unitId,
        unitName:unit.name,unitMultiplier:unit.multiplier,unitPrice:unit.price,quantity:row.quantity,availableUnitStock:30,product};
    });
    else if(path.startsWith('/api/commerce/cart/')&&req.method()==='PUT') {
      const productId=path.split('/').at(-1)!;
      const {unitId,quantity,expectedQuantity}=req.postDataJSON() as Omit<Write,'productId'>;
      const row={productId,unitId,quantity,expectedQuantity};
      writes.push(row);
      if ((scenario==='first-denied'&&writes.length===1)||(scenario==='second-denied'&&writes.length===2))
        return route.fulfill({status:409,json:{message:'Đã hết tồn kho'}});
      if (scenario==='second-network-failed'&&writes.length===2) return route.abort('failed');
      cart.set(productId+':'+unitId,row);
      if (scenario==='second-ack-lost'&&writes.length===2) return route.abort('failed');
      json={ok:true};
    }
    return route.fulfill({json});
  });
  await page.route('**/uploads/products/fixture/**',route=>route.fulfill({ contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="100"><rect width="60" height="100"/></svg>' }));
  await page.emulateMedia({reducedMotion:'reduce'});
  return {writes,cart};
}
async function open(page:Page,width=390) {
  await page.setViewportSize({width,height:844});
  await page.goto('/product?id=pair-snack&ui=v1');
  await expect(page.getByRole('heading',{name:'Snack QA',exact:true})).toBeVisible();
  await page.getByRole('radio',{name:/Lốc 4/}).click();
  return page.locator('.pdp25-bundle');
}
for (const scenario of ['first-denied','second-denied','second-network-failed','stock-after-first'] as const) {
  test(`V1 pair ${scenario}: never replay attempted leg after failure or reload`,async({page})=>{
    const {writes,cart}=await fixture(page,scenario);
    const pair=await open(page);
    const add=pair.getByRole('button',{name:'Thêm cả hai',exact:true});
    await expect(add).toBeEnabled();
    await add.click();
    const review=pair.getByRole('button',{name:'Kiểm tra giỏ',exact:true});
    await expect(review).toBeEnabled();
    const firstConfirmed=scenario!=='first-denied';
    await expect(pair.getByRole('status')).toContainText(firstConfirmed?'Đã xác nhận thêm 1 món':'Chưa xác nhận được thay đổi');
    await expect(pair.getByRole('status')).toContainText('Snack QA (Lốc 4)');
    const first={productId:'pair-snack',unitId:'pack',quantity:1,expectedQuantity:0};
    expect(writes[0]).toEqual(first);
    expect(writes.length).toBe(scenario==='first-denied'||scenario==='stock-after-first'?1:2);
    expect(cart.size).toBe(firstConfirmed?1:0);
    await page.reload();
    await expect(review).toBeEnabled();
    await expect(add).toHaveCount(0);
    const before=structuredClone(writes);
    await review.click();
    await expect(page).toHaveURL(/\/cart(?:[?#]|$)/);
    expect(writes).toEqual(before);
    expect(cart.size).toBe(firstConfirmed?1:0);
  });
}
test('V1 lost ACK with exact authoritative quantity is confirmed, then opens basket without another write',async({page})=>{
  const {writes,cart}=await fixture(page,'second-ack-lost');
  const pair=await open(page,1440);
  await pair.getByRole('button',{name:'Thêm cả hai',exact:true}).click();
  await expect(pair.getByRole('status')).toContainText('Đã thêm đủ 2 món');
  const next=pair.getByRole('button',{name:'Mở giỏ',exact:true});
  await expect(next).toHaveAttribute('data-phase','next');
  expect(writes).toEqual([
    {productId:'pair-snack',unitId:'pack',quantity:1,expectedQuantity:0},
    {productId:'pair-water',unitId:'can',quantity:1,expectedQuantity:0},
  ]);
  expect(cart.size).toBe(2);
  await next.click();
  await expect(page).toHaveURL(/\/cart(?:[?#]|$)/);
  expect(writes.length).toBe(2);
});

test('V1 pair preserves original group and never writes the second leg after switching to personal shopping',async({page})=>{
  const groupWrites: Write[] = [];
  let personalWrites=0;
  const groupRows:Write[]=[];
  let releaseFirst!:()=>void;
  const firstAcknowledgment=new Promise<void>(resolve=>{releaseFirst=resolve;});
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','pdp-pair-group-member');
    localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'team-pair',mode:'group',target:'team-pair'}));
  });
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const lines=groupRows.map(row=>{
      const p=products.find(p=>p.id===row.productId)!;
      const unit=p.units.find(u=>u.id===row.unitId)!;
      return {id:row.productId+':'+row.unitId,...row,product:{...p,price:unit.price,unit:unit.name}};
    });
    const snapshot=()=>({id:'group-pair',inviteCode:'team-pair',name:'Nhóm QA',status:'OPEN',revision:groupWrites.length,
      expiresAt:new Date(Date.now()+120000).toISOString(),ownerId:'host',owner:{id:'host',name:'Trưởng nhóm'},
      isOwner:false,isMember:true,members:[{id:'member',customerId:'member',isMe:true,
        customer:{id:'member',name:'Thành viên'},items:lines,readyAt:null}],items:lines,total:0,itemCount:lines.length});
    let json:unknown=[];
    if(path==='/api/products')json=products;
    else if(path.startsWith('/api/products/'))json=products.find(p=>p.id===path.split('/').at(-1));
    else if(path==='/api/categories')json=[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'}];
    else if(path==='/api/commerce/profile')json={id:'member',name:'Thành viên',email:'pair-group@example.test'};
    else if(path==='/api/commerce/group-orders/invite/team-pair')json=snapshot();
    else if(path.startsWith('/api/commerce/group-orders/group-pair/items/')&&req.method()==='PUT'){
      const productId=path.split('/').at(-1)!;
      const {unitId,quantity,expectedQuantity}=req.postDataJSON() as Omit<Write,'productId'>;
      const row={productId,unitId,quantity,expectedQuantity};
      groupWrites.push(row);groupRows.push(row);
      if(groupWrites.length===1) await firstAcknowledgment;
      json={ok:true};
    }else if(path.startsWith('/api/commerce/cart/')&&req.method()==='PUT')personalWrites++;
    await route.fulfill({json});
  });
  const pair=await open(page,390);
  const add=pair.getByRole('button',{name:'Thêm cả hai vào giỏ nhóm',exact:true});
  await expect(add).toBeEnabled();
  await add.click();
  try {
    await expect.poll(()=>groupWrites.length).toBe(1);
    await expect(pair.getByRole('button',{name:/Đang thêm 1\/2/})).toBeDisabled();
    await page.getByRole('button',{name:'Mua cá nhân',exact:true}).click();
  } finally { releaseFirst(); }
  const review=pair.getByRole('button',{name:'Kiểm tra giỏ',exact:true});
  await expect(review).toBeEnabled();
  await expect(pair.getByRole('status')).toContainText('Kiểm tra giỏ nhóm');
  expect(groupWrites).toEqual([{productId:'pair-snack',unitId:'pack',quantity:1,expectedQuantity:0}]);
  expect(personalWrites).toBe(0);
  await review.click();
  // If the original room is no longer verified, group history is safer than
  // taking the user to a different basket or exposing an unverified room.
  await expect(page).toHaveURL(/\/group-order(?:\/team-pair|s)(?:[?#]|$)/);
  expect(groupWrites.length).toBe(1);expect(personalWrites).toBe(0);
});
