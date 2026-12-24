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
const broken={...payload,row:4,product:{...payload.product,name:name+' correction',category:'not-a-category'}};
assert.equal((await apply(broken)).status,400);
const corrected=await apply({...broken,product:{...broken.product,category:'drinks'}});
assert.equal(corrected.status,201,JSON.stringify(corrected.body));
assert.equal(corrected.body.replayed,false);
assert.notEqual(corrected.body.id,id);
console.log('PASS: parallel cross-admin application allocates one SKU and stock; payload conflict, replay after newer edits, and rolled-back retry verified.');
