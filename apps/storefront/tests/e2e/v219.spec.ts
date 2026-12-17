import {test,expect} from '@playwright/test';

// V2.28 replaces the card quick-view affordance with the existing direct PDP links.
test('product card stays clean and both image and name link to the product',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await expect(card).toBeVisible();
  await expect(card.locator('.commerce219-quick-trigger')).toHaveCount(0);
  await expect(card.getByRole('button',{name:/Mua nhanh/})).toHaveCount(0);
  await expect(card.locator('.product-title')).toHaveAttribute('href',/\/product.*id=p1/);
  await expect(card.locator('.product-media')).toHaveAttribute('href',/\/product.*id=p1/);
  await card.locator('.product-media').click();
  await expect(page.locator('#pdp-view')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await page.goBack();
  await card.locator('.product-title').click();
  await expect(page.locator('#pdp-view')).toBeVisible();
});
