// Explicit disposable PostgreSQL + local Nest instance required.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Client } from 'pg';

assert.equal(process.env.DOP_SELLER_FIXTURE, '1');
const api = new URL(process.env.DOP_SELLER_API), database = new URL(process.env.DATABASE_URL);
assert.equal(api.hostname, '127.0.0.1');
assert.equal(database.hostname, '127.0.0.1');
assert.match(api.pathname, /^\/api\/?$/);
assert.match(database.pathname, /^\/dopmart_qa_[a-z0-9_]+$/);
const db = new Client({ connectionString: database.href });
const email = process.env.DOP_SELLER_ADMIN_EMAIL, password = process.env.DOP_SELLER_ADMIN_PASSWORD;
assert.ok(email && password, 'Requires fixture staff credentials');
const id = 'qa-admin-' + randomUUID().slice(0,8);
const call = async (path,{method='GET',token,body,status}={}) => {
  const response = await fetch(api.href.replace(/\/$/,'')+path, {
    method, headers: {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body: body===undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  if(status === undefined) assert.ok(response.ok,path+': '+JSON.stringify(payload));
  else assert.equal(response.status,status,path+': '+JSON.stringify(payload));
  return payload;
};

await db.connect();
try {
  const {rows:[marker]} = await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1));
  assert.equal(marker.marker,'DOP Mart disposable demo database');
  const { rows:[seed] } = await db.query('SELECT id FROM "Customer" LIMIT 1');
  assert.ok(seed);
  const proof = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(proof).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+30000)]);
  try { assert.equal((await call('/commerce/profile',{token:proof})).id,seed.id,'API must use marked fixture'); }
  finally { await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]); }

  const {accessToken:staff} = await call('/auth/login',{method:'POST',body:{email,password}});
  const input = { name: 'QA Marketplace Monitor', email:id+'@test.example', password:'fixture-'+randomUUID() };
  const { id: ownerId } = await call('/customer/register',{method:'POST',body:input});
  const {token:seller} = await call('/customer/login',{method:'POST',body:input});
  await call('/admin/partner-stores/revenue',{token:seller,status:401});
  await call('/admin/partner-stores/revenue?period=earlier',{token:staff,status:400});
  const privateContact = 'Only review '+id;
  await call('/seller/register',{token:seller,method:'POST',body:{id,name:'QA revenue '+id,operationsContact:privateContact}});
  assert.equal((await call('/admin/partner-stores',{token:staff})).find(s=>s.id===id).operationsContact,privateContact);
  assert.equal((await call('/partner-stores')).some(s=>s.id===id),false);
  await call('/admin/partner-stores/'+id+'/status',{token:staff,method:'PATCH',body:{status:'ACTIVE'},status:409});
  await call('/admin/partner-stores/'+id+'/status',{token:staff,method:'PATCH',body:{status:'PAUSED',expectedStatus:'PENDING'},status:400});
  const approved = await call('/admin/partner-stores/'+id+'/status',{token:staff,method:'PATCH',body:{status:'ACTIVE',expectedStatus:'PENDING'}});
  assert.equal(approved.status,'ACTIVE');
  assert.equal(approved.selfManaged,true);
  assert.equal((await call('/partner-stores/'+id)).operationsContact,undefined);
  await call('/admin/partner-stores/'+id,{token:staff,method:'PATCH',body:{name:'Not Admin editable'},status:409});
  await call('/admin/partner-stores/'+id,{token:staff,method:'DELETE',status:409});
  const listing = {name:'QA managed sku',category:'drinks',unit:'Lon',price:15000,active:true};
  const sku = await call('/seller/products',{token:seller,method:'POST',body:listing});
  const products = await call('/admin/products',{token:staff});
  assert.ok(products.length>0);
  assert.ok(products.every(p=>p.id!==sku.id),'owned items must not show in DOP inventory');
  await call('/admin/products',{token:staff,method:'POST',body:{...listing,partnerStoreId:id},status:409});
  await call('/admin/products/'+sku.id,{token:staff,method:'PATCH',body:listing,status:409});
  await call('/admin/products/'+sku.id,{token:staff,method:'DELETE',status:409});
  await call('/admin/products/'+sku.id+'/images',{token:staff,method:'DELETE',status:409});
  await call('/admin/inventory/'+sku.id+'/movements',{token:staff,method:'POST',body:{delta:10,reason:'Cannot adjust owned shop'},status:409});
  await call('/admin/inventory/receipts',{token:staff,method:'POST',body:{
    reference:id,supplierName:'Fixture',items:[{productId:sku.id,quantity:1,unitCost:9000}],
  },status:400});
  await call('/admin/combos',{token:staff,method:'POST',body:{
    name:'QA reject mixed SKU',items:[{productId:sku.id,qty:1},{productId:products[0].id,qty:1}],comboPrice:20000,
  },status:409});

  const {rows:[inventory]}=await db.query('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[sku.id]);
  assert.deepEqual(inventory,{quantity:0,reservedQuantity:0});
  assert.equal((await db.query('SELECT price FROM "Product" WHERE id=$1',[sku.id])).rows[0].price,15000);
  // Compare exact persisted financial states without mocking the aggregation.
  const now = new Date(), earlier = new Date(now.getTime()-40*86400000), future = new Date(now.getTime()+86400000);
  async function insert(suffix,store,status,completedAt,managedBySeller,sellerName=id) {
    const orderId = id+'-'+suffix;
    await db.query('INSERT INTO "Order"(id,"customerId",total,address,phone) VALUES($1,$2,43000,$3,$4)',[orderId, ownerId, 'private address sample', '12345678']);
    await db.query(`INSERT INTO "SellerOrder"(id,"orderId","sellerKey","partnerStoreId","sellerName","managedBySeller",status,subtotal,"shippingFee",discount,total,"completedAt")
      VALUES($1,$2,$3,$4,$5,$6,$7,50000,3000,10000,43000,($8::timestamptz AT TIME ZONE 'UTC'))`,[orderId+'part',orderId,'store-'+id,store,sellerName,managedBySeller,status,completedAt]);
  }
  await insert('completed',id,'completed',now,true);
  await insert('cancelled',id,'cancelled',now,true);
  await insert('shipping',id,'shipping',null,true);
  await insert('legacy',id,'completed',now,false);
  await insert('old',id,'completed',earlier,true);
  await insert('future',id,'completed',future,true);
  for(const period of ['today','week','month']){
    const report=await call('/admin/partner-stores/revenue?period='+period,{token:staff});
    const sale=report.rows.find(r=>r.partnerStoreId===id);
    assert.deepEqual(sale,{partnerStoreId:id,name:'QA revenue '+id,completedOrders:1,baseUnits:0,netMerchandiseRevenue:40000});
    assert.ok(!JSON.stringify(report).includes('private address sample'));
  }
  console.log('PASS individual admin approval, own-shop write blocks, immutable revenue net of own discount, delivery fee excluded.');
} finally { await db.end(); }
