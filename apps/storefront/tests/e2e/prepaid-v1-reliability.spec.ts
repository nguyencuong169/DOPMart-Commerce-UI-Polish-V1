import {captureButtonSize,expectButtonSize,expectDialogCTA} from './visualFixture';
import {test,expect,type Page} from '@playwright/test';
const plan={id:'plan-200',name:'Thẻ 200.000đ',faceValue:200000,price:190000,active:true};
const code='gift-123.'+'X'.repeat(43);
const requestRow=(key:string)=>({...plan,id:'qa-purchase',planId:plan.id,mode:'self',status:'PENDING',claimed:false,requestKey:key,createdAt:new Date().toISOString()});
const card={id:'qa-card',purchaseId:'gift-123',name:plan.name,faceValue:200000,balance:200000,status:'ACTIVE',createdAt:new Date().toISOString()};
const buy=(p:Page)=>p.locator('.prepaid-v1-form button[type=submit]');
async function fixture(page:Page, opts:{failWallet?:boolean;lostBuy?:boolean;lostClaim?:boolean;lostCancel?:boolean;dropBuy?:boolean;failProfile?:boolean;failWalletAfterBuy?:boolean;failWalletAfterClaim?:boolean;dropClaim?:boolean;existingCard?:boolean;rejectClaim?:boolean;priorPurchase?:boolean;holdBuy?:Promise<void>;previewStatus?:number}={}) {
 let previewStatus=opts.previewStatus??200, currentPlans=[plan], failWallet=!!opts.failWallet, failProfile=!!opts.failProfile, purchases:ReturnType<typeof requestRow>[]=[], cards:typeof card[]=[], writes:string[]=[], claims=0, cancels=0;
 if(opts.existingCard)cards=[card];
 if(opts.lostCancel)purchases=[requestRow('existing')];
 if(opts.priorPurchase)purchases=[{...requestRow('prior-key'),id:'prior-purchase'}];
 await page.addInitScript(()=>{if(!localStorage.getItem('dop_customer_access_token'))localStorage.setItem('dop_customer_access_token','qa-token');});
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();
  const other=route.request().headers()['authorization']==='Bearer qa-other-token';
  if(path==='/api/commerce/profile')return failProfile?route.fulfill({status:503,json:{}}):route.fulfill({json:{id:other?'qa-other-owner':'qa-owner',name:other?'Other QA':'QA',email:other?'other@example.test':'qa@example.test'}});
  if(path==='/api/commerce/prepaid/plans')return route.fulfill({json:currentPlans});
  if(path==='/api/commerce/prepaid/cards/qa-card')return other||!cards.length?route.fulfill({status:404,json:{}}):route.fulfill({json:{card:cards[0],entries:[{id:'qa-issue',cardId:'qa-card',kind:'ISSUE',amount:200000,balanceAfter:200000,createdAt:card.createdAt}],pagination:{page:1,entryCount:1}}});
  if(path==='/api/commerce/prepaid')return failWallet?route.fulfill({status:503,json:{}}):route.fulfill({json:{purchases:other?[]:purchases,cards:other?[]:cards,entries:[]}});
  if(path==='/api/commerce/prepaid/purchases'&&method==='POST'){
   const key=route.request().postDataJSON().key;writes.push(key);
   if(opts.holdBuy)await opts.holdBuy;
   if(opts.dropBuy&&writes.length===1)return route.abort('failed');
   if(!purchases.some(row=>row.requestKey===key)){const row=requestRow(key);purchases=[purchases.some(p=>p.id===row.id)?{...row,id:row.id+'-'+writes.length}:row,...purchases];}
   if(opts.lostBuy&&writes.length===1){if(opts.failWalletAfterBuy)failWallet=true;return route.abort('failed');}
   return route.fulfill({json:purchases.find(row=>row.requestKey===key)});
  }
  if(path==='/api/commerce/prepaid/claim'){
   claims++;
   if(opts.rejectClaim) return route.abort('failed');
   if(opts.dropClaim&&claims===1) return route.abort('failed');
   cards=[card];
   if(opts.lostClaim&&claims===1){
    if(opts.failWalletAfterClaim){failWallet=true;previewStatus=404;}
    return route.abort('failed');
   }
   return route.fulfill({json:card});
  }
  if(path==='/api/commerce/prepaid/claim-preview')return route.fulfill({status:previewStatus,json:previewStatus===200?{faceValue:200000}:{}});
  if(path==='/api/commerce/prepaid/purchases/qa-purchase/cancel'){
   cancels++;purchases=purchases.map(row=>({...row,status:'CANCELLED'}));if(opts.lostCancel)return route.abort('failed');return route.fulfill({json:{ok:true}});
  }
  return route.fulfill({json:[]});
 });
 return {commitPendingPurchase:()=>{if(writes[0]&&!purchases.some(row=>row.requestKey===writes[0]))purchases=[requestRow(writes[0]),...purchases];},setBalance:(balance:number)=>{cards=cards.map(c=>({...c,balance}));},setPlans:(rows:typeof currentPlans)=>currentPlans=rows,setPreviewStatus:(status:number)=>previewStatus=status,writes,claims:()=>claims,cancels:()=>cancels,recoverWallet:()=>failWallet=false,recoverProfile:()=>failProfile=false};
}
test('V1 initial wallet failure never permits a duplicate purchase while prior requests are unknown',async({page})=>{
 const f=await fixture(page,{failWallet:true});await page.goto('/prepaid?ui=v1');
 await expect(page.getByText('Chưa tải được thẻ và giao dịch.',{exact:false})).toBeVisible();
 await expect(buy(page)).toHaveCount(0);
 f.recoverWallet();const retry=page.locator('.prepaid-shop').getByRole('button',{name:'Thử lại',exact:true});
 if(await retry.isVisible())await retry.click({timeout:10000}).catch(async()=>{await expect(retry).toHaveCount(0)});
 await expect(buy(page)).toBeEnabled();expect(f.writes).toHaveLength(0);
});
test('V1 purchase committed but response lost shows that exact pending request once',async({page})=>{
 const f=await fixture(page,{lostBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 await expect(page.getByText('Chờ xác nhận thanh toán',{exact:true})).toBeVisible();expect(f.writes).toHaveLength(1);
});
test('V1 lost purchase request carries original key over reload for explicit retry',async({page})=>{
 const f=await fixture(page,{dropBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.getByText('Chưa xác nhận được yêu cầu mua thẻ.',{exact:false})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'Thử lại yêu cầu',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Thử lại yêu cầu',exact:true}).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 expect(f.writes).toHaveLength(2);expect(f.writes[0]).toBe(f.writes[1]);
});
test('V1 claimed gift with lost response reconciles to exact wallet card rather than error',async({page})=>{
 const f=await fixture(page,{lostClaim:true});await page.goto('/prepaid?ui=v1#claim='+code);
 await page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true}).click();
 await expect(page.locator('#prepaid-card-qa-card')).toBeVisible();await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();expect(f.claims()).toBe(1);
});
test('V1 committed cancellation lost response refreshes pending request to cancelled',async({page})=>{
 const f=await fixture(page,{lostCancel:true});await page.goto('/prepaid?ui=v1');
 const trigger=page.getByRole('button',{name:'Hủy yêu cầu',exact:true});await trigger.click();
 const confirm=page.getByRole('dialog',{name:'Hủy yêu cầu mua thẻ?'});await expect(confirm.getByRole('button',{name:'Quay lại'})).toBeFocused();
 await expectDialogCTA(confirm,'Xác nhận hủy yêu cầu');
 await page.keyboard.press('Escape');await expect(confirm).toHaveCount(0);await expect(trigger).toBeFocused();expect(f.cancels()).toBe(0);
 await trigger.click();await expect(confirm).toBeVisible();await page.mouse.click(3,3);await expect(confirm).toHaveCount(0);expect(f.cancels()).toBe(0);
 await trigger.click();await confirm.getByRole('button',{name:'Xác nhận hủy yêu cầu',exact:true}).click();
 await expect(page.locator('.prepaid-request-state')).toHaveText('Đã hủy');expect(f.cancels()).toBe(1);
});
test('V1 claim cannot be submitted until the receiving account profile is verified',async({page})=>{
 const f=await fixture(page,{failProfile:true});await page.goto('/prepaid?ui=v1#claim='+code);
 await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true})).toBeDisabled();
 expect(f.claims()).toBe(0);f.recoverProfile();const retry=page.getByRole('button',{name:'Kiểm tra lại tài khoản',exact:true});
 if(await retry.isVisible())await retry.click({timeout:10000}).catch(async()=>{await expect(retry).toHaveCount(0)});
 await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true})).toBeEnabled();
});

