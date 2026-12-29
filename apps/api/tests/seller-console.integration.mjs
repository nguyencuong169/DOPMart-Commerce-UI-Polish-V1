// Opt-in only: API and PostgreSQL must point to the same marked disposable fixture.
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { Client } from 'pg';

assert.equal(process.env.DOP_SELLER_FIXTURE, '1');
const database = new URL(process.env.DATABASE_URL);
const base = new URL(process.env.DOP_SELLER_API);
assert.equal(database.hostname, '127.0.0.1');
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.pathname.replace(/\/$/, ''), '/api');
assert.match(database.pathname, /^\/dopmart_qa_[a-z0-9_]+$/);
const db = new Client({connectionString:database.href});
const uid = () => randomUUID().slice(0,8);
const email = () => uid()+'@seller.example.test';

async function call(token, path='/seller', method='GET', body) {
  const form = body instanceof FormData;
  const response = await fetch(base.href.replace(/\/$/, '')+path,{
    method, headers:{...(form ? {} : {'content-type':'application/json'}), ...(token ? {authorization:'Bearer '+token} : {})},
    body:body === undefined || form ? body : JSON.stringify(body),
  });
  return {status:response.status, data:await response.json().catch(()=>null)};
}
async function ok(...args) {
  const r=await call(...args);
  assert.ok(r.status>=200 && r.status<300, JSON.stringify(r));
  return r.data;
}
const check = async (status,...args) => {
  const r=await call(...args);
  assert.equal(r.status,status,JSON.stringify(r));
};
async function customer() {
  const input = {name:'Fixture Seller',email:email(),password:'QA-'+randomUUID()};
  const {id} = await ok(null,'/customer/register','POST',input);
  const {token} = await ok(null,'/customer/login','POST',input);
  return {id, token};
}
const reason = 'Nhập thử đã xác nhận';
const stock = (delta, expectedQuantity, expectedReservedQuantity, key=randomUUID()) => ({
  key, reason, delta, expectedQuantity, expectedReservedQuantity,
});
const product = {
  name:'QA Hot Snacks', category:'drinks', unit:'Lon', price:15000,
  units:[{name:'Lon',multiplier:1,price:15000},{name:'Lốc 3',multiplier:3,price:42000}],
  active:true,
};
const voucher = {code:'DOIGIAM',kind:'fixed',value:3000,minimum:10000,quantityLimit:2,active:true};
const image = () => {
  const form = new FormData();
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ZsAAAAASUVORK5CYII=', 'base64');
  form.append('file',new Blob([bytes],{type:'image/png'}),'poster.png');
  return form;
};

