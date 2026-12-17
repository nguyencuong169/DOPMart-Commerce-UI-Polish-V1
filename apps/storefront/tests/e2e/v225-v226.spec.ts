import {test,expect} from '@playwright/test';

test('V2.25 highest discount sorting survives reload and the mobile filter sheet closes back to its button',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/products');
  const toggle=page.locator('.catalog-filter-toggle');
  const dialog=page.getByRole('dialog',{name:'Lọc & sắp xếp'});
  await toggle.click();
  await dialog.getByRole('button',{name:/^Sắp xếp:/}).click();
  await page.getByRole('option',{name:/Ưu đãi cao nhất/}).click();
  await expect(page).toHaveURL(/sort=discount-desc/);
  await dialog.getByRole('button',{name:/^Khoảng giá:/}).click();
  await page.getByRole('option',{name:/30\.000/}).click();
  await expect(page).toHaveURL(/maxPrice=30000/);
  await page.getByRole('button',{name:'Đóng bộ lọc'}).click();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(toggle).toBeFocused();
  await page.reload();
  await toggle.click();
  await expect(dialog.getByRole('button',{name:'Sắp xếp: Ưu đãi cao nhất'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