test('V1 after a committed buy with wallet still offline, a wallet retry resolves the exact intent without replay',async({page})=>{
 const f=await fixture(page,{lostBuy:true,failWalletAfterBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.locator('.prepaid-shop').getByText('Chưa tải được thẻ và giao dịch.',{exact:false})).toBeVisible();
 await expect(buy(page)).toHaveCount(0);expect(f.writes).toHaveLength(1);
 f.recoverWallet();const retry=page.locator('.prepaid-shop').getByRole('button',{name:'Thử lại',exact:true});
 if(await retry.isVisible())await retry.click({timeout:10000}).catch(async()=>{await expect(retry).toHaveCount(0)});
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();expect(f.writes).toHaveLength(1);
});
test('V1 resolves the second explicit purchase, not an older pending request, after a lost response',async({page})=>{
 const f=await fixture(page,{lostBuy:true,priorPurchase:true});await page.goto('/prepaid?ui=v1');
 await expect(page.locator('#prepaid-purchase-prior-purchase')).toBeVisible();
 await page.getByRole('button',{name:'Tạo yêu cầu khác',exact:true}).click();await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 await expect(page.locator('#prepaid-purchase-prior-purchase')).toHaveCount(0);
 expect(f.writes).toHaveLength(1);
});


test('V1 recovered purchase permits a new explicit purchase of the same package',async({page})=>{
 const f=await fixture(page,{lostBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 await page.getByRole('button',{name:'Tạo yêu cầu khác',exact:true}).click();await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase-2')).toBeVisible();
 expect(f.writes).toHaveLength(2);expect(f.writes[0]).not.toBe(f.writes[1]);
});


test('V1 wallet recovery after an offline interval releases the resolved purchase key',async({page})=>{
 const f=await fixture(page,{lostBuy:true,failWalletAfterBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.locator('.prepaid-shop').getByText('Chưa tải được thẻ và giao dịch.',{exact:false})).toBeVisible();
 f.recoverWallet();const retry=page.locator('.prepaid-shop').getByRole('button',{name:'Thử lại',exact:true});
 if(await retry.isVisible())await retry.click({timeout:10000}).catch(async()=>{await expect(retry).toHaveCount(0)});
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();expect(f.writes).toHaveLength(1);
 await page.getByRole('button',{name:'Tạo yêu cầu khác',exact:true}).click();await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase-2')).toBeVisible();
 expect(f.writes).toHaveLength(2);expect(f.writes[0]).not.toBe(f.writes[1]);
});


test('V1 first Gift purchase shows a locked waiting control before any recovery message',async({page})=>{
 let release=()=>{};const holdBuy=new Promise<void>(r=>release=r);
 const f=await fixture(page,{holdBuy});await page.goto('/prepaid?ui=v1');await expect(buy(page)).toBeEnabled();const size=await captureButtonSize(buy(page));await buy(page).evaluate(el=>{(window as any).__giftInitialCTA=el;});await buy(page).click();
 const waiting=page.getByRole('button',{name:'Đang ghi nhận…',exact:true});
 await expect(waiting).toBeDisabled();await expect(waiting).toHaveAttribute('aria-busy','true');await expectButtonSize(waiting,size);expect(await waiting.evaluate(el=>el===(window as any).__giftInitialCTA)).toBe(true);
 await expect(page.getByText('Yêu cầu mua thẻ chưa được xác nhận.',{exact:true})).toHaveCount(0);
 await waiting.evaluate(el=>(el as HTMLButtonElement).click());await expect.poll(()=>f.writes.length).toBe(1);
 release();await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();expect(f.writes).toHaveLength(1);
});

test('V1 invalid gift code stays in the common field and focuses the exact input without claiming',async({page})=>{
 const f=await fixture(page);await page.goto('/prepaid?ui=v1');
 await page.getByRole('navigation',{name:'Tác vụ thẻ trả trước'}).getByRole('button',{name:'Nhận quà',exact:true}).click();
 const input=page.locator('#prepaid-claim-code');await input.fill('abc');
 const claim=page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true});await expect(claim).toBeEnabled();await claim.click();
 await expect(input).toBeFocused();await expect(input).toHaveAttribute('aria-invalid','true');
 await expect(input.locator('xpath=ancestor::div[contains(@class,"dop-field-control")]/..').locator('#prepaid-claim-error')).toContainText('Mã nhận quà không hợp lệ');
 await input.fill(code);await expect(input).not.toHaveAttribute('aria-invalid','true');expect(f.claims()).toBe(0);
});


test('V1 designated gift email is a common invalid field and cannot create a purchase',async({page})=>{
 const f=await fixture(page);await page.goto('/prepaid?ui=v1');
 await page.getByRole('radio',{name:'Gửi tặng',exact:true}).check();
 await page.getByRole('button',{name:'Chỉ định email →',exact:true}).click();
 const input=page.locator('#prepaid-recipient-input');
 await expect(input).toBeFocused();
 await expect(input).toHaveAttribute('name','prepaid-recipient-input');
 await expect(input).toHaveAttribute('type','email');
 await expect(input).toHaveAttribute('autocomplete','email');
 await input.fill('minhanh@');
 await buy(page).click();
 await expect(input).toBeFocused();await expect(input).toHaveAttribute('aria-invalid','true');
 await expect(page.locator('#prepaid-recipient-error')).toHaveText('Email người nhận chưa đúng định dạng.');
 await expect(input).toHaveAttribute('aria-describedby',/prepaid-recipient-hint/);
 expect(f.writes).toHaveLength(0);
 await input.fill('minhanh@example.test');
 await expect(input).not.toHaveAttribute('aria-invalid','true');
 await buy(page).click();
 await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();expect(f.writes).toHaveLength(1);
});

test('V1 invalid signed link has no claim action and can retry a different code',async({page})=>{
 const f=await fixture(page,{previewStatus:404});
 await page.goto('/prepaid#claim='+code);
 await expect(page.getByRole('alert').filter({hasText:'Thẻ không còn nhận được'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'})).toHaveCount(0);
 expect(f.claims()).toBe(0);
 await page.getByRole('button',{name:'Dùng mã khác'}).click();
 await expect(page.locator('#prepaid-claim-code')).toBeVisible();
});
test('V1 transient gift preview does not discard signed credential and allows retry',async({page})=>{
 const f=await fixture(page,{previewStatus:503});await page.goto('/prepaid#claim='+code);
 const issue=page.getByRole('alert').filter({hasText:'Chưa kiểm tra được thẻ'});
 await expect(issue).toBeVisible();expect(f.claims()).toBe(0);
 f.setPreviewStatus(200);await issue.getByRole('button',{name:'Thử lại'}).click();
 await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'})).toBeEnabled();
});
test('V1 buy rereads exact current plan before any request; no silent substitution',async({page})=>{
 const f=await fixture(page);await page.goto('/prepaid');
 await expect(buy(page)).toBeEnabled();
 f.setPlans([{...plan,id:'replacement',price:185000}]);
 await buy(page).click();
 await expect(page.getByText('Gói thẻ đã chọn không còn mở bán.',{exact:false})).toBeVisible();
 expect(f.writes).toHaveLength(0);
 await expect(buy(page)).toBeDisabled();
});

test('V1 visible catalogue poll retires the selected version without replacing it',async({page})=>{
 const f=await fixture(page);
 await page.clock.install();
 await page.goto('/prepaid');
 await expect(buy(page)).toBeEnabled();
 f.setPlans([{...plan,id:'new-version',price:185000}]);
 await page.clock.fastForward(26_000);
 await expect(page.getByText('Gói thẻ đã chọn không còn mở bán.',{exact:false})).toBeVisible();
 await expect(buy(page)).toBeDisabled();
 expect(f.writes).toHaveLength(0);
});

test('V1 subsequent wallet debit replaces the old claim success notice',async({page})=>{
 const f=await fixture(page);await page.goto('/prepaid#claim='+code);
 await page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true}).click();
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();
 await expect(page.locator('#prepaid-card-qa-card')).toBeVisible();
 f.setBalance(175000);
 await page.getByRole('button',{name:'Làm mới',exact:true}).click();
 await expect(page.locator('#prepaid-card-qa-card .prepaid-v1-owned-balance')).toHaveText('175.000đ');
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toHaveCount(0);
});

test('V1 Gift offline blocks buy, claim and pending cancellation, then revalidates without replay',async({page,context})=>{
 const f=await fixture(page);
 await page.goto('/prepaid?ui=v1');
 await expect(buy(page)).toBeEnabled();
 const tabs=page.getByRole('navigation',{name:'Tác vụ thẻ trả trước'});
 await context.setOffline(true);
 try{
  await expect(buy(page)).toBeDisabled({timeout:3000});
  await expect(page.getByRole('status').filter({hasText:'Mất kết nối'})).toBeVisible();
  await tabs.getByRole('button',{name:'Nhận quà'}).click();
  await page.locator('#prepaid-claim-code').fill(code);
  await expect(page.getByRole('button',{name:'Nhận thẻ vào tài khoản này'})).toBeDisabled();
  expect(f.writes).toHaveLength(0);expect(f.claims()).toBe(0);
  await tabs.getByRole('button',{name:'Mua thẻ'}).click();
 } finally {
  let release=()=>{};
  const gate=new Promise<void>(r=>release=r);
  const held=async(route:import('@playwright/test').Route)=>{await gate;await route.fallback();};
  await page.route('**/api/commerce/prepaid',held);
  try{
   await context.setOffline(false);
   await expect(page.getByRole('status').filter({hasText:'Đang kiểm tra lại gói thẻ và ví'})).toBeVisible();
   await expect(buy(page)).toBeDisabled();
   expect(f.writes).toHaveLength(0);expect(f.claims()).toBe(0);
  }finally{release();await page.unroute('**/api/commerce/prepaid',held);}
 }
 await expect(buy(page)).toBeEnabled();
 expect(f.writes).toHaveLength(0);expect(f.claims()).toBe(0);
 await buy(page).click();
 await expect(page.locator('.prepaid-request-state')).toHaveText('Chờ xác nhận thanh toán');
 const cancel=page.getByRole('button',{name:'Hủy yêu cầu',exact:true});
 await cancel.click();
 const dialog=page.getByRole('dialog',{name:'Hủy yêu cầu mua thẻ?'});
 await expect(dialog).toBeVisible();
 await context.setOffline(true);
 try {
  await expect(dialog.getByRole('button',{name:'Xác nhận hủy yêu cầu'})).toBeDisabled();
  expect(f.cancels()).toBe(0);
 } finally {await context.setOffline(false);}
 await expect(dialog.getByRole('button',{name:'Xác nhận hủy yêu cầu'})).toBeEnabled();
 expect(f.cancels()).toBe(0);
});

test('V1 Gift disconnect during price verification never resumes the old purchase click',async({page,context})=>{
 const f=await fixture(page);
 await page.goto('/prepaid?ui=v1');
 await expect(buy(page)).toBeEnabled();
 let release=()=>{};
 const gate=new Promise<void>(r=>release=r);
 let reads=0;
 const held=async(route:import('@playwright/test').Route)=>{reads++;await gate;await route.fallback();};
 await page.route('**/api/commerce/prepaid/plans',held);
 try{
  await buy(page).click();
  await expect.poll(()=>reads).toBeGreaterThan(0);
  await expect(buy(page)).toBeDisabled();
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({hasText:'Mất kết nối'})).toBeVisible();
  await context.setOffline(false);
  await expect(buy(page)).toBeDisabled();
 }finally{
  release();await page.unroute('**/api/commerce/prepaid/plans',held);
  await context.setOffline(false);
 }
 await expect(buy(page)).toBeEnabled();
 expect(f.writes).toHaveLength(0);
 await buy(page).click();
 await expect(page.locator('.prepaid-request-state')).toHaveText('Chờ xác nhận thanh toán');
 expect(f.writes).toHaveLength(1);
});

const claimButton=(page:Page)=>page.getByRole('button',{name:'Nhận thẻ vào tài khoản này',exact:true});
const recoveryNotice=(page:Page)=>page.getByRole('status').filter({hasText:'Chưa xác nhận được việc nhận thẻ.'});
async function expectRecoveredClaim(page:Page){
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();
 await expect(page.locator('#prepaid-card-qa-card')).toBeVisible();
 await expect(page.locator('.prepaid-wallet-balance strong')).toHaveText('200.000đ');
 await expect(page.getByText('Thẻ không còn nhận được',{exact:false})).toHaveCount(0);
 await expect(recoveryNotice(page)).toHaveCount(0);
}
async function expectExactRecoveredCard(page:Page){
 await expectRecoveredClaim(page);
 await expect(page).toHaveURL(/\/prepaid\?card=qa-card$/);
 const card=page.locator('#prepaid-card-qa-card');
 await expect(card).toBeFocused();
 await expect(card.locator('details')).toHaveAttribute('open','');
 await expect(card.getByText('Kích hoạt thẻ',{exact:true})).toBeVisible();
}
test('M13 reconnect reconciles a committed claim after both write and wallet read are lost',async({page,context},info)=>{
 const f=await fixture(page,{lostClaim:true,failWalletAfterClaim:true});
 await page.goto('/prepaid?ui=v1#claim='+code);await claimButton(page).click();
 await expect(recoveryNotice(page)).toBeVisible();expect(f.claims()).toBe(1);
 await context.setOffline(true);await expect(page.getByText('Mất kết nối. Chưa thể thực hiện giao dịch.',{exact:true})).toBeVisible();
 await expect(recoveryNotice(page).getByRole('button',{name:'Kiểm tra lại ví'})).toBeDisabled();
 f.recoverWallet();await context.setOffline(false);
 await expectExactRecoveredCard(page);expect(f.claims()).toBe(1);
 await page.screenshot({path:info.outputPath('M13-recovered.png'),fullPage:true,animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
for(const input of ['link','manual'])test('M13 committed claim recovers exact wallet card across reload: '+input,async({page})=>{
 const f=await fixture(page,{lostClaim:true,failWalletAfterClaim:true});
 if(input==='link') await page.goto('/prepaid?ui=v1#claim='+code);
 else{
  await page.goto('/prepaid?ui=v1');
  await page.getByRole('button',{name:'Nhận quà',exact:true}).click();
  await page.locator('#prepaid-claim-code').fill(code);
 }
 await claimButton(page).click();await expect(recoveryNotice(page)).toBeVisible();expect(f.claims()).toBe(1);
 expect(page.url()).not.toContain(code);
 const stored=await page.evaluate(()=>sessionStorage.getItem('dopmart.prepaid.claim-pending.v1.qa-owner'));
 expect(stored).toBe('gift-123');
 if(input==='manual') expect(await page.evaluate(()=>sessionStorage.getItem('dop.prepaid.gift.v1'))).toBeNull();
 f.recoverWallet();await page.reload();await expectExactRecoveredCard(page);expect(f.claims()).toBe(1);
 expect(await page.evaluate(()=>sessionStorage.getItem('dopmart.prepaid.claim-pending.v1.qa-owner'))).toBeNull();
});
test('M13 missing card after interrupted claim remains uncertain, explicit retry only',async({page,context})=>{
 const f=await fixture(page,{dropClaim:true});
 await page.goto('/prepaid?ui=v1#claim='+code);await claimButton(page).click();await expect(recoveryNotice(page)).toBeVisible();
 await context.setOffline(true);await context.setOffline(false);
 await expect(recoveryNotice(page).getByRole('button',{name:'Kiểm tra lại ví'})).toBeEnabled();
 await recoveryNotice(page).getByRole('button',{name:'Kiểm tra lại ví'}).click();
 await expect(recoveryNotice(page)).toBeVisible();expect(f.claims()).toBe(1);
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toHaveCount(0);
 await claimButton(page).click();await expectRecoveredClaim(page);expect(f.claims()).toBe(2);
});
test('M13 existing identical purchase id cannot prove a new invalid claim',async({page})=>{
 const f=await fixture(page,{existingCard:true,rejectClaim:true});
 await page.goto('/prepaid?view=claim&ui=v1');
 await page.locator('#prepaid-claim-code').fill('gift-123.'+'Y'.repeat(43));
 await claimButton(page).click();
 await expect(page.locator('#prepaid-claim-error')).toContainText('Chưa xác nhận được việc nhận thẻ');
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toHaveCount(0);
 expect(f.claims()).toBe(1);
 expect(await page.evaluate(()=>sessionStorage.getItem('dopmart.prepaid.claim-pending.v1.qa-owner'))).toBeNull();
});
test('M13 uncertain claim never reconciles into another account after cross-tab session change',async({page,context})=>{
 const f=await fixture(page,{lostClaim:true,failWalletAfterClaim:true});
 await page.goto('/prepaid?ui=v1#claim='+code);await claimButton(page).click();
 await expect(recoveryNotice(page)).toBeVisible();
 const other=await context.newPage();
 const switchUrl=new URL('/m13-session-switch',page.url()).href;
 await other.route(switchUrl,r=>r.fulfill({contentType:'text/html',body:'<html>QA session switch</html>'}));
 await other.goto(switchUrl);
 await other.evaluate(()=>localStorage.setItem('dop_customer_access_token','qa-other-token'));
 await expect(page.getByText('other@example.test')).toBeVisible();
 await expect(page.getByText('Thẻ không còn nhận được',{exact:false})).toBeVisible();
 await expect(page.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toHaveCount(0);
 await expect(page.locator('#prepaid-card-qa-card')).toHaveCount(0);expect(f.claims()).toBe(1);
 f.recoverWallet();
 await other.evaluate(()=>localStorage.setItem('dop_customer_access_token','qa-token'));
 await expectExactRecoveredCard(page);expect(f.claims()).toBe(1);await other.close();
});

test('M13 purchase retry remains clickable when a background wallet read begins mid-click',async({page})=>{
 const f=await fixture(page,{dropBuy:true});
 await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.getByText('Chưa xác nhận được yêu cầu mua thẻ.',{exact:false})).toBeVisible();
 await page.reload();const retry=page.getByRole('button',{name:'Thử lại yêu cầu',exact:true});
 await expect(retry).toBeEnabled();
 let release=()=>{};const gate=new Promise<void>(r=>release=r);let reads=0;
 const held=async(route:import('@playwright/test').Route)=>{if(++reads===1)await gate;await route.fallback();};
 await page.route('**/api/commerce/prepaid',held);
 try{
  await retry.scrollIntoViewIfNeeded();
  const box=(await retry.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>reads).toBeGreaterThan(0);
  await expect(retry).toBeEnabled({timeout:1200});
  await page.mouse.up();
  await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 }finally{release();await page.mouse.up();await page.unroute('**/api/commerce/prepaid',held);}
 expect(f.writes).toHaveLength(2);expect(f.writes[0]).toBe(f.writes[1]);
});

test('M13 explicit purchase retry reads exact completed request without replay',async({page})=>{
 const f=await fixture(page,{dropBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.getByText('Chưa xác nhận được yêu cầu mua thẻ.',{exact:false})).toBeVisible();
 const retry=page.getByRole('button',{name:'Thử lại yêu cầu',exact:true});
 await expect(retry).toBeEnabled();
 f.commitPendingPurchase();
 await retry.click();await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 expect(f.writes).toHaveLength(1);
});
test('M13 explicit purchase retry never resumes its write after disconnect during recheck',async({page,context})=>{
 const f=await fixture(page,{dropBuy:true});await page.goto('/prepaid?ui=v1');await buy(page).click();
 await expect(page.getByText('Chưa xác nhận được yêu cầu mua thẻ.',{exact:false})).toBeVisible();
 const retry=page.getByRole('button',{name:'Thử lại yêu cầu',exact:true});
 await expect(retry).toBeEnabled();
 let release=()=>{};const gate=new Promise<void>(r=>release=r);let reads=0;
 const held=async(route:import('@playwright/test').Route)=>{reads++;await gate;await route.fallback();};
 await page.route('**/api/commerce/prepaid',held);
 try {
  await retry.click();await expect.poll(()=>reads).toBeGreaterThan(0);
  await context.setOffline(true);await expect(page.getByText('Mất kết nối. Chưa thể thực hiện giao dịch.',{exact:true})).toBeVisible();
  await context.setOffline(false);expect(f.writes).toHaveLength(1);
 }finally{release();await page.unroute('**/api/commerce/prepaid',held);await context.setOffline(false);}
 await expect(retry).toBeEnabled();
 expect(f.writes).toHaveLength(1);
 await retry.click();await expect(page.locator('#prepaid-purchase-qa-purchase')).toBeVisible();
 expect(f.writes).toHaveLength(2);expect(f.writes[0]).toBe(f.writes[1]);
});

test('M13 claim intent never writes after disconnect during its exact wallet preflight',async({page,context})=>{
 const f=await fixture(page);await page.goto('/prepaid?ui=v1#claim='+code);await expect(claimButton(page)).toBeEnabled();
 let release=()=>{};const gate=new Promise<void>(r=>release=r);let reads=0;
 const held=async(route:import('@playwright/test').Route)=>{reads++;await gate;await route.fallback();};
 await page.route('**/api/commerce/prepaid',held);
 try{
  await claimButton(page).click();await expect.poll(()=>reads).toBeGreaterThan(0);
  await context.setOffline(true);await expect(page.getByText('Mất kết nối. Chưa thể thực hiện giao dịch.',{exact:true})).toBeVisible();
  await context.setOffline(false);expect(f.claims()).toBe(0);
 }finally{release();await page.unroute('**/api/commerce/prepaid',held);await context.setOffline(false);}
 await expect(claimButton(page)).toBeEnabled();expect(f.claims()).toBe(0);
 await claimButton(page).click();await expectRecoveredClaim(page);expect(f.claims()).toBe(1);
});

test('M13 explicit claim retry is stable during a background wallet read',async({page})=>{
 const f=await fixture(page,{dropClaim:true});await page.goto('/prepaid?ui=v1#claim='+code);
 await claimButton(page).click();await expect(recoveryNotice(page)).toBeVisible();
 let release=()=>{};const gate=new Promise<void>(r=>release=r);let reads=0;
 const held=async(route:import('@playwright/test').Route)=>{if(++reads===1)await gate;await route.fallback();};
 await page.route('**/api/commerce/prepaid',held);
 try{
  const button=claimButton(page);await button.scrollIntoViewIfNeeded();
  const box=(await button.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>reads).toBeGreaterThan(0);await expect(button).toBeEnabled();
  await page.mouse.up();await expectRecoveredClaim(page);
 }finally{release();await page.mouse.up();await page.unroute('**/api/commerce/prepaid',held);}
 expect(f.claims()).toBe(2);
});
