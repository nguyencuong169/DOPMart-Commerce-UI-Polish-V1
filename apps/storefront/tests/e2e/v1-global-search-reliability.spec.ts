import { expect, test, type Page } from '@playwright/test';
import { mockVisualApi, product } from './visualFixture';

const basket=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
async function openSearch(page:Page, width:number){
  await page.setViewportSize({width,height:900});
  await page.goto('/prepaid?ui=v1');
  const toggle=page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'});
  if(width<768)await toggle.click();
  await page.locator('#desktop-search').fill(product.name);
}

for(const width of [320,390,768,1440])test('V1 global search locks stale purchase and revalidates at '+width,async({page,context})=>{
  await mockVisualApi(page);
  let fresh=product;
  await page.route('**/api/products',r=>r.fulfill({json:[fresh]}));
  await openSearch(page,width);
  const panel=page.locator('.v1-search-discovery'), add=panel.locator('.v1-search-quick-add');
  await expect(add).toBeEnabled();
  await context.setOffline(true);
  await expect(panel.getByText('Mất kết nối. Đang hiển thị dữ liệu gần nhất.')).toBeVisible();
  await expect(add).toBeDisabled();
  expect(await basket(page)).toEqual([]);
  fresh={...product,price:13000,units:[{...product.units[0]!,price:13000}]};
  await context.setOffline(false);
  await expect(panel.locator('.v1-search-price')).toHaveText('13.000đ');
  await expect(add).toBeEnabled();
  expect(await basket(page)).toEqual([]);
  await add.click();
  await expect.poll(()=>basket(page)).toMatchObject([{productId:product.id,unitId:product.units[0]!.id,qty:1,unitPrice:13000}]);
  await context.setOffline(true);
  await expect(panel.locator('.card-qty-btn--plus')).toBeDisabled();
  await expect(panel.getByRole('button',{name:/Giảm số lượng/i})).toBeDisabled();
});
test('V1 global search rejects price changed during guest preflight and requires explicit new click',async({page})=>{
  await mockVisualApi(page);
  let fresh=product;
  await page.route('**/api/products',r=>r.fulfill({json:[fresh]}));
  await openSearch(page,1440);
  const panel=page.locator('.v1-search-discovery'), add=panel.locator('.v1-search-quick-add');
  await expect(add).toBeEnabled();
  fresh={...product,price:13000,units:[{...product.units[0]!,price:13000}]};
  await add.click();
  await expect(panel.locator('.v1-search-price')).toHaveText('13.000đ');
  await expect(add).toBeEnabled();
  expect(await basket(page)).toEqual([]);
  await add.click();
  await expect.poll(()=>basket(page)).toMatchObject([{qty:1,unitPrice:13000}]);
});
test('V1 global search without snapshot does not label offline as an empty result',async({page,context})=>{
  await mockVisualApi(page);
  await page.route('**/api/products',r=>r.fulfill({status:503,json:{message:'unavailable'}}));
  await openSearch(page,390);
  const panel=page.locator('.v1-search-discovery');
  await context.setOffline(true);
  await expect(panel.getByText('Mất kết nối. Chưa tải được sản phẩm.')).toBeVisible();
  await expect(panel.getByText('Chưa tìm thấy sản phẩm',{exact:true})).toHaveCount(0);
});
test('V1 global search drops an in-flight guest increase on disconnect without replay',async({page,context})=>{
  await mockVisualApi(page);
  let hold=false,attempted=false,release:()=>void=()=>{};
  await page.route('**/api/products',async r=>{
    if(hold){attempted=true;await new Promise<void>(resolve=>release=resolve);}
    await r.fulfill({json:[product]}).catch(()=>{});
  });
  await openSearch(page,1440);
  const panel=page.locator('.v1-search-discovery'),add=panel.locator('.v1-search-quick-add');
  await expect(add).toBeEnabled();
  hold=true;
  await add.click();
  await expect.poll(()=>attempted).toBe(true);
  await context.setOffline(true);
  await expect(add).toBeDisabled();
  hold=false;release();
  await context.setOffline(false);
  await expect(add).toBeEnabled();
  expect(await basket(page)).toEqual([]);
  await add.click();
  await expect.poll(()=>basket(page)).toMatchObject([{qty:1}]);
});
