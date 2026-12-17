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
