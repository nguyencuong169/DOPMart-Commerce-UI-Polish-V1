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

test('voucher Enter applies the code without submitting a completed order',async({page})=>{
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await page.locator('#chk-name').fill('Nguyễn Văn A');
  await page.locator('#chk-name').press('Enter');
  await expect(page.locator('#chk-phone')).toBeFocused();
  await page.locator('#chk-phone').fill('abc');
  await page.locator('#chk-phone').press('Enter');
  await expect(page.locator('#chk-phone')).toHaveAttribute('aria-invalid','true');
  await page.locator('#chk-phone').fill('0912345678');
  await expect(page.locator('#chk-phone')).toHaveAttribute('aria-invalid','false');
  await page.locator('#chk-street').fill('Văn phòng, Hà Nội');
  const voucher=page.locator('#checkout-voucher');
  await voucher.fill('DOP10K');
  await voucher.press('Enter');
  await expect(page.getByText('Đã áp dụng DOP10K',{exact:true})).toBeVisible();
  await voucher.press('Enter');
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('button',{name:'Xác nhận đặt hàng'})).toBeEnabled();
  await page.getByRole('link',{name:'Quay lại giỏ hàng'}).click();
  await page.getByRole('button',{name:'Thanh toán',exact:true}).click();
  await expect(page.locator('#chk-street')).toHaveValue('Văn phòng, Hà Nội');
  await expect(page.locator('#checkout-voucher')).toHaveValue('DOP10K');
});
