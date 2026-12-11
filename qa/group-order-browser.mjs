// Run only against a disposable, locally seeded DOP Mart database and its API.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';

if(process.env.DOP_GROUP_ACCEPTANCE!=='disposable-local-db')throw Error('Set DOP_GROUP_ACCEPTANCE=disposable-local-db after starting local test services.');
const origin='http://127.0.0.1:5173',api='http://127.0.0.1:3000/api';
const viewport=Number(process.env.DOP_GROUP_VIEWPORT||390);
const id=randomUUID().slice(0,8),password='Test-session-'+id;
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
const contexts=[];
const request=async(path,method='GET',data,token)=>{
 const res=await fetch(api+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:data===undefined?undefined:JSON.stringify(data)});
 assert.ok(res.ok,`${method} ${path.split('?')[0]} returned ${res.status}: ${await res.clone().text()}`);return res.json();
};
async function account(role){const email=`${role}-${id}@example.com`;await request('/customer/register','POST',{email,password,name:`QA ${role}`});return email;}
async function page(width){
 const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=430,isMobile:width<=430,reducedMotion:'reduce'});
 contexts.push(ctx);const p=await ctx.newPage();p.setDefaultTimeout(7500);return p;
}
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const stage=(p,name)=>p.locator('.group-fulfillment [aria-current="step"]').getByText(name,{exact:true});
async function login(p,email){await p.locator('#auth-contact').fill(email);await p.locator('input[autocomplete=current-password]').fill(password);await p.locator('.login-card [type=submit]').click();}
try {
 const hostEmail=await account('host'),guestEmail=await account('guest');
 const host=await page(1440),guest=await page(viewport);
 const errors=[];[host,guest].forEach(p=>p.on('pageerror',e=>errors.push(e.message)));
 await host.goto(origin+'/login?redirect=/cart%23cart-group-order');await login(host,hostEmail);
 await host.waitForURL('**/cart#cart-group-order');
 await host.getByLabel('Tên nhóm (tùy chọn)').fill('Team thiết kế '+id);
 await button(host,'Đặt nhóm').click();await host.waitForURL('**/group-order/*');
 await host.getByRole('heading',{name:'Team thiết kế '+id}).waitFor();
 const invite=await host.getByLabel('Link mời tham gia nhóm').inputValue();assert.match(new URL(invite).pathname,/^\/group-order\/[\w-]{43}$/);
 await guest.goto(invite);await guest.waitForURL(u=>u.pathname==='/login'&&u.searchParams.get('redirect')===new URL(invite).pathname);await login(guest,guestEmail);
 await guest.waitForURL(invite);await button(guest,'Tham gia nhóm').click();
 await Promise.all([host.getByText(/Đồng bộ trực tiếp/).waitFor(),guest.getByText(/Đồng bộ trực tiếp/).waitFor()]);
 await host.getByText('QA guest',{exact:false}).first().waitFor();
 const select=guest.locator('.group-order-add-row select');
 await select.locator('option').nth(1).waitFor({state:'attached'});
 const products=await request('/products');
 const ids=await select.locator('option').evaluateAll(nodes=>nodes.map(node=>node.value));
 const stocked=products.find(p=>ids.includes(p.id)&&(p.inventory?.availableQuantity??p.inventory?.quantity??0)>=3);
 assert.ok(stocked,'Seed at least one visible SKU with 3 available units');
 const option=await select.locator('option').evaluateAll((nodes,id)=>{const o=nodes.find(node=>node.value===id);return {id:o.value,text:o.textContent.split(' · ')[0]};},stocked.id);
 await select.selectOption(option.id);
 const samples=[];
 for(let quantity=1;quantity<=3;quantity++){
  const converged=host.locator('.group-order-line').filter({hasText:option.text}).getByText(new RegExp('SL '+quantity+'$'));
  const t=performance.now();
  await Promise.all([converged.waitFor().then(()=>samples.push(Math.round(performance.now()-t))),button(guest,'Thêm món').click()]);
  await guest.locator('.group-order-line').filter({hasText:option.text}).getByText(new RegExp('SL '+quantity+'$')).waitFor();
 }
 await button(guest,'Chốt phần của tôi').click();await button(guest,'Xác nhận chốt').click();
 await button(guest,'Thêm món').waitFor({state:'detached'});
 await button(host,'Chốt phần của tôi').click();await button(host,'Xác nhận chốt').click();
 await guest.getByRole('heading',{name:'Giỏ hàng đã khóa'}).waitFor();
 assert.equal(await button(guest,'Kiểm tra tổng tiền').count(),0);
 await button(host,'Kiểm tra tổng tiền').click();
 await host.getByLabel('Người nhận',{exact:true}).fill('Người nhận QA');
 await host.getByLabel('Số điện thoại',{exact:true}).fill('0900000000');
 await host.getByLabel('Địa chỉ giao hàng',{exact:true}).fill('ĐỊA CHỈ QA NỘI BỘ');
 await button(host,'Xác nhận đặt hàng (COD)').click();
 await stage(guest,'Đã tiếp nhận').waitFor();await stage(host,'Đã tiếp nhận').waitFor();
 assert.equal(await guest.getByText('ĐỊA CHỈ QA NỘI BỘ',{exact:true}).count(),0);
 assert.equal(await guest.getByRole('link',{name:'Xem đơn hàng',exact:true}).count(),0);
 const code=new URL(invite).pathname.split('/').at(-1);
 const token=await guest.evaluate(()=>localStorage.getItem('dop_customer_access_token'));
 const snapshot=await request('/commerce/group-orders/invite/'+code,'GET',undefined,token);
 assert.equal(snapshot.order.status,'pending');assert.ok(snapshot.order.id);assert.ok(!JSON.stringify(snapshot).includes('ĐỊA CHỈ QA NỘI BỘ'));assert.equal(snapshot.isOwner,false);
 if(process.env.DOP_GROUP_ADMIN_EMAIL&&process.env.DOP_GROUP_ADMIN_PASSWORD){
  const admin=await request('/auth/login','POST',{email:process.env.DOP_GROUP_ADMIN_EMAIL,password:process.env.DOP_GROUP_ADMIN_PASSWORD});
  const adminToken=admin.token??admin.accessToken;
  assert.ok(adminToken);
  for(const [status,label] of [['confirmed','Đã xác nhận · chuẩn bị'],['shipping','Đang giao tới bàn'],['completed','Hoàn tất']]){
   await request('/admin/orders/'+snapshot.order.id,'PATCH',{status},adminToken);
   await Promise.all([stage(host,label).waitFor(),stage(guest,label).waitFor()]);
  }
 }
 await guest.reload();await guest.getByRole('heading',{name:'Đơn nhóm đã được đặt thành công'}).waitFor();
 assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({viewport,independentSessions:true,inviteResumed:true,sampleClickToPeerVisibleMs:samples,adminTimeline:Boolean(process.env.DOP_GROUP_ADMIN_EMAIL)}));
}finally{await Promise.all(contexts.map(ctx=>ctx.close()));await browser.close();}
