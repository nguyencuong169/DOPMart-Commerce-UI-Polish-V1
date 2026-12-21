// Opt-in only. Requires a disposable loopback PostgreSQL and matching running Nest API.
// Never run against the operational database.
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { Client } from 'pg';
assert.equal(process.env.DOP_CLASSIFIEDS_FIXTURE, '1');
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_[a-z0-9_]+$/);
const base = new URL(process.env.DOP_CLASSIFIEDS_API);
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.pathname.replace(/\/$/, ''), '/api');
const route = '/commerce/classifieds';
const db = new Client({connectionString:database.href});
await db.connect();
const {rows:[marker]} = await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
assert.equal(marker.name, database.pathname.slice(1));
assert.equal(marker.marker, 'DOP Mart disposable demo database');
async function call(token, path=route, method='GET', body) {
 const response=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,data:await response.json().catch(()=>null)};
}
async function ok(token,path,method,body){
 const result=await call(token,path,method,body);assert.ok(result.status>=200&&result.status<300,JSON.stringify(result));return result.data;
}
async function customer(){
 const c={name:'QA classifieds',email:randomUUID()+'@example.test',password:'Fixture-'+randomUUID()};
 await ok(null,'/customer/register','POST',c);
 return (await ok(null,'/customer/login','POST',c)).token;
}
try {
 // Verify the API actually uses the selected disposable DB before any API write.
 const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
 assert.ok(seed,'use a db:setup QA database');
 const probe=randomBytes(32).toString('base64url'), hash=createHash('sha256').update(probe).digest('hex');
 await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
 try {
  assert.equal((await ok(probe,'/commerce/profile')).id,seed.id,'API must point to the marked QA DB');
 } finally {
  await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);
 }
 const a=await customer(), b=await customer(), c=await customer();
 assert.equal((await call(null)).status,401);
 assert.equal((await call('invalid')).status,401);
 const draft={type:'Cần bán',title:'QA '+randomUUID(),body:'Test listing',contact:'QA desk',requestId:randomUUID()};
 assert.equal((await call(a,route,'POST',{...draft,ownerId:'forged'})).status,400);
 assert.equal((await call(a,route,'POST',{...draft,title:'a'.repeat(71)})).status,400);
 const before=Date.now();
 const [p,duplicate]=await Promise.all([ok(a,route,'POST',draft),ok(a,route,'POST',draft)]);
 assert.equal(p.id,duplicate.id);
 assert.equal(p.until-p.created,7*86400000);
 assert.ok(p.created>=before-1000&&p.created<=Date.now()+1000);
 const item=route+'/'+p.id;
 const fromB=(await ok(b,route)).entries.find(x=>x.id===p.id);
 assert.equal(fromB.own,false);assert.equal(fromB.ownerId,undefined);
 assert.equal((await ok(b,route)).mine.some(x=>x.id===p.id),false);
 const update={type:'Cần bán',title:'Updated '+draft.title,body:draft.body,contact:draft.contact,version:1};
 for(const [path,method,body] of [[item,'PATCH',update],[item+'/finish','POST',{version:1}],[item+'/renew','POST',{version:1}],[item+'/delete','POST',{version:1}]])
  assert.equal((await call(b,path,method,body)).status,404);
 // Social layer: like toggles per person, comments are short, notify the poster and can be removed by author or poster.
 let liked=await ok(b,item+'/like','POST');assert.deepEqual(liked,{liked:true,likeCount:1});
 liked=await ok(c,item+'/like','POST');assert.equal(liked.likeCount,2);
 liked=await ok(b,item+'/like','POST');assert.deepEqual(liked,{liked:false,likeCount:1});
 const social=(await ok(c,route)).entries.find(x=>x.id===p.id);
 assert.equal(social.liked,true);assert.equal(social.likeCount,1);assert.equal(social.commentCount,0);assert.equal(typeof social.author,'string');
 assert.equal((await call(b,item+'/comments','POST',{body:' '})).status,400);
 assert.equal((await call(b,item+'/comments','POST',{body:'x',authorId:'forged'})).status,400);
 assert.equal((await call(null,item+'/like','POST')).status,401);
 const reply=await ok(b,item+'/comments','POST',{body:'Mình lấy nhé'});
 assert.equal(reply.own,true);assert.equal((await ok(c,item+'/comments')).comments[0].own,false);
 assert.equal((await ok(a,route)).mine.find(x=>x.id===p.id).commentCount,1);
 assert.equal((await call(c,item+'/comments/'+reply.id+'/delete','POST')).status,404);
 await ok(a,item+'/comments/'+reply.id+'/delete','POST');
 assert.equal((await ok(a,item+'/comments')).comments.length,0);
 assert.equal((await call(b,item+'/comments/'+reply.id+'/delete','POST')).status,404);
 assert.equal((await call(a,item+'/report','POST',{reason:'Tin trùng lặp'})).status,404);
 assert.equal((await call(b,item+'/report','POST',{reason:'bogus'})).status,400);
 await Promise.all([ok(b,item+'/report','POST',{reason:'Tin trùng lặp'}),ok(b,item+'/report','POST',{reason:'Tin trùng lặp'})]);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 assert.equal((await ok(b,route)).hiddenCount,1);
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),true);
 assert.equal((await call(b,'/admin/classifieds/reports')).status,401);
 await ok(b,route+'/restore','POST');
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),true);
 const {rows:[report]}=await db.query('SELECT count(*)::int AS count FROM "ClassifiedReport" WHERE "postId"=$1 AND "hiddenAt" IS NULL',[p.id]);
 assert.equal(report.count,1);
 // Concurrent edits have a single winner.
 const edits=await Promise.all([call(a,item,'PATCH',update),call(a,item,'PATCH',{...update,title:'Other update'})]);
 assert.deepEqual(edits.map(x=>x.status).sort(),[200,409]);
 let mine=(await ok(a,route)).mine.find(x=>x.id===p.id);
 assert.equal(mine.until,p.until,'edit must not renew');
 assert.equal((await call(a,item+'/renew','POST',{version:mine.version})).status,409,'cannot renew active');
 await ok(a,item+'/finish','POST',{version:mine.version});
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),false);
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.ok(mine.expired);
 await ok(a,item+'/renew','POST',{version:mine.version});
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),true);
 // Simulate server time passing using only the disposable fixture row.
 await db.query('UPDATE "ClassifiedPost" SET "createdAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'8 days\', "expiresAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'1 second\' WHERE id=$1',[p.id]);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.ok(mine.expired);
 await ok(a,item+'/renew','POST',{version:mine.version});
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.equal(mine.expired,false);
 await ok(a,item+'/delete','POST',{version:mine.version});
 assert.equal((await ok(a,route)).mine.some(x=>x.id===p.id),false);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 const {rows:[deleted]}=await db.query('SELECT "deletedAt" FROM "ClassifiedPost" WHERE id=$1',[p.id]);assert.ok(deleted.deletedAt);
 const {rows:[reports]}=await db.query('SELECT count(*)::int AS count FROM "ClassifiedReport" WHERE "postId"=$1',[p.id]);assert.equal(reports.count,1);
 await ok(a,'/commerce/logout','POST');assert.equal((await call(a)).status,401);
 // PostgreSQL stores Prisma timestamps without timezone; use UTC explicitly.
 const expiredSession=await db.query('UPDATE "CustomerSession" SET "expiresAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'1 minute\' WHERE hash=$1',[createHash('sha256').update(c).digest('hex')]);
 assert.equal(expiredSession.rowCount,1);
 assert.equal((await call(c)).status,401,'expired customer session');
 if(process.env.DOP_CLASSIFIEDS_ADMIN_EMAIL && process.env.DOP_CLASSIFIEDS_ADMIN_PASSWORD){
  const admin=await ok(null,'/auth/login','POST',{email:process.env.DOP_CLASSIFIEDS_ADMIN_EMAIL,password:process.env.DOP_CLASSIFIEDS_ADMIN_PASSWORD});
  const review=await ok(admin.accessToken,'/admin/classifieds/reports?page=1');
  assert.ok(review.some(r=>r.postId===p.id&&r.reason==='Tin trùng lặp'));
 } else console.log('Authorized staff report review not tested (optional QA staff credentials absent).');
 console.log('Classifieds PostgreSQL integration: passed');
} finally { await db.end(); }
