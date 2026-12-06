import { test, expect } from '@playwright/test';

test('landing hero shares the same responsive resource as its high priority preload',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const image=page.locator('.campaign-pack');
  const preload=page.locator('link[data-dop-hero-preload]');
  await expect(preload).toHaveCount(1);
  await expect(preload).toHaveAttribute('imagesrcset',(await image.getAttribute('srcset'))!);
  await expect(preload).toHaveAttribute('imagesizes',(await image.getAttribute('sizes'))!);
  await expect.poll(()=>image.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
});
test('direct catalog entry does not preload unrelated hero art',async({page})=>{
  await page.goto('/products');
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
  await expect(page.locator('link[data-dop-hero-preload]')).toHaveCount(0);
});
