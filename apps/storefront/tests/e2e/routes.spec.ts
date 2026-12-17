import { test, expect } from '@playwright/test';
const routes = [['/','#storefront-view'], ['/products','#catalog-view'], ['/product?id=p1','#pdp-view'], ['/cart','#cart-view'], ['/deals','#deals-view'], ['/login','#login-view']];
for (const [url, selector] of routes) test(`route ${url}`, async ({page}, info) => { const errors:string[]=[]; page.on('pageerror',error=>errors.push(error.message)); await page.goto(url); await expect(page.locator(selector)).toBeVisible(); await page.screenshot({path:info.outputPath('screen.png'),fullPage:true}); expect(errors).toEqual([]); });
