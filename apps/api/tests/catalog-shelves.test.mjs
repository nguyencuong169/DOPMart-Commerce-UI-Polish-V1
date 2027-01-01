import assert from 'node:assert/strict';
import test from 'node:test';
import { assignCatalogShelves, catalogShelf } from '../src/catalog-shelves.ts';
import { assertDemoTarget, assertExperienceTarget } from '../prisma/demo-target.ts';

const ranks=new Map([['p',2]]);
const OLD=new Date(Date.now()-90*864e5),FRESH=new Date(Date.now()-3*864e5);
const base={id:'p',createdAt:OLD,price:10000,oldPrice:null,units:[],inventory:{quantity:5,reservedQuantity:0}};
test('New follows the creation date, Featured and Best follow delivered sales; a SKU appears on at most one home shelf', () => {
 assert.deepEqual(catalogShelf(base,ranks),{homeShelf:'best',bestSellerRank:2,salesRank:2,isNew:false,isFeatured:true});
 assert.equal(catalogShelf(base,new Map([['p',6]])).isFeatured,false);
 assert.equal(catalogShelf(base,new Map()).isFeatured,false);
 assert.equal(catalogShelf({...base,createdAt:FRESH,oldPrice:11000},ranks).salesRank,2,'a sale or new product keeps its real sales rank');
 assert.equal(catalogShelf(base,new Map()).salesRank,null);
 assert.equal(catalogShelf({...base,createdAt:new Date(Date.now()-15*864e5)},ranks).isNew,false);
 assert.equal(catalogShelf({...base,createdAt:new Date(Date.now()-13*864e5)},ranks).isNew,true);
 assert.equal(catalogShelf({...base,createdAt:FRESH},ranks).homeShelf,'new');
 assert.equal(catalogShelf({...base,createdAt:FRESH,oldPrice:11000},ranks).homeShelf,'sale');
 assert.equal(catalogShelf({...base,inventory:{quantity:5,reservedQuantity:5}},ranks).homeShelf,null);
});
test('pack-only discounts do not make the single-unit card a sale', () => {
 const pack={id:'pack',multiplier:4,price:35000,oldPrice:40000,sortOrder:0,isDefault:true};
 const single={id:'single',multiplier:1,price:10000,oldPrice:null,sortOrder:1,isDefault:false};
 assert.equal(catalogShelf({...base,price:35000,oldPrice:40000,units:[pack,single]},ranks).homeShelf,'best');
 assert.equal(catalogShelf({...base,units:[pack]},ranks).homeShelf,'sale');
});
test('assignCatalogShelves fills 6 DOP Best Seller and 6 DOP Hot items excluding displayed DOP New on a fresh DB', () => {
 const now = new Date('2026-12-23T08:00:00Z');
 const products = Array.from({ length: 16 }, (_, i) => ({
  id: `sku-${String(i + 1).padStart(2, '0')}`,
  createdAt: now,
  price: 10000,
  oldPrice: null,
  units: [],
  inventory: { quantity: 5, reservedQuantity: 0 },
 }));
 const shelves = assignCatalogShelves(products, new Map(), now, '2026-12-23');
 const newItems = products.filter(p => shelves.get(p.id)?.homeShelf === 'new').slice(0, 6).map(p => p.id);
 const bestItems = products.filter(p => shelves.get(p.id)?.homeShelf === 'best').map(p => p.id);
 const hotItems = products.filter(p => shelves.get(p.id)?.isFeatured).map(p => p.id);

 assert.equal(newItems.length, 6);
 assert.equal(bestItems.length, 6);
 assert.equal(hotItems.length, 6);
 for (const id of bestItems) assert.ok(!newItems.includes(id), `DOP Best Seller ${id} must not duplicate DOP New`);
 for (const id of hotItems) assert.ok(!newItems.includes(id), `DOP Hot ${id} must not duplicate DOP New`);
});
test('assignCatalogShelves prioritizes real sales stats and fills remaining slots up to 6 without overwriting DOP Deals or picking sold-out items', () => {
 const now = new Date('2026-12-23T08:00:00Z');
 const products = [
  ...Array.from({ length: 6 }, (_, i) => ({
   id: `new-${i + 1}`,
   createdAt: now,
   price: 10000,
   oldPrice: null,
   units: [],
   inventory: { quantity: 5, reservedQuantity: 0 },
  })),
  { id: 'deal-1', createdAt: OLD, price: 8000, oldPrice: 10000, units: [], inventory: { quantity: 5, reservedQuantity: 0 } },
  { id: 'sold-out', createdAt: OLD, price: 10000, oldPrice: null, units: [], inventory: { quantity: 0, reservedQuantity: 0 } },
  ...Array.from({ length: 8 }, (_, i) => ({
   id: `old-${i + 1}`,
   createdAt: OLD,
   price: 10000,
   oldPrice: null,
   units: [],
   inventory: { quantity: 5, reservedQuantity: 0 },
  })),
 ];
 const partialRanks = new Map([['old-7', 1], ['old-8', 2]]);
 const shelves = assignCatalogShelves(products, partialRanks, now, '2026-12-23');
 const bestItems = products
  .filter(p => shelves.get(p.id)?.homeShelf === 'best')
  .sort((a, b) => (shelves.get(a.id)?.bestSellerRank ?? 99) - (shelves.get(b.id)?.bestSellerRank ?? 99))
  .map(p => p.id);
 const hotItems = products.filter(p => shelves.get(p.id)?.isFeatured).map(p => p.id);

 assert.equal(shelves.get('deal-1')?.homeShelf, 'sale');
 assert.equal(shelves.get('sold-out')?.homeShelf, null);
 assert.equal(shelves.get('sold-out')?.isFeatured, false);
 assert.equal(bestItems.length, 6);
 assert.deepEqual(bestItems.slice(0, 2), ['old-7', 'old-8']);
 assert.equal(hotItems.length, 6);
 assert.ok(hotItems.includes('old-7') && hotItems.includes('old-8'));
 for (const id of [...bestItems, ...hotItems]) assert.ok(!id.startsWith('new-'), `${id} must not overlap DOP New`);
});
test('demo DB guard refuses live-looking, remote, shadow and overridden targets', () => {
 assert.equal(assertDemoTarget('postgres://u:p@localhost:5432/dopmart_demo?schema=public'),'dopmart_demo');
 assert.equal(assertDemoTarget('postgres://u:p@localhost:5432/dopmart-local?schema=public'),'dopmart-local');
 assert.throws(()=>assertDemoTarget('postgres://u:p@localhost/dopmart-production'));
 assert.throws(()=>assertDemoTarget('postgres://u:p@example.com/dopmart-local'));
 assert.equal(assertDemoTarget('postgres://u:p@127.0.0.1/dopmart_qa'),'dopmart_qa');
 for (const value of ['postgres://u:p@localhost/dopmart','postgres://u:p@localhost/dopmart_local','postgres://u:p@localhost/other_demo',
  'postgres://u:p@localhost/dopmart_demo?schema=public&schema=private',
 'postgres://u:p@example.com/dopmart_demo',
  'postgres://u:p@localhost/dopmart_demo?schema=other','postgres://u:p@localhost/dopmart_demo?host=other',
  'postgres://u:p@localhost/dopmart_demolition','https://localhost/dopmart_demo','postgres://u:p@localhost/dopmart_demo_'.padEnd(95,'a')])
  assert.throws(()=>assertDemoTarget(value));
});

