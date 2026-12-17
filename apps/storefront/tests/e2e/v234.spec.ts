import {test,expect} from '@playwright/test';

test('detail and cart continue from the exact catalog filters',async({page})=>{
  const path='/products?category=drinks&maxPrice=20000&sort=price-asc';
  await page.goto(path);
  const card=page.locator('.commerce-product-card').first();
  await card.locator('.product-media').click();
  const back=page.getByRole('link',{name:'Quay lại kết quả sản phẩm'});
  await expect(back).toHaveAttribute('href',path);
  await back.click();
  await expect(page).toHaveURL(/category=drinks&maxPrice=20000&sort=price-asc$/);
  await card.locator('.cart-add-btn').click();
  await page.locator('#toast').getByRole('link',{name:'Xem giỏ'}).click();
  const resume=page.getByRole('link',{name:'Tiếp tục mua sắm'});
  await expect(resume).toHaveAttribute('href',path);
  await resume.click();
  await expect(page).toHaveURL(/category=drinks&maxPrice=20000&sort=price-asc$/);
});
