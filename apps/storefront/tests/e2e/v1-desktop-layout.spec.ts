import {expect,test,type Page} from '@playwright/test';

const product={id:'fixture-no-unit',name:'Sữa QA',category:'drinks',unit:'Hộp 180ml',brand:'QA',active:true,price:11500,oldPrice:13000,inventory:{quantity:30,availableQuantity:30},units:[]};
const profile={id:'fixture',name:'Nguyễn Minh Anh',phone:'0900000000',email:'fixture@example.test'};
const address={id:'office',recipient:profile.name,phone:profile.phone,address:'Bàn A12 · Tầng 3',label:'Văn phòng',detail:'Bàn A12 · Tầng 3'};
const store={id:'qa-store',name:'Gian hàng QA',tagline:'Món QA',themeTone:'green',status:'ACTIVE',isOpenNow:true,availability:'open',activeProductCount:1,inStockProductCount:1,availableProductCount:1,previewProducts:[product]};
async function fixture(page:Page,count=5) {
  const writes:string[]=[];
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-desktop'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',r=>{
    const p=new URL(r.request().url()).pathname;
    if(r.request().method()!=='GET')writes.push(p);
    if(p.endsWith('/group-orders/invite/missing'))return r.fulfill({status:404,json:{message:'Not found'}});
    const json=p==='/api/products'?[product]
      :p==='/api/categories'?Array.from({length:count},(_,i)=>({id:i?'cat-'+i:'drinks',name:'Danh mục '+(i+1)}))
      :p==='/api/commerce/profile'?profile
      :p==='/api/commerce/addresses'?[address]
      :p==='/api/partner-stores'?[store]
      :p.endsWith('/notifications')?{items:[],unreadCount:0}:[];
    return r.fulfill({json});
  });
  return writes;
}
for(const count of [5,8])test('V1 Full HD category rail fills free space without hiding '+count+' categories',async({page})=>{
  await page.setViewportSize({width:1920,height:1080});
  await fixture(page,count);
  await page.goto('/?ui=v1');
  const rail=page.locator('#category-list');
  const tiles=rail.locator('.cat-card');
  await expect(tiles).toHaveCount(count);
  if(count===5){
    const boxes=await Promise.all((await tiles.all()).map(x=>x.boundingBox()));
    expect(boxes[0]!.width).toBeGreaterThanOrEqual(300);
    expect(boxes[1]!.x-boxes[0]!.x-boxes[0]!.width).toBeLessThan(80);
    expect(await rail.evaluate(e=>e.scrollWidth<=e.clientWidth+2)).toBe(true);
  } else {
    expect(await rail.evaluate(e=>e.scrollWidth>e.clientWidth)).toBe(true);
    const next=page.getByRole('region',{name:'Danh mục sản phẩm'}).getByRole('button',{name:'Cuộn sang phải'});
    await next.click();
    await expect.poll(()=>rail.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);
    await tiles.last().scrollIntoViewIfNeeded();
    await expect(tiles.last()).toBeInViewport();
    await tiles.last().click();await expect(page).toHaveURL(/products/);
  }
});
for(const width of [1366,1920])test('V1 desktop disabled seller card and address row remain usable '+width,async({page})=>{
  await page.setViewportSize({width,height:width===1920?1080:768});
  const writes=await fixture(page);
  // An explicitly empty unit array is a valid legacy base offer. Use an
  // incomplete snapshot to exercise the disabled/unknown-unit UI, not a saleable product.
  await page.route('**/api/partner-stores',r=>r.fulfill({json:[{...store,previewProducts:[{...product,units:undefined}]}]}));
  await page.goto('/partner-stores?ui=v1');
  const action=page.locator('.market-v1 .market-card-add').first();
  await expect(action).toBeDisabled();
  await expect(action).toHaveAccessibleName(/Chưa có quy cách/);
  expect(await action.evaluate(e=>{
    const r=e.getBoundingClientRect(),s=e.querySelector('.market-card-state')!.getBoundingClientRect(),c=e.closest('.commerce-product-card')!.getBoundingClientRect();
    return s.left>=r.left-1&&s.right<=r.right+1&&s.top>=r.top-1&&s.bottom<=r.bottom+1&&r.right<=c.right+1;
  })).toBe(true);
  await page.goto('/account?tab=addresses&ui=v1');
  const row=page.locator('.customer26-address').first();
  await expect(row).toBeVisible();
  const edit=row.getByRole('button',{name:'Chỉnh sửa'}),remove=row.getByRole('button',{name:'Xóa',exact:true});
  // Account settings uses a two-column workspace; delivery address records
  // stack their content within the half-width panel, including on Full HD.
  const contact=await row.locator('.customer26-address-title').boundingBox();
  const phone=await row.locator('p').first().boundingBox(),detail=await row.locator('p').last().boundingBox();
  const buttons=await row.locator('.customer26-address-actions').boundingBox();
  const editBox=await edit.boundingBox(),removeBox=await remove.boundingBox();
  const panelBox=await page.locator('#account-settings-addresses').boundingBox();
  expect([contact,phone,detail,buttons,editBox,removeBox,panelBox].every(Boolean)).toBe(true);
  expect(Math.abs(phone!.x-contact!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(detail!.x-contact!.x)).toBeLessThanOrEqual(1);
  expect(phone!.y).toBeGreaterThanOrEqual(contact!.y+contact!.height-1);
  expect(detail!.y).toBeGreaterThanOrEqual(phone!.y+phone!.height-1);
  expect(buttons!.y).toBeGreaterThanOrEqual(detail!.y+detail!.height-1);
  for(const box of [contact!,phone!,detail!,buttons!,editBox!,removeBox!]) {
    expect(box.x).toBeGreaterThanOrEqual(panelBox!.x-1);
    expect(box.x+box.width).toBeLessThanOrEqual(panelBox!.x+panelBox!.width+1);
    expect(box.y).toBeGreaterThanOrEqual(panelBox!.y-1);
    expect(box.y+box.height).toBeLessThanOrEqual(panelBox!.y+panelBox!.height+1);
  }
  expect(removeBox!.x).toBeGreaterThanOrEqual(editBox!.x+editBox!.width-1);
  await edit.click();
  await expect(page.getByRole('heading',{name:'Chỉnh sửa địa chỉ'})).toBeVisible();
  await page.getByRole('button',{name:'Hủy',exact:true}).click();
  await remove.click();
  const dialog=page.getByRole('dialog',{name:'Xóa địa chỉ này?'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Hủy',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  expect(writes.filter(p=>p.includes('/addresses'))).toHaveLength(0);
  await page.goto('/group-order/missing?ui=v1');
  const error=page.locator('.gs-v1-load-failure');
  await expect(error.getByRole('alert')).toBeVisible();
  expect(await error.evaluate(e=>parseFloat(getComputedStyle(e).borderTopWidth))).toBeGreaterThan(0);
  await error.getByRole('link',{name:'Về Nhóm của tôi'}).click();
  await expect(page).toHaveURL(/group-orders/);
});
test('V1 Full HD profile keeps 3 related fields in one row',async({page})=>{
  await page.setViewportSize({width:1920,height:1080});await fixture(page);
  await page.goto('/account?tab=profile&ui=v1');
  const fields=page.locator('.customer26-profile-panel .customer26-fields input');
  await expect(fields).toHaveCount(3);
  const boxes=await Promise.all((await fields.all()).map(f=>f.boundingBox()));
  expect(boxes.every(x=>Math.abs(x!.y-boxes[0]!.y)<=1)).toBe(true);
  await expect(fields.nth(2)).toHaveAttribute('readonly','');
  await expect(page.getByRole('button',{name:'Lưu thay đổi'})).toBeVisible();
});
