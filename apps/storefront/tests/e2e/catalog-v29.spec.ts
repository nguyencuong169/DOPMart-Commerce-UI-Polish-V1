import { test,expect } from '@playwright/test';

test('catalog filters can be removed independently and reset',async({page})=>{
  await page.goto('/products?category=drinks&maxPrice=30000&sort=price-asc');
  const filters=page.locator('.catalog29-active');
  await expect(filters.getByRole('button',{name:'Bỏ lọc Đồ uống'})).toBeVisible();
  await filters.getByRole('button',{name:'Bỏ lọc Đến 30.000đ'}).click();
  await expect(page).toHaveURL(/category=drinks&sort=price-asc$/);
  await filters.getByRole('button',{name:'Xóa tất cả'}).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(filters).toHaveCount(0);
});

test('pagination survives reload and navigation history',async({page})=>{
  await page.goto('/products');
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(page.getByRole('button',{name:'Trang 2',exact:true})).toHaveAttribute('aria-current','page');
  await page.reload();
  await expect(page.getByRole('button',{name:'Trang 2',exact:true})).toHaveAttribute('aria-current','page');
  await page.goBack();
  await expect(page.getByRole('button',{name:'Trang 1',exact:true})).toHaveAttribute('aria-current','page');
});

test('catalog basket reflects actual cart totals and offers a cart link',async({page})=>{
  await page.goto('/products');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await card.locator('.cart-add-btn').click();
  const basket=page.locator('.catalog29-basket');
  await expect(basket).toContainText('1 món trong giỏ');
  await expect(basket).toContainText('Tạm tính');
  await basket.getByRole('link',{name:'Xem giỏ'}).click();
  await expect(page).toHaveURL(/\/cart$/);
});
