import {test, expect} from '@playwright/test';

test('saved voucher survives reload and checkout requires explicit application',async({page})=>{
  await page.goto('/deals');
  const ticket=page.locator('.voucher-ticket').filter({hasText:'DOP10K'});
  await ticket.getByRole('button',{name:'Lưu mã'}).click();
  await page.reload();
  await expect(ticket.getByRole('button',{name:/Đã lưu/})).toBeDisabled();
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page.locator('#checkout-view')).toBeVisible();
  const order=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  await page.locator('.checkout210-code').filter({hasText:'DOP10K'}).click();
  await expect(page.getByText('Đã áp dụng DOP10K',{exact:true})).toBeVisible();
  await page.locator('#checkout-voucher').fill('INVALID');
  await expect(order).toBeDisabled();
  await page.getByRole('button',{name:'Áp dụng',exact:true}).click();
  await expect(page.locator('.checkout25-error').filter({hasText:'Mã ưu đãi'})).toBeVisible();
  await page.getByRole('button',{name:'Xóa mã',exact:true}).click();
  await expect(order).toBeEnabled();
  await page.locator('#chk-name').fill('Nguyễn Văn A');
  await page.locator('#chk-phone').fill('0912345678');
  await page.locator('#chk-street').fill('Văn phòng, Hà Nội');
  await order.click();
  await expect(page).toHaveURL(/\/orders\?order=.+&created=1/);
  await expect(page.locator('.order210-confirmation')).toContainText('Cảm ơn bạn đã mua sắm!');
  await expect(page.locator('.customer26-order')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
