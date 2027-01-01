import { expandCheckoutPanel, expectDialogCTA } from './visualFixture';
import { expect, test, type Page } from '@playwright/test';

const plans = [
  { id: 'plan-200', name: 'Thẻ 200.000đ', faceValue: 200_000, price: 190_000, active: true },
  { id: 'plan-300', name: 'Thẻ 300.000đ', faceValue: 300_000, price: 280_000, active: true },
];
const giftCode = 'gift0123.' + 'X'.repeat(43);
const includesV3 = process.env.DOP_PREPAID_V3_ORIGIN;
const includesV1 = process.env.DOP_PREPAID_V1_ORIGIN;
const widths = [320,375,390,768,1440] as const;
const fixtureHeaders = { 'Content-Type': 'application/json' };

for (const [design, explicitOrigin] of [['v1', includesV1], ['v3', includesV3]] as const) {
  test.describe('prepaid ' + design, () => {
    test.beforeEach(({ viewport }) => {
      test.skip(!!viewport && !widths.includes(viewport.width as typeof widths[number]));
    });
    const address = (path: string) => explicitOrigin ? explicitOrigin + path : path + (path.includes('?') ? '&' : '?') + 'ui=' + design;
    const enter = async (page: Page, path: string) => {
      await page.goto(address(path));
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design', design);
    };
    const setup = (page: Page, signedIn = true) => page.addInitScript(({ initialToken }) => {
      if (initialToken) localStorage.setItem('dop_customer_access_token', 'synthetic-token');
    }, { initialToken: signedIn });

    const selectPlan = async (page:Page, name:RegExp) => {
      if(design==='v1')await page.locator('.prepaid-v1-hero-chips').getByRole('button',{name}).click();
      else await page.getByRole('radio',{name}).check();
    };
    test('five denominations retain their visual identity and reflect the selection without moving fulfillment', async ({page}) => {
      await setup(page, false);
      const five = [
        {id:'plan-1000',name:'Thẻ 1.000.000đ',faceValue:1000000,price:1000000,active:true},
        {id:'plan-100',name:'Thẻ 100.000đ',faceValue:100000,price:100000,active:true},
        ...plans,
        {id:'plan-500',name:'Thẻ 500.000đ',faceValue:500000,price:500000,active:true},
      ];
      let writes=0;
      await page.route('**/api/**', async route => {
        const req=route.request(), path=new URL(req.url()).pathname;
        if(path.endsWith('/prepaid/purchases') && req.method()==='POST')writes++;
        await route.fulfill({headers:fixtureHeaders,json:path.endsWith('/prepaid/plans')?five:[]});
      });
      await enter(page,'/prepaid');
      if(design==='v3'){
        await expect(page.locator('.prepaid-ticket')).toHaveCount(5);
        await expect(page.locator('.prepaid-v1-ticket-face')).toHaveCount(0);
        return;
      }
      const colors = {200000:'sapphire',300000:'ruby',500000:'gold',1000000:'amethyst'};
      const chips=page.locator('.prepaid-v1-hero-chips button');
      await expect(chips).toHaveCount(4);
      await expect(chips.filter({hasText:'100K'})).toHaveCount(0);
      for(const color of Object.values(colors))await expect(chips.and(page.locator('[data-denomination="'+color+'"]'))).toHaveCount(1);
      await page.emulateMedia({reducedMotion:'no-preference'});
      await expect.poll(()=>page.locator('.prepaid-v1-hero-ticket[data-current=true] .prepaid-v1-hero-front').evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('prepaid-cinematic-shine');
      await expect.poll(()=>page.locator('.prepaid-v1-hero-ticket[data-current=true] .prepaid-v1-hero-front').evaluate(el=>getComputedStyle(el,'::after').animationDuration)).toBe('12.4s');
      const gradients=await page.locator('.prepaid-v1-hero-front').evaluateAll(els=>els.map(el=>getComputedStyle(el).backgroundImage));
      expect(new Set(gradients).size).toBe(4);
      for(const width of [320,390,768,1440]){
        await page.setViewportSize({width,height:920});
        await selectPlan(page,/Thẻ 300.000đ/);
        await page.getByRole('radio',{name:'Gửi tặng',exact:true}).check();
        const summary=page.getByRole('complementary',{name:'Tóm tắt thẻ đã chọn'});
        await expect(summary.locator('.prepaid-v1-summary-total b')).toHaveText('280.000đ');
        await expect(summary.locator('.prepaid-v1-summary-saving')).toContainText('20.000đ');
        await selectPlan(page,/Thẻ 1.000.000đ/);
        await expect(summary.locator('.prepaid-v1-summary-total b')).toHaveText('1.000.000đ');
        await expect(summary.getByText('Tiết kiệm',{exact:true})).toHaveCount(0);
        await expect(page.getByRole('heading',{name:'Dùng thẻ cho ai?'})).toBeVisible();
        await page.getByRole('button',{name:'Nhận quà',exact:true}).click();
        await expect(page.getByRole('heading',{name:'Bạn được tặng thẻ?'})).toBeVisible();
        await page.getByRole('button',{name:'Mua thẻ',exact:true}).click();
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        expect(await page.locator('.prepaid-v1-hero-amount').evaluateAll(els=>els.every(el=>!el.getClientRects().length||el.scrollWidth<=el.clientWidth+1))).toBe(true);
      }
      await page.emulateMedia({reducedMotion:'reduce'});
      await expect.poll(()=>page.locator('.prepaid-v1-hero-ticket[data-current=true] .prepaid-v1-hero-front').evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('none');
      expect(writes).toBe(0);
    });

    test('V1 task layout fits mobile and opens a safe denomination sheet', async ({page}, testInfo) => {
      test.skip(design!=='v1');
      await setup(page);
      let writes=0;
      await page.route('**/api/**', async route => {
        const path=new URL(route.request().url()).pathname;
        let json:unknown=[];
        if(path.endsWith('/prepaid/purchases')&&route.request().method()==='POST')writes++;
        if(path.endsWith('/prepaid/plans'))json=[
          {id:'plan-100',name:'Thẻ 100.000đ',faceValue:100000,price:95000,active:true}, ...plans,
          {id:'plan-500',name:'Thẻ 500.000đ',faceValue:500000,price:470000,active:true},
          {id:'plan-1000',name:'Thẻ 1.000.000đ',faceValue:1000000,price:950000,active:true}];
        if(path==='/api/commerce/profile')json={id:'test-owner',name:'Đồng nghiệp DOP Mart',email:'fixture@example.test'};
        if(path==='/api/commerce/prepaid')json={cards:[],purchases:[],entries:[]};
        await route.fulfill({headers:fixtureHeaders,json});
      });
      await enter(page,'/prepaid');
      for(const [width,height] of [[320,568],[320,740],[360,780],[390,844],[430,932],[1440,900]]) {
        await page.setViewportSize({width,height});
        await selectPlan(page,/Thẻ 200.000đ/);
        await page.getByRole('radio',{name:'Gửi tặng',exact:true}).check();
        await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('190.000đ');
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        await expect(page.locator('.prepaid-v1-hero-chips button')).toHaveCount(4);
        const active=page.locator('.prepaid-v1-hero-ticket[data-current=true]');
        await expect(active).toHaveAttribute('data-denomination','sapphire');
        await page.getByRole('button',{name:'Lật thẻ · Cách sử dụng'}).click();
        await expect(active).toHaveAttribute('data-flipped','true');
        await expect(active.locator('.prepaid-v1-hero-real')).toContainText('200.000đ');
        if(width===390)await page.screenshot({path:testInfo.outputPath('V1-390-card-back.png')});
        await page.getByRole('button',{name:'Lật về mặt trước',exact:true}).click();
        await expect(active).toHaveAttribute('data-flipped','false');
        if(width===390 || width===1440 || (width===320&&height===740)){
          await page.evaluate(()=>window.scrollTo(0,0));
          await page.screenshot({path:testInfo.outputPath('V1-'+width+'-buy.png')});
        }
      }
      await page.setViewportSize({width:390,height:844});
      await page.getByRole('button',{name:'Nhận quà',exact:true}).click();
      await expect(page.getByText('fixture@example.test',{exact:true})).toBeVisible();
      await page.screenshot({path:testInfo.outputPath('V1-390-claim.png')});
      await page.getByRole('button',{name:'Ví thẻ',exact:true}).click();
      await expect(page.getByRole('heading',{name:'Thẻ của tôi'})).toBeVisible();
      await page.screenshot({path:testInfo.outputPath('V1-390-wallet.png')});
      expect(writes).toBe(0);
    });

    test('V1 extra denomination picker uses the common safe editor lifecycle', async ({page}, info) => {
      test.skip(design!=='v1');
      await setup(page);
      let writes=0;
      await page.route('**/api/**',route=>{
        const path=new URL(route.request().url()).pathname;
        if(route.request().method()==='POST')writes++;
        const json=path.endsWith('/prepaid/plans')?[{id:'plan-750',name:'Thẻ 750.000đ',faceValue:750000,price:700000,active:true},...plans,
          {id:'plan-500',name:'Thẻ 500.000đ',faceValue:500000,price:470000,active:true},{id:'plan-1000',name:'Thẻ 1.000.000đ',faceValue:1000000,price:950000,active:true}]
          :path==='/api/commerce/profile'?{id:'test-owner',name:'QA',email:'fixture@example.test'}
          :path==='/api/commerce/prepaid'?{cards:[],purchases:[],entries:[]}: [];
        return route.fulfill({headers:fixtureHeaders,json});
      });
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.setViewportSize({width:390,height:844});
      await enter(page,'/prepaid');
      const trigger=page.getByRole('button',{name:'Đổi mệnh giá',exact:true});
      await trigger.click();
      const dialog=page.getByRole('dialog',{name:'Chọn mệnh giá'});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button',{pressed:true})).toBeFocused();
      await expect(dialog).toHaveClass(/dop-responsive-form-sheet/);
      await expect(dialog).toHaveAttribute('data-sheet-placement','bottom');
      expect(await dialog.evaluate(el=>el.matches(':modal'))).toBe(true);
      expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow)).toBe('hidden');
      await expect(dialog).not.toHaveAttribute('data-sheet-preparing',/./);
      await expect(dialog).not.toHaveAttribute('data-sheet-motion',/./);
      if(process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/gift-390.png',animations:'disabled'});
      await page.keyboard.press('Escape');await expect(dialog).toBeHidden();await expect(trigger).toBeFocused();
      await trigger.click();
      await dialog.getByRole('button',{name:/Thẻ 750.000đ/}).click();
      await expect(dialog).toBeHidden();await expect(trigger).toBeFocused();
      await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('700.000đ');
      expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
      // Desktop uses the existing showcase rail, never the auxiliary mobile popup.
      await trigger.click();
      await expect(dialog).toBeVisible();
      await page.setViewportSize({width:1440,height:844});
      await expect(dialog).toBeHidden();
      await expect(trigger).toHaveCount(0);
      const rail=page.locator('.prepaid-v1-hero-chips');
      await expect(rail.getByRole('button',{pressed:true})).toBeFocused();
      await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('700.000đ');
      await rail.getByRole('button',{name:/200.000/}).first().click();
      await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('190.000đ');
      await expect(page.getByRole('button',{name:'Mệnh giá trước'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Mệnh giá tiếp theo'})).toBeVisible();
      await rail.getByRole('button',{name:/750.000/}).click();
      await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('700.000đ');
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.prepaid-v1-showcase')).toHaveAttribute('data-phase','idle');
      await page.evaluate(()=>window.scrollTo(0,0));
      if(process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/gift-1440-inline.png',animations:'disabled'});
      expect(writes).toBe(0);
    });

    test('financial notification body is readable, never clipped, and routes to exact target', async ({ page }) => {
      await setup(page);
      const body = "Đơn của bạn đang chờ DOP Mart xác nhận. Đã dùng 143.750đ từ thẻ. Đã dùng hết số dư thẻ khả dụng. Còn trả 26.250đ khi nhận hàng.";
      const items = [
        {id:'last-order',kind:'order_placed',title:'Đã đặt hàng',body,href:'/orders?order=qa-order',createdAt:new Date().toISOString(),readAt:null},
        {id:'gift-notice',kind:'prepaid',title:'Đã nhận thẻ tặng',body:'Thẻ tặng 200.000đ đã vào ví. Số dư của thẻ: 200.000đ. Có thể dùng khi mua món DOP Mart.',href:'/prepaid?card=qa-card',createdAt:new Date().toISOString(),readAt:null}
      ];
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        let json: unknown = [];
        if(path==='/api/commerce/profile')json={id:'fixture-customer',name:'QA',email:'qa@example.test'};
        if(path==='/api/commerce/prepaid/plans')json=plans;
        if(path==='/api/commerce/prepaid')json={cards:[{id:'qa-card',purchaseId:'qa-p',name:'Thẻ QA',faceValue:200000,balance:0,status:'USED',createdAt:new Date().toISOString()}],entries:[],purchases:[]};
        if(path==='/api/commerce/prepaid/cards/qa-card')json={card:{id:'qa-card',purchaseId:'qa-p',name:'Thẻ QA',faceValue:200000,balance:0,status:'USED',createdAt:new Date().toISOString()},entries:[],pagination:{page:1,entryCount:0}};
        if(path==='/api/commerce/notifications')json={items,unreadCount:2};
        if(path.endsWith('/read'))json={ok:true};
        await route.fulfill({headers:fixtureHeaders,json});
      });
      await enter(page,'/prepaid');
      await page.locator('.commerce-notification-trigger').click();
      const rows = page.locator('.notification-row-copy p');
      await expect(rows).toHaveCount(2);
      await expect(rows.first().locator('b').filter({hasText:'143.750đ'})).toHaveCount(1);
      await expect(rows.first().locator('b').filter({hasText:'26.250đ'})).toHaveCount(1);
      for (const row of await rows.all()) {
        expect(await row.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      }
      await page.getByRole('link',{name:'Xem thẻ: Đã nhận thẻ tặng'}).click();
      await expect(page).toHaveURL(/prepaid\?card=qa-card$/);
      await expect(page.locator('#prepaid-card-qa-card details')).toHaveAttribute('open','');
      // Direct page entry with explicit UI selection must resolve the same card.
      await enter(page,'/prepaid?card=qa-card');
      await expect(page.locator('#prepaid-card-qa-card details')).toHaveAttribute('open','');
    });

    test('creates a pending request and only shows a gift link after payment confirmation', async ({ page }) => {
      await setup(page);
      // Deliver the same SSE invalidation frame as the real API after a manager approves.
      await page.addInitScript(() => {
        const native = window.fetch.bind(window);
        const listeners = new Set<ReadableStreamDefaultController<Uint8Array>>();
        (window as typeof window & { qaPrepaidSync?: () => void }).qaPrepaidSync = () => {
          for (const c of listeners) { try { c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n')); } catch { listeners.delete(c); } }
        };
        window.fetch = (input, init) => {
          if (!new URL(input instanceof Request ? input.url : String(input), location.href).pathname.endsWith('/notifications/events')) return native(input, init);
          let controller: ReadableStreamDefaultController<Uint8Array>;
          return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
            start(c) { controller = c; listeners.add(c); c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n')); },
            cancel() { listeners.delete(controller); },
          }), { headers: { 'Content-Type':'text/event-stream' } }));
        };
      });
      let purchase: Record<string, unknown> | null = null;
      let requestCount = 0;
      let rotateCount = 0;
      let pending = true;
      const requestCode='request-310.'+'X'.repeat(43);
      let currentCode=requestCode;
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        let json: unknown = [];
        if (path === '/api/commerce/profile') json = { id:'fixture-customer',name: 'Bạn thử', email: 'fixture@example.test' };
        if (path === '/api/commerce/prepaid/plans') json = plans;
        if (path === '/api/commerce/prepaid/purchases') {
          const form = route.request().postDataJSON();
          expect(form).toMatchObject({ recipientEmail:'recipient@example.test', planId: 'plan-300', mode: 'gift', key: expect.any(String) });
          requestCount++;
          purchase = { id: 'request-310', planId: 'plan-300', name: 'Thẻ 300.000đ', mode: 'gift', status: 'PENDING', faceValue: 300_000, price: 280_000, claimed: false, createdAt:new Date().toISOString() };
          json = purchase;
        }
        if(path === '/api/commerce/prepaid/purchases/request-310/rotate'){
          rotateCount++;
          expect(route.request().postDataJSON()).toEqual({code:requestCode});
          currentCode='request-310.'+'Y'.repeat(43);
          json={ok:true};
        }
        if (path === '/api/commerce/prepaid') json = { cards: [], entries: [], purchases: purchase ? [pending ? purchase : { ...purchase, status: 'CONFIRMED', claimCode: currentCode }] : [] };
        await route.fulfill({ headers: fixtureHeaders, json });
      });
      await enter(page, '/prepaid');
      await selectPlan(page,/Thẻ 300.000đ/);
      await page.getByRole('radio', { name: 'Gửi tặng' }).check();
      if(design==='v1')await page.getByRole('button',{name:/Chỉ định email/}).click();
      await page.getByLabel(/Email tài khoản nhận/).fill('recipient@example.test');
      if(design==='v1'){
        await page.getByRole('button',{name:'Lật thẻ · Cách sử dụng'}).click();
        await page.getByRole('button',{name:'Lật về mặt trước',exact:true}).click();
        await expect(page.getByLabel(/Email tài khoản nhận/)).toHaveValue('recipient@example.test');
        expect(requestCount).toBe(0);
      }
      await page.getByRole('button', { name: /^Tạo yêu cầu/ ,exact:false}).click();
      const active = page.locator('#prepaid-purchase-request-310');
      await expect(active).toBeVisible();
      await expect(active.getByText('280.000đ',{exact:true})).toBeVisible();
      await expect(active.getByText('Chờ xác nhận thanh toán',{exact:true})).toBeVisible();
      await expect(page.getByRole('button',{name:/^Tạo yêu cầu(?! khác)/})).toHaveCount(0);
      await expect(page.getByRole('button',{name:'Sao chép mã yêu cầu'})).toBeVisible();
      // A second request must be an explicit choice; opening the form itself never writes.
      await page.getByRole('button',{name:'Tạo yêu cầu khác'}).click();
      await expect(page.getByRole('button',{name:/^Tạo yêu cầu(?! khác)/})).toBeVisible();
      expect(requestCount).toBe(1);
      await page.reload();
      await expect(active).toBeVisible();
      await expect(page.getByRole('button',{name:/^Tạo yêu cầu(?! khác)/})).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Gửi quà', exact: true })).toHaveCount(0);
      pending = false;
      await page.evaluate(() => (window as typeof window & { qaPrepaidSync?: () => void }).qaPrepaidSync?.());
      await expect(page.getByRole('button', { name: 'Gửi quà', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Gửi quà', exact: true }).click();
      await expect(page.getByLabel('Liên kết nhận quà')).toHaveValue(/\/prepaid#claim=request-310\./);
      const rotate=page.getByRole('button',{name:'Đổi liên kết'});await rotate.click();
      if(design==='v1'){
        const confirm=page.getByRole('dialog',{name:'Đổi liên kết nhận quà?'});await expect(confirm).toBeVisible();
        await expectDialogCTA(confirm,'Xác nhận vô hiệu link cũ và cấp lại');
        await expect(confirm.getByRole('button',{name:'Quay lại'})).toBeFocused();await page.keyboard.press('Escape');
        await expect(confirm).toHaveCount(0);await expect(rotate).toBeFocused();expect(rotateCount).toBe(0);
        await rotate.click();await confirm.getByRole('button',{name:'Xác nhận vô hiệu link cũ và cấp lại'}).click();
      }else await page.getByRole('button',{name:'Xác nhận vô hiệu link cũ và cấp lại'}).click();
      await page.getByRole('button',{name:'Gửi quà',exact:true}).click();
      await expect(page.getByLabel('Liên kết nhận quà')).toHaveValue(/#claim=request-310\.Y{43}/);
      expect(requestCount).toBe(1);
      expect(rotateCount).toBe(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });

    test('gift owner can copy the real code or link over internal HTTP, never the payment reference', async ({ page }, testInfo) => {
      await setup(page);
      // Simulate an internal non-secure origin while retaining real browser selection.
      await page.addInitScript(() => {
        Object.defineProperty(window, 'isSecureContext', { value: false });
        const state = window as Window & { copiedGift?: string; failCopy?: boolean };
        const exec = document.execCommand.bind(document);
        document.execCommand = (command: string, ...args: unknown[]) => {
          if (command !== 'copy') return exec(command, ...(args as [boolean?, string?]));
          if (state.failCopy) return false;
          state.copiedGift = (document.activeElement as HTMLTextAreaElement)?.value;
          // Exercise the actual browser copy command, not a reported mock success.
          return exec(command);
        };
      });
      let claims = 0;
      let received = false;
      const purchase = { id: 'gift0123', planId: 'plan-200', name: 'Thẻ 200.000đ', mode: 'gift',
        status: 'CONFIRMED', faceValue: 200000, price: 190000, claimed: false,
        claimCode: giftCode, createdAt: '2026-12-24T00:00:00Z', linkExpiresAt: new Date(Date.now() + 30*86400000).toISOString() };
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        let json: unknown = [];
        if (path === '/api/commerce/profile') json = { id:'fixture-customer', name: 'Đồng nghiệp QA', email: 'fixture@example.test' };
        if (path === '/api/commerce/prepaid/plans') json = plans;
        if (path === '/api/commerce/prepaid') json = { cards: received ? [{ id: 'card-qa', purchaseId: purchase.id, name: purchase.name, faceValue: 200000, balance: 200000, status:'ACTIVE',createdAt:purchase.createdAt }] : [], entries: [], purchases: received ? [] : [purchase] };
        if (path === '/api/commerce/prepaid/claim') {
          expect(route.request().postDataJSON()).toEqual({code:giftCode});
          claims++; received = true; json = {id:'card-qa'};
        }
        await route.fulfill({headers:fixtureHeaders,json});
      });
      await enter(page,'/prepaid?purchase=gift0123');
      await expect(page.getByRole('button',{name:'Gửi quà',exact:true})).toBeVisible();
      await expect(page.getByLabel('Mã nhận quà',{exact:true})).toHaveCount(0);
      await page.getByRole('button',{name:'Gửi quà',exact:true}).click();
      const share=page.locator('#prepaid-gift-gift0123');
      const code=share.getByLabel('Mã nhận quà',{exact:true});
      const link=share.getByLabel('Liên kết nhận quà',{exact:true});
      await expect(code).toHaveValue(giftCode);
      await expect(link).toHaveValue(/#claim=gift0123\./);
      await share.getByRole('button',{name:'Sao chép mã nhận'}).click();
      await expect(share.getByRole('status')).toContainText('Đã sao chép mã nhận quà');
      expect(await page.evaluate(()=>(window as Window & {copiedGift?:string}).copiedGift)).toBe(giftCode);
      await share.getByRole('button',{name:'Sao chép liên kết'}).click();
      await expect(share.getByRole('status')).toContainText('Đã sao chép liên kết nhận quà');
      expect(await page.evaluate(()=>(window as Window & {copiedGift?:string}).copiedGift)).toBe(await link.inputValue());
      for (const width of [320,390,768,1440]) {
        await page.setViewportSize({width,height:900});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        const copy=share.getByRole('button',{name:'Sao chép mã nhận'});
        expect((await copy.boundingBox())!.width).toBeLessThan((await share.boundingBox())!.width - 16);
        if (width===390||width===1440) await share.screenshot({path:testInfo.outputPath('gift-share-'+design+'-'+width+'.png')});
      }
      await page.evaluate(()=>{(window as Window & {failCopy?:boolean}).failCopy=true});
      await share.getByRole('button',{name:'Sao chép mã nhận'}).click();
      await expect(share.getByRole('status')).toContainText('Nhấn giữ hoặc Ctrl+C');
      expect(await code.evaluate((el:HTMLInputElement)=>el.selectionEnd===el.value.length&&el.selectionStart===0)).toBe(true);
      if(design==='v1')await page.getByRole('button',{name:'Nhận quà',exact:true}).click();
      const claim=page.locator('#prepaid-claim-code');
      await claim.fill('NOEL_2026_200K');
      await page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'}).click();
      await expect(page.locator('#prepaid-claim-error')).toContainText('mã đối soát không dùng để nhận thẻ');
      expect(claims).toBe(0);
      await claim.fill(giftCode);
      await page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'}).click();
      await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();
      expect(claims).toBe(1);
    });

    test('preserves an incoming gift through registration without putting its code into login URL', async ({ page }) => {
      await setup(page, false);
      let claims = 0;
      let signedUp = 0;
      const headers = fixtureHeaders;
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        let json: unknown = [];
        if (path === '/api/commerce/profile') json = { id:'fixture-customer',name: 'Người nhận thử', email: 'fixture@example.test' };
        if (path === '/api/customer/register') { signedUp++; json = {}; }
        if (path === '/api/customer/login') json = { token: 'fixture-prepaid-recipient' };
        if (path === '/api/commerce/prepaid/plans') json = plans;
        if (path === '/api/commerce/prepaid/claim-preview') {
          expect(route.request().postDataJSON()).toEqual({ code: giftCode });
          json = { faceValue: 300_000 };
        }
        if (path === '/api/commerce/prepaid/claim') {
          expect(route.request().postDataJSON()).toEqual({ code: giftCode });
          claims++;
          json = { id: 'preview-gift-card' };
        }
        if (path === '/api/commerce/prepaid') json = {
          cards: claims > 0 ? [{ id:'preview-gift-card',purchaseId:'gift0123',createdAt:new Date().toISOString(),name:'Thẻ 300.000đ',status:'ACTIVE',faceValue:300_000,balance:300_000 }] : [],
          purchases: [], entries: [],
        };
        await route.fulfill({ headers, json });
      });
      // Exercise the legacy printed gift link on V1; other designs retain the direct claim route.
      const url = design === 'v1' ? address('/') + '#nhan-the?ma=' + giftCode : address('/prepaid') + '#claim=' + giftCode;
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design', design);
      await expect(page).toHaveURL(/\/prepaid#nhan-the$/);
      await expect(page.getByText('300.000đ', { exact: true }).first()).toBeVisible();
      await page.getByRole('link', { name: 'Tạo tài khoản để nhận thẻ' }).click();
      await expect(page).toHaveURL(/\/login\?/);
      expect(page.url()).not.toContain(giftCode);
      await page.getByLabel('Họ và tên').fill('Người nhận thử');
      await page.getByLabel('Email').fill('fixture@example.test');
      await page.getByLabel('Mật khẩu', { exact: true }).fill('prepaid-test-password-1234');
      await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
      await expect(page).toHaveURL(/\/prepaid#nhan-the$/);
      expect(claims).toBe(0);
      await page.getByRole('button', { name: 'Nhận thẻ vào tài khoản này' }).click();
      await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();
      expect(claims).toBe(1);
      expect(signedUp).toBe(1);
      await expect(page.locator('.prepaid-wallet-balance strong')).toHaveText('300.000đ');
    });

    test('switches automatic or manual voucher to Gift without combining either and writes one fully covered checkout', async ({ page }) => {
      await setup(page);
      const totals = { subtotal:60_000, shippingFee:0, shippingDiscount:0, merchandiseDiscount:0, discount:0, total:60_000 };
      const product = { id:'sku-a', name:'Snack', category:'snack', price:60_000, unit:'Gói', brand:'DOP', active:true, inventory:{ quantity:12, availableQuantity:12 } };
      let postCount = 0, checkedQuotes = 0, uncheckedQuotes = 0;
      let checkoutKey:string|undefined;
      await page.route('**/api/**', async route => {
        const path = new URL(route.request().url()).pathname;
        let json: unknown = [];
        if (path === '/api/commerce/profile') json = { id:'fixture-customer',name:'Người mua',email:'fixture@example.test',phone:'0900000000' };
        if (path === '/api/products') json = [product];
        if (path === '/api/categories') json = [{id:'snack',name:'Snack'}];
        if (path === '/api/commerce/cart') json = postCount ? [] : [{productId:product.id,quantity:1,unitPrice:60_000,availableUnitStock:12,product}];
        if (path === '/api/commerce/quote') {
          const body = route.request().postDataJSON();
          expect(typeof body.usePrepaid).toBe('boolean');
          body.usePrepaid ? checkedQuotes++ : uncheckedQuotes++;
          if(body.usePrepaid){
            expect(body.code).toBeUndefined();expect(body.autoVoucher).toBe(false);expect(body.sellerVoucherCodes).toBeUndefined();
          }
          if(body.code==='SAI')return route.fulfill({status:400,json:{message:'Không tìm thấy voucher'}});
          const discount=body.autoVoucher||body.code==='DOP10'?6_000:0;
          const total=60_000-discount;
          json = {...totals,discount,merchandiseDiscount:discount,total,appliedVoucherCode:discount?'DOP10':null,
            reviewToken:body.usePrepaid ? 'use-card' : 'no-card', amountDue:body.usePrepaid ? 0 : total,
            prepaid:{ balance:100_000, eligible:total, applied:body.usePrepaid ? total : 0, remaining:body.usePrepaid ? 100_000-total : 100_000 }};
        }
        const order = { id:'fixture-order', checkoutKey, createdAt:'2026-12-23T03:00:00Z',status:'pending',items:[],total:60_000,payment:'prepaid',prepaidAmount:60_000,amountDue:0,remainingAmountDue:0 };
        if (path === '/api/commerce/checkout') {
          const body = route.request().postDataJSON();
          expect(body).toMatchObject({payment:'cod',usePrepaid:true,expectedTotal:60_000,expectedPrepaidAmount:60_000,expectedAmountDue:0,reviewToken:'use-card'});
          expect(body.code).toBeUndefined();expect(body.sellerVoucherCodes).toBeUndefined();
          postCount++;
          checkoutKey=body.key;
          json = {...order,checkoutKey};
        }
        if (path === '/api/commerce/orders') json = postCount ? [order] : [];
        await route.fulfill({ headers: fixtureHeaders, json });
      });
      await enter(page, '/checkout');
      await expandCheckoutPanel(page,'checkout-payment-panel');await expandCheckoutPanel(page,'checkout-voucher-panel');
      const option = page.getByRole(design==='v1'?'radio':'checkbox', { name:'Dùng số dư Thẻ DOP Mart' });
      const optOut=()=>design==='v1'?page.getByRole('radio',{name:'COD và voucher'}).check():option.uncheck();
      if(design==='v1'){
        await expect(option).toBeChecked();
        await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
        await optOut();
      }
      await expect(option).not.toBeChecked();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('54.000đ');
      await expect(page.getByText('Tự động áp dụng DOP10')).toBeVisible();
      if(process.env.CAPTURE_GIFT_QA){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CAPTURE_GIFT_QA+'/voucher-'+design+'.png',fullPage:true,animations:'disabled'});}
      await option.check();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
      await expect(page.locator('.purchase-rail-amount small')).toHaveText('Không thu COD');
      await expect(page.getByText(design==='v1'?'Đang dùng thẻ Gift. Chọn COD & voucher để dùng mã.':'Đang dùng thẻ Gift. Bỏ chọn thẻ để dùng voucher.')).toBeVisible();
      await expect(page.locator('#checkout-voucher')).toHaveCount(0);
      if(process.env.CAPTURE_GIFT_QA){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.CAPTURE_GIFT_QA+'/gift-'+design+'.png',fullPage:true,animations:'disabled'});}
      await optOut();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('54.000đ');
      await page.getByRole('button',{name:'Xóa mã',exact:true}).click();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('60.000đ');
      await page.locator('#checkout-voucher').fill('DOP10');
      await page.locator('#checkout-voucher').press('Enter');
      await expect(page.getByText(design==='v1'?'Đã áp dụng DOP10 · giảm 6.000đ':'Đã áp dụng DOP10',{exact:true})).toBeVisible();
      await option.check();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
      await optOut();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('54.000đ');
      await page.locator('#checkout-voucher').fill('SAI');
      await page.locator('#checkout-voucher').press('Enter');
      await expect(page.getByRole('alert').filter({hasText:/Không tìm thấy|Chưa áp dụng/})).toBeVisible();
      await option.check();
      await expect(page.locator('.purchase-rail-amount strong')).toHaveText('0đ');
      await page.locator('#chk-name').fill('Người mua');
      await page.locator('#chk-phone').fill('0900000000');
      await page.locator('#chk-street').fill('Bàn A12 Tầng 3');
      if (design === 'v3') await page.getByRole('button', { name:'Kiểm tra đơn hàng',exact:true }).click();
      await page.getByRole('button', { name:'Xác nhận đặt hàng',exact:true }).click();
      await expect(page).toHaveURL(/\/orders/);
      const toast = page.locator('#toast.show');
      await expect(toast).toBeVisible();
      expect((await toast.boundingBox())?.height ?? Infinity).toBeLessThan(150);
      if (process.env.CAPTURE_GIFT_QA && page.viewportSize()?.width === 390) await page.screenshot({path:process.env.CAPTURE_GIFT_QA+'/toast-'+design+'.jpg',type:'jpeg'});
      await expect(page.getByText('Đã thanh toán bằng thẻ trả trước', { exact:true }).first()).toBeVisible();
      expect(checkedQuotes).toBeGreaterThanOrEqual(2);
      expect(uncheckedQuotes).toBeGreaterThanOrEqual(1);
      expect(postCount).toBe(1);
    });
  });
}

test('V1 prepaid loading, failed and genuinely empty states never imply an available plan or balance', async ({page}) => {
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-prepaid-state'));
  let attempts=0, walletHealthy=false, release!:()=>void;
  const delayed=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/commerce/prepaid/plans')){
      attempts++;
      if(attempts===1){await delayed;return route.fulfill({status:503,json:{message:'Unavailable'}});}
      return route.fulfill({json:[]});
    }
    if(path.endsWith('/commerce/prepaid')){
      if(!walletHealthy)return route.fulfill({status:503,json:{}});
      return route.fulfill({json:{cards:[],purchases:[],entries:[]}});
    }
    return route.fulfill({json:path.endsWith('/commerce/profile')?{id:'fixture-qa',name:'QA',email:'fixture@example.test'}:[]});
  });
  await page.goto('/prepaid?ui=v1');
  await expect(page.getByText('Đang tải các gói thẻ…')).toBeVisible();
  await expect(page.getByText('Chưa có gói thẻ đang bán.')).toHaveCount(0);
  release();
  const planError=page.getByRole('alert').filter({hasText:'Chưa tải được các gói thẻ'});
  await expect(planError).toBeVisible();
  await expect(page.getByText('Chưa có gói thẻ đang bán.')).toHaveCount(0);
  await planError.getByRole('button',{name:'Thử lại'}).click();
  await expect(page.getByText('Chưa có gói thẻ đang bán.')).toBeVisible();
  await expect(page.locator('.prepaid-ticket')).toHaveCount(0);
  await page.getByRole('button',{name:'Ví thẻ',exact:true}).click();
  const wallet=page.locator('.prepaid-wallet');
  await expect(wallet.getByRole('alert')).toBeVisible();
  await expect(wallet.locator('.v1-gift-hairline-empty[data-variant=cards]')).toHaveCount(0);
  walletHealthy=true;
  await wallet.getByRole('button',{name:'Làm mới',exact:true}).click();
  await expect(wallet.locator('.v1-gift-hairline-empty[data-variant=cards]')).toBeVisible();
  await expect(wallet.getByText('Chưa có thẻ quà tặng đang dùng',{exact:true})).toBeVisible();
  await expect(wallet.locator('.prepaid-wallet-balance strong')).toHaveText('0đ');
  await expect(wallet.getByRole('button',{name:'Chọn mệnh giá DOP Gift',exact:true})).toBeVisible();
  await expect(wallet.getByText('Chưa có yêu cầu mua.')).toBeVisible();
  await expect(wallet.getByRole('alert')).toHaveCount(0);
  for(const width of [320,375,390,768,1440]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(wallet.getByRole('button',{name:'Làm mới',exact:true})).toBeVisible();
  }
});

