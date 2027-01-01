// Real Admin -> API -> disposable PostgreSQL -> Storefront acceptance. Only the
// selected fault responses are injected; committed PATCHes use the real API.
import assert from 'node:assert/strict';
import { Client } from 'pg';
import { chromium } from 'playwright';
import { expect as pwExpect } from '@playwright/test';

assert.equal(process.env.DOP_GUEST_FIXTURE, '1');
const dbUrl = new URL(process.env.DATABASE_URL);
assert.equal(dbUrl.protocol, 'postgresql:');
assert.equal(dbUrl.hostname, '127.0.0.1');
assert.match(dbUrl.pathname, /^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(dbUrl.search, '');
const loopback = value => {
  const url = new URL(value);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.protocol, 'http:');
  return url.href.replace(/\/$/, '');
};
const api = loopback(process.env.DOP_GUEST_API);
const adminOrigin = loopback(process.env.DOP_GIFT_ADMIN_ORIGIN || 'http://127.0.0.1:5174');
const storefrontOrigin = loopback(process.env.DOP_GIFT_STOREFRONT_ORIGIN || 'http://127.0.0.1:5173');
const expect = pwExpect.configure({ timeout: 15000 });
const db = new Client({ connectionString: dbUrl.href });
await db.connect();
let browser;
const plan = {id:'gift-settings-qa-plan',faceValue:300000,price:280000};
const settingsPath = '/api/admin/storefront-settings';
const baseline = { notFoundDesign:'lac-quay', giftConcept:'break-club', revision:1 };
const state = async () => (await db.query('SELECT "notFoundDesign", "giftConcept", revision FROM "StorefrontSettings" WHERE id=1')).rows[0] ?? baseline;
const audits = async () => (await db.query(`SELECT count(*)::int AS n FROM "AuditLog" WHERE action LIKE 'STOREFRONT_GIFT:%' OR action LIKE 'STOREFRONT_404:%'`)).rows[0].n;
const publicState = async () => {
  const r=await fetch(api+'/storefront/settings',{cache:'no-store'});
  assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'no-store');
  return r.json();
};
async function login(context) {
  const r=await context.request.post(api+'/auth/login',{data:{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD}});
  assert.ok(r.ok(),`Admin login ${r.status()}`);
  const tokens=await r.json();
  const auth=await context.request.get(api+'/auth/session',{headers:{Authorization:'Bearer '+tokens.accessToken}});
  assert.ok(auth.ok()); const profile=await auth.json(); assert.equal(profile.role,'SUPER_ADMIN');
  await context.addInitScript(({tokens,profile})=>{
    localStorage.setItem('dopmart_access',tokens.accessToken);
    localStorage.setItem('dopmart_refresh',tokens.refreshToken);
    localStorage.setItem('dopmart_staff',JSON.stringify(profile));
  },{tokens,profile});
}
const choice = (page, value) => page.locator(`input[name="gift-concept"][value="${value}"]`);
const design = (page, value) => page.locator(`input[name="404-design"][value="${value}"]`);
const save = page => page.getByRole('button',{name:'Lưu cài đặt',exact:true});
const synced = page => expect(page.getByText('Cài đặt đã đồng bộ.',{exact:true})).toBeVisible();
async function refreshSite(page, concept) {
  await page.bringToFront(); await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#prepaid-view')).toHaveAttribute('data-gift-concept',concept);
  await expect(page.locator('.prepaid-v1-hero-chips button').filter({hasText:'300K'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('radio',{name:'Gửi tặng',exact:true})).toBeChecked();
  await expect(page.locator('.prepaid-v1-summary-total b')).toHaveText('280.000đ');
}
try {
  assert.equal((await db.query('SELECT current_database() AS name')).rows[0].name,dbUrl.pathname.slice(1));
  assert.deepEqual(await state(),baseline);
  const startAudit=await audits();
  await db.query('INSERT INTO "PrepaidPlan"(id,name,"faceValue",price) VALUES($1,$2,$3,$4)',[plan.id,'Thẻ QA 300K',plan.faceValue,plan.price]);
  browser=await chromium.launch({headless:true,executablePath:process.env.DOP_GUEST_CHROMIUM});
  const adminA=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const adminB=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const customer=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await login(adminA); await login(adminB);
  const a=await adminA.newPage(), b=await adminB.newPage(), site=await customer.newPage();
  await a.goto(adminOrigin+'/settings'); await b.goto(adminOrigin+'/settings');
  await expect(choice(a,'break-club')).toBeChecked(); await expect(choice(b,'break-club')).toBeChecked();
  await site.goto(`${storefrontOrigin}/prepaid?ui=v1&plan=${plan.id}&for=gift`);
  await refreshSite(site,'break-club'); assert.deepEqual(await publicState(),{notFoundDesign:'lac-quay',giftConcept:'break-club'});

  // One real write, but the browser loses its response. Recover by GET, not retry.
  let writes=0, reads=0, fault='lost';
  await a.route('**/api/admin/storefront-settings',async route=>{
    assert.equal(new URL(route.request().url()).pathname,settingsPath);
    if(route.request().method()==='GET'){
      reads++;
      if(fault==='read-fail')return route.fulfill({status:503,json:{message:'QA offline'}});
      return route.continue();
    }
    writes++;
    if(fault==='stale'||fault==='read-fail') return route.fulfill({status:200,json:await state()});
    if(fault==='wrong-design'){const data=route.request().postDataJSON();return route.fulfill({status:200,json:{...data,revision:data.revision+1,notFoundDesign:'lac-quay'}});}
    if(fault==='wrong-revision') {const data=route.request().postDataJSON();return route.fulfill({status:200,json:data});}
    if(fault==='lost'||fault==='bad-after-commit'){
      const prior=await state();const response=await route.fetch(); assert.ok(response.ok());
      if(fault==='lost')return route.abort('failed');
      return route.fulfill({status:200,json:prior});
    }
    return route.continue();
  });
  await choice(a,'hero-arena').check(); await save(a).click(); await synced(a);
  assert.equal(writes,1);assert.equal(reads,1);await expect(choice(a,'hero-arena')).toBeChecked();
  assert.deepEqual(await state(),{...baseline,giftConcept:'hero-arena',revision:2});assert.equal(await audits(),startAudit+1);
  await refreshSite(site,'hero-arena');
  console.log('PASS real write + lost response: one write, exact DB/public/Storefront readback');

  // A stale second Admin attempts a different setting with old Gift data.
  await design(b,'smart-recovery').check();
  const conflict=b.waitForResponse(r=>r.url().endsWith(settingsPath)&&r.request().method()==='PATCH');
  await save(b).click();assert.equal((await conflict).status(),409);
  await expect(b.getByText('Cần tải lại để xác nhận dữ liệu.',{exact:true})).toBeVisible();await expect(save(b)).toBeDisabled();
  assert.deepEqual(await state(),{...baseline,giftConcept:'hero-arena',revision:2});assert.equal(await audits(),startAudit+1);
  await b.getByRole('button',{name:'Tải lại',exact:true}).click();await expect(choice(b,'hero-arena')).toBeChecked();
  await design(b,'smart-recovery').check();await save(b).click();await synced(b);
  assert.deepEqual(await state(),{notFoundDesign:'smart-recovery',giftConcept:'hero-arena',revision:3});assert.equal(await audits(),startAudit+2);
  const missing=await customer.newPage();await missing.goto(storefrontOrigin+'/gift-settings-qa-missing');
  await expect(missing.locator('[data-404-design]')).toHaveAttribute('data-404-design','smart-recovery');
  console.log('PASS stale competing Admin: 409, explicit reload, Gift and 404 independent');

  await a.getByRole('button',{name:'Tải lại',exact:true}).click();await expect(design(a,'smart-recovery')).toBeChecked();
  // A structurally valid but incorrect 200 must not discard the desired state or report success.
  for(const mode of ['stale','wrong-revision','wrong-design','read-fail']){
    fault=mode;const w=writes,r=reads;
    await choice(a,'break-club').check();await save(a).click();
    await expect(a.getByText('Cần tải lại để xác nhận dữ liệu.',{exact:true})).toBeVisible();
    const message=mode==='read-fail'?'Mất kết nối, chưa xác nhận kết quả lưu. Tải lại khi có mạng.':'Chưa xác nhận lưu thành công. Tải lại để kiểm tra cài đặt hiện tại.';
    await expect(a.getByText(message,{exact:true})).toBeVisible();
    await expect(choice(a,'break-club')).toBeChecked();await expect(save(a)).toBeDisabled();
    assert.equal(writes,w+1);assert.equal(reads,r+1);
    assert.deepEqual(await state(),{notFoundDesign:'smart-recovery',giftConcept:'hero-arena',revision:3});
    assert.equal(await audits(),startAudit+2);
    fault='normal';
    await a.getByRole('button',{name:'Tải lại',exact:true}).click();await expect(choice(a,'hero-arena')).toBeChecked();
    console.log('PASS invalid 200 '+mode+': keep intent, no automatic replay, explicit readback');
  }
  // A wrong 200 after real commit can be recovered with exact persisted state.
  fault='bad-after-commit';const w=writes,r=reads;
  await choice(a,'break-club').check();await save(a).click();await synced(a);
  assert.equal(writes,w+1);assert.equal(reads,r+1);assert.equal(await audits(),startAudit+3);
  assert.deepEqual(await state(),{notFoundDesign:'smart-recovery',giftConcept:'break-club',revision:4});
  await refreshSite(site,'break-club');await a.reload();await expect(choice(a,'break-club')).toBeChecked();
  await missing.reload();await expect(missing.locator('[data-404-design]')).toHaveAttribute('data-404-design','smart-recovery');
  assert.deepEqual(await publicState(),{notFoundDesign:'smart-recovery',giftConcept:'break-club'});
  console.log('PASS wrong 200 after real commit: readback, reload, DB, both routes and audit');

  // Leave two actual V1 404 pages open while Admin publishes a different
  // design. A reconnect and a tab return must observe the same stored choice,
  // without reloading the page or clearing the search field.
  const desktop = await browser.newContext({viewport:{width:1440,height:900}});
  const desktopMissing = await desktop.newPage();
  await desktopMissing.goto(storefrontOrigin+'/qa-404-desktop');
  await expect(desktopMissing.locator('[data-404-design]')).toHaveAttribute('data-404-design','smart-recovery');
  await desktopMissing.locator('#v1-not-found-input').fill('Red Bull');
  await missing.bringToFront();
  await missing.locator('#v1-not-found-input').fill('Snack');
  await customer.setOffline(true);
  await a.bringToFront();
  await design(a,'lac-quay').check(); await save(a).click(); await synced(a);
  assert.deepEqual(await state(),{notFoundDesign:'lac-quay',giftConcept:'break-club',revision:5});
  assert.equal(await audits(),startAudit+4);
  await expect(missing.locator('[data-404-design]')).toHaveAttribute('data-404-design','smart-recovery');
  await desktopMissing.bringToFront();
  await desktopMissing.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(desktopMissing.locator('[data-404-design]')).toHaveAttribute('data-404-design','lac-quay');
  await expect(desktopMissing.locator('#v1-not-found-input')).toHaveValue('Red Bull');
  await customer.setOffline(false);
  await missing.bringToFront();
  await missing.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(missing.locator('[data-404-design]')).toHaveAttribute('data-404-design','lac-quay');
  await expect(missing.locator('#v1-not-found-input')).toHaveValue('Snack');
  assert.equal(new URL(missing.url()).pathname,'/gift-settings-qa-missing');
  assert.equal(new URL(desktopMissing.url()).pathname,'/qa-404-desktop');
  assert.deepEqual(await publicState(),{notFoundDesign:'lac-quay',giftConcept:'break-club'});
  assert.equal(await audits(),startAudit+4);
  await desktop.close();
  console.log('PASS M16 real Admin change + offline/mobile reconnect + desktop tab return; preserved input, no duplicate write');
} finally {await browser?.close();await db.end();}
