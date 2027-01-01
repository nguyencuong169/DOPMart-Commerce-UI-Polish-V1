import {expect,test,type Page} from '@playwright/test';
const createdAt='2026-12-31T08:00:00Z';
const normal={id:'qa-card',purchaseId:'qa-purchase',name:'Thẻ 200.000đ',faceValue:200000,balance:200000,status:'ACTIVE',createdAt,revision:1};
const pending={id:'qa-pending',planId:'qa-plan',name:'Thẻ 200.000đ',faceValue:200000,price:190000,mode:'self',status:'PENDING',claimed:false,createdAt,expiresAt:new Date(Date.now()+86400000).toISOString()};
const snapshot=(n:number)=>n.toString(16).padStart(64,'0');
const ledger=(pairs:number)=>[
  ...Array.from({length:pairs},(_,i)=>[
    {id:'refund-'+(pairs-i),cardId:normal.id,kind:'REFUND',amount:1000,balanceAfter:200000,createdAt},
    {id:'debit-'+(pairs-i),cardId:normal.id,kind:'DEBIT',amount:-1000,balanceAfter:199000,createdAt},
  ]).flat(),{id:'issue',cardId:normal.id,kind:'ISSUE',amount:200000,balanceAfter:200000,createdAt},
];
function data(pairs=0){const entries=ledger(pairs);return{cards:[{...normal,ledgerCount:entries.length,ledgerVersion:snapshot(entries.length)}],purchases:[pending],entries:entries.slice(0,100)}}
async function fixture(page:Page){
 let value:unknown=data(), pairs=0, writes=0, reads=0, historyReads:string[]=[], historyLag=false, failWallet=false;
 await page.addInitScript(()=>{if(!localStorage.getItem('dop_customer_access_token'))localStorage.setItem('dop_customer_access_token','wallet-fixture')});
 await page.route('**/api/**',async r=>{
  const req=r.request(),u=new URL(req.url()),p=u.pathname;
  if(req.method()!=='GET')writes++;
  if(req.headers().authorization==='Bearer wallet-other'){
   if(p.endsWith('/commerce/profile'))return r.fulfill({json:{id:'other',name:'Other QA',email:'other@example.test'}});
   if(p.endsWith('/commerce/prepaid'))return r.fulfill({json:{cards:[],purchases:[],entries:[]}});
  }
  if(p.endsWith('/commerce/profile'))return r.fulfill({json:{id:'wallet-owner',name:'QA Wallet',email:'qa@example.test'}});
  if(p.endsWith('/commerce/prepaid')){reads++;return failWallet?r.fulfill({status:503,json:{}}):r.fulfill({json:value});}
  if(p.endsWith('/commerce/prepaid/cards/qa-card')){
   const n=Number(u.searchParams.get('page')||1), pin=u.searchParams.get('snapshot'), fresh=data(pairs), card=fresh.cards[0], entries=ledger(pairs);
   historyReads.push(n+':'+pin);
   if(pin&&pin!==card.ledgerVersion&&!historyLag)return r.fulfill({status:409,json:{code:'PREPAID_HISTORY_CHANGED'}});
   return r.fulfill({json:{card,entries:entries.slice((n-1)*100,n*100),pagination:{page:n,pageSize:100,entryCount:entries.length,snapshot:card.ledgerVersion}}});
  }
  if(p.endsWith('/commerce/notifications'))return r.fulfill({json:{items:[],unreadCount:0}});
  if(p.endsWith('/storefront/settings'))return r.fulfill({json:{giftConcept:'break-club'}});
  return r.fulfill({json:[]});
 });
 return {set:(next:unknown)=>value=next, changePairs:(n:number)=>{pairs=n;value=data(n)},historyLag:(v:boolean)=>historyLag=v, failWallet:(v:boolean)=>failWallet=v, reads:()=>reads,writes:()=>writes,historyReads:()=>historyReads};
}
const balance=(p:Page)=>p.locator('.prepaid-wallet-balance');
const refresh=(p:Page)=>p.getByRole('button',{name:'Làm mới',exact:true});
const card=(p:Page)=>p.locator('#prepaid-card-qa-card');
test('W01 V1 wallet rejects malformed success atomically, preserves only last verified balance',async({page})=>{
 const f=await fixture(page);await page.goto('/account/prepaid');
 await expect(balance(page)).toContainText('200.000đ');
 f.set({...data(),cards:[{...normal,balance:990000}],purchases:null});await refresh(page).click();
 await expect(balance(page)).toContainText('Số dư lần tải gần nhất');await expect(balance(page)).toContainText('200.000đ');
 await expect(page.locator('.prepaid-wallet .prepaid-error')).toBeVisible();
 await expect(page.locator('#prepaid-purchase-qa-pending').getByRole('button',{name:/Sao chép mã/})).toBeDisabled();
 f.set(data());await refresh(page).click();await expect(balance(page)).toContainText('Số dư khả dụng');expect(f.writes()).toBe(0);
});
for(const oldServer of [false,true])test('W01 V1 ledger restart after net-zero concurrent append '+(oldServer?'stale success':'409'),async({page})=>{
 const f=await fixture(page);f.changePairs(60);await page.goto('/account/prepaid');await card(page).locator('summary').click();
 const rows=card(page).locator('.prepaid-history li'),more=card(page).getByRole('button',{name:'Xem giao dịch cũ hơn'});
 await expect(rows).toHaveCount(100);
 // New debit and refund between requests; wallet total remains unchanged.
 f.changePairs(61);f.historyLag(oldServer);await more.click();
 await expect.poll(()=>f.historyReads().filter(x=>x.startsWith('1:')).length).toBeGreaterThanOrEqual(2);
 await expect(rows).toHaveCount(100);
 await expect(more).toBeEnabled();await more.click();await expect(rows).toHaveCount(123);await expect(more).toHaveCount(0);
 await expect(balance(page)).toContainText('200.000đ');
 expect(f.historyReads()).toContain('2:'+snapshot(121));expect(f.historyReads()).toContain('2:'+snapshot(123));expect(f.writes()).toBe(0);
});
test('W01 V1 offline and deadline invalidate payment controls without replay',async({page,context})=>{
 const f=await fixture(page);const exp=new Date(Date.now()+10000).toISOString();
 f.set({...data(),purchases:[{...pending,expiresAt:exp}]});await page.goto('/account/prepaid');
 const row=page.locator('#prepaid-purchase-qa-pending'),copy=row.getByRole('button',{name:/Sao chép mã/}),cancel=row.getByRole('button',{name:'Hủy yêu cầu'});
 await expect(copy).toBeEnabled();
 await context.setOffline(true);
 await expect(balance(page)).toContainText('Số dư lần tải gần nhất');await expect(copy).toBeDisabled();await expect(cancel).toBeDisabled();
 await expect(row).toContainText('Đã qua hạn · chờ đối chiếu',{timeout:15000});
 f.set({...data(),purchases:[{...pending,expiresAt:exp,status:'EXPIRED'}]});await context.setOffline(false);
 await expect(row).toContainText('Hết hạn thanh toán');await expect(copy).toHaveCount(0);await expect(cancel).toHaveCount(0);expect(f.writes()).toBe(0);
});
test('W01 V1 wallet filters by actual lifecycle and deep link navigates locked/reversed card',async({page})=>{
 const f=await fixture(page);const frozen={...normal,id:'frozen',purchaseId:'frozen-p',status:'SUSPENDED'},reversed={...normal,id:'reversed',purchaseId:'reversed-p',balance:0,status:'REVERSED'};
 f.set({...data(),cards:[data().cards[0],frozen,reversed],entries:[]});await page.goto('/account/prepaid');
 await expect(card(page)).toBeVisible();await expect(page.locator('#prepaid-card-frozen')).toHaveCount(0);
 await page.getByRole('button',{name:'Tạm khóa',exact:true}).click();await expect(page.locator('#prepaid-card-frozen')).toBeVisible();
 await page.getByRole('button',{name:'Kết thúc',exact:true}).click();await expect(page.locator('#prepaid-card-reversed')).toContainText('Đã đảo phát hành');
 await page.goto('/account/prepaid?card=frozen');await expect(page.locator('#prepaid-card-frozen details')).toHaveAttribute('open','');expect(f.writes()).toBe(0);
});
test('W01 V1 exact large balance and refresh do not overlap across phone/tablet/desktop',async({page},info)=>{
 const f=await fixture(page);
 const large=Array.from({length:85},(_,i)=>({...normal,id:'large-'+i,purchaseId:'large-p-'+i,faceValue:10000000,balance:10000000,name:'Thẻ DOP Gift 10 triệu'}));
 f.set({...data(),cards:[normal,...large],entries:[]});await page.goto('/account/prepaid');await expect(balance(page)).toContainText('850.200.000đ');
 for(const width of [320,390,430,767,768,1440]){
  await page.setViewportSize({width,height:844});await expect(refresh(page)).toBeVisible();
  expect(await page.evaluate(()=>{
   const amount=document.querySelector('.prepaid-wallet-balance strong')!,button=document.querySelector('.prepaid-wallet-refresh')!;
   const a=amount.getBoundingClientRect(),b=button.getBoundingClientRect();
   const text=document.createRange();text.selectNodeContents(amount);const ink=text.getBoundingClientRect();
   return a.left+amount.scrollWidth<=b.left+1&&ink.height<=parseFloat(getComputedStyle(amount).lineHeight)+2&&document.documentElement.scrollWidth<=innerWidth+1&&b.height>=43;
  }),String(width)).toBe(true);
  if(width===320||width===1440)await page.screenshot({path:info.outputPath('wallet-'+width+'.png')});
 }
 expect(f.writes()).toBe(0);
});

