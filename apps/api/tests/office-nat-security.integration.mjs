// Disposable local QA only. Creates synthetic coworker accounts in a marked QA DB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {hashPassword} from '../src/security.ts';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_/);
assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(),endpoint=base.href.replace(/\/$/,'');
async function req(path,body,token,method=body===undefined?'GET':'POST'){
 const r=await fetch(endpoint+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,body:await r.json().catch(()=>null),retry:r.headers.get('retry-after')};
}
try{
 const [marker]=await db.$queryRaw`SELECT obj_description(to_regnamespace('public'),'pg_namespace') AS marker`;
 assert.equal(marker.marker,'DOP Mart disposable demo database');
 const password='qa-only-'+randomUUID(),passwordHash=hashPassword(password);
 const coworkers=await Promise.all(Array.from({length:25},(_,i)=>db.customer.create({data:{name:'QA coworker '+i,email:randomUUID()+'@example.invalid',passwordHash}})));
 const login=await Promise.all(coworkers.map(c=>req('/customer/login',{email:c.email,password})));
 assert.equal(login.filter(r=>r.status===201).length,25,JSON.stringify(login.map(r=>r.status)));
 // Every coworker can read independently behind the same loopback egress.
 const carts=await Promise.all(login.map(r=>req('/commerce/cart',undefined,r.body.token)));
 assert.equal(carts.filter(r=>r.status===200).length,25);
 const group=await req('/commerce/group-orders',{name:'QA office group',durationMinutes:30,key:randomUUID()},login[0].body.token);
 assert.ok(group.status<300);
 const joins=await Promise.all(login.slice(1,6).map(r=>req('/commerce/group-orders/join',{inviteCode:group.body.inviteCode},r.body.token)));
 // Collaborative serializable transactions can legitimately request retry, never a rate limit on a normal burst.
 assert.ok(joins.every(r=>r.status===201||r.status===409),JSON.stringify(joins.map(r=>r.status)));
 for(const r of login.slice(1,6)) assert.equal((await req('/commerce/group-orders/join',{inviteCode:group.body.inviteCode},r.body.token)).status,201);
 if(process.env.GROUP_MAX_MEMBERS==='6'){
  const full=await req('/commerce/group-orders/join',{inviteCode:group.body.inviteCode},login[6].body.token);
  assert.equal(full.status,409);assert.equal(full.body.code,'GROUP_MEMBER_LIMIT');
  assert.equal((await req('/commerce/group-orders/join',{inviteCode:group.body.inviteCode},login[1].body.token)).status,201);
 }
 const cannot=await req('/commerce/group-orders/'+group.body.id,undefined,login[24].body.token);
 assert.ok([401,403,404].includes(cannot.status),String(cannot.status));
 // A single account cannot exhaust every coworker's login allowance.
 const failures=[];
 for(let i=0;i<12;i++)failures.push(await req('/customer/login',{email:coworkers[0].email,password:'wrong-password'}));
 assert.ok(failures.some(r=>r.status===429));
 assert.equal((await req('/customer/login',{email:coworkers[1].email,password})).status,201);
 console.log('PASS 25 concurrent same-egress logins/carts, group creation/join, isolation and independent account throttling');
}finally{await db.$disconnect()}
