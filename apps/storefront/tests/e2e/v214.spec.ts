import {test,expect} from '@playwright/test';
test('hero pauses when offscreen and resumes on return without overriding manual pause',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  const hero=page.locator('#hero-section');
  await expect(hero).toHaveAttribute('data-motion-paused','false');
  await page.locator('#best-shelf').scrollIntoViewIfNeeded();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await expect(hero).toHaveAttribute('data-motion-paused','true');
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(hero).toHaveAttribute('data-motion-paused','false');
  await hero.getByRole('button',{name:'Tạm dừng tự động'}).click();
  await expect(hero).toHaveAttribute('data-motion-paused','true');
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect(hero).toHaveAttribute('data-motion-paused','true');
});
test('catalog first row loads eagerly, back restores scroll and filters',async({page})=>{
  await page.goto('/products?category=drinks');
  const cards=page.locator('.catalog213-results .commerce-product-card');
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator('img')).toHaveAttribute('loading','eager');
  const last=cards.last().locator('.product-title');
  await last.scrollIntoViewIfNeeded();
  const scroll=await page.evaluate(()=>scrollY);
  await last.click();
  await expect(page).toHaveURL(/\/product\?id=/);
  await page.goBack();
  await expect(page).toHaveURL(/\/products\?category=drinks$/);
  await expect.poll(()=>page.evaluate(saved=>Math.abs(scrollY-saved),scroll)).toBeLessThan(12); // images above the fold may still be settling, a few px is not a lost position
});
