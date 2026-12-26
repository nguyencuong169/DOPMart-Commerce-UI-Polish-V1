// Run only against disposable PostgreSQL and an isolated PRODUCT_IMAGES_ROOT.
import assert from 'node:assert/strict';
import { readFile, readdir, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

assert.equal(process.env.DOP_DISPOSABLE_IMAGE_QA, '1', 'Use a disposable fixture');
const origin = new URL(process.env.DOP_IMAGE_QA_ORIGIN || 'http://127.0.0.1:3000');
assert.equal(origin.hostname, '127.0.0.1');
const suffix = randomUUID().slice(0, 8);
const id = 'QA-ART-' + suffix;
const sibling = id + '-S';
const repoImages = resolve('uploads/products');
const runtimeRoot = resolve(process.env.PRODUCT_IMAGES_ROOT || '');
assert.ok(runtimeRoot.startsWith('/tmp/') && runtimeRoot !== repoImages,'Use an isolated writable media directory');
const db = new URL(process.env.DATABASE_URL || 'postgresql://invalid/');
assert.equal(db.protocol, 'postgresql:');
assert.equal(db.hostname, '127.0.0.1');
assert.match(db.pathname, /^\/dopmart_qa_[a-z0-9_]+$/,'Use a named disposable PostgreSQL fixture');

async function call(path, { method = 'GET', body, token, raw = false, status } = {}) {
 const form = body instanceof FormData;
 const res = await fetch(new URL(path, origin), { method, headers: {
  ...(body && !form ? {'content-type':'application/json'} : {}),
  ...(token ? {authorization:'Bearer ' + token} : {}),
 }, body: body && (form ? body : JSON.stringify(body)) });
 if (status !== undefined) {
  assert.equal(res.status,status,await res.text());
  return;
 }
 if (!res.ok) throw new Error(method + ' '+path+': HTTP '+res.status+' '+await res.text());
 return raw ? res : res.json();
}

const {accessToken: token} = await call('/api/auth/login', {method:'POST',body:{
 email:process.env.DOP_IMAGE_QA_EMAIL,password:process.env.DOP_IMAGE_QA_PASSWORD,
}});
const imageURL = '/api/admin/products/'+id+'/images';
const category = 'drinks';
const baseImage = 'uploads/products/sku-04990/can.webp';
const unitData = (otherPath=baseImage) => [
 {name:'Lon lẻ',multiplier:1,price:5000,imagePath:otherPath,isDefault:false},
 {name:'Lốc 6 lon',multiplier:6,price:29000,isDefault:true},
];
for (const productId of [id,sibling]) await call('/api/admin/products',{
 method:'POST',token,body:{id:productId,name:productId,category,active:true,price:5000,initialStock:24,units:unitData()},
});
const combo = await call('/api/admin/combos',{
 method:'POST',token,body:{name:id+' combo',comboPrice:45000,status:'active',items:[{productId:id,qty:1},{productId:sibling,qty:1}]},
});
const readAdmin = async () => (await call('/api/admin/products',{token})).find(p=>p.id===id);
const priorInventory = (await readAdmin()).inventory;
async function checkThumbnail(expected){
 const adminRow = await readAdmin();
 const detail = await call('/api/products/'+id);
 for(const p of [adminRow,detail]){
  assert.equal(p.imagePath,expected);
  assert.equal(p.units.find(u=>u.isDefault).imagePath,expected);
  assert.equal(p.units.find(u=>!u.isDefault).imagePath,baseImage);
 }
 assert.deepEqual(adminRow.inventory,priorInventory);
 for(const path of ['/api/products','/api/products?availableOnly=1']){
  const row=(await call(path)).find(p=>p.id===id);
  assert.equal(row.imagePath,expected);
  assert.equal(row.units.find(u=>u.isDefault).imagePath,expected);
 }
 const adminCombo=await call('/api/admin/combos/'+combo.id,{token});
 const match=adminCombo.items.find(row=>row.productId===id||row.product?.id===id);
 assert.equal(match.imagePath??match.product?.imagePath??null,expected);
}
async function upload(relative){
 const bytes=await readFile(resolve(repoImages,relative));
 const form=new FormData();
 form.append('file',new Blob([bytes],{type:'image/webp'}),'qa.webp');
 const result=await call(imageURL,{method:'POST',body:form,token});
 // Independent unauthenticated shopper requests the same URL after each
 // authenticated upload. Width hints must not reuse earlier mutable bytes.
 for (const suffix of ['', '?w=320', '?w=640']) {
   const response=await call('/'+result.imagePath+suffix,{raw:true});
   assert.equal(response.headers.get('content-type'),'image/webp');
   assert.equal(response.headers.get('cache-control'),'no-store');
   assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 }
 return result.imagePath;
}
await checkThumbnail(null);
await call(imageURL,{method:'DELETE',status:401});
const first=await upload('sku-04990/pack.webp');
assert.match(first,/^uploads\/products\/[^/]+\/cover\.webp$/);
await checkThumbnail(first);
const second=await upload('sku-00362/box.webp');
assert.equal(first,second);
await checkThumbnail(second);
await call('/'+first,{raw:true});
// A change of file format retains the folder, uses the matching extension,
// and removes the prior unreferenced cover instead of accumulating uploads.
const pngForm = new FormData();
pngForm.append('file',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ZsAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'cover.png');
const pngPath=(await call(imageURL,{method:'POST',body:pngForm,token})).imagePath;
assert.equal(pngPath,first.replace(/\.webp$/,'.png'));
await call('/'+first,{status:404});
await call('/'+first+'?w=320',{status:404});
assert.equal((await call('/'+pngPath,{raw:true})).headers.get('content-type'),'image/png');
assert.equal(await upload('sku-00362/box.webp'),second);
await call('/'+pngPath,{status:404});
await call('/'+pngPath+'?w=640',{status:404});
await checkThumbnail(second);
// A different SKU's non-default unit still references this upload.
await call('/api/admin/products/'+sibling,{
 method:'PATCH',token,body:{name:sibling,category,active:true,price:5000,units:unitData(second)},
});
// Replacement refuses to modify another SKU's independent unit photo.
const conflictUpload=new FormData();
conflictUpload.append('file',new Blob([await readFile(resolve(repoImages,'sku-04990/pack.webp'))],{type:'image/webp'}),'qa.webp');
await call(imageURL,{method:'POST',body:conflictUpload,token,status:409});
assert.deepEqual(Buffer.from(await (await call('/'+second,{raw:true})).arrayBuffer()),await readFile(resolve(repoImages,'sku-00362/box.webp')));
await call(imageURL,{method:'DELETE',token});
await checkThumbnail(null);
await call('/'+second,{raw:true});
await call('/'+baseImage,{raw:true});

// A CSV preview may predate a separate staff update. The apply request must
// preserve the newly added pack and its asset, and must not reopen a SKU.
const newPack = {name:'Thùng 12 lon',multiplier:12,price:57000,imagePath:baseImage};
await call('/api/admin/products/'+id,{
 method:'PATCH',token,body:{name:id,category,active:false,price:5000,target:21,units:[...unitData(),newPack]},
});
const beforeCsv = await readAdmin();
await call('/api/admin/products/'+id,{
 method:'PATCH',token,body:{name:'CSV '+id,category,active:true,price:5500,saleUnitWrite:'base-only'},
});
const afterCsv = await readAdmin();
assert.equal(afterCsv.price,5500);
assert.equal(afterCsv.active,false);
assert.equal(afterCsv.target,21);
assert.deepEqual(afterCsv.inventory,beforeCsv.inventory);
assert.deepEqual(afterCsv.units.filter(unit=>unit.multiplier!==1),beforeCsv.units.filter(unit=>unit.multiplier!==1));
assert.equal(afterCsv.units.find(unit=>unit.multiplier===1).price,5500);
assert.equal(afterCsv.units.find(unit=>unit.multiplier===1).imagePath,baseImage);
await call('/api/admin/products/'+id,{
 method:'PATCH',token,status:409,body:{name:'May not be applied',category,price:1,unit:newPack.name,saleUnitWrite:'base-only'},
});
assert.equal((await readAdmin()).name,afterCsv.name);
await call('/api/admin/products/'+id,{
 method:'PATCH',token,body:{name:afterCsv.name,category,active:false,price:1,unit:'Stale baseline',saleUnitWrite:'preserve'},
});
assert.deepEqual((await readAdmin()).units,afterCsv.units);
assert.equal((await readAdmin()).price,5500);
console.log('Passed: CSV base-only update preserves stock, archive, target, alternate units and artwork; conflicting base name rejected; metadata edit preserves sale units.');

const unitsAssets=new Map([
 ['unit-05823-cup','sku-05823/studio-cup.webp'],
 ['unit-13828-cup','sku-13828/studio-cup.webp'],
 ['unit-00058-pack','sku-00058/packshot.webp'],
 ['unit-00355-pack','sku-00355/packshot.webp'],
 ['unit-07617-can','sku-07617/packshot.webp'],
 ['unit-07617-pack','sku-07617/studio-pack.webp'],
]);
const rows=await call('/api/products');
for(const [unitId,relative] of unitsAssets){
 const expected='uploads/products/'+relative;
 const unit=rows.flatMap(p=>p.units??[]).find(u=>u.id===unitId);
 assert.equal(unit?.imagePath,expected);
 const got=await call('/'+expected,{raw:true});
 assert.equal(got.headers.get('content-type'),'image/webp');
 assert.deepEqual(Buffer.from(await got.arrayBuffer()),await readFile(resolve(repoImages,relative)));
}
console.log('Passed: uploads, replacement, deletion, signature/bytes, shared-reference guard, admin/list/detail/combo/default-unit agreement, 6 seeded unit packshots, stock unchanged.');

// Recover a manually uploaded Ponnie without changing the product or its Combo.
const ponnie=await call('/api/admin/products',{method:'POST',token,body:{
 name:'QA Xúc xích tiệt trùng Ponnie heo',category:'noodles',active:true,price:40000,initialStock:5,
 units:[{name:'Gói 4 cây x 70g',multiplier:1,price:40000,isDefault:true}],
}});
const artwork=await readFile(resolve(repoImages,'sku-75708/packshot.webp'));
async function uploadPonnie(){
 const form=new FormData();
 form.append('file',new Blob([artwork],{type:'image/webp'}),'ponnie.webp');
 return (await call('/api/admin/products/'+ponnie.id+'/images',{method:'POST',token,body:form})).imagePath;
}
const previous=await uploadPonnie();
assert.equal(previous,'uploads/products/'+ponnie.id+'/cover.webp');
const previousFile=resolve(runtimeRoot,previous.slice('uploads/products/'.length));
assert.deepEqual(await readFile(previousFile),artwork);
const beforeCombo=await readdir(runtimeRoot,{recursive:true});
const ponnieCombo=await call('/api/admin/combos',{method:'POST',token,body:{
 name:'QA Ponnie combo '+suffix,comboPrice:45000,status:'active',items:[{productId:ponnie.id,qty:1},{productId:'sku-04990',qty:1}],
}});
assert.deepEqual((await readdir(runtimeRoot,{recursive:true})).sort(),beforeCombo.sort(),'Combo creation must not generate new artwork');
const previousRow=await call('/api/products/'+ponnie.id);
assert.equal(previousRow.imagePath,previous);
await unlink(previousFile); // simulate a manually deleted runtime file, only in the isolated fixture
await call('/'+previous,{status:404});
const repaired=await uploadPonnie();
assert.equal(repaired,previous);
const detail=await call('/api/products/'+ponnie.id);
assert.equal(detail.imagePath,repaired);
assert.equal(detail.units.find(u=>u.isDefault).imagePath,repaired);
assert.deepEqual(detail.inventory,previousRow.inventory);
assert.equal(detail.price,previousRow.price);
for(const path of ['/api/products','/api/products?availableOnly=1']){
 const row=(await call(path)).find(p=>p.id===ponnie.id);
 assert.equal(row.imagePath,repaired);
}
const repairedCombo=await call('/api/admin/combos/'+ponnieCombo.id,{token});
const part=repairedCombo.itemsResolved.find(row=>row.productId===ponnie.id);
assert.equal(part.imagePath,repaired);
assert.equal(repairedCombo.comboPrice,ponnieCombo.comboPrice);
assert.deepEqual(Buffer.from(await (await call('/'+repaired,{raw:true})).arrayBuffer()),artwork);
assert.deepEqual(Buffer.from(await (await call('/uploads/products/sku-75708/packshot.webp',{raw:true})).arrayBuffer()),artwork);
console.log('Passed: Ponnie upload, no files written by combo, recover deleted image by replacing only the existing SKU photo, same stock/price/combo, linked catalog and image endpoint restored.');
