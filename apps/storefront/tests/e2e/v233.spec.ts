import {test,expect} from '@playwright/test';

test('only a confirmed add gets a brief local success state',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  const button=card.locator('.cart-add-btn');
  await button.click();
  await expect(button).toHaveClass(/added/);
  await expect(page.locator('#toast')).toContainText('Đã thêm Coca-Cola 330ml');
  await expect(card.locator('.commerce218-card-status')).toContainText('1 trong giỏ');
  await expect(button).not.toHaveClass(/added/);
  await expect(button).toContainText('Thêm');
});

test('wishlist save has a confirmed action and keyboard dismissal',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  const wish=card.getByRole('button',{name:'Yêu thích Coca-Cola 330ml',exact:true});
  const toast=page.locator('#toast');
  await wish.click();
  await expect(wish).toHaveAttribute('aria-pressed','true');
  await expect(toast).toContainText('Đã lưu Coca-Cola 330ml vào yêu thích');
  const link=toast.getByRole('link',{name:'Xem yêu thích'});
  await expect(link).toHaveAttribute('href','/account?tab=wishlist');
  await wish.focus();
  await link.focus();
  await page.keyboard.press('Escape');
  await expect(toast).toBeHidden();
  await expect(wish).toBeFocused();
  await wish.click();
  await expect(wish).toHaveAttribute('aria-pressed','false');
  await expect(toast).toContainText('Đã bỏ Coca-Cola 330ml khỏi yêu thích');
  await expect(toast.getByRole('link')).toHaveCount(0);
});
