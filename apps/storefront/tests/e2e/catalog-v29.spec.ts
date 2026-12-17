import { test,expect } from '@playwright/test';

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
