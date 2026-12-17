import {test,expect} from '@playwright/test';
test('mobile hero loads responsive artwork with original fallback',async({page})=>{
  await page.setViewportSize({width:390,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const hero=page.locator('#hero-section');
  await expect(hero.locator('.campaign-pack')).toHaveAttribute('srcset',/768w.*1448w/);
  await expect.poll(()=>hero.locator('.campaign-pack').evaluate(img=>(img as HTMLImageElement).currentSrc)).toMatch(/-mobile(?:-|\.webp)/);
  await hero.getByRole('button',{name:'Slide sau',exact:true}).click();
  await expect.poll(()=>hero.locator('.campaign-pack').evaluate(img=>(img as HTMLImageElement).currentSrc)).toMatch(/premium-noodles-modern-corrected-mobile(?:-|\.webp)/);
  await expect(hero.locator('.campaign-burst--front')).toHaveAttribute('srcset',/768w.*1448w/);
});
test('catalog uses compact packshots; detail retains original and loads zoom on demand',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await expect(card.locator('img')).toHaveAttribute('src',/cola-card-/);
  await card.getByRole('link',{name:'Xem Coca-Cola 330ml'}).click();
  await expect(page.locator('.pdp25-stage img')).toHaveAttribute('src',/cola-(?!card-)/);
  await expect(page.locator('.pdp211-dialog img')).toHaveCount(0);
  await page.getByRole('button',{name:'Phóng to ảnh sản phẩm'}).click();
  await expect(page.locator('.pdp211-dialog img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pdp211-dialog img')).toHaveCount(0);
});
