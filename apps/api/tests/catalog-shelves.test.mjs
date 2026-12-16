import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogShelf } from '../src/catalog-shelves.ts';
import { assertDemoTarget } from '../prisma/demo-target.ts';

const ranks=new Map([['p',2]]);
const base={id:'p',isNew:false,price:10000,oldPrice:null,units:[],inventory:{quantity:5,reservedQuantity:0}};
test('sales order ranks are independent of Featured; a SKU appears on at most one home shelf', () => {
 assert.deepEqual(catalogShelf(base,ranks),{homeShelf:'best',bestSellerRank:2});
 assert.equal(catalogShelf({...base,isNew:true},ranks).homeShelf,'new');
 assert.equal(catalogShelf({...base,isNew:true,oldPrice:11000},ranks).homeShelf,'sale');
 assert.equal(catalogShelf({...base,inventory:{quantity:5,reservedQuantity:5}},ranks).homeShelf,null);
});
test('pack-only discounts do not make the single-unit card a sale', () => {
 const pack={id:'pack',multiplier:4,price:35000,oldPrice:40000,sortOrder:0,isDefault:true};
 const single={id:'single',multiplier:1,price:10000,oldPrice:null,sortOrder:1,isDefault:false};
 assert.equal(catalogShelf({...base,price:35000,oldPrice:40000,units:[pack,single]},ranks).homeShelf,'best');
 assert.equal(catalogShelf({...base,units:[pack]},ranks).homeShelf,'sale');
});
test('demo DB guard refuses live-looking, remote, shadow and overridden targets', () => {
 assert.equal(assertDemoTarget('postgres://u:p@localhost:5432/dopmart_demo?schema=public'),'dopmart_demo');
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