test('W01 V1 account switch in another tab rejects delayed ledger from previous account',async({page,context})=>{
 const f=await fixture(page);await page.goto('/account/prepaid');
 await expect(card(page)).toBeVisible();
 let release!:()=>void,started!:()=>void;
 const gate=new Promise<void>(r=>release=r),sent=new Promise<void>(r=>started=r);
 await page.route('**/api/commerce/prepaid/cards/qa-card?*',async route=>{
   started();await gate;
   const old=data();await route.fulfill({json:{card:old.cards[0],entries:old.entries,pagination:{page:1,pageSize:100,entryCount:1,snapshot:old.cards[0].ledgerVersion}}}).catch(()=>{});
 });
 await card(page).locator('summary').click();await sent;
 const tab=await context.newPage();
 try{
   await tab.route('**/api/**',r=>r.fulfill({json:[]}));
   await tab.goto('/');await tab.evaluate(()=>localStorage.setItem('dop_customer_access_token','wallet-other'));
   await expect(balance(page)).toContainText('0đ');
   release();await expect(card(page)).toHaveCount(0);
   await expect(page.locator('#prepaid-purchase-qa-pending')).toHaveCount(0);
   await expect(page.locator('.prepaid-wallet-balance strong')).toHaveText('0đ');expect(f.writes()).toBe(0);
 }finally{release();await tab.close();}
});

