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
