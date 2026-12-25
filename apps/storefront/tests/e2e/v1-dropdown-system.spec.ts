import { expect, test, type Page, type Locator } from '@playwright/test';

const products = [
  {id:'a',name:'Snack QA',category:'snacks',brand:'DOP',price:10000,oldPrice:12000,unit:'Gói'},
  {id:'b',name:'Nước QA',category:'drinks',brand:'QA',price:12000,oldPrice:15000,unit:'Lon'},
  {id:'c',name:'Bánh QA',category:'snacks',brand:'QA',price:19000,oldPrice:22000,unit:'Gói'},
].map(p=>({...p,active:true,inventory:{quantity:30,availableQuantity:30}}));

async function fixture(page:Page) {
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-select'));
  await page.route('**/api/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    let json:unknown=[];
    if(path==='/api/products')json=products;
    if(path==='/api/categories')json=[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'},{id:'combo',name:'Combo'}];
    if(path==='/api/commerce/profile')json={id:'select-user',name:'QA',email:'qa@example.test'};
    if(path==='/api/commerce/wishlist')json=products.map(p=>({productId:p.id}));
    if(path==='/api/commerce/cart')json=[{productId:'a',quantity:1,unitName:'Gói',unitPrice:10000,availableUnitStock:30,product:products[0]}];
    if(path.endsWith('/notifications/events')) return r.fulfill({contentType:'text/event-stream',body:': idle\n\n'});
    await r.fulfill({json});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
}

async function check(page:Page, control:Locator, mobile:boolean, choose=false) {
  await expect(control).toBeVisible();
  await expect.poll(async()=>(await control.boundingBox())?.height??0).toBeGreaterThanOrEqual(mobile?44:38);
  await control.scrollIntoViewIfNeeded();
  await control.click();
  const list=page.getByRole('listbox').filter({has:page.getByRole('option')});
  await expect(list).toBeVisible();
  const geometry=await list.boundingBox();expect(geometry).not.toBeNull();
  const viewport=page.viewportSize()!;
  expect(geometry!.x).toBeGreaterThanOrEqual(-1);
  expect(geometry!.x+geometry!.width).toBeLessThanOrEqual(viewport.width+1);
  expect(geometry!.y).toBeGreaterThanOrEqual(-1);
  expect(geometry!.y+geometry!.height).toBeLessThanOrEqual(viewport.height+1);
  if(mobile)expect(await list.getByRole('option').first().evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  if(choose&&await list.getByRole('option').count()>1) {
    const options=list.getByRole('option');
    const label=await options.nth(1).innerText();
    await options.nth(1).click();
    expect(await control.getAttribute('aria-label')).toContain(label.trim());
  } else {
    await page.keyboard.press('Escape');
  }
  await expect(list).toHaveCount(0);
  await expect(control).toBeFocused();
  expect(await page.locator('select:visible').count()).toBe(0);
}

for(const width of [320,390,768,1440]) test('V1 all catalog, deal and wishlist controls share the select system '+width,async({page})=>{
  await page.setViewportSize({width,height:900}); await fixture(page);
  await page.goto('/products?ui=v1');
  const sort=page.locator('.v1-catalog-sort .dop-select-trigger');
  const css=async (el:Locator)=>el.evaluate(e=>{const s=getComputedStyle(e);return [s.borderRadius,s.borderTopWidth,s.fontWeight,s.fontSize,s.backgroundColor]});
  const reference=await css(sort);
  await check(page,sort,width<768);
  const cat=page.locator('.v1-catalog-category-menu .dop-select-trigger');
  if(await cat.isVisible())await check(page,cat,width<768);
  await page.locator('.v1-catalog-filter-toggle').click();
  const panel=page.locator('#catalog-filter-panel');
  const controls=panel.locator('.dop-select-trigger:visible');
  await expect(controls).toHaveCount(5);
  for(const control of await controls.all())await check(page,control,width<768);
  await page.getByRole('button',{name:'Đóng bộ lọc'}).click();
  await page.goto('/deals?ui=v1');
  const deal=page.getByRole('button',{name:/^Danh mục ưu đãi:/});
  if(width===1440)expect(await css(deal)).toEqual(reference);
  if(width<768) expect(await deal.locator('span').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await check(page,deal,width<768,true);
  await expect(deal).toHaveAccessibleName(/Snack/);
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(2);
  await page.goto('/account?tab=wishlist&ui=v1');
  const wish=page.getByRole('button',{name:/^Lọc yêu thích:/});
  await check(page,wish,width<768);
  await check(page,page.getByRole('button',{name:/^Sắp xếp yêu thích:/}),width<768,true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('V1 home group inverse menu and cart duration/budget controls work',async({page})=>{
  await page.setViewportSize({width:390,height:900});await fixture(page);
  await page.goto('/?ui=v1');
  const home=page.getByRole('button',{name:/^Thời gian mở nhóm:/});
  await expect(home).toBeVisible();
  // Hero inverse is intentional, not a white control copied from the catalog.
  await expect(home.locator('..')).toHaveClass(/dop-select--inverse/);
  await check(page,home,true,true);
  await page.goto('/cart?ui=v1');
  const duration=page.getByRole('button',{name:/^Thời gian mở nhóm:/});
  await check(page,duration,true,true);
  const budget=page.getByRole('button',{name:/^Ngân sách mỗi món:/});
  await check(page,budget,true,true);
});