test('V1 card deep link opens the exact ledger order and Back restores the same card',async({page})=>{
 const card={id:'qa-ledger-card',purchaseId:'qa-ledger-purchase',createdAt:new Date().toISOString(),name:'Thẻ QA',status:'ACTIVE',faceValue:500000,balance:475000};
 const entry={id:'qa-ledger-entry',cardId:card.id,kind:'DEBIT',amount:-25000,balanceAfter:475000,orderId:'qa-ledger-order',createdAt:'2026-12-26T09:00:00Z'};
 const order={id:entry.orderId,createdAt:entry.createdAt,status:'completed',total:25000,subtotal:25000,payment:'cod',prepaidAmount:25000,amountDue:0,items:[{productId:'qa',productNameAtSale:'Món QA',quantity:1,unitPrice:25000}]};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-ledger-token'));
 await page.route('**/api/**',route=>{
  const u=new URL(route.request().url());
  if(u.pathname==='/api/commerce/profile')return route.fulfill({json:{id:'qa',name:'QA',email:'qa@example.test'}});
  if(u.pathname==='/api/commerce/prepaid')return route.fulfill({json:{cards:[card],purchases:[],entries:[entry]}});
  if(u.pathname==='/api/commerce/prepaid/cards/'+card.id)return route.fulfill({json:{card,entries:[entry],pagination:{page:1,entryCount:1}}});
  if(u.pathname==='/api/commerce/orders')return route.fulfill({json:u.searchParams.get('meta')==='1'?{items:[order],total:1,counts:{all:1,completed:1,delivered:1},activeCount:0}:[order]});
  return route.fulfill({json:[]});
 });
 await page.goto('/prepaid?ui=v1&card='+card.id);
 const target=page.locator('#prepaid-card-'+card.id);
 await expect(target.locator('details')).toHaveAttribute('open','');
 const ledger=target.getByRole('link',{name:'Xem đơn '+entry.orderId});
 await expect(ledger).toBeVisible();
 await expect(target.getByText('Còn 475.000đ',{exact:true})).toBeVisible();
 await ledger.click();
 await expect(page).toHaveURL(/\/orders\?order=qa-ledger-order/);
 await expect(page.getByRole('heading',{name:'#qa-ledger-order'})).toBeVisible();
 await page.goBack();
 await expect(target.locator('details')).toHaveAttribute('open','');
 await expect(ledger).toBeVisible();
});
