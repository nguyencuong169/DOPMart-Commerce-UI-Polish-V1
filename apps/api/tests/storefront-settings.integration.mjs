// The existing isolated guest fixture supplies the disposable API database.
import assert from 'node:assert/strict';
import { Client } from 'pg';
import { hashPassword } from '../dist/src/security.js';

assert.equal(process.env.DOP_GUEST_FIXTURE, '1');
const dbUrl = new URL(process.env.DATABASE_URL);
const base = new URL(process.env.DOP_GUEST_API);
assert.equal(dbUrl.hostname, '127.0.0.1');
assert.match(dbUrl.pathname, /^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(base.hostname, '127.0.0.1');
const db = new Client({ connectionString: dbUrl.href });
const endpoint = '/admin/storefront-settings';
const publicPath = '/storefront/settings';
const email = 'qa-404-staff@example.test';
const password = 'QA-404-only-strong-password';
await db.connect();

async function req(path, token, method='GET', body, status=200) {
  const response = await fetch(base.href.replace(/\/$/,'')+path, {
    method, headers: { 'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {}) },
    body: body===undefined ? undefined : JSON.stringify(body),
  });
  const result=await response.json();
  assert.ok([status].flat().includes(response.status),method+' '+path+' '+response.status+' '+JSON.stringify(response.ok?{}:result));
  if (method==='GET' && path===publicPath) assert.match(response.headers.get('cache-control'), /no-store/);
  return { status:response.status, data:result };
}
try {
  await db.query('INSERT INTO "Staff" (id,email,name,role,"passwordHash",active) VALUES ($1,$2,$3,$4,$5,true)',
    ['qa-404-low',email,'QA 404 limited','SALES_STAFF',hashPassword(password)]);
  const login = async(email,password)=>(await req('/auth/login',null,'POST',{email,password},201)).data.accessToken;
  const admin = await login(process.env.DOP_GUEST_STAFF_EMAIL,process.env.DOP_GUEST_STAFF_PASSWORD);
  const denied = await login(email,password);
  const change = (notFoundDesign,revision,status=200) => req(endpoint,admin,'PATCH',{notFoundDesign,revision},status);
  assert.deepEqual((await req(publicPath)).data,{giftConcept:'break-club',notFoundDesign:'lac-quay'});
  assert.deepEqual((await req(endpoint,admin)).data,{giftConcept:'break-club',notFoundDesign:'lac-quay',revision:1});
  await req(endpoint,null,'GET',undefined,401);
  await req(endpoint,denied,'GET',undefined,403);
  await req(endpoint,denied,'PATCH',{notFoundDesign:'smart-recovery',revision:1},403);
  await req(publicPath,null,'PATCH',{notFoundDesign:'smart-recovery',revision:1},404);
  await change('invalid',1,400); await change('smart-recovery',0,400); await change('smart-recovery',1.5,400);
  const first=(await change('smart-recovery',1)).data;
  assert.deepEqual(first,{giftConcept:'break-club',notFoundDesign:'smart-recovery',revision:2});
  assert.deepEqual((await change('smart-recovery',1)).data,first);
  assert.deepEqual((await req(publicPath)).data,{giftConcept:'break-club',notFoundDesign:'smart-recovery'});
  await change('missing-snack',1,409);
  const results=await Promise.all([change('missing-snack',2,[200,409]),change('ai-snack-finder',2,[200,409])]);
  assert.equal(results.filter(x=>x.status===200).length,1);
  assert.equal(results.filter(x=>x.status===409).length,1);
  const winner=results.find(x=>x.status===200).data;
  assert.equal(winner.revision,3);
  assert.deepEqual((await req(publicPath)).data,{giftConcept:'break-club',notFoundDesign:winner.notFoundDesign});
  // Visit the other option then restore the specified default, not the prior revision.
  const next=winner.notFoundDesign==='missing-snack'?'ai-snack-finder':'missing-snack';
  assert.equal((await change(next,3)).data.revision,4);
  assert.deepEqual((await change('lac-quay',4)).data,{giftConcept:'break-club',notFoundDesign:'lac-quay',revision:5});
  const {rows:[row]}=await db.query('SELECT "notFoundDesign",revision FROM "StorefrontSettings" WHERE id=1');
  assert.deepEqual(row,{notFoundDesign:'lac-quay',revision:5});
  const {rows:[audit]}=await db.query("SELECT count(*)::int AS n FROM \"AuditLog\" WHERE action LIKE 'STOREFRONT_404:%'");
  assert.equal(audit.n,4);
  await assert.rejects(db.query('UPDATE "StorefrontSettings" SET "notFoundDesign"=$1 WHERE id=1',['invalid']),{code:'23514'});
  const setConcept=(giftConcept,revision,status=200)=>req(endpoint,admin,'PATCH',{notFoundDesign:'lac-quay',giftConcept,revision},status);
  await req(endpoint,denied,'PATCH',{notFoundDesign:'lac-quay',giftConcept:'hero-arena',revision:5},403);
  await setConcept('invalid',5,400);
  const hero=(await setConcept('hero-arena',5)).data;
  assert.deepEqual(hero,{notFoundDesign:'lac-quay',giftConcept:'hero-arena',revision:6});
  assert.deepEqual((await setConcept('hero-arena',5)).data,hero);
  await setConcept('break-club',5,409);
  assert.deepEqual((await req(publicPath)).data,{notFoundDesign:'lac-quay',giftConcept:'hero-arena'});
  const later=(await change('smart-recovery',6)).data;
  assert.equal(later.giftConcept,'hero-arena'); // older admin client must not reset the gift concept
  await req(endpoint,admin,'PATCH',{notFoundDesign:'lac-quay',giftConcept:'break-club',revision:7});
  assert.deepEqual((await req(publicPath)).data,{notFoundDesign:'lac-quay',giftConcept:'break-club'});
  await assert.rejects(db.query('UPDATE "StorefrontSettings" SET "giftConcept"=$1 WHERE id=1',['invalid']),{code:'23514'});
  const {rows:[giftAudit]}=await db.query("SELECT count(*)::int AS n FROM \"AuditLog\" WHERE action LIKE 'STOREFRONT_GIFT:%'");
  assert.equal(giftAudit.n,2);
  console.log('Storefront settings: default, public cache control, authorization, four variants, validation, retry, concurrent revision, persistence and audit PASS.');
} finally { await db.end(); }