await db.connect();
try {
  const {rows:[marker]} = await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1));
  assert.equal(marker.marker,'DOP Mart disposable demo database');
  const {rows:[seed]} = await db.query('SELECT id FROM "Customer" LIMIT 1');
  assert.ok(seed,'Use a db:setup QA database');
  const probe = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(probe).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
  try { assert.equal((await ok(probe,'/commerce/profile')).id,seed.id,'API must point to this fixture'); }
  finally { await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]); }
  const a = await customer(), b = await customer();
  await check(401,null);
  await check(401,'invalid');
  assert.deepEqual(await ok(a.token),{store:null,products:[],vouchers:[]});
  const aProfile = {id:'qa-quay-'+uid(),name:'QA Quầy A', operationsContact:'private-'+uid()};
  const bProfile = {id:'qa-quay-'+uid(),name:'QA Quầy B', operationsContact:'private-'+uid()};
  await check(400,a.token,'/seller/register','POST',{...aProfile,status:'ACTIVE'});
  await check(400,a.token,'/seller/register','POST',{...aProfile,ownerCustomerId:b.id});
  assert.equal((await ok(a.token,'/seller/register','POST',aProfile)).status,'PENDING');
  await ok(b.token,'/seller/register','POST',bProfile);
  await check(409,a.token,'/seller/register','POST',{...aProfile,id:'qa-quay-'+uid()});
  await check(404,null,'/partner-stores/'+aProfile.id);
  await check(403,a.token,'/seller/products','POST',product);
  await check(403,a.token,'/seller/vouchers','POST',voucher);
  await check(400,a.token,'/seller/profile','PATCH',{status:'ACTIVE'});
  assert.equal((await ok(a.token,'/seller/profile','PATCH',{tagline:'Draft A'})).tagline,'Draft A');
  await check(400,a.token,'/seller/profile','PATCH',{ownerPaused:'true'});
  const explicitlyPaused = await ok(a.token,'/seller/profile','PATCH',{ownerPaused:true});
  assert.equal(explicitlyPaused.status,'PENDING');
  assert.equal(explicitlyPaused.ownerPaused,true);
  await ok(a.token,'/seller/profile','PATCH',{ownerPaused:false});

  // Activate through Admin when QA credentials are available.
  const adminEmail=process.env.DOP_SELLER_ADMIN_EMAIL, adminPassword=process.env.DOP_SELLER_ADMIN_PASSWORD;
  let accessToken;
  if (adminEmail && adminPassword) {
    ({accessToken} = await ok(null,'/auth/login','POST',{email:adminEmail,password:adminPassword}));
    await check(409,accessToken,'/admin/partner-stores/'+aProfile.id+'/status','PATCH',{status:'ACTIVE'});
    await check(400,accessToken,'/admin/partner-stores/'+aProfile.id+'/status','PATCH',{status:'PAUSED',expectedStatus:'PENDING'});
    await check(401,a.token,'/admin/partner-stores/'+aProfile.id+'/status','PATCH',{status:'ACTIVE'});
    for (const id of [aProfile.id,bProfile.id])
      await ok(accessToken,'/admin/partner-stores/'+id+'/status','PATCH',{status:'ACTIVE',expectedStatus:'PENDING'});
  } else {
    await db.query('UPDATE "PartnerStore" SET status=\'ACTIVE\' WHERE id=ANY($1::text[])',[[aProfile.id,bProfile.id]]);
    console.log('Admin activation NOT RUN: credentials absent; fixture approval via SQL only.');
  }
  const approved = await ok(null,'/partner-stores/'+aProfile.id);
  assert.equal(approved.operationsContact,undefined);
  assert.equal(approved.ownerCustomerId,undefined);
  const logo = await ok(a.token,'/seller/logo','POST',image());
  assert.match(logo.logoPath,/^uploads\/products\//);
  const made = await ok(a.token,'/seller/products','POST',product);
  const {id} = made;
  const path = '/seller/products/'+id;
  if(process.env.DOP_SELLER_CURRENT_SCHEMA==='1'){
    await ok(a.token,'/seller/profile','PATCH',{ownerPaused:true});
    if (accessToken) {
      const route = '/admin/partner-stores/'+aProfile.id+'/status';
      const results = await Promise.all(['PAUSED','ARCHIVED'].map(status =>
        call(accessToken,route,'PATCH',{status,expectedStatus:'ACTIVE'})));
      assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
      const winner = results.find(r=>r.status===200).data.status;
      assert.equal((await ok(a.token)).store.status,winner);
      const reopened = await ok(accessToken,route,'PATCH',{status:'ACTIVE',expectedStatus:winner});
      assert.equal(reopened.status,'ACTIVE');
      assert.equal(reopened.isOpenNow,false);
      assert.equal(reopened.availability,'paused');
      assert.equal((await ok(a.token)).store.ownerPaused,true);
      console.log('PASS concurrent admin updates return 200/409 and reactivation preserves owner pause');
    }
    assert.equal((await ok(null,'/partner-stores/'+aProfile.id)).isOpenNow,false);
    assert.equal((await ok(null,'/products/'+id)).inventory.availableQuantity,0);
    await ok(a.token,'/seller/profile','PATCH',{ownerPaused:false});
    assert.equal((await ok(null,'/partner-stores/'+aProfile.id)).isOpenNow,true);
  }
  assert.equal(made.partnerStoreId,aProfile.id);
  assert.equal(made.inventory.quantity,0);
  await check(400,a.token,path,'PATCH',{quantity:17});
  await check(400,a.token,path,'PATCH',{partnerStoreId:bProfile.id});
  await check(404,b.token,path,'PATCH',{price:1});
  await check(404,b.token,path+'/stock','POST',stock(1,0,0));
  await check(404,b.token,path+'/image','POST',image());
  const firstCover=(await ok(a.token,path+'/image','POST',image())).imagePath;
  assert.equal(firstCover,'uploads/products/'+id+'/cover.png');
  assert.equal((await ok(a.token,path+'/image','POST',image())).imagePath,firstCover);
  await check(404,b.token,path+'/image','POST',image());
  const coverResponse=await fetch(new URL('/'+firstCover,base));
  assert.equal(coverResponse.status,200);
  assert.equal(coverResponse.headers.get('cache-control'),'no-store');
  const upload = await ok(null,'/products/'+id);
  assert.equal(upload.imagePath,upload.units.find(u=>u.isDefault).imagePath);
  assert.equal(upload.partnerStore.id,aProfile.id);
  assert.equal(upload.partnerStore.operationsContact,undefined);
  assert.equal(upload.costPrice,undefined);

  const request=stock(12,0,0);
  const retries=await Promise.all([ok(a.token,path+'/stock','POST',request),ok(a.token,path+'/stock','POST',request)]);
  assert.deepEqual(retries.map(r=>r.replay).sort(),[false,true]);
  assert.ok(retries.every(r=>r.quantity===12 && r.availableQuantity===12));
  await check(409,a.token,path+'/stock','POST',{...request,delta:13});
  await check(409,a.token,path+'/stock','POST',stock(2,0,0));
  const {rows:[movements]} = await db.query('SELECT count(*)::int AS count FROM "StockMovement" WHERE "productId"=$1',[id]);
  assert.equal(movements.count,1,'only one movement for replayed request');
  await db.query('UPDATE "Inventory" SET "reservedQuantity"=3 WHERE "productId"=$1',[id]);
  await check(409,a.token,path+'/stock','POST',stock(-10,12,3));
  const adjusted = await ok(a.token,path+'/stock','POST',stock(-9,12,3));
  assert.equal(adjusted.quantity,3);
  assert.equal(adjusted.reservedQuantity,3);
  assert.equal(adjusted.availableQuantity,0);
  assert.equal((await ok(a.token)).products.find(p=>p.id===id).price,15000);
  const patched = await ok(a.token,path,'PATCH',{price:15500});
  assert.deepEqual(patched.units.map(u=>u.id),made.units.map(u=>u.id));
  assert.equal(patched.units[0].price,15500);
  assert.equal(patched.inventory.quantity,3);
  const unitPatch = made.units.map(({id,name,multiplier,price})=>({id,name,multiplier,price}));
  unitPatch[1].multiplier=5;
  await check(409,a.token,path,'PATCH',{units:unitPatch});
  await check(409,a.token,path,'PATCH',{units:unitPatch.slice(0,1)});
  assert.equal((await ok(a.token)).products.find(p=>p.id===id).price,15500);

  const av=await ok(a.token,'/seller/vouchers','POST',voucher);
  const bv=await ok(b.token,'/seller/vouchers','POST',voucher);
  assert.notEqual(av.id,bv.id);
  assert.equal(av.code,bv.code,'same code remains local to each quầy');
  await check(409,a.token,'/seller/vouchers','POST',voucher);
  await check(404,b.token,'/seller/vouchers/'+av.id,'PATCH',{active:false});
  await check(400,a.token,'/seller/vouchers/'+av.id,'PATCH',{code:'NEW'});
  await check(400,a.token,'/seller/vouchers/'+av.id,'PATCH',{startsAt:'2026-02-30T03:00:00+07:00'});
  await check(400,a.token,'/seller/vouchers/'+av.id,'PATCH',{startsAt:'2030-01-03T00:00:00+07:00',endsAt:'2030-01-02T00:00:00+07:00'});
  assert.equal((await ok(a.token,'/seller/vouchers/'+av.id,'PATCH',{active:false})).active,false);
  // The exact V1 reviewed form: independent fields merge, coupled price/pack
  // edits and same-field conflicts are atomic; older clients may still PATCH.
  const profileForm = ({name,tagline,description,contactInfo,operationsContact,dailyHours,ownerPaused}) =>
    ({name,tagline,description,contactInfo,operationsContact:operationsContact??'',dailyHours:dailyHours??'',ownerPaused});
  const ps = profileForm((await ok(a.token)).store);
  await ok(a.token,'/seller/profile','PATCH',{name:'QA đổi tên',ownerPaused:true});
  const merged = await ok(a.token,'/seller/profile','PATCH',{...ps,operationsContact:'QA liên hệ mới',expected:ps});
  assert.equal(merged.name,'QA đổi tên');
  assert.equal(merged.ownerPaused,true);
  assert.equal(merged.operationsContact,'QA liên hệ mới');
  const conflict = await call(a.token,'/seller/profile','PATCH',{...ps,name:'QA tên xung đột',tagline:'Không được lưu',expected:ps});
  assert.equal(conflict.status,409);
  assert.equal(conflict.data.code,'SELLER_EDIT_CHANGED');
  assert.equal((await ok(a.token)).store.tagline,ps.tagline);
  await check(400,a.token,'/seller/profile','PATCH',{...ps,expected:{name:ps.name}});
  await ok(a.token,'/seller/profile','PATCH',{...profileForm(merged),ownerPaused:false,expected:profileForm(merged)});
  console.log('PASS reviewed seller profile preserves name + pause; rejects conflicting field atomically');
  const productForm = ({name,category,unit,price,oldPrice,desc,brand,active,units}) =>
    ({name,category,unit,price,oldPrice:oldPrice??null,description:desc??'',brand:brand??'',active,
      units:units.map(({id,name,multiplier,price,oldPrice,isDefault})=>({id,name,multiplier,price,oldPrice:oldPrice??null,isDefault}))});
  const pp = productForm((await ok(a.token)).products.find(row=>row.id===id));
  await ok(a.token,path,'PATCH',{price:17000,active:false});
  const pd={...pp,description:'Mô tả đã sửa'};
  const kept = await ok(a.token,path,'PATCH',{...pd,expected:pp});
  assert.equal(kept.price,17000);assert.equal(kept.units[0].price,17000);
  assert.equal(kept.active,false);assert.equal(kept.desc,pd.description);
  const replay=await ok(a.token,path,'PATCH',{...pd,expected:pp});
  assert.equal(replay.desc,pd.description);
  const stalePricing=await call(a.token,path,'PATCH',{...pp,price:18000,
    units:pp.units.map(row=>row.multiplier===1?{...row,price:18000}:row),brand:'Không được lưu',expected:pp});
  assert.equal(stalePricing.status,409);assert.equal(stalePricing.data.code,'SELLER_EDIT_CHANGED');
  assert.equal((await ok(a.token)).products.find(row=>row.id===id).brand,pp.brand);
  const fresh=productForm(kept);
  const updated=await ok(a.token,path,'PATCH',{...fresh,price:18000,
    units:[...fresh.units.map(row=>row.multiplier===1?{...row,price:18000}:row),{name:'Lốc 6',multiplier:6,price:100000,isDefault:false}],expected:fresh});
  assert.equal(updated.price,18000);assert.equal(updated.units.length,3);
  assert.equal(updated.inventory.quantity,3);
  console.log('PASS reviewed product preserves price/state/stock; rejects stale pricing and allows reviewed new pack');
  const voucherForm = ({kind,value,minimum,quantityLimit,accountLimit,active,startsAt,endsAt}) =>
    ({kind,value,minimum,quantityLimit,accountLimit,active,startsAt,endsAt});
  await ok(a.token,'/seller/vouchers/'+av.id,'PATCH',{active:true});
  const vp = voucherForm((await ok(a.token)).vouchers.find(row=>row.id===av.id));
  await ok(a.token,'/seller/vouchers/'+av.id,'PATCH',{active:false});
  const keptVoucher=await ok(a.token,'/seller/vouchers/'+av.id,'PATCH',{...vp,value:4000,expected:vp});
  assert.equal(keptVoucher.active,false);assert.equal(keptVoucher.value,4000);
  const staleVoucher=await call(a.token,'/seller/vouchers/'+av.id,'PATCH',{...vp,value:5000,minimum:13000,expected:vp});
  assert.equal(staleVoucher.status,409);assert.equal(staleVoucher.data.code,'SELLER_EDIT_CHANGED');
  assert.equal((await ok(a.token)).vouchers.find(row=>row.id===av.id).minimum,vp.minimum);
  await check(400,a.token,'/seller/vouchers/'+av.id,'PATCH',{...vp,expected:{...vp,active:'false'}});
  console.log('PASS reviewed voucher preserves disabled state; rejects stale benefit change atomically');
  assert.deepEqual((await ok(b.token)).products,[]);
  assert.equal((await ok(b.token)).vouchers[0].active,true);
  if (accessToken) {
    await ok(accessToken,'/admin/partner-stores/'+bProfile.id+'/status','PATCH',{status:'ARCHIVED',expectedStatus:'ACTIVE'});
    await check(403,b.token,'/seller/products','POST',product);
    await check(403,b.token,'/seller/vouchers/'+bv.id,'PATCH',{active:false});
    const archived = await ok(b.token);
    assert.equal(archived.store.status,'ARCHIVED');
    assert.deepEqual(archived.products,[]);
    assert.equal(archived.vouchers[0].active,true);
    await check(404,null,'/partner-stores/'+bProfile.id);
    console.log('PASS archived shop refuses product creation and voucher edits without changing data');
  }
  console.log('Seller console API + PostgreSQL: shop scope, pending approval, images, one stock movement, stock holds, sale units, voucher scope passed.');
} finally { await db.end(); }
