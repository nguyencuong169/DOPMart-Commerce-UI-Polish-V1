import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planRebuy, type RebuyProduct, type RebuyOrder } from '../src/domain/rebuy.ts'
import { createLiveCommerce } from '../src/services/liveCommerce.ts'

const box={id:'box',name:'Hộp',multiplier:1,price:7000,isDefault:true}
const pack={id:'pack',name:'Lốc 4',multiplier:4,price:27000}
const milk:RebuyProduct={id:'milk',name:'Sữa',unit:'Hộp',price:7000,units:[box,pack],inventory:{quantity:8,availableQuantity:4}}
const cake:RebuyProduct={id:'cake',name:'Bánh',unit:'Gói',price:8000,inventory:{quantity:10}}
const combo:RebuyProduct={id:'combo:c',name:'Bữa xế',price:14000,inventory:{quantity:4},comboItems:[{productId:'milk',qty:1},{productId:'cake',qty:1}]}
const products=[milk,cake,combo]
const old:RebuyOrder={items:[
 {productId:'milk',unitId:'pack',unitName:'Lốc 4',unitMultiplier:4,quantity:1,unitPrice:23000},
 {productId:'milk',unitId:'box',unitMultiplier:1,quantity:1,sourceComboId:'c'},
 {productId:'former-cake',unitMultiplier:1,quantity:1,sourceComboId:'c'},
],combos:[{comboId:'c',quantity:1,name:'Bữa xế',unitPrice:13000}]}
test('reorder defaults to the exact standalone pack and requires an explicit combo choice',()=>{
 const p=planRebuy(old,products,[])
 assert.equal(p.lines.length,2)
 assert.deepEqual(p.chosen.map(r=>r.unitId),['pack'])
 assert.equal(p.subtotal,27000)
 assert.match(p.lines[0]!.comparison,/đã thay đổi/)
 assert.deepEqual(p.lines[0]!.components.map(r=>r.productId),['milk','cake'])
 const both=new Set(p.lines.map(r=>r.key))
 assert.deepEqual(planRebuy(old,products,[],both).conflicts,['Sữa'])
 assert.equal(planRebuy(old,products,[],new Set([p.lines[0]!.key])).subtotal,14000)
})
test('a changed multiplier and a legacy combo without provenance do not add standalone guesses',()=>{
 const six={...milk,units:[box,{...pack,multiplier:6,price:40000}]}
 assert.match(planRebuy(old,[six,cake,combo],[]).lines[1]!.reason,/Không còn đúng quy cách/)
 const legacy={...old,items:old.items!.map(({sourceComboId,...i})=>i)}
 const p=planRebuy(legacy,products,[])
 assert.equal(p.chosen.length,0)
 assert.match(p.lines[0]!.comparison,/Không đủ dữ liệu/)
 assert.ok(p.lines.slice(1).every(r=>r.reason.includes('không xác định')))
})
test('existing combos consume the same base stock as a standalone pack',()=>{
 const p=planRebuy(old,products,[{productId:'combo:c',unitId:'',quantity:1}])
 assert.deepEqual(p.conflicts,['Sữa'])
 const before=planRebuy(old,[{...milk,inventory:{quantity:8}},cake,combo],[])
 assert.notEqual(before.signature,p.signature)
})
test('split accounting lines are compared by physical units, not allocated prices',()=>{
 const o={...old,items:[
  {productId:'milk',unitId:'box',unitMultiplier:1,quantity:1,sourceComboId:'c',unitPrice:6700},
  {productId:'milk',unitId:'box',unitMultiplier:1,quantity:1,sourceComboId:'c',unitPrice:6701},
  {productId:'cake',unitMultiplier:1,quantity:2,sourceComboId:'c',unitPrice:7200},
 ],combos:[{comboId:'c',name:'Bữa xế',quantity:2,unitPrice:14000}]}
 assert.match(planRebuy(o,products,[]).lines[0]!.comparison,/khớp đơn cũ/)
})
test('reorder only writes personal exact line and never retries an uncertain PUT',async()=>{
 const calls:string[]=[]
 let token='seller-a'
 const storage={getItem:()=>token} as unknown as Storage
 const req=(async(url:string,init:RequestInit)=>{
  calls.push(init.method+' '+url)
  if(init.method==='PUT'){
   assert.deepEqual(JSON.parse(init.body as string),{unitId:'pack',quantity:1})
   throw new Error('connection lost')
  }
  return Response.json([])
 }) as typeof fetch
 const api=createLiveCommerce('/api',storage,req)
 const row=planRebuy(old,products,[]).chosen[0]!
 assert.equal(await api.addRebuyLine(token,row,()=>true),'unknown')
 assert.deepEqual(calls,['GET /api/commerce/cart','PUT /api/commerce/cart/milk'])
 token='seller-b'
 assert.equal(await api.addRebuyLine('seller-a',row,()=>true),'stopped')
 assert.equal(await api.addRebuyLine('seller-b',row,()=>false),'stopped')
 assert.equal(calls.length,2)
})
