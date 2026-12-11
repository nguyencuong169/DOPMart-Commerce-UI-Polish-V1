// This script writes a test SKU. Run only with a disposable local database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from '@playwright/test';
assert.equal(process.env.DOP_NUTRITION_ACCEPTANCE,'disposable-local-db');
const api='http://127.0.0.1:3000/api',store='http://127.0.0.1:5173',admin='http://127.0.0.1:5714';
const email=process.env.DOP_GROUP_ADMIN_EMAIL,password=process.env.DOP_GROUP_ADMIN_PASSWORD;
assert.ok(email&&password,'Provide disposable local test staff credentials.');
const nonce=randomUUID().slice(0,8),id='qa-label-'+nonce,name='QA nhãn '+nonce;
const source='private-label-evidence-'+nonce;
const rest=(path,method='GET',body,token)=>fetch(api+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
try{
 const signed=await rest('/auth/login','POST',{email,password});
 assert.equal(signed.status,201);
 const {accessToken}=await signed.json();
 const fields={id,name,category:'drinks',price:15000,unit:'100 ml',active:true,initialStock:5,calories:'7777 kcal'};
 assert.ok((await rest('/admin/products','POST',fields,accessToken)).ok);
 const invalid=await rest('/admin/products/'+id,'PATCH',{...fields,nutritionLabel:{basis:'100 ml',energyKcal:'0'}},accessToken);
 assert.equal(invalid.status,400);
 const before=await (await rest('/products/'+id)).json();assert.equal(before.nutritionLabel,null);
 const adminWidth=Number(process.env.DOP_ADMIN_WIDTH||1440);
 const adminCtx=await browser.newContext({viewport:{width:adminWidth,height:900},reducedMotion:'reduce'});
 const manage=await adminCtx.newPage();manage.setDefaultTimeout(8500);
 const errors=[];manage.on('pageerror',err=>errors.push(err.message));
 await manage.goto(admin+'/login');await manage.locator('#email').fill(email);await manage.locator('#password').fill(password);await manage.locator('form button[type=submit]').click();await manage.waitForURL(u=>u.pathname!=='/login');
 await manage.goto(admin+'/products');
 async function openEdit(){
  await manage.locator('.pos-search:visible').first().fill(name);
  await manage.getByRole('button',{name:'Sửa',exact:true}).filter({visible:true}).first().click();
  const form=manage.locator('#product-edit-form');await form.waitFor();return form;
 }
 let form=await openEdit();
 await form.getByText('Thông tin dinh dưỡng theo nhãn',{exact:true}).click();
 await form.getByLabel('Công bố nhãn đã đối chiếu',{exact:false}).check();
 await form.getByLabel('Khẩu phần / đơn vị tính').fill('100 ml');
 await form.getByLabel('Ngày đối chiếu').fill('2025-12-11');
 await form.getByLabel('Nguồn nhãn (nội bộ)').fill(source);
 await form.getByLabel('Năng lượng (kcal)').fill('0');
 await form.getByLabel('Đường (g)').fill('<0,1');
 await form.getByLabel('Thành phần').fill('Nước (mẫu kiểm thử)');
 await manage.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();
 await form.waitFor({state:'detached'});
 let saved=await (await rest('/products/'+id)).json();
 assert.equal(saved.nutritionLabel.energyKcal,'0');assert.equal(saved.nutritionLabel.sugarG,'<0.1');assert.equal(saved.nutritionLabel.caffeineMg,null);
 assert.ok(!JSON.stringify(saved).includes(source));
 const list=await (await rest('/products')).json();assert.ok(!JSON.stringify(list).includes(source));
 assert.ok((await rest('/admin/products/'+id,'PATCH',{...fields,price:16000},accessToken)).ok);
 saved=await (await rest('/products/'+id)).json();assert.equal(saved.nutritionLabel.energyKcal,'0');
 for(const width of [1440,768,375]){
  const c=await browser.newContext({viewport:{width,height:820},hasTouch:width===375,isMobile:width===375,reducedMotion:'reduce'});
  const p=await c.newPage();p.on('pageerror',err=>errors.push(err.message));
  await p.goto(store+'/product?id='+id);
  await p.getByRole('button',{name:'Thông tin sản phẩm',exact:true}).click();
  const details=p.getByRole('dialog',{name:'Thông tin sản phẩm'});
  await details.getByText('0 kcal',{exact:true}).waitFor();await details.getByText('<0,1 g',{exact:true}).waitFor();
  await details.getByText('Chưa có dữ liệu, hãy kiểm tra nhãn bao bì',{exact:true}).waitFor();
  assert.equal(await details.getByText(source).count(),0);
  assert.equal(await details.getByText('7777 kcal').count(),0);
  assert.equal(await details.evaluate(node=>node.scrollWidth>node.clientWidth+1),false);
  await details.getByRole('button',{name:'Đóng thông tin'}).click();
  await p.getByRole('button',{name:'Thông tin sản phẩm',exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Thông tin sản phẩm');
  await c.close();
 }
 await manage.reload();form=await openEdit();
 assert.equal(await form.getByLabel('Nguồn nhãn (nội bộ)').inputValue(),source);
 await form.getByLabel('Công bố nhãn đã đối chiếu',{exact:false}).uncheck();
 await manage.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();
 const confirm=manage.getByRole('dialog',{name:'Ngừng hiển thị nhãn?'});
 await confirm.getByRole('button',{name:'Hủy',exact:true}).click();
 saved=await (await rest('/products/'+id)).json();assert.equal(saved.nutritionLabel.energyKcal,'0');
 await manage.getByRole('button',{name:'Lưu sản phẩm',exact:true}).click();
 await confirm.getByRole('button',{name:'Xác nhận',exact:true}).click();
 await form.waitFor({state:'detached'});
 assert.equal((await (await rest('/products/'+id)).json()).nutritionLabel,null);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({adminWidth,storeWidths:[1440,768,375],verifiedLabel:true,sourcePrivate:true,legacyHidden:true,normalEditPreserved:true,withdrawConfirm:true}));
}finally{await browser.close();}