test('only an exact, explicitly confirmed local dopmart can bypass the demo name', () => {
 const local='postgres://u:p@127.0.0.1:5432/dopmart?schema=public';
 assert.equal(assertDemoTarget(local,'dopmart'),'dopmart');
 for (const confirmation of [undefined,'true','DOPMART','dopmart_demo']) assert.throws(()=>assertDemoTarget(local,confirmation));
 for (const unsafe of [local.replace('127.0.0.1','example.com'),local.replace('public','private'),
  local.replace('/dopmart?','/dopmart_demo?'),local.replace('/dopmart?','/dopmart_backup?')]) {
  assert.throws(()=>assertDemoTarget(unsafe,'dopmart'));
 }
});

test('experience seed only accepts isolated loopback names, never production or an ordinary QA database', () => {
 for (const db of ['dopmart_test_experience','dopmart_demo_experience','dopmart_qa_experience','dopmart-local']) {
  assert.equal(assertExperienceTarget('postgres://u:p@127.0.0.1:5432/'+db+'?schema=public'),db);
 }
 for (const db of ['dopmart-production','dopmart','dopmart_qa','dopmart_demo','dopmart_test_experience_backup']) {
  assert.throws(()=>assertExperienceTarget('postgres://u:p@localhost/'+db));
 }
 assert.throws(()=>assertExperienceTarget('postgres://u:p@remote.example/dopmart_demo_experience'));
 assert.throws(()=>assertExperienceTarget('postgres://u:p@localhost/dopmart_demo_experience?host=remote.example'));
});
