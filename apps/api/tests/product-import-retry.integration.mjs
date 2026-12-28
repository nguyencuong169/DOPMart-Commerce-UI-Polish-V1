// Run against the loopback disposable fixture used by qa/admin-xlsx-retry.py.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

assert.equal(process.env.DOP_DISPOSABLE_XLSX_QA, '1');
assert.match(process.env.DATABASE_URL ?? '', /^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/dopmart_qa_[a-z_]+$/);
const origin = 'http://127.0.0.1:3000/api';
const fileHash = randomBytes(32).toString('hex');
const name = 'QA import ' + fileHash.slice(0, 10);
const route = '/admin/products/import-row';
async function request(path,{method='GET',token,data}={}){
 const response=await fetch(origin+path,{method,headers:{
  ...(token?{authorization:'Bearer '+token}:{}),...(data?{'content-type':'application/json'}:{}),
 },body:data?JSON.stringify(data):undefined});
 return {status:response.status,body:await response.json()};
}
async function login(email,password=process.env.DOP_QA_STAFF_PASSWORD){
 const {status,body}=await request('/auth/login',{method:'POST',data:{
  email,password,
 }});
 assert.equal(status,201,JSON.stringify(body));return body.accessToken;
}
const [owner,manager]=await Promise.all([
 login(process.env.DOP_QA_STAFF_EMAIL),login(process.env.DOP_QA_SECOND_STAFF_EMAIL,process.env.DOP_QA_SECOND_STAFF_PASSWORD),
]);
const payload={fileHash,row:2,mode:'create',product:{name,category:'drinks',price:6000,initialStock:13}};
const apply=(data,token=owner)=>request(route,{method:'POST',token,data});

assert.equal((await request(route,{method:'POST',data:payload})).status,401);
assert.equal((await apply({...payload,fileHash:'invalid'})).status,400);
const both=await Promise.all([apply(payload),apply(payload,manager)]);
for(const item of both) assert.equal(item.status,201,JSON.stringify(item.body));
assert.equal(new Set(both.map(item=>item.body.id)).size,1);
assert.deepEqual(both.map(item=>item.body.replayed).sort(),[false,true]);
const id=both[0].body.id;
const list=async()=> (await request('/admin/products',{token:owner})).body;
assert.equal((await list()).filter(item=>item.name===name).length,1);
assert.equal((await list()).find(item=>item.id===id).inventory.quantity,13);
assert.equal((await apply({...payload,product:{...payload.product,initialStock:99}},manager)).status,409);
const update={fileHash,row:3,mode:'update',product:{id,name:name+' updated',category:'drinks',price:6300}};
assert.deepEqual((await apply(update)).body,{id,replayed:false});
const manual=await request('/admin/products/'+id,{method:'PATCH',token:owner,data:{
 name:name+' newest',category:'drinks',active:true,price:6550,
}});
assert.equal(manual.status,200);
assert.deepEqual((await apply(update,manager)).body,{id,replayed:true});
const current=(await list()).find(item=>item.id===id);
assert.equal(current.name,name+' newest');
assert.equal(current.price,6550);
assert.equal(current.inventory.quantity,13);
// An Excel preview may predate an archive. Editing its row must not restock or reactivate it.
const detail=()=>request('/products/'+id);
assert.equal((await detail()).body.price,6550);
assert.equal((await request('/admin/products/'+id,{method:'DELETE',token:owner})).status,200);
assert.equal((await detail()).status,404);
const stale={...update,row:5,product:{...update.product,price:7100,active:true}};
assert.equal((await apply({...stale,product:{...stale.product,initialStock:99}},manager)).status,400);
assert.equal((await apply(stale,manager)).status,201);
const hidden=(await list()).find(item=>item.id===id);
assert.equal(hidden.active,false);
assert.equal(hidden.inventory.quantity,13);
assert.equal(hidden.price,7100);
assert.equal((await detail()).status,404);
assert.equal((await request('/admin/products/'+id,{method:'PATCH',token:owner,
 data:{name:hidden.name,category:hidden.category,price:hidden.price,active:true}})).status,200);
const visible=await detail();
assert.equal(visible.status,200);
assert.equal(visible.body.price,7100);
assert.equal(visible.body.costPrice,undefined);
console.log('PASS archived SKU stays hidden after Excel edit, stock preserved, explicit reactivation and public price');
const broken={...payload,row:4,product:{...payload.product,name:name+' correction',category:'not-a-category'}};
assert.equal((await apply(broken)).status,400);
const corrected=await apply({...broken,product:{...broken.product,category:'drinks'}});
assert.equal(corrected.status,201,JSON.stringify(corrected.body));
assert.equal(corrected.body.replayed,false);
assert.notEqual(corrected.body.id,id);
console.log('PASS: parallel cross-admin application allocates one SKU and stock; payload conflict, replay after newer edits, and rolled-back retry verified.');

// A category remains in use even when its only SKU is hidden.
const categoryId='qa-'+fileHash.slice(0,10);
const categoryPath='/admin/categories/'+categoryId;
const categoryName=async()=> (await request('/categories')).body.find(row=>row.id===categoryId)?.name;
const createCategory=key=>request('/admin/categories',{method:'POST',token:owner,data:{id:key,name}});
assert.equal((await createCategory(categoryId)).status,201);
assert.equal((await createCategory(categoryId)).status,409);
assert.equal(await categoryName(),name);
assert.equal((await request(categoryPath,{method:'PATCH',token:owner,data:{name:name+' renamed'}})).status,200);
assert.equal(await categoryName(),name+' renamed');
const move=category=>request('/admin/products/'+id,{method:'PATCH',token:owner,
 data:{name:hidden.name,category,price:hidden.price,active:true}});
const remove=()=>request(categoryPath,{method:'DELETE',token:owner});
assert.equal((await move(categoryId)).status,200);
assert.equal((await detail()).body.category,categoryId);
assert.equal((await remove()).status,409);
assert.equal((await request('/admin/products/'+id,{method:'DELETE',token:owner})).status,200);
assert.equal((await remove()).status,409);
assert.equal((await move('drinks')).status,200);
assert.equal((await remove()).status,200);
assert.equal(await categoryName(),undefined);
assert.equal((await move(categoryId)).status,400);
assert.equal((await detail()).body.category,'drinks');
console.log('PASS category rename, public detail, active and hidden SKU guards, deletion and stale assignment');
assert.equal((await createCategory(' all ')).status,400);
console.log('PASS reserved V1 all-products filter cannot become a category');
