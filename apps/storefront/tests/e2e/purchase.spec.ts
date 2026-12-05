import { test, expect } from '@playwright/test';

test('V2.5 mock purchase journey validates and places selected order', async ({page}) => {
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/product?id=p1');
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Tăng số lượng',exact:true}).click();
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(page.getByRole('button',{name:'Đã thêm',exact:true})).toBeVisible();
  await page.goto('/cart');
  const cart=page.locator('#cart-view');
  await expect(cart.locator('.cart25-row output')).toHaveText('2');
  const checkout=cart.getByRole('button',{name:'Thanh toán',exact:true});
  await cart.getByRole('checkbox',{name:'Chọn tất cả (1)',exact:true}).uncheck();
  await expect(checkout).toBeDisabled();
  await cart.getByRole('checkbox',{name:'Chọn tất cả (1)',exact:true}).check();
  await checkout.click();
  await expect(page).toHaveURL(/\/checkout/);
  await page.locator('#chk-name').fill('');
  await page.locator('#chk-phone').fill('123');
  const order=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  await order.click();
  await expect(page.locator('#chk-phone-error')).toBeVisible();
  await page.locator('#chk-name').fill('Nguyễn Văn A');
  await page.locator('#chk-phone').fill('0912345678');
  await page.locator('#chk-street').fill('Văn phòng, Hà Nội');
  await page.locator('#checkout-voucher').fill('DOP10K');
  await page.getByRole('button',{name:'Áp dụng',exact:true}).click();
  await expect(page.getByText('Đã áp dụng DOP10K',{exact:true})).toBeVisible();
  await order.click();
  await expect(page).toHaveURL(/\/orders/);
  expect(errors).toEqual([]);
});

test('Buy now excludes other cart products from checkout', async ({page}) => {
  await page.goto('/product?id=p2');
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(page.getByRole('button',{name:'Đã thêm',exact:true})).toBeVisible();
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
  await expect(page.locator('.checkout25-order-item')).toContainText('Coca-Cola 330ml');
});

for(const width of [320,390,768,1024,1440,1920]){
  test('V2.5 purchase layout at '+width,async({page})=>{
    await page.setViewportSize({width,height:850});
    await page.goto('/product?id=p1');
    const button=page.getByRole('button',{name:'Mua ngay',exact:true});
    await expect(button).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
    await expect(page.getByRole('button',{name:'Đã thêm',exact:true})).toBeVisible();
    await page.goto('/cart');
    const checkout=page.locator('#cart-view').getByRole('button',{name:'Thanh toán',exact:true});
    await expect(checkout).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    if(width<768){
      await expect(page.locator('.purchase-mobile-rail')).toHaveCSS('position','fixed');
      const box=await checkout.boundingBox();
      expect(box && box.y>=0 && box.y+box.height<=850).toBeTruthy();
    }
    await checkout.click();
    await expect(page.locator('#checkout-view')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}
