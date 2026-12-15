import { test } from 'node:test'
import assert from 'node:assert/strict'
import { queuePart, decidePart, renewSession, reviewOrder, recentValue, groupCheckoutStage } from '../src/domain/workflows.ts'
import { decodeSession, type Group, type Order } from '../src/domain/session.ts'
import { allocations, total } from '../src/domain/cart.ts'
import { itemFor } from '../src/domain/catalog.ts'
const team=():Group=>({id:'first',name:'An',active:0,voucher:'',members:[{name:'An',items:{8:2}}]})
const part={name:'Bảo',who:'guest',revision:1,items:{2:1}}
test('Approval is durable and revisions cannot be replayed',()=>{
 const g=team()
 assert.ok(queuePart(g,part));assert.ok(!queuePart(g,part))
 assert.equal(g.members.length,1)
 const copy=decodeSession(JSON.parse(JSON.stringify({group:g}))).group!
 assert.ok(decidePart(copy,part,true));assert.equal(copy.members.length,2)
 assert.ok(!decidePart(copy,part,true));assert.ok(!queuePart(copy,part))
 assert.ok(queuePart(copy,{...part,revision:2}))
 assert.ok(decidePart(copy,{...part,revision:2},false))
 assert.ok(!queuePart(copy,{...part,revision:2}))
 assert.equal(copy.members.length,2)
})
test('Renew a group session and retain the project',()=>{
 const g=team()
 queuePart(g,part);renewSession(g,'new-session')
 assert.equal(g.projectId,'first');assert.equal(g.id,'new-session')
 assert.deepEqual(g.queue,[]);assert.deepEqual(g.members[0].items,{})
})
test('A locked group cannot accept pending parts',()=>{
 const g=team()
 queuePart(g,part);g.locked=true
 assert.equal(decidePart(g,part,true),false)
 assert.equal(queuePart(g,{...part,revision:2}),false)
})
test('Reorder omits missing products, checks prices and limits count',()=>{
 const order={splits:[{lines:[{id:'8',unit:itemFor(8).unit,price:1,n:2,name:'Classic'},
 {id:'404',n:1,name:'Unavailable'}]}]} as Order
 const result=reviewOrder(order,{8:98})
 assert.deepEqual(result.quantities,{8:1})
 assert.equal(result.notes.length,3)
})
test('Suggestions deduplicate and stay bounded',()=>{
 assert.deepEqual(recentValue(['b','c'],' B ',2),['B','c'])
 assert.deepEqual(recentValue(['a','b'],'c',2),['c','a'])
})
test('1000 group orders balance down to the last đồng',()=>{
 for(let i=1;i<=1000;i++){
  const members=Array.from({length:i%18+1},(_,j)=>({items:{[j%16]:(i+j)%13}}))
  const gross=members.reduce((sum,m)=>sum+total(m.items),0)
  const shares=allocations(members,gross>=60000?10000:0)
  assert.equal(shares.reduce((s,v)=>s+v.net,0),gross-(gross>=60000?10000:0))
  assert.ok(shares.every(v=>v.net>=0))
 }
})

test('Group purchase progresses from member handoff or host review to an explicitly locked checkout', () => {
 const g=team(),now=50
 assert.equal(groupCheckoutStage(null,now),'personal')
 assert.equal(groupCheckoutStage(g,now),'lock')
 queuePart(g,part)
 assert.equal(groupCheckoutStage(g,now),'review')
 assert.ok(decidePart(g,part,true))
 assert.equal(groupCheckoutStage(g,now),'lock')
 g.locked=true
 assert.equal(groupCheckoutStage(g,now),'checkout')
 assert.equal(groupCheckoutStage({...g,guest:true,until:51},now),'member')
 assert.equal(groupCheckoutStage({...g,guest:true,until:50},now),'member-expired')
 renewSession(g,'next')
 assert.equal(groupCheckoutStage(g,now),'lock')
})
