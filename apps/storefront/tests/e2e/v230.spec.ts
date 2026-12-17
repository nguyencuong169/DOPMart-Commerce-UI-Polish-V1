import {test,expect} from '@playwright/test';

test('clear search drafts without leaving home and clear committed terms without losing filters',async({page})=>{
  await page.goto('/');
  if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('poca');
  await page.getByRole('button',{name:'Xóa tìm kiếm'}).click();
  await expect(input).toHaveValue('');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/products?category=snacks&q=poca&maxPrice=30000&sort=price-asc');
  if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  await page.getByRole('button',{name:'Xóa tìm kiếm'}).click();
  await expect(page).toHaveURL(/category=snacks&maxPrice=30000&sort=price-asc$/);
  if(page.viewportSize()!.width<960)await page.locator('.catalog-filter-toggle').click();
  await expect(page.getByRole('button',{name:/^Khoảng giá:.*30\.000/})).toBeVisible();
});

test('new global search from catalog returns to its results, without stale filters',async({page})=>{
  await page.goto('/products?category=snacks&maxPrice=30000');
  const term=(await page.locator('.commerce-product-card .product-title').first().innerText()).trim();
  if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill(term);
  await input.press('Enter');
  await expect(page.locator('.catalog-heading-group h1')).toContainText(term);
  await expect(page.locator('.catalog-heading-group')).toBeFocused();
  await expect(page.locator('.commerce-product-card').first()).toContainText(term);
  await expect(page).not.toHaveURL(/category=snacks|maxPrice=/);
});
