import { expect, test, type Page, type Locator } from '@playwright/test';

const product = {
  id:'sku-07617',name:'Red Bull Extra',category:'drinks',unit:'Lon 250ml',brand:'Red Bull',
  price:11200,oldPrice:14000,active:true,imagePath:'uploads/products/sku-07617/can.webp',
  inventory:{quantity:1000,availableQuantity:1000},units:Array.from({length:11},(_,i)=>({
    id:'unit-'+i,productId:'sku-07617',name:i===0?'Lon 250ml':`Quy cách ${i+1} lon 250ml`,
    multiplier:i+1,price:11200*(i+1),isDefault:i===0,
    imagePath:i===0?'uploads/products/fixture/can.webp':i===10?'uploads/products/fixture/pack.webp':null,
  })),
};
async function fixture(page:Page) {
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-smart'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/uploads/products/fixture/**', r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="60"><rect width="40" height="60"/></svg>'}));
  await page.route('**/api/**', async r=>{
    const p=new URL(r.request().url()).pathname;
    const data=p==='/api/products'?[product]
      :p==='/api/categories'?[{id:'drinks',name:'Đồ uống'}]
      :p==='/api/commerce/profile'?{id:'qa',name:'Minh Anh',email:'fixture@example.test'}
      :p==='/api/seller'?{store:{id:'qa-store',name:'Gian hàng thử',status:'ACTIVE'},products:[product],vouchers:[]}
      :p.endsWith('/notifications')?{items:[],unreadCount:0}
      :[];
    return r.fulfill({json:data});
  });
}
async function fullyVisible(page:Page, loc:Locator) {
  await expect(loc).toBeVisible();
  const b=await loc.boundingBox();expect(b).not.toBeNull();
  const v=page.viewportSize()!;
  expect(b!.x).toBeGreaterThanOrEqual(-1);expect(b!.y).toBeGreaterThanOrEqual(-1);
  expect(b!.x+b!.width).toBeLessThanOrEqual(v.width+1);
  expect(b!.y+b!.height).toBeLessThanOrEqual(v.height+1);
  expect(await loc.evaluate(e=>{
    const b=e.getBoundingClientRect();
    return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button')===e;
  })).toBe(true);
}
for(const width of [320,390,1440]) test('V1 short-screen filters and 11-unit picker '+width,async({page})=>{
  await page.setViewportSize({width,height:width<768?568:768});await fixture(page);
  await page.goto('/products?ui=v1');
  await page.locator('.v1-catalog-filter-toggle').click();
  const panel=page.locator('#catalog-filter-panel');
  await expect(panel.locator('.dop-select-trigger:visible')).toHaveCount(5);
  if (process.env.V1_LAYOUT_SHOTS) await page.screenshot({path:process.env.V1_LAYOUT_SHOTS+'/filter-'+width+'.png',animations:'disabled'});
  const boxes=await Promise.all((await panel.locator('.dop-select-trigger:visible').all()).map(e=>e.boundingBox()));
  expect(boxes.some((a,i)=>boxes.some((b,j)=>a&&b&&i!==j&&Math.abs(a.y-b.y)<2&&Math.abs(a.x-b.x)>20))).toBe(true);
  if(width<768){
    const done=panel.getByRole('button',{name:/Xem \d+ sản phẩm/});
    await fullyVisible(page,done);await done.click();
  }else await panel.getByRole('button',{name:'Đóng bộ lọc'}).click();
  await expect(panel).not.toBeVisible();
  const card=page.locator('.commerce-product-card').filter({hasText:product.name}).first();
  await card.getByRole('button',{name:/Chọn quy cách|Thêm Red Bull/i}).first().click();
  const picker=page.locator('.card-unit-popover');
  await expect(picker.locator('.card-unit-option')).toHaveCount(11);
  await expect(picker.locator('.card-unit-option').first().locator('img')).toHaveAttribute('src',/\/can\.webp$/);
  await expect(picker.locator('.card-unit-option').nth(1).locator('.artwork-empty')).toBeAttached();
  await expect(picker.locator('.card-unit-option').last().locator('img')).toHaveAttribute('src',/\/pack\.webp$/);
  if (process.env.V1_LAYOUT_SHOTS) await page.screenshot({path:process.env.V1_LAYOUT_SHOTS+'/picker-'+width+'.png',animations:'disabled'});
  const list=picker.locator('.card-unit-list');
  expect(await list.evaluate(e=>e.scrollHeight>e.clientHeight)).toBe(true);
  await list.evaluate(e=>{e.scrollTop=e.scrollHeight;});
  await expect(picker.locator('.card-unit-option').last()).toBeInViewport();
  await fullyVisible(page,picker.getByRole('button',{name:'Đóng chọn quy cách'}));
  await picker.getByRole('button',{name:'Đóng chọn quy cách'}).click();await expect(picker).toHaveCount(0);
});
for(const width of [1024,1440])test('V1 long seller form keeps close and save reachable '+width,async({page})=>{
  await page.setViewportSize({width,height:600});await fixture(page);
  await page.goto('/my-store?ui=v1');
  const tab=page.locator('.seller-workspace-tabs').getByRole('button',{name:'Sản phẩm & tồn kho'});
  await tab.click();
  await page.locator('.seller-product-row').first().getByRole('button',{name:'Sửa',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Sửa sản phẩm'});
  const save=editor.getByRole('button',{name:'Lưu sản phẩm'}),close=editor.getByRole('button',{name:'Đóng',exact:true});
  if (process.env.V1_LAYOUT_SHOTS) await page.screenshot({path:process.env.V1_LAYOUT_SHOTS+'/seller-'+width+'.png',animations:'disabled'});
  await fullyVisible(page,close);await fullyVisible(page,save);
  await editor.evaluate(e=>{e.scrollTop=e.scrollHeight;});
  await fullyVisible(page,close);await fullyVisible(page,save);
  await editor.getByRole('textbox',{name:'Tên sản phẩm'}).fill('Chỉnh sửa chưa lưu');
  await close.click();
  const discard=page.getByRole('dialog',{name:'Bỏ thay đổi chưa lưu?'});
  await discard.getByRole('button',{name:'Tiếp tục chỉnh sửa'}).click();
  await expect(editor.getByRole('textbox',{name:'Tên sản phẩm'})).toHaveValue('Chỉnh sửa chưa lưu');
  await close.click();await discard.getByRole('button',{name:'Bỏ thay đổi',exact:true}).click();
  await expect(editor).toHaveCount(0);
});
