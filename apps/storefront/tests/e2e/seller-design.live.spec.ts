// Opt-in, disposable PostgreSQL only. Exercise the actual shared seller toolbar in each build.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.describe('live seller design isolation', () => {
  test.skip(process.env.DOP_SELLER_DESIGN_LIVE !== '1', 'Requires a separately seeded loopback QA database and all three builds');
  for (const version of ['v1','v3','v43'] as const) {
    for (const width of [390,1440]) test(version + ' ' + width, async ({page, request}) => {
      const database = new URL(process.env.DATABASE_URL!);
      expect(database.hostname).toBe('127.0.0.1');
      expect(database.pathname).toMatch(/^\/dopmart_qa_/);
      const report = readFileSync(process.env.DOP_SELLER_DESIGN_ACCOUNT_REPORT ?? new URL('../../../../TEST_LOGIN_ACCOUNTS.generated.md', import.meta.url), 'utf8');
      expect(report.includes('DB: ' + database.pathname.slice(1) + '.'), 'QA login report must match the disposable DB').toBe(true);
      const row = report.split('\n').find(line => line.includes('`customer03@dopmart.vn`'));
      expect(row).toBeTruthy();
      const [email,password] = [...row!.matchAll(/`([^`]+)`/g)].map(m => m[1]);
      const response = await request.post('http://127.0.0.1:3000/api/customer/login', {data:{email,password}});
      expect(response.ok()).toBe(true);
      const {token} = await response.json();
      const seller = await request.get('http://127.0.0.1:3000/api/seller', {headers:{Authorization:'Bearer '+token}});
      expect(seller.ok()).toBe(true);
      expect((await seller.json()).store.id).toBe('gian-hang-demo-tu-giao');
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewportSize({width,height:width===390?844:900});
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.addInitScript(t => localStorage.setItem('dop_customer_access_token',t),token);
      await page.goto(version==='v43' ? 'http://127.0.0.1:5175/#gian-hang-cua-toi' : 'http://127.0.0.1:5173/my-store?ui='+version);
      if(version!=='v43') await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
      await page.locator('.seller-workspace-tabs button').filter({hasText:'Sản phẩm'}).click();
      const tools=page.locator('.seller-product-toolbar');
      const filter=tools.locator('#seller-stock-filter');
      await expect(filter).toBeVisible();
      expect(await filter.evaluate(e=>e.tagName)).toBe(version==='v1'?'BUTTON':'SELECT');
      const search=tools.getByRole('searchbox');
      await search.fill('NOT-A-REAL-SKU-READINESS-QA');
      await expect(tools.locator('.seller-result-count')).toHaveText(/^0 \/ \d+ sản phẩm$/);
      await search.clear();
      await expect(tools.locator('.seller-result-count')).not.toHaveText(/^0 \/ /);
      if(version==='v1'){
        await filter.click();
        await page.getByRole('option',{name:'Tất cả',exact:true}).click();
      } else {
        await filter.selectOption('active');
        await filter.selectOption('all');
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      expect(errors).toEqual([]);
      await page.screenshot({path:test.info().outputPath('seller.png')});
    });
  }
});
