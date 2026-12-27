import { test, expect } from '@playwright/test';
const routes = [['/','#storefront-view'], ['/products','#catalog-view'], ['/product?id=p1','#pdp-view'], ['/cart','#cart-view'], ['/deals','#deals-view'], ['/login','#login-view']];
for (const [url, selector] of routes) test(`route ${url}`, async ({page}, info) => { const errors:string[]=[]; page.on('pageerror',error=>errors.push(error.message)); await page.goto(url); await expect(page.locator(selector)).toBeVisible(); await page.screenshot({path:info.outputPath('screen.png'),fullPage:true}); expect(errors).toEqual([]); });

test('V1 protected routes preserve the requested destination without fetching private data for guests', async ({page}) => {
  const privateReads: string[] = [];
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/commerce/') || path.startsWith('/seller')) privateReads.push(path);
    await route.fulfill({ json: [] });
  });
  for (const path of ['/account?tab=addresses', '/orders?order=private-id', '/group-order/invite-qa', '/group-orders', '/my-store']) {
    await page.goto(path + (path.includes('?') ? '&ui=v1' : '?ui=v1'));
    await expect(page.locator('#login-view .v1-login-card')).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toBe('/login');
    const redirect = url.searchParams.get('redirect');
    expect(redirect?.replace(/[?&]ui=v1$/, '')).toBe(path);
  }
  expect(privateReads).toEqual([]);
});

test('V1 legacy catalog and group entry links preserve their canonical destinations', async ({page}) => {
  await page.route('**/api/**', route => route.fulfill({json: []}));
  await page.goto('/combos?ui=v1');
  await expect(page.locator('#catalog-view')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/products');
  expect(new URL(page.url()).searchParams.get('category')).toBe('combo');
  await page.goto('/group-start?ui=v1');
  await expect(page.locator('#cart-view')).toBeVisible();
  await expect(page).toHaveURL(/\/cart(?:\?ui=v1)?#cart-group-order$/);
  await page.goto('/community?ui=v1');
  await expect(page.locator('.partner-market')).toBeVisible();
});
