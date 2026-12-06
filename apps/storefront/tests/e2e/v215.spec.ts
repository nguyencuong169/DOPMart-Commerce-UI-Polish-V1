import {test,expect} from '@playwright/test';
for(const width of [320,390,1440]){
  test('V2.15 purchase continuity at '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    await page.goto('/deals');
    await page.locator('.voucher-ticket').filter({hasText:'DOP10K'}).getByRole('button',{name:'Lưu mã'}).click();
    await page.goto('/product?id=p1');
    await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
    await page.locator('#toast').getByRole('link',{name:'Xem giỏ'}).click();
    await expect(page).toHaveURL(/\/cart/);
    await page.locator('.cart215-code-list').getByRole('button',{name:'DOP10K'}).click();
    await expect(page.locator('.cart215-voucher-note')).toContainText('Kiểm tra mã tại thanh toán');
    await page.locator('#cart-view').getByRole('button',{name:'Thanh toán',exact:true}).click();
    await expect(page.locator('#checkout-voucher')).toHaveValue('DOP10K');
    const order=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
    await expect(order).toBeDisabled();
    await page.getByRole('button',{name:'Áp dụng',exact:true}).click();
    await expect(page.getByText('Đã áp dụng DOP10K',{exact:true})).toBeVisible();
    await page.locator('#chk-name').fill('Nguyễn Văn A');
    await page.locator('#chk-phone').fill('0912345678');
    await page.locator('#chk-street').fill('Văn phòng, Hà Nội');
    await expect(page.locator('.checkout215-progress')).toContainText('Đầy đủ');
    await page.getByRole('link',{name:'Quay lại giỏ hàng'}).click();
    await page.locator('#cart-view').getByRole('button',{name:'Thanh toán',exact:true}).click();
    await expect(page.locator('#chk-street')).toHaveValue('Văn phòng, Hà Nội');
    await expect(page.locator('#checkout-voucher')).toHaveValue('DOP10K');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await order.click();
    await expect(page).toHaveURL(/\/orders/);
  });
}
