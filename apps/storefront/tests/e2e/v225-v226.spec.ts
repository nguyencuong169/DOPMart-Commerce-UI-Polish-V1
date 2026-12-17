import {test,expect} from '@playwright/test';

test('V2.25 highest discount sorting survives reload and mobile filters can be collapsed',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/products');
  await page.getByLabel('Sắp xếp').selectOption('discount-desc');
  await expect(page).toHaveURL(/sort=discount-desc/);
  await page.reload();
  await expect(page.getByLabel('Sắp xếp')).toHaveValue('discount-desc');
  const filter=page.getByRole('button',{name:'Bộ lọc'});
  await filter.click();
  await page.getByLabel('Khoảng giá').selectOption('30000');
  await expect(page).toHaveURL(/maxPrice=30000/);
  await page.locator('.commerce225-filter-done').click();
  await expect(filter).toHaveAttribute('aria-expanded','false');
  await expect(filter).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
