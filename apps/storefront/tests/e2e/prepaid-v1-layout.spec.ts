import { expect, test, type Locator } from '@playwright/test';
const plans=[100000,200000,300000,500000,1000000].map((faceValue,i)=>({id:'plan-'+i,name:'Thẻ '+faceValue.toLocaleString('vi-VN')+'đ',faceValue,price:faceValue-(i===1?10000:0),active:true}));
const cards=[{id:'card-a',purchaseId:'purchase-a',name:'Thẻ 300.000đ',faceValue:300000,balance:300000,status:'ACTIVE',createdAt:new Date().toISOString()},{id:'card-b',purchaseId:'purchase-b',name:'Thẻ 200.000đ',faceValue:200000,balance:176000,status:'ACTIVE',createdAt:new Date().toISOString()}];
const purchases=[{id:'pending-a',planId:'plan-0',name:'Thẻ 100.000đ',mode:'self',status:'PENDING',claimed:false,faceValue:100000,price:100000,expiresAt:new Date(Date.now()+86400000).toISOString(),createdAt:new Date().toISOString()}];
const entries=[{id:'entry-b',cardId:'card-b',orderId:'order-b',kind:'DEBIT',amount:-24000,balanceAfter:176000,createdAt:new Date().toISOString()}];
async function box(el:Locator){const rect=await el.boundingBox();expect(rect).not.toBeNull();return rect!}
for(const width of [320,390,430,768,1024,1440,1920]){
 test('V1 prepaid redesign: distinct tasks, clear label, reachable controls and split wallet '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-prepaid-layout'));
  let writes=0;
  await page.route('**/api/**',route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(req.method()==='POST'&&path.endsWith('/prepaid/claim-preview'))return route.fulfill({json:{faceValue:100000}});
   if(req.method()==='POST'&&path.includes('/commerce/prepaid/'))writes++;
   if(path.endsWith('/commerce/profile'))return route.fulfill({json:{id:'buyer',name:'Minh Anh',email:'minhanh@example.test'}});
   if(path.endsWith('/commerce/prepaid/plans'))return route.fulfill({json:plans});
   if(path.endsWith('/commerce/prepaid/cards/card-b'))return route.fulfill({json:{card:cards[1],entries,pagination:{page:1,entryCount:1}}});
   if(path.endsWith('/commerce/prepaid'))return route.fulfill({json:{cards,purchases,entries}});
   return route.fulfill({json:[]});
  });
  await page.goto('/prepaid?ui=v1');
  const tabs=page.getByRole('navigation',{name:'Tác vụ thẻ trả trước'});
  await expect(tabs.getByRole('button',{name:'Mua thẻ',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Tạo yêu cầu khác',exact:true}).click();
  await expect(page.locator('.prepaid-v1-form')).toBeVisible();
  for(const id of ['prepaid-title','prepaid-plans-title','prepaid-v1-recipient-heading']){
    await expect(page.locator('#'+id+' > .dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
  }
  const summaryBox=await box(page.locator('.prepaid-v1-summary')),buyCta=await box(page.locator('.prepaid-v1-form button[type=submit]'));
  expect(buyCta.x+buyCta.width/2).toBeGreaterThanOrEqual(summaryBox.x+summaryBox.width/2);
  expect((await box(tabs)).y+(await box(tabs)).height).toBeLessThanOrEqual((await box(page.locator('#prepaid-plans-title'))).y+1);
  for(const tab of await tabs.getByRole('button').all())expect((await box(tab)).height).toBeGreaterThanOrEqual(44);
  await tabs.getByRole('button',{name:'Nhận quà',exact:true}).click();
  const label=page.locator('label[for=prepaid-claim-code]'),input=page.locator('#prepaid-claim-code'),cta=page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'});
  await expect(input).toBeVisible();await expect(cta).toBeDisabled();
  await expect(page.locator('#prepaid-claim-title > .dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
  await expect(input).toHaveAttribute('name','prepaid-claim-code');await expect(input).toHaveAttribute('minlength','6');
  await expect(input).toHaveAttribute('autocomplete','off');await expect(input).toHaveAttribute('spellcheck','false');
  const a=await box(label),b=await box(input),c=await box(cta);
  expect(a.y+a.height).toBeLessThanOrEqual(b.y+1);
  expect(b.y+b.height).toBeLessThanOrEqual(c.y+1);
  expect(c.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs((b.x+b.width)-(c.x+c.width))).toBeLessThanOrEqual(2);
  const account=await box(page.locator('.prepaid-v1-claim-account'));
  if(width>768)expect(b.x+b.width).toBeLessThanOrEqual(account.x+1);
  else expect(account.y+account.height).toBeLessThanOrEqual(a.y+1);
  await tabs.getByRole('button',{name:'Ví thẻ',exact:true}).click();
  await expect(page.locator('.prepaid-wallet-balance')).toContainText('476.000đ');
  await expect(page.locator('#prepaid-wallet-title > .dop-task-heading-icon')).toHaveAttribute('aria-hidden','true');
  const walletBuy=page.locator('.prepaid-v1-wallet-buy'),walletAmount=page.locator('.prepaid-wallet-balance strong');
  await expect(walletBuy).toHaveClass(/purchase-btn-primary/);
  expect((await box(walletBuy)).height).toBeGreaterThanOrEqual(44);
  const walletIntro=page.locator('.prepaid-v1-wallet-intro');
  if(width<768)await expect(walletIntro).toBeHidden();else await expect(walletIntro).toBeVisible();
  async function usesToken(el:Locator,property:'color'|'backgroundColor'|'borderColor',token:string){
   return el.evaluate((e,{property,token})=>{
    const probe=document.createElement('span');probe.style[property]='var('+token+')';e.append(probe);
    const actual=getComputedStyle(e)[property],expected=getComputedStyle(probe)[property];probe.remove();return actual===expected;
   },{property,token});
  }
  expect(await usesToken(walletAmount,'color','--text-primary')).toBe(true);
  expect(await usesToken(walletBuy,'backgroundColor','--cta-primary-bg')).toBe(true);
  await page.locator('#prepaid-card-card-b summary').click();await expect(page.locator('#prepaid-card-card-b')).toContainText('24.000đ');
  const summary=page.locator('#prepaid-card-card-b summary');
  const copy=await box(summary.locator('.prepaid-v1-owned-copy')),balance=await box(summary.locator('.prepaid-v1-owned-balance'));
  expect(copy.x+copy.width).toBeLessThanOrEqual(balance.x+1);
  expect((await box(summary)).height).toBeGreaterThanOrEqual(44);
  expect(await usesToken(summary,'backgroundColor','--selection-bg')).toBe(true);
  const pending=page.locator('#prepaid-purchase-pending-a');
  expect(await usesToken(pending.locator('.prepaid-v1-request-status'),'color','--status-warning-text')).toBe(true);
  const copyRequest=pending.locator('.prepaid-v1-request-copy');
  await expect(copyRequest).toHaveClass(/purchase-btn-outline/);
  expect((await box(copyRequest)).height).toBeGreaterThanOrEqual(44);
  for(const surface of await page.locator('.prepaid-v1-task-frame,.prepaid-v1-wallet-column,.prepaid-records summary').all()){
    const dimensions=await surface.evaluate(el=>({className:el.className,node:el.tagName,id:el.id,scroll:el.scrollWidth,client:el.clientWidth,children:[...el.querySelectorAll('*')].filter(c=>c.getBoundingClientRect().right>el.getBoundingClientRect().right+1).slice(0,6).map(c=>[c.tagName,c.className,c.getBoundingClientRect().right])}));expect(dimensions.scroll<=dimensions.client+1,JSON.stringify(dimensions)).toBe(true);
  }
  await expect(page.locator('#prepaid-purchase-pending-a')).toContainText('Chờ xác nhận thanh toán');
  await page.goto('/prepaid?ui=v1#claim=preview-code.'+'X'.repeat(43));
  await expect(page.locator('.prepaid-gift-value strong')).toHaveText('100.000đ');
  await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'})).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  expect(writes).toBe(0);
 });
}
