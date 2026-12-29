// Run against the disposable guest-checkout fixture, with an optional second
// API process connected to the same DB. No production configuration is accepted.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {randomToken,digest} from '../dist/src/security.js';

const url=new URL(process.env.DATABASE_URL), base=new URL(process.env.DOP_SECURITY_API);
const streamBase=new URL(process.env.DOP_REALTIME_STREAM_API??base);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(url.search,'');
for(const endpoint of [base,streamBase])assert.equal(endpoint.hostname,'127.0.0.1');
const db=new PrismaClient(), controllers=[];
const sku='GUEST-QA',unit='guest-unit',prefix='/commerce';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function account(){
  const row=await db.customer.create({data:{name:'QA realtime',email:randomUUID()+'@example.invalid'}});
  const token=randomToken(),second=randomToken();
  for(const key of [token,second])await db.customerSession.create({data:{hash:digest(key),customerId:row.id,expiresAt:new Date(Date.now()+3600000)}});
  return {id:row.id,token,second};
}
async function request(path,token,{method='GET',body,status=method==='POST'?201:200}={}){
  const r=await fetch(base.href.replace(/\/$/,'')+prefix+path,{
    method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})
  });
  assert.equal(r.status,status,method+' '+path);
  return r.json();
}
async function listen(path,token){
  const controller=new AbortController();controllers.push(controller);
  const r=await fetch(streamBase.href.replace(/\/$/,'')+prefix+path,{
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)]),
    headers:{Authorization:'Bearer '+token,Accept:'text/event-stream'}
  });
  assert.equal(r.status,200);
  const reader=r.body.getReader(),decoder=new TextDecoder(),counts=new Map();
  let pending='',closed=false;
  void(async()=>{
    try{
      while(true){
        const {value,done}=await reader.read();if(done)break;
        pending+=decoder.decode(value,{stream:true}).replaceAll('\r','');
        const frames=pending.split('\n\n');pending=frames.pop();
        for(const frame of frames){
          const data=frame.split('\n').find(line=>line.startsWith('data:'));
          if(data){const kind=JSON.parse(data.slice(5)).kind;counts.set(kind,(counts.get(kind)??0)+1);}
        }
      }
    }catch{}finally{closed=true;}
  })();
  const count=kind=>counts.get(kind)??0;
  const until=async check=>{const end=Date.now()+2500;while(!check()&&Date.now()<end)await pause(20);assert.ok(check(),path+' did not reconcile');};
  await until(()=>count('sync')>0);
  return {count,until,closed:()=>closed,close:()=>controller.abort()};
}
try{
  const a=await account(),b=await account();
  const x=await listen('/notifications/events',a.token),y=await listen('/notifications/events',a.second),z=await listen('/notifications/events',b.token);
  async function change(kind,write){
    const before=[x.count(kind),y.count(kind),z.count(kind)];
    await write();
    await Promise.all([x.until(()=>x.count(kind)>before[0]),y.until(()=>y.count(kind)>before[1])]);
    await pause(80);assert.equal(z.count(kind),before[2],'signal leaked to another account');
  }
  await change('customer-preferences',()=>Promise.all([
    request('/notification-preferences',a.token,{method:'PATCH',body:{news:true}}),
    request('/notification-preferences',a.second,{method:'PATCH',body:{promotions:true}})
  ]));
  assert.deepEqual(await request('/notification-preferences',a.second),{news:true,promotions:true});
  assert.deepEqual(await request('/notification-preferences',b.token),{news:false,promotions:false});
  const code='QA-'+randomUUID().slice(0,8).toUpperCase();
  await db.promotion.create({data:{code,kind:'fixed',value:1000,minimum:0,quantityLimit:20,active:true}});
  const store=await db.partnerStore.create({data:{id:'qa-'+randomUUID(),name:'QA partner',ownerCustomerId:b.id}});
  const voucher=await db.partnerVoucher.create({data:{partnerStoreId:store.id,code,kind:'fixed',value:1000,minimum:0,quantityLimit:20,active:true}});
  for(const path of ['/saved-vouchers/'+code,'/saved-partner-vouchers/'+voucher.id]){
    await change('customer-wallet',()=>request(path,a.token,{method:'PUT'}));
    const saved=x.count('customer-wallet');
    await request(path,a.second,{method:'PUT'});await pause(150);
    assert.equal(x.count('customer-wallet'),saved,'existing save should not emit duplicate change');
    await change('customer-wallet',()=>request(path,a.second,{method:'DELETE'}));
  }
  await change('customer-cart',()=>request('/cart/'+sku,a.token,{method:'PUT',body:{quantity:2,unitId:unit}}));
  const key={requestId:randomUUID(),productId:sku,unitId:unit,unitMultiplier:1,quantity:2};
  await change('customer-cart',()=>request('/cart/claim',a.second,{method:'POST',body:key}));
  const old=x.count('customer-cart');
  assert.equal((await request('/cart/claim',a.token,{method:'POST',body:key})).replayed,true);
  await pause(150);assert.equal(x.count('customer-cart'),old);
  await request('/cart/'+sku,a.token,{method:'PUT',body:{quantity:3,unitId:unit,expectedQuantity:2},status:409});
  assert.equal((await request('/cart',a.second)).find(item=>item.productId===sku).quantity,4);
  const group=await request('/group-orders',a.token,{method:'POST',body:{name:'QA realtime',durationMinutes:30}});
  const joined=await request('/group-orders/join',b.token,{method:'POST',body:{inviteCode:group.inviteCode}});
  const aGroup=await listen('/group-orders/'+group.id+'/events',a.token),bGroup=await listen('/group-orders/'+group.id+'/events',b.token);
  const prev=[aGroup.count('sync'),bGroup.count('sync')];
  await request('/group-orders/'+group.id+'/items/'+sku,b.token,{method:'PUT',body:{unitId:unit,quantity:1}});
  await Promise.all([aGroup.until(()=>aGroup.count('sync')>prev[0]),bGroup.until(()=>bGroup.count('sync')>prev[1])]);
  const member=joined.members.find(row=>row.customerId===b.id);
  await request('/group-orders/'+group.id+'/members/'+member.id,a.token,{method:'DELETE'});
  await bGroup.until(bGroup.closed);
  await request('/group-orders/'+group.id,b.token,{status:403});
  await request('/group-orders/'+group.id+'/items/'+sku,b.token,{method:'PUT',body:{unitId:unit,quantity:1},status:403});
  assert.equal((await request('/profile',b.token)).id,b.id);
  await request('/logout',a.token,{method:'POST'});
  await request('/profile',a.token,{status:401});
  assert.equal((await request('/profile',a.second)).id,a.id);
  console.log('PASS scoped preferences, DOP/partner wallet, cart and group invalidation; replay and stale write guards; membership 403 vs session 401');
}finally{for(const controller of controllers)controller.abort();await db.$disconnect();}
