import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';

test('separate shopper gets both same-format replacements on default single and default pack',async ({browser})=>{
 test.skip(process.env.DOP_IMAGE_QA_LIVE!=='1','Requires an explicitly disposable loopback QA database and API.');
 const database=new URL(process.env.DATABASE_URL!);
 expect(database.hostname).toBe('127.0.0.1');expect(database.pathname).toMatch(/^\/dopmart_qa_/);
 const api=new URL(process.env.DOP_IMAGE_QA_ORIGIN??'http://127.0.0.1:3000');
 expect(api.hostname).toBe('127.0.0.1');
 const report=readFileSync(process.env.DOP_IMAGE_QA_ACCOUNT_REPORT??resolve('../../TEST_LOGIN_ACCOUNTS.generated.md'),'utf8');
 expect(report.includes('DB: '+database.pathname.slice(1)+'.')).toBe(true);
 const row=report.split('\n').find(l=>l.includes('`tu.anh.admin@dopmart.vn`'));
 expect(row).toBeTruthy();
 const [email,password]=[...row!.matchAll(/`([^`]+)`/g)].map(m=>m[1]);
 const admin=await browser.newContext({baseURL:api.origin});
 const uploader=admin.request;
 const shopper=await browser.newContext();
 try {
  const auth=await uploader.post('/api/auth/login',{data:{email,password}});expect(auth.ok()).toBe(true);
  const {accessToken}=await auth.json();
  const headers={authorization:'Bearer '+accessToken};
  const files=['sku-04990/pack.webp','sku-00362/box.webp'].map(path=>readFileSync(resolve('../api/uploads/products',path)));
  const shop=await shopper.newPage();
  for(const defaultPack of [false,true]){
   const id='QA-THUMB-'+randomUUID().slice(0,8),independent='uploads/products/sku-04990/'+(defaultPack?'can.webp':'pack.webp');
   const create=await uploader.post('/api/admin/products',{headers,data:{id,name:id,category:'drinks',active:true,price:5000,initialStock:24,
    units:[{name:'Lon',multiplier:1,price:5000,isDefault:!defaultPack,imagePath:defaultPack?independent:undefined},
     {name:'Lốc',multiplier:6,price:29000,isDefault:defaultPack,imagePath:defaultPack?undefined:independent}]}});
   expect(create.ok()).toBe(true);
   const combo=await uploader.post('/api/admin/combos',{headers,data:{name:id+' combo',comboPrice:4500,status:'active',items:[{productId:id,qty:1},{productId:'sku-04990',qty:1}]}});
   expect(combo.ok()).toBe(true);const {id:comboId}=await combo.json();
   let previous:string|undefined;
   for(const bytes of files){
    const upload=await uploader.post('/api/admin/products/'+id+'/images',{headers,multipart:{file:{name:'cover.webp',mimeType:'image/webp',buffer:bytes}}});
    expect(upload.ok()).toBe(true);const {imagePath}=await upload.json();
    if(previous)expect(imagePath).toBe(previous);previous=imagePath;
    for(const hint of ['', '?w=320','?w=640']){
     const imageURL=api.origin+'/'+imagePath+hint;
     const response=await shop.goto(imageURL);
     expect(response?.status()).toBe(200);
     expect(response?.headers()['cache-control']).toBe('no-store');
     expect(await response?.body()).toEqual(bytes);
     await expect(shop.locator('img')).toBeVisible();
    }
    const product=await shopper.request.get(api.origin+'/api/products/'+id);
    expect(product.ok()).toBe(true);
    const detail=await product.json();
    expect(detail.imagePath).toBe(imagePath);
    expect(detail.units.find((u:{isDefault:boolean})=>u.isDefault).imagePath).toBe(imagePath);
    expect(detail.units.find((u:{isDefault:boolean})=>!u.isDefault).imagePath).toBe(independent);
    const currentCombo=await uploader.get('/api/admin/combos/'+comboId,{headers});
    expect(currentCombo.ok()).toBe(true);
    const match=(await currentCombo.json()).items.find((p:any)=>p.productId===id||p.product?.id===id);
    expect(match.imagePath??match.product?.imagePath).toBe(imagePath);
   }
   const deleted=await uploader.delete('/api/admin/products/'+id+'/images',{headers});expect(deleted.ok()).toBe(true);
   const missing=await shop.goto(api.origin+'/'+previous+'?w=320');
   expect(missing?.status()).toBe(404);
   expect((await shopper.request.get(api.origin+'/'+independent)).ok()).toBe(true);
  }
 } finally { await shopper.close();await admin.close(); }
});
