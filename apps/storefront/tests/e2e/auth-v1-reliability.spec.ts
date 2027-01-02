import {expect,test,type Page} from '@playwright/test';

const profile={id:'auth-qa',name:'QA người mua',email:'auth@example.test',phone:'0901234567'};
const password='fixture-password-2026';
async function fixture(page:Page){
 const state={profilesFail:false,loginStatuses:[] as number[],registerStatuses:[] as number[],logins:0,registrations:0};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/customer/register'){
   state.registrations++;const status=state.registerStatuses.shift()??201;
   if(status===0)return route.abort('failed');
   return route.fulfill({status,json:status===201?{id:profile.id}:{message:'Customer already exists'}});
  }
  if(path==='/api/customer/login'){
   state.logins++;const status=state.loginStatuses.shift()??201;
   if(status===0)return route.abort('failed');
   return route.fulfill({status,json:status===201?{token:'fixture-auth-token'}:{message:'Authentication unavailable'}});
  }
  if(path==='/api/commerce/profile')return route.fulfill(state.profilesFail?{status:503,json:{}}:{json:profile});
  return route.fulfill({json:[]});
 });
 return state;
}
const form=(p:Page)=>p.locator('#login-view .v1-login-card');
async function credentials(page:Page,register=false,pass=password){
 if(register)await page.locator('#auth-name').fill(profile.name);
 await page.locator('#auth-contact').fill(profile.email);await page.locator('#auth-pass').fill(pass);
}
test('V1 login success remains authenticated during profile-only outage and later restores the profile',async({page})=>{
 const state=await fixture(page);state.profilesFail=true;
 await page.goto('/login?ui=v1&redirect=%2Faccount%3Ftab%3Dprofile');
 await credentials(page);
 await form(page).getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await expect(page).toHaveURL(url=>url.pathname==='/account'&&url.searchParams.get('tab')==='profile');
 expect(state.logins).toBe(1);expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBe('fixture-auth-token');
 state.profilesFail=false;
 await page.reload();
 if((page.viewportSize()?.width??1280)<768)await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();
 await expect(page.locator('#account-prof-name')).toHaveValue(profile.name);
 expect(state.logins).toBe(1);
});
test('V1 register password hint matches the server minimum excluding outer whitespace',async({page})=>{
 const state=await fixture(page);
 await page.goto('/register?ui=v1');await credentials(page,true,'abcdefghijk ');
 await expect(page.locator('#register-password-requirement')).toContainText(/còn thiếu 1/i);
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(page.locator('#auth-pass-error')).toContainText(/còn thiếu 1/i);
 expect(state.registrations).toBe(0);
 await page.locator('#auth-pass').fill(password);
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(page).toHaveURL(/\/account(?:[?#]|$)/);
 expect(state.registrations).toBe(1);
});
test('V1 uncertain registration CTA transitions to sign-in without sending registration again',async({page})=>{
 const state=await fixture(page);state.registerStatuses=[0];
 await page.goto('/register?ui=v1&redirect=%2Fdeals%23deals-vouchers');await credentials(page,true);
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(form(page).getByRole('alert')).toContainText('Chưa xác nhận được tài khoản');
 await form(page).getByRole('button',{name:'Thử đăng nhập',exact:true}).click();
 expect(state.logins).toBe(0);expect(state.registrations).toBe(1);
 await expect(page).toHaveURL(url=>url.pathname==='/login');
 await expect(page.locator('#auth-contact')).toHaveValue(profile.email);
 await expect(page.locator('#auth-pass')).toHaveValue('');
 await page.locator('#auth-pass').fill(password);
 await form(page).getByRole('button',{name:'Đăng nhập'}).click();
 await expect(page).toHaveURL(url=>url.pathname==='/deals'&&url.hash==='#deals-vouchers');
});
test('V1 service outage and rate limiting are not shown as bad credentials',async({page})=>{
 const state=await fixture(page);state.loginStatuses=[0,503,429,201];
 await page.goto('/login?ui=v1');await credentials(page);
 const button=form(page).locator('.commerce-auth-submit');
 for(const failure of ['network','503']){
  await button.click();
  await expect(form(page).getByRole('alert'),failure).toContainText('Chưa xác nhận được đăng nhập');
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
 }
 await button.click();await expect(form(page).getByRole('alert')).toContainText('quá nhanh');
 await button.click();await expect(page).toHaveURL(/\/account(?:[?#]|$)/);
 expect(state.logins).toBe(4);
});
test('V1 profile outage preserves guest basket and offers an explicit recovery entry after login',async({page})=>{
 const state=await fixture(page);state.profilesFail=true;
 await page.addInitScript(()=>{
  if(!sessionStorage.getItem('auth-guest-fixture')){
   sessionStorage.setItem('auth-guest-fixture','1');
   localStorage.setItem('dop_remote_guest_cart',JSON.stringify([{id:'red:u',productId:'red',unitId:'u',qty:2,stock:40,unitName:'Lon',unitPrice:12000,checked:true}]));
  }
 });
 await page.goto('/login?ui=v1&redirect=%2Fcheckout');await credentials(page);
 await form(page).getByRole('button',{name:'Đăng nhập'}).click();
 await expect(page).toHaveURL(url=>url.pathname==='/cart');
 await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')[0]?.qty)).toBe(2);
 await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toHaveAttribute('href',/checkout\?guest=1/);
});


test('V1 server expiry immediately unmounts an open protected view and requests login',async({page})=>{
  await fixture(page);
  await page.addInitScript(()=>{if(!sessionStorage.getItem('expiry-fixture')){sessionStorage.setItem('expiry-fixture','1');localStorage.setItem('dop_customer_access_token','fixture-auth-token');}});
  let expired=false;
  await page.route('**/api/commerce/notifications/events',route=>route.fulfill({
    status:expired?401:503,json:{}
  }));
  await page.goto('/account?tab=profile&ui=v1');
  if((page.viewportSize()?.width??1280)<768)await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();
 await expect(page.locator('#account-prof-name')).toHaveValue(profile.name);
  expired=true;
  await expect(page).toHaveURL(url=>url.pathname==='/login'&&(url.searchParams.get('redirect')??'').startsWith('/account'),{timeout:12000});
  await expect(page.locator('#account-prof-name')).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
});

test('V1 confirmed registration recovers as sign-in when the subsequent login fails',async({page})=>{
 for(const status of [0,401,429,503]){
  const state=await fixture(page);state.loginStatuses=[status,201];
  await page.goto('/register?ui=v1&redirect=%2Fdeals%23deals-vouchers');
  await credentials(page,true);
  await form(page).getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/login'&&url.searchParams.get('redirect')==='/deals#deals-vouchers');
  await expect(form(page).locator('#v1-auth-action-message')).toContainText('Đã tạo tài khoản');
  await expect(page.locator('#auth-contact')).toHaveValue(profile.email);
  await expect(page.locator('#auth-pass')).toHaveValue('');
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
  expect(state.registrations).toBe(1);expect(state.logins).toBe(1);
  await page.locator('#auth-pass').fill(password);
  await form(page).getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/deals'&&url.hash==='#deals-vouchers');
  expect(state.registrations).toBe(1);expect(state.logins).toBe(2);
  // Wait for the SPA destination to mount before resetting the browser for the next case.
  await expect(page.locator('#deals-view')).toBeVisible();
  await page.evaluate(()=>localStorage.clear());await page.goto('about:blank');await page.unroute('**/api/**');
 }
});


test('V1 progressive field validation, next-key navigation and focus only on submit', async ({page})=>{
 const state=await fixture(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/register?ui=v1');
 const f=form(page),name=f.locator('#auth-name'),email=f.locator('#auth-contact'),pass=f.locator('#auth-pass');
 await expect(f.locator('.dop-field-error')).toHaveCount(0);
 await email.fill('not-an-email');
 await expect(f.locator('#auth-contact-error')).toHaveCount(0); // no premature errors
 await pass.focus();
 await expect(f.locator('#auth-contact-error')).toBeVisible();
 await expect(pass).toBeFocused(); // blur must not steal focus
 await email.fill('invalid');
 await expect(f.locator('#auth-contact-error')).toBeVisible(); // no false green while editing
 await email.fill(profile.email);
 await expect(f.locator('#auth-contact-error')).toHaveCount(0);
 await name.fill(profile.name);
 await name.press('Enter');
 await expect(email).toBeFocused();
 expect(state.registrations).toBe(0);
 await email.press('Enter');
 await expect(pass).toBeFocused();
 await pass.fill('short');
 await pass.press('Enter');
 await expect(pass).toBeFocused();
 await expect(f.locator('#auth-pass-error')).toContainText('còn thiếu');
 await expect(f.locator('#register-password-requirement')).toHaveClass('dop-field-sr-only');
 await expect(pass).toHaveAttribute('aria-describedby','register-password-requirement auth-pass-error');
 expect(state.registrations).toBe(0);
 await pass.fill(password);
 await expect(f.locator('#auth-pass-error')).toHaveCount(0);
 await expect(f.locator('#register-password-requirement')).toContainText('Đủ độ dài');
 await pass.press('Enter');
 await expect(page).toHaveURL(/\/account/);
 expect(state.registrations).toBe(1);expect(state.logins).toBe(1);
});

test('V1 API duplicate focuses email and persists until changed; generic credential failure focuses password',async({page})=>{
 const state=await fixture(page);state.registerStatuses=[409,201];state.loginStatuses=[401];
 await page.goto('/register?ui=v1');await credentials(page,true);
 const f=form(page),email=f.locator('#auth-contact'),pass=f.locator('#auth-pass');
 await f.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
 await expect(f.locator('#auth-contact-error')).toContainText('Email đã được đăng ký');
 await expect(email).toBeFocused();await expect(email).toHaveAttribute('aria-invalid','true');
 await pass.focus();await expect(f.locator('#auth-contact-error')).toBeVisible();
 await expect(f.getByRole('button',{name:'Thử đăng nhập',exact:true})).toBeEnabled();
 expect(state.registrations).toBe(1);
 await email.fill('new@example.test');await expect(f.locator('#auth-contact-error')).toHaveCount(0);await expect(f.getByRole('button',{name:'Tạo tài khoản',exact:true})).toBeEnabled();
 await f.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await pass.fill(password);
 await f.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await expect(f.locator('#auth-pass-error')).toContainText('Email hoặc mật khẩu không chính xác');
 await expect(pass).toBeFocused();await expect(email).not.toHaveAttribute('aria-invalid','true');
 expect(state.logins).toBe(1);
});

test('V1 passkey is hidden when disabled and native cancellation keeps password available', async ({page})=>{
 await fixture(page);
 await page.route('**/api/customer/auth-methods',route=>route.fulfill({json:{passkey:false}}));
 await page.goto('/login?ui=v1');
 await expect(form(page).getByRole('button',{name:'Đăng nhập bằng Passkey'})).toHaveCount(0);
 await page.unroute('**/api/customer/auth-methods');
 await page.route('**/api/customer/auth-methods',route=>route.fulfill({json:{passkey:true,origin:'https://wrong.invalid'}}));
 await page.reload();
 await expect(form(page).getByRole('button',{name:'Đăng nhập bằng Passkey'})).toHaveCount(0);
 await page.unroute('**/api/customer/auth-methods');
 await page.route('**/api/customer/auth-methods',route=>route.fulfill({json:{passkey:true,origin:new URL(route.request().url()).origin}}));
 await page.route('**/api/customer/auth-methods/passkeys/login/options',route=>route.fulfill({json:{requestId:'x'.repeat(43),options:{challenge:'YWJjZGVmZ2hpamtsbW5vcA',rpId:'127.0.0.1',userVerification:'required'}}}));
 await page.addInitScript(()=>Object.defineProperty(navigator.credentials,'get',{value:async()=>{throw new DOMException('Cancelled','NotAllowedError');}}));
 await page.reload();
 const button=form(page).getByRole('button',{name:'Đăng nhập bằng Passkey'});
 await expect(button).toBeVisible();
 await button.click();
 await expect(form(page).locator('#v1-passkey-message')).toContainText('Đã đóng xác thực Passkey');
 await expect(form(page).locator('#v1-passkey-message')).toHaveAttribute('role','status');
 await expect(form(page).getByRole('button',{name:'Thử lại Passkey'})).toBeEnabled();
 await expect(form(page).getByRole('button',{name:'Đăng nhập',exact:true})).toBeEnabled();
 await expect(page.locator('#auth-pass')).toBeEditable();
 // Configured backend on a browser without WebAuthn still shows only the password form.
 await page.addInitScript(()=>Object.defineProperty(window,'PublicKeyCredential',{value:undefined,configurable:true}));
 await page.reload();
 await expect(button).toHaveCount(0);
 await expect(form(page).getByRole('button',{name:'Đăng nhập',exact:true})).toBeEnabled();
});

test('V1 busy password and Passkey controls suppress duplicate submissions',async({page})=>{
 const state=await fixture(page);
 await page.route('**/api/customer/auth-methods',route=>route.fulfill({json:{passkey:true,origin:new URL(route.request().url()).origin}}));
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>release=resolve);
 let received=0;
 await page.route('**/api/customer/login',async route=>{
  received++;
  await gate;
  return route.fulfill({status:401,json:{message:'Invalid credentials'}});
 });
 await page.goto('/login?ui=v1');
 await credentials(page);
 const f=form(page);
 const primary=f.locator('.commerce-auth-submit'),passkey=f.getByRole('button',{name:'Đăng nhập bằng Passkey'});
 await expect(passkey).toBeVisible();
 await page.locator('#auth-pass').press('Enter');
 await expect(f).toHaveAttribute('aria-busy','true');
 await expect(f.getByRole('button',{name:'Đang đăng nhập…'})).toBeDisabled();
 await expect(passkey).toBeDisabled();
 // Dispatch a second submit as a keyboard/event race; the existing busy guard must reject it.
 await f.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 await expect.poll(()=>received).toBe(1);
 release();
 await expect(f.getByRole('alert')).toContainText('Email hoặc mật khẩu không chính xác');
 await expect(primary).toBeEnabled();await expect(passkey).toBeEnabled();
 expect(received).toBe(1);
 expect(state.registrations).toBe(0);
});

test('V1 registration CTA distinguishes request, created account, and confirmed session; locks repeated submit',async({page})=>{
 const state=await fixture(page); let releaseRegister!:()=>void,releaseLogin!:()=>void;
 const registerGate=new Promise<void>(r=>releaseRegister=r),loginGate=new Promise<void>(r=>releaseLogin=r);
 let registerCalls=0,loginCalls=0;
 await page.route('**/api/customer/register',async route=>{registerCalls++;await registerGate;return route.fulfill({status:201,json:{id:profile.id}})});
 await page.route('**/api/customer/login',async route=>{loginCalls++;await loginGate;return route.fulfill({status:201,json:{token:'fixture-auth-token'}})});
 await page.goto('/register?ui=v1');await credentials(page,true);
 const f=form(page),cta=f.locator('.commerce-auth-submit');
 await cta.click();await expect(cta).toHaveText('Đang tạo tài khoản…');await expect(cta).toHaveAttribute('data-phase','pending');await expect(cta).toBeDisabled();
 await f.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 releaseRegister();
 await expect(cta).toHaveText('Đã tạo · Đang đăng nhập…');await expect(cta).toBeDisabled();
 await f.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(registerCalls).toBe(1);await expect.poll(()=>loginCalls).toBe(1);
 releaseLogin();await expect(page).toHaveURL(/\/account(?:[?#]|$)/);
 expect(registerCalls).toBe(1);expect(loginCalls).toBe(1);expect(state.registrations).toBe(0);
});

test('V1 Passkey preparation and native chooser expose distinct state, cancel re-enables both methods and prevents repeat calls',async({page})=>{
 await fixture(page);
 await page.route('**/api/customer/auth-methods',route=>route.fulfill({json:{passkey:true,origin:new URL(route.request().url()).origin}}));
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);let options=0;
 await page.route('**/api/customer/auth-methods/passkeys/login/options',async route=>{options++;await gate;return route.fulfill({json:{requestId:'x'.repeat(43),options:{challenge:'YWJjZGVmZ2hpamtsbW5vcA',rpId:'127.0.0.1',userVerification:'required'}}})});
 await page.addInitScript(()=>{Object.defineProperty(navigator.credentials,'get',{value:()=>new Promise((_,reject)=>{(window as any).__cancelTestPasskey=()=>reject(new DOMException('Cancelled','NotAllowedError'));})})});
 await page.goto('/login?ui=v1');
 const f=form(page),key=f.locator('.v1-passkey-submit'),primary=f.locator('.commerce-auth-submit');
 await key.click();await expect(key).toHaveText('Đang chuẩn bị Passkey…');await expect(primary).toBeDisabled();
 await f.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 release();await expect(key).toHaveText('Xác thực trên thiết bị…');await expect(key).toHaveAttribute('data-phase','waiting');
 await expect(key).toBeDisabled();await expect(primary).toBeDisabled();
 await page.waitForFunction(()=>typeof (window as any).__cancelTestPasskey==='function');
 await page.evaluate(()=>{(window as any).__cancelTestPasskey()});
 await expect(key).toHaveText('Thử lại Passkey');await expect(key).toBeEnabled();await expect(primary).toBeEnabled();
 expect(options).toBe(1);
});

for(const [width,target] of [
 [390,'/account/prepaid?card=auth-fixture'],
 [1440,'/account/prepaid?card=auth-fixture'],
 [390,'/partner-stores?shop=auth-fixture#offers'],
 [1440,'/community?shop=auth-fixture'],
 [390,'/checkout?source=auth-check'],
] as const) test(`AUTH-01A exact V1 return ${width} ${target}`,async({page})=>{
 const state=await fixture(page);
 await page.setViewportSize({width,height:900});
 const wallet=target.startsWith('/account/prepaid'),checkout=target.startsWith('/checkout');
 if(wallet)await page.goto(target);
 else await page.goto('/login?'+new URLSearchParams({redirect:target,...(!checkout?{intent:'wishlist'}:{})}));
 await expect(page.locator('#auth-contact')).toBeVisible();
 if(wallet){
  await expect(form(page).locator('.login-description')).toContainText('thẻ trả trước');
  await expect(form(page).getByRole('link',{name:'Quay lại thẻ trả trước'})).toHaveAttribute('href','/prepaid');
 } else if(checkout){
  await expect(form(page).locator('.login-description')).toContainText('tiếp tục thanh toán');
  await expect(form(page).getByRole('link',{name:'Quay lại giỏ hàng'})).toHaveAttribute('href','/cart');
 } else await expect(form(page).getByRole('link',{name:'Tiếp tục xem sản phẩm'})).toHaveAttribute('href',target);
 // Switching mode must keep the exact query/hash before the eventual login.
 await form(page).getByRole('button',{name:'Đăng ký',exact:true}).click();
 await expect(page).toHaveURL(u=>u.pathname==='/register'&&u.searchParams.get('redirect')===target);
 await form(page).locator('.register-callout-box button').click();
 await expect(page).toHaveURL(u=>u.pathname==='/login'&&u.searchParams.get('redirect')===target);
 await credentials(page);
 await form(page).getByRole('button',{name:'Đăng nhập',exact:true}).click();
 const expected=new URL(target,'http://localhost');
 await expect(page).toHaveURL(u=>u.pathname===expected.pathname&&u.search===expected.search&&u.hash===expected.hash);
 expect(state.logins).toBe(1);expect(state.registrations).toBe(0);
});

for(const [target,guest,expected] of [
 ['/orders',false,'/orders'],
 ['/checkout?source=auth-check',false,'/cart'],
 ['/orders',true,'/cart'],
 ['/account/prepaid?card=auth-fixture',true,'/account/prepaid'],
] as const) test(`AUTH-01B cart unavailable ${target} guest=${guest}`,async({page})=>{
 const state=await fixture(page);
 let reads=0,writes=0;
 await page.route('**/api/commerce/cart',r=>{reads++;return r.fulfill({status:503,json:{}});});
 await page.route('**/api/commerce/cart/**',r=>{if(r.request().method()!=='GET')writes++;return r.fulfill({status:503,json:{}});});
 if(guest)await page.addInitScript(()=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify([{id:'red:u',productId:'red',unitId:'u',qty:2,stock:40,unitName:'Lon',unitPrice:12000,checked:true}])));
 await page.goto('/login?'+new URLSearchParams({redirect:target}));
 await credentials(page);await form(page).getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await expect(page).toHaveURL(u=>u.pathname===expected);
 if(expected==='/account/prepaid')await expect(page).toHaveURL(u=>u.searchParams.get('card')==='auth-fixture');
 expect(state.logins).toBe(1);expect(reads).toBeGreaterThan(0);expect(writes).toBe(0);
 expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBe('fixture-auth-token');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')[0]?.qty??0)).toBe(guest?2:0);
 if(guest&&expected==='/cart')await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
});

for(const width of [320,390,768,1440])test(`AUTH-01C asynchronous Passkey capability keeps existing control positions ${width}`,async({page})=>{
 await fixture(page);await page.setViewportSize({width,height:900});
 let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);
 let requested=false;
 await page.route('**/api/customer/auth-methods',async r=>{
  requested=true;await gate;
  await r.fulfill({json:{passkey:true,origin:new URL(r.request().url()).origin}});
 });
 try{
  await page.goto('/login?ui=v1&redirect=%2Fcheckout');
  await expect.poll(()=>requested).toBe(true);
  await page.evaluate(()=>document.fonts.ready);
  await credentials(page);
  const f=form(page), passkey=f.locator('.v1-passkey-submit');
  await expect(passkey).toHaveCount(0);
  const selectors=['#v1-auth-heading','#auth-contact','#auth-pass','.commerce-auth-submit','.register-callout-box button','.commerce234-login-back'];
  const geometry=async()=>f.evaluate((el,sels)=>sels.map(s=>{
   const r=el.querySelector(s)!.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
  }),selectors);
  const before=await geometry();
  await expect(page.locator('#auth-pass')).toBeFocused();
  release();await expect(passkey).toBeVisible();
  const after=await geometry();
  for(let i=0;i<selectors.length;i++)for(let k=0;k<4;k++)expect(Math.abs(before[i][k]-after[i][k]),selectors[i]).toBeLessThanOrEqual(1);
  await expect(page.locator('#auth-pass')).toBeFocused();
  await expect(f.getByRole('button',{name:'Đăng ký',exact:true})).toBeEnabled();
  expect(await passkey.evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await f.getByRole('button',{name:'Đăng ký',exact:true}).click();
  await expect(f.locator('#auth-name')).toBeVisible();await expect(passkey).toHaveCount(0);
 }finally{release();}
});
