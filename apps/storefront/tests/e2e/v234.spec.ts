import {test,expect} from '@playwright/test';

test('detail and cart continue from the exact catalog filters',async({page})=>{
  const path='/products?category=snacks&maxPrice=30000&sort=price-asc';
  await page.goto(path);
  // First product that is added with one tap, so the cart is not empty when we reach it.
  const card=page.locator('.commerce-product-card').filter({has:page.locator('.cart-add-btn:not(.has-units)')}).first();
  await card.locator('.product-media').click();
  await expect(page).toHaveURL(/\/product\?id=/);
  if(page.viewportSize()!.width>=768){
    const back=page.getByRole('link',{name:'Quay lại kết quả sản phẩm'});
    await expect(back).toHaveAttribute('href',path);
    await back.click();
  }else{
    await page.goBack();
  }
  await expect(page).toHaveURL(/category=snacks&maxPrice=30000&sort=price-asc$/);
  await card.locator('.cart-add-btn').click();
  await page.locator('#toast').getByRole('link',{name:'Xem giỏ'}).click();
  const resume=page.getByRole('link',{name:'Tiếp tục mua sắm'});
  await expect(resume).toHaveAttribute('href',path);
  await resume.click();
  await expect(page).toHaveURL(/category=snacks&maxPrice=30000&sort=price-asc$/);
});
