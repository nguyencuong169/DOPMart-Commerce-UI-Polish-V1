import { openHeaderSearch } from './headerSearch';
import {test,expect} from '@playwright/test';

test('clear search drafts without leaving home and clear committed terms without losing filters',async({page})=>{
  await page.goto('/');
  await openHeaderSearch(page);
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('coca');
  await page.getByRole('button',{name:'Xóa tìm kiếm'}).click();
  await expect(input).toHaveValue('');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/products?category=drinks&q=coca&maxPrice=20000&sort=price-asc');
  await openHeaderSearch(page);
  await page.getByRole('button',{name:'Xóa tìm kiếm'}).click();
  await expect(page).toHaveURL(/category=drinks&maxPrice=20000&sort=price-asc$/);
  if(page.viewportSize()!.width<960)await page.getByRole('button',{name:/Bộ lọc/}).click();
  await expect(page.getByLabel('Khoảng giá')).toHaveText('Đến 20.000đ');
  await expect(page.locator('.catalog29-active')).not.toContainText('coca');
});

test('new global search from catalog returns to its results, without stale filters',async({page})=>{
  await page.goto('/products?category=drinks&maxPrice=15000');
  await openHeaderSearch(page);
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('Hảo Hảo');
  await input.press('Enter');
  await expect(page.locator('.catalog-heading-group h1')).toContainText('Hảo Hảo');
  await expect(page.locator('.catalog-heading-group')).toBeFocused();
  await expect(page.locator('.commerce-product-card').first()).toContainText('Hảo Hảo');
  await expect(page).not.toHaveURL(/category=drinks|maxPrice=/);
});

test('basket preview shows review warning for stale quantities and remains navigable',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p1',qty:100,stock:99,checked:true}])));
  await page.goto('/products');
  const basket=page.locator('.catalog29-basket');
  await expect(basket).toContainText('Xem giỏ để kiểm tra số lượng và giá');
  await basket.getByRole('link',{name:'Xem giỏ'}).click();
  await expect(page).toHaveURL(/\/cart$/);
});
