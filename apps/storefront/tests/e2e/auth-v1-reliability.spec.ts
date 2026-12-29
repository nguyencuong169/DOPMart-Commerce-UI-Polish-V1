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
 await expect(page.locator('#account-prof-name')).toHaveValue(profile.name);
 expect(state.logins).toBe(1);
});
test('V1 register password hint matches the server minimum excluding outer whitespace',async({page})=>{
 const state=await fixture(page);
 await page.goto('/register?ui=v1');await credentials(page,true,'abcdefghijk ');
 await expect(page.locator('#register-password-requirement')).toContainText('còn thiếu 1');
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(page.locator('#auth-pass-error')).toContainText('còn thiếu 1');
 expect(state.registrations).toBe(0);
 await page.locator('#auth-pass').fill(password);
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(page).toHaveURL(/\/account(?:[?#]|$)/);
 expect(state.registrations).toBe(1);
});
test('V1 uncertain registration and duplicate retry offer explicit login without implicit authentication',async({page})=>{
 const state=await fixture(page);state.registerStatuses=[0,409];
 await page.goto('/register?ui=v1&redirect=%2Fdeals%23deals-vouchers');await credentials(page,true);
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(form(page).getByRole('alert')).toContainText('Chưa xác nhận được tài khoản');
 await form(page).getByRole('button',{name:'Tạo tài khoản'}).click();
 await expect(form(page).getByRole('alert')).toContainText('Email đã được đăng ký');
 expect(state.logins).toBe(0);expect(state.registrations).toBe(2);
 await form(page).getByRole('button',{name:'Đăng nhập'}).click();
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
 const button=form(page).getByRole('button',{name:'Đăng nhập',exact:true});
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
  await expect(form(page).getByRole('alert')).toContainText('Đã tạo tài khoản');
  await expect(page.locator('#auth-contact')).toHaveValue(profile.email);
  await expect(page.locator('#auth-pass')).toHaveValue('');
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
  expect(state.registrations).toBe(1);expect(state.logins).toBe(1);
  await page.locator('#auth-pass').fill(password);
  await form(page).getByRole('button',{name:'Đăng nhập',exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/deals'&&url.hash==='#deals-vouchers');
  expect(state.registrations).toBe(1);expect(state.logins).toBe(2);
  await page.evaluate(()=>localStorage.clear());await page.unroute('**/api/**');
 }
});


test('V1 progressive field validation, next-key navigation and focus only on submit', async ({page})=>{
 const state=await fixture(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/register?ui=v1');
 const f=form(page),name=f.locator('#auth-name'),email=f.locator('#auth-contact'),pass=f.locator('#auth-pass');
 await expect(f.locator('.v1-field-error')).toHaveCount(0);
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
 await expect(f.locator('#register-password-requirement')).toHaveCount(0); // not repeated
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
 await f.getByRole('button',{name:'Tạo tài khoản',exact:true}).click();
 await expect(email).toBeFocused();expect(state.registrations).toBe(1);
 await email.fill('new@example.test');await expect(f.locator('#auth-contact-error')).toHaveCount(0);
 await f.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await pass.fill(password);
 await f.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await expect(f.locator('.commerce-auth-error')).toContainText('Email hoặc mật khẩu không chính xác');
 await expect(pass).toBeFocused();await expect(email).not.toHaveAttribute('aria-invalid','true');
 expect(state.logins).toBe(1);
});
