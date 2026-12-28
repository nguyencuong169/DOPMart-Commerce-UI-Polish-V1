import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

// Run after combo-retail.integration.mjs. No routing, response overrides or cart seeding.
test.skip(process.env.DOP_COMBO_FIXTURE!=='1','Requires the isolated PostgreSQL combo fixture');
function fixtureOrigin(value: string) {
  const url=new URL(value);
  expect(url.protocol).toBe('http:');
  expect(url.hostname).toBe('127.0.0.1');
  expect(url.pathname).toBe('/');
  return url.origin;
}
const shop=fixtureOrigin(process.env.DOP_COMBO_V1_ORIGIN??'http://127.0.0.1:5173');
const adminOrigin=fixtureOrigin(process.env.DOP_COMBO_ADMIN_ORIGIN??'http://127.0.0.1:5174');
const samples=[
  ['Giải khát tuyệt đối',22000,25000,20000,3],
  ['Cứu đói',19000,20000,16500,4],
  ['Nhai mỏi miệng',28000,30000,27900,2],
  ['QA quy cách',64591,79301,60000,2],
] as const;

test('admin editor uses default price, base cost and remaining sets',async({page})=>{
  const url=new URL(process.env.DATABASE_URL!);
  expect(url.hostname).toBe('127.0.0.1');
  expect(url.pathname).toMatch(/^\/dopmart_qa_combo_[a-z0-9_]+$/);
  const report=readFileSync(new URL('../../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
  expect(report).toContain('DB: '+url.pathname.slice(1)+'.');
  const [email,password]=Array.from(report.split('\n').find(s=>s.startsWith('| SUPER_ADMIN |'))!.matchAll(/`([^`]+)`/g),m=>m[1]);
  const origin=adminOrigin;
  await page.goto(origin+'/login');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/login/);
  for(const [name,price,retail,cost,stock] of samples){
    await page.goto(origin+'/combos');
    const row=page.locator('tr').filter({hasText:name});
    await expect(row).toContainText(stock+' suất');
    await row.getByRole('button',{name:'Sửa',exact:true}).click();
    const amounts=page.locator('.combo-price-summary b');
    await expect(amounts).toHaveCount(5);
    expect((await amounts.allTextContents()).map(s=>Number(s.replace(/[^\d-]/g,''))))
      .toEqual([price,retail,retail-price,cost,price-cost]);
    await page.keyboard.press('Escape');
  }
});

for(const version of ['v1','v3','v43'])test(version+' real catalog → detail → cart → checkout quote',async({page})=>{
  const v43=version==='v43';
  const origin=v43?(process.env.DOP_COMBO_V43_ORIGIN&&fixtureOrigin(process.env.DOP_COMBO_V43_ORIGIN)):shop;
  if(!origin)throw Error('Set DOP_COMBO_V43_ORIGIN for the live run');

  await page.setViewportSize({width:1440,height:900});
  await page.goto(origin+(v43?'/#combo':'/?ui='+version));
  if(!v43)await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
  const card=page.locator('article:has([data-pack-retail])').filter({hasText:'Nhai mỏi miệng'}).first();
  await expect(card).toContainText('28.000');
  await expect(card).toContainText('6%');
  await expect(card.locator('[data-pack-retail="10000"]')).toHaveCount(3);
  const pack=page.locator('article:has([data-pack-retail])').filter({hasText:'QA quy cách'}).first();
  await expect(pack.locator('[data-pack-retail="35000"]')).toHaveCount(2);
  await expect(pack.locator('[data-pack-retail="9301"]')).toHaveCount(1);
  const link=card.locator(v43?'[data-act=combo-detail]':'a').first();
  await link.focus();
  await link.press('Enter');
  await expect(page.locator(v43?'.combo-summary':'.commerce225-combo-grid')).toBeVisible();
  if(v43){
    await page.locator('[data-act=combo-info]').click();
    await expect(page.locator('.breakdown .split-price b')).toHaveText(['9.000đ','9.500đ','9.500đ']);
    await page.keyboard.press('Escape');
  }
  await (v43?page.locator('[data-act=buy]'):page.getByRole('button',{name:/Thêm vào giỏ/}).first()).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]').length)).toBe(1);
  await page.goto(origin+(v43?'/#gio-hang':'/cart?ui='+version));
  await expect(page.locator('body')).toContainText('Nhai mỏi miệng');
  await expect(page.locator('body')).toContainText('28.000');
  const quote=page.waitForResponse(r=>r.url().endsWith('/commerce/guest/quote')&&r.request().method()==='POST');
  await page.goto(origin+(v43?'/#nhan-hang':'/checkout?ui='+version));
  const response=await quote;
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toMatchObject({total:28000,items:[{quantity:1,unitPrice:28000}]});
  await expect(page.locator('body')).toContainText('28.000');
});

for(const version of ['v1','v3','v43'])test(version+' mobile checkout quotes all three offers together',async({page})=>{
  const v43=version==='v43';
  const origin=v43?(process.env.DOP_COMBO_V43_ORIGIN&&fixtureOrigin(process.env.DOP_COMBO_V43_ORIGIN)):shop;
  if(!origin)throw Error('Set DOP_COMBO_V43_ORIGIN for the live run');
  await page.setViewportSize({width:390,height:844});
  const offers=await (await page.request.get(origin+'/api/combos')).json() as {id:string;name:string}[];
  for(const [index,[name,price]] of samples.slice(0,3).entries()){
    const offer=offers.find(c=>c.name===name)!;
    expect(offer).toBeDefined();
    if(v43){
      await page.goto(origin+'/#combo');
      const card=page.locator('article').filter({hasText:name}).first();
      await expect(card).toContainText(price.toLocaleString('vi-VN'));
      await card.locator('[data-act=combo-detail]').press('Enter');
    }else{
      await page.goto(origin+'/product?ui='+version+'&id=combo:'+offer.id);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design',version);
    }
    await expect(page.locator('body')).toContainText(name);
    const add=v43?page.locator('[data-act=buy]'):page.getByRole('button',{name:/Thêm vào giỏ/}).first();
    await add.click();
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]').length)).toBe(index+1);
  }
  const quoted=page.waitForResponse(r=>r.url().endsWith('/commerce/guest/quote')&&r.request().method()==='POST',{timeout:15000});
  await page.goto(origin+(v43?'/#nhan-hang':'/checkout?ui='+version));
  const quote=await (await quoted).json();
  expect(quote.total).toBe(69000);
  expect(quote.items).toHaveLength(3);
  for(const [name,price] of samples.slice(0,3)){
    expect(quote.items).toContainEqual(expect.objectContaining({name,quantity:1,unitPrice:price}));
  }
  await expect(page.locator('body')).toContainText('69.000');
});

// The same live checkout scope must apply in every design; no route mocks.
for(const version of ['v1','v3','v43'])test(version+' voucher counts only full-price DOP items in mixed basket',async({page,request})=>{
  const db=new URL(process.env.DATABASE_URL!);
  expect(db.hostname).toBe('127.0.0.1');
  expect(db.pathname).toMatch(/^\/dopmart_qa_combo_[a-z0-9_]+$/);
  const report=readFileSync(new URL('../../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
  expect(report).toContain('DB: '+db.pathname.slice(1)+'.');
  const v43=version==='v43';
  const origin=v43?(process.env.DOP_COMBO_V43_ORIGIN&&fixtureOrigin(process.env.DOP_COMBO_V43_ORIGIN)):shop;
  if(!origin)throw Error('Set DOP_COMBO_V43_ORIGIN for the live run');
  const api=origin+'/api';
  const creds={name:'Voucher scope UI',email:randomUUID()+'@example.test',password:'Fixture-'+randomUUID()};
  expect((await request.post(api+'/customer/register',{data:creds})).ok()).toBeTruthy();
  const {token}=await (await request.post(api+'/customer/login',{data:creds})).json();
  const headers={Authorization:'Bearer '+token};
  expect((await request.put(api+'/commerce/cart/sku-04990',{headers,data:{quantity:4,unitId:'unit-04990-can'}})).ok()).toBeTruthy();
  expect((await request.put(api+'/commerce/cart/'+encodeURIComponent('combo:combo-demo-nang-luong'),{headers,data:{quantity:1}})).ok()).toBeTruthy();
  await page.addInitScript(t=>localStorage.setItem('dop_customer_access_token',t),token);
  const quotes:{subtotal:number;total:number;discount:number;voucherEligibleSubtotal:number}[]=[];
  page.on('response',async response=>{
    if(response.url().endsWith('/commerce/quote')&&response.ok())
      try{quotes.push(await response.json());}catch{/* ignore unrelated invalid response */}
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+(v43?'/#gio-hang':'/checkout?ui='+version));
  if(v43&&!quotes.length){
    await page.waitForTimeout(1000);
    if(!quotes.length)await page.goto(origin+'/#nhan-hang');
  }
  await expect.poll(()=>quotes.find(q=>q.subtotal===103400)?.voucherEligibleSubtotal).toBe(50000);
  const quote=quotes.find(q=>q.subtotal===103400)!;
  expect(quote.discount).toBeLessThanOrEqual(50000);
  expect(quote.total).toBe(103400-quote.discount);
  if(!v43)await expect(page.locator('body')).toContainText('Giá trị hợp lệ: 50.000');
});
