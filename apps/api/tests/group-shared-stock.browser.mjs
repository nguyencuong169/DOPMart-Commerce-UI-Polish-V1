// GROUP-02: real browser/API/PostgreSQL on a fresh guarded guest fixture.
// The race barrier forwards both real PUTs, and the SSE reader observer never edits bytes.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {Client} from 'pg';
import {chromium} from 'playwright';
import {expect as playwrightExpect} from '@playwright/test';
const expect=playwrightExpect.configure({timeout:15000});
const database=new URL(process.env.DATABASE_URL), api=process.env.DOP_GUEST_API, site='http://127.0.0.1:5173';
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');assert.equal(database.protocol,'postgresql:');assert.equal(database.search,'');assert.equal(api,'http://127.0.0.1:3000/api');assert.equal(database.hostname,'127.0.0.1');assert.match(database.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
const db=new Client({connectionString:database.href});
const sql=async(q,args=[]) => (await db.query(q,args)).rows;
const sku='GUEST-QA', single='guest-unit', pack='group02-six', groups='/commerce/group-orders';
async function call(path,method='GET',body,token){const r=await fetch(api+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()}}
async function ok(...args){const r=await call(...args);assert.ok(r.status>=200&&r.status<300,args[0]+': '+r.status+' '+JSON.stringify(r.data));return r.data}
async function customer(name){const email=randomUUID()+'@example.test',password='qa-'+randomUUID();await ok('/customer/register','POST',{name,email,password});const {token}=await ok('/customer/login','POST',{email,password});const [{id}]=await sql('SELECT id FROM "Customer" WHERE email=$1',[email]);return {name,id,token}}
let browser;
const shots=process.env.DOP_GROUP02_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const capture=async(pages,label)=>{if(shots)for(const {c,p} of pages)await p.screenshot({path:join(shots,label+'-'+c.name.replace(/ /g,'-')+'.png'),animations:'disabled'})};
await db.connect();
try {
 const [marker]=await sql('SELECT current_database() AS name,(SELECT count(*)::int FROM "Staff" WHERE id=\'qa-staff\' AND email=$1) AS staff',[process.env.DOP_GUEST_STAFF_EMAIL]);assert.equal(marker.name,database.pathname.slice(1));assert.equal(marker.staff,1);
 const staff=(await ok('/auth/login','POST',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD})).accessToken;
 await sql('INSERT INTO "ProductUnit"(id,"productId",name,multiplier,price,"sortOrder") VALUES($1,$2,\'Lốc 6 lon\',6,65000,1)',[pack,sku]);
 const stock=()=>sql('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[sku]).then(r=>r[0]);
 const adjust=async quantity=>ok('/admin/inventory/'+sku+'/movements','POST',{delta:quantity-(await stock()).quantity,reason:'GROUP-02 QA'},staff);
 await adjust(20);
 const offer=await ok('/admin/combos','POST',{name:'Combo GROUP-02',comboPrice:22000,items:[{productId:sku,qty:1},{productId:'GUEST-OTHER',qty:1}]},staff), combo='combo:'+offer.id;
 const a=await customer('Minh QA'),b=await customer('Linh QA');
 for(const c of [a,b])await ok('/commerce/cart/GUEST-OTHER','PUT',{quantity:1},c.token);
 const personal=()=>sql('SELECT "customerId","productId","unitId",quantity FROM "CartItem" WHERE "customerId"=ANY($1) ORDER BY "customerId","productId","unitId"',[[a.id,b.id]]);
 const personalBefore=await personal(),ordersBefore=await sql('SELECT count(*)::int AS n FROM "Order"');
 const personalApi=async()=>Promise.all([a,b].map(async c=>(await ok('/commerce/cart','GET',undefined,c.token)).map(x=>[x.productId,x.unitId??'',x.quantity])));
 const personalApiBefore=await personalApi();
 const room=await ok(groups,'POST',{name:'GROUP-02 tranh chấp tồn kho',durationMinutes:30,key:randomUUID()},a.token), roomPath=groups+'/'+room.id;
 await ok(groups+'/join','POST',{inviteCode:room.inviteCode},b.token);
 const set=(c,p,u,q)=>ok(roomPath+'/items/'+encodeURIComponent(p),'PUT',{quantity:q,unitId:u},c.token);
 await set(a,sku,pack,1);await set(b,sku,pack,1);await set(a,sku,single,1);await set(b,combo,'',1);
 const rows=()=>sql('SELECT m."customerId",i."productId",i."unitId",i.quantity FROM "GroupOrderItem" i JOIN "GroupOrderMember" m ON m.id=i."memberId" WHERE i."groupId"=$1 ORDER BY m."customerId",i."productId",i."unitId"',[room.id]);
 const revision=()=>sql('SELECT revision,status FROM "GroupOrder" WHERE id=$1',[room.id]).then(r=>r[0]);
 const qty=(r,c,p=sku,u=pack)=>r.find(x=>x.customerId===c.id&&x.productId===p&&x.unitId===u)?.quantity??0;
 const demand=r=>r.reduce((s,x)=>s+x.quantity*(x.productId===combo?1:x.productId===sku?(x.unitId===pack?6:1):0),0);
 const verify=async()=>{const r=await rows();for(const c of [a,b]){const g=await ok(roomPath,'GET',undefined,c.token);assert.equal(g.status,'OPEN');assert.equal(g.revision,(await revision()).revision);for(const member of g.members)for(const line of member.items)assert.equal(line.quantity,qty(r,{id:member.customerId},line.productId,line.unitId??''));assert.equal(g.members.flatMap(m=>m.items).length,r.length)}assert.deepEqual(await personal(),personalBefore);assert.deepEqual(await personalApi(),personalApiBefore);assert.deepEqual(await sql('SELECT count(*)::int AS n FROM "Order"'),ordersBefore);assert.equal((await stock()).reservedQuantity,0);return r};
 const initial=await verify();assert.equal(demand(initial),14);
 const rev0=(await revision()).revision;
 browser=await chromium.launch({headless:true,executablePath:process.env.DOP_GUEST_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 const pages=[],errors=[],writes=[],personalWrites=[];
 for(const [c,viewport] of [[a,{width:1440,height:900}],[b,{width:390,height:844}]]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce',locale:'vi-VN'});
  await context.addInitScript(({token,roomPath,inviteCode})=>{
   localStorage.setItem('dop_customer_access_token',token);
   window.__group02Trace=[];
   document.addEventListener('visibilitychange',()=>window.__group02Trace.push({kind:'visibility',state:document.visibilityState,t:performance.now()}));
   const nativeFetch=window.fetch.bind(window);
   window.fetch=async function(input,init){
    const path=new URL(typeof input==='string'?input:input.url,location.href).pathname;
    if(path==='/api/commerce/group-orders/invite/'+inviteCode&&(init?.method??'GET')==='GET')window.__group02Trace.push({kind:'GET',t:performance.now()});
    const response=await nativeFetch(input,init);
    if(path==='/api'+roomPath+'/events'&&response.ok&&response.body){
      const original=response.body.getReader.bind(response.body);
      response.body.getReader=(...args)=>{
        const reader=original(...args), read=reader.read.bind(reader), decoder=new TextDecoder();let buffer='';
        reader.read=async (...params)=>{const result=await read(...params);if(result.value){buffer+=decoder.decode(result.value,{stream:true});let match;while((match=/\r?\n\r?\n/.exec(buffer))){const frame=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);const data=frame.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');if(data){try{window.__group02Trace.push({kind:JSON.parse(data).kind,t:performance.now()})}catch{}}}}return result};return reader
      };
    }
    return response
   }
  },{token:c.token,roomPath,inviteCode:room.inviteCode});
  const p=await context.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.method()==='PUT'&&r.url().includes(roomPath+'/items/'))writes.push({name:c.name,body:r.postDataJSON()});if(['PUT','POST','PATCH','DELETE'].includes(r.method())&&new URL(r.url()).pathname.startsWith('/api/commerce/cart'))personalWrites.push(r.method())});
  await p.goto(site+'/group-order/'+room.inviteCode+'?ui=v1',{waitUntil:'domcontentloaded'});
  const row=p.locator('.gs-own-member .gs-line').filter({has:p.getByText('Lốc 6 lon',{exact:true})});
  const plus=row.getByRole('button',{name:/^Tăng số lượng/}),minus=row.getByRole('button',{name:/^Giảm số lượng/});
  await expect(plus).toBeEnabled();await expect(row.locator('output')).toHaveText('1');
  await expect.poll(()=>p.evaluate(()=>window.__group02Trace.some(x=>x.kind==='sync'||x.kind==='heartbeat'))).toBeTruthy();
  pages.push({c,p,row,plus,minus});
 }
 // Hold real network writes only until both authorized click requests are present, then forward without altering either.
 let release;const barrier=new Promise(r=>release=r);let arrived=0;
 const pattern='**/api'+roomPath+'/items/'+sku;
 for(const {p} of pages)await p.route(pattern,async route=>{if(route.request().method()!=='PUT')return route.continue();if(++arrived===2)release();let timer;try{await Promise.race([barrier,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('Both real writes did not dispatch')),10000)})]);await route.continue()}finally{clearTimeout(timer)}});
 const responses=await Promise.all(pages.map(async x=>{const [r]=await Promise.all([x.p.waitForResponse(r=>r.url().endsWith(roomPath+'/items/'+sku)&&r.request().method()==='PUT'),x.plus.click()]);return {x,status:r.status(),body:await r.json()}}));
 for(const {p} of pages)await p.unroute(pattern);
 assert.equal(arrived,2);assert.equal(writes.length,2);assert.deepEqual(writes.map(w=>w.body),[{unitId:pack,quantity:2,expectedQuantity:1},{unitId:pack,quantity:2,expectedQuantity:1}]);
 assert.equal(responses.filter(r=>r.status>=200&&r.status<300).length,1);assert.equal(responses.filter(r=>r.status===409).length,1);
 const winner=responses.find(r=>r.status<300).x,loser=responses.find(r=>r.status===409).x;
 const after=await verify();assert.equal(demand(after),20);assert.equal(qty(after,winner.c),2);assert.equal(qty(after,loser.c),1);assert.equal((await revision()).revision,rev0+1);assert.deepEqual(await stock(),{quantity:20,reservedQuantity:0});
 for(const x of pages){await expect(x.row.locator('output')).toHaveText(String(qty(after,x.c)));await expect(x.plus).toBeDisabled();}
 await capture(pages,'race');
 // A separate intentional stale increase proves the stock validator, not just serialization.
 const full=await call(roomPath+'/items/'+sku,'PUT',{unitId:pack,quantity:2,expectedQuantity:1},loser.c.token);
 assert.equal(full.status,409);assert.equal(full.data.code,'INSUFFICIENT_STOCK');assert.deepEqual(await verify(),after);assert.equal((await revision()).revision,rev0+1);
 console.log('PASS race: two real PUTs, statuses',responses.map(r=>r.status),'one revision, physical demand 14→20, no reserve or personal mutation');
 // Keep other browser idle; actual native SSE chunk is observed before its ensuing read.
 assert.equal(await loser.p.evaluate(()=>document.visibilityState),'visible');
 const peerTraceBefore=await loser.p.evaluate(()=>window.__group02Trace.length);
 const [reduced]=await Promise.all([winner.p.waitForResponse(r=>r.url().endsWith(roomPath+'/items/'+sku)&&r.request().method()==='PUT'),winner.minus.click()]);assert.ok(reduced.ok());
 await expect(loser.plus).toBeEnabled();
 const trace=await loser.p.evaluate(n=>window.__group02Trace.slice(n),peerTraceBefore);
 const sync=trace.findIndex(x=>x.kind==='sync'),read=trace.findIndex(x=>x.kind==='GET');
 assert.ok(sync>=0&&read>sync,JSON.stringify(trace));assert.equal(trace.some(x=>x.kind==='visibility'),false,JSON.stringify(trace));assert.equal(await loser.p.evaluate(()=>document.visibilityState),'visible');assert.equal(writes.length,3);
 assert.equal(demand(await verify()),14);
 await capture(pages,'sync');
 console.log('PASS live idle peer: native SSE sync → GET → + enabled',JSON.stringify(trace.slice(0,8)));
 await winner.plus.click();await expect(winner.row.locator('output')).toHaveText('2');assert.equal(demand(await verify()),20);
 await adjust(8); // admin reduces physical stock beneath selected demand; reopening page reads actual stock.
 for(const x of pages){await x.p.reload({waitUntil:'domcontentloaded'});await expect(x.row.locator('output')).toHaveText(x===winner?'2':'1');await expect(x.plus).toBeDisabled();}
 await expect(winner.minus).toBeEnabled();await winner.minus.click();await expect(winner.row.locator('output')).toHaveText('1');assert.equal(demand(await verify()),14);
 console.log('PASS decrement while shortage remains: demand 20→14, stock 8');
 // Remove a whole pack via exact decrement to zero while inventory is insufficient.
 const comboRow=pages[1].p.locator('.gs-own-member .gs-line').filter({has:pages[1].p.getByText('Combo GROUP-02',{exact:true})});
 await expect(comboRow.getByRole('button',{name:/^Xóa /})).toBeEnabled();
 await comboRow.getByRole('button',{name:/^Xóa /}).click();await expect(comboRow).toHaveCount(0);
 assert.equal(demand(await verify()),13); // combo component shares the same physical stock.
 const packRemove=pages[0].row.getByRole('button',{name:/^Xóa /});
 await expect(packRemove).toBeEnabled();
 const [removed]=await Promise.all([pages[0].p.waitForResponse(r=>r.url().endsWith(roomPath+'/items/'+sku)&&r.request().method()==='PUT'),packRemove.click()]);assert.ok(removed.ok());
 assert.equal(removed.request().postDataJSON().quantity,0);await expect(pages[0].row).toHaveCount(0);
 assert.equal(demand(await verify()),7);await expect(pages[1].plus).toBeDisabled();
 const one=pages[0].p.locator('.gs-own-member .gs-line').filter({has:pages[0].p.getByText('Lon',{exact:true})}).filter({has:pages[0].p.getByText('Red Bull 250ml',{exact:true})});
 await expect(one.getByRole('button',{name:/^Xóa /})).toBeEnabled();
 await one.getByRole('button',{name:/^Xóa /}).click();await expect(one).toHaveCount(0);
 assert.equal(demand(await verify()),6);assert.deepEqual(await stock(),{quantity:8,reservedQuantity:0});assert.deepEqual(errors,[]);assert.deepEqual(personalWrites,[]);
 await capture(pages,'shortage-recovered');
 console.log('PASS shortage 14 selected / 8 on hand: remove combo, exact pack and single, 6 selected, no cart/order/reserve mutation, 0 JS errors');
}finally{await browser?.close();await db.end()}