const sharePurchase={...pending,id:'qa-gift',mode:'gift',status:'CONFIRMED',claimed:false,claimCode:'qa-gift.'+'a'.repeat(43),linkExpiresAt:new Date(Date.now()+86400000).toISOString()};
for(const [width,path] of [[390,'/account/prepaid'],[1440,'/prepaid?purchase=qa-gift']] as const){
 test('V1 wallet ordinary background refresh keeps Gift disclosure and copy usable '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const f=await fixture(page), value={...data(),purchases:[sharePurchase,pending]};
  f.set(value);
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(_value:string)=>{}}});
  });
  // Begin with the normal authenticated route. A slow but successful GET
  // triggered by window focus must not swallow a click on a verified row.
  await page.goto(path);
  const trigger=page.getByRole('button',{name:'Gửi quà',exact:true});
  await expect(trigger).toBeEnabled();
  await page.waitForTimeout(400);
  const startReads=f.reads();
  let release!:()=>void,started!:()=>void;
  const gate=new Promise<void>(r=>release=r),sent=new Promise<void>(r=>started=r);
  let backgroundReads=0;
  await page.route('**/api/commerce/prepaid',async r=>{
   backgroundReads++; started();await gate;await r.fulfill({json:value});
  });
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await sent;
  try{
   await expect(trigger).toBeEnabled();
   await trigger.click();
   const share=page.locator('#prepaid-gift-qa-gift');
   await expect(share.getByLabel('Mã nhận quà',{exact:true})).toHaveValue(sharePurchase.claimCode);
   await share.getByRole('button',{name:'Sao chép mã nhận',exact:true}).click();
   await expect(share.getByRole('status')).toContainText('Đã sao chép mã nhận quà');
   await share.getByRole('button',{name:'Sao chép liên kết',exact:true}).click();
   await expect(share.getByRole('status')).toContainText('Đã sao chép liên kết nhận quà');
   if(width===390){
    await page.locator('#prepaid-purchase-qa-pending').getByRole('button',{name:/Sao chép mã/}).click();
    await expect(page.locator('#prepaid-purchase-qa-pending')).toContainText('Đã sao chép mã yêu cầu.');
    await page.locator('#prepaid-purchase-qa-pending').getByRole('button',{name:'Hủy yêu cầu'}).click();
    const dialog=page.getByRole('dialog');
    await expect(dialog.getByRole('button',{name:'Xác nhận hủy yêu cầu'})).toBeDisabled();
    await expect(dialog.getByRole('status')).toContainText('Đang kiểm tra trạng thái yêu cầu');
    await dialog.getByRole('button',{name:'Quay lại'}).click();
   }
   expect(f.writes()).toBe(0);
   // The initial route need not start an identical second wallet GET.
   expect(startReads).toBe(1);
  }finally{release();}
  await expect(page.locator('#prepaid-gift-qa-gift')).toBeVisible();
  expect(backgroundReads).toBe(1);
 });
}
test('V1 wallet explicit refresh or failed verification still locks copy and cancellation',async({page})=>{
 const f=await fixture(page),value={...data(),purchases:[sharePurchase,pending]};f.set(value);
 await page.goto('/account/prepaid');const share=page.getByRole('button',{name:'Gửi quà',exact:true});
 await expect(share).toBeEnabled();
 let release!:()=>void,started!:()=>void;
 const gate=new Promise<void>(r=>release=r),sent=new Promise<void>(r=>started=r);
 await page.route('**/api/commerce/prepaid',async r=>{started();await gate;await r.fulfill({status:503,json:{}});});
 await refresh(page).click();await sent;
 try{
  await expect(share).toBeDisabled();
  await expect(page.locator('#prepaid-purchase-qa-pending').getByRole('button',{name:'Hủy yêu cầu'})).toBeDisabled();
 }finally{release();}
 await expect(balance(page)).toContainText('Số dư lần tải gần nhất');
 await expect(share).toBeDisabled();expect(f.writes()).toBe(0);
 await page.unroute('**/api/commerce/prepaid');
 await refresh(page).click();await expect(share).toBeEnabled();
});
