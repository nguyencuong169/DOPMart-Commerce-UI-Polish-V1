import { test,expect } from '@playwright/test';

test('pagination survives reload and navigation history',async({page})=>{
  const products=Array.from({length:26},(_,i)=>({id:'pagination-'+i,name:'Snack '+i,price:12000,oldPrice:null,category:'snacks',brand:'DOP',unit:'Gói',inventory:{quantity:10},imagePath:null}));
  await page.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?products:new URL(route.request().url()).pathname==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]}));
  await page.goto('/products?ui=v1');
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(24);
  await page.getByRole('button',{name:'Trang sau'}).click();
  await expect(page).toHaveURL(/page=2$/);
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(2);
  await expect(page.getByRole('button',{name:'Trang 2',exact:true})).toHaveAttribute('aria-current','page');
  await page.reload();
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(2);
  await expect(page.getByRole('button',{name:'Trang 2',exact:true})).toHaveAttribute('aria-current','page');
  await page.goBack();
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(24);
  await expect(page.getByRole('button',{name:'Trang 1',exact:true})).toHaveAttribute('aria-current','page');
});
