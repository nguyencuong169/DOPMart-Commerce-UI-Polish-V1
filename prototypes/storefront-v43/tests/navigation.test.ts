import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDrafts } from '../src/services/drafts.ts'
import { createPanelHistory } from '../src/storefront/panelHistory.ts'

test('Drafts are limited to known fields and isolated by basket', () => {
 const m = readDrafts(JSON.stringify([['personal',{office:'Tầng 3',password:'ignored'}],['team',{office:'Quầy',name:'Linh'}]]))
 assert.deepEqual(m.get('personal'),{office:'Tầng 3'})
 assert.equal(m.get('team')?.office,'Quầy')
 assert.equal(readDrafts('invalid').size,0)
})

test('Three purchase steps restore on Back and Forward without duplicating entries', async () => {
 const location = { href:'https://example.test/#san-pham' }
 const entries = [{ url:location.href, state:{} }]
 let index=0
 const history={
  get state(){return entries[index].state},
  pushState(state:object,_:string,url:string){entries.splice(++index,entries.length,{state,url});location.href=url},
  replaceState(state:object,_:string,url:string){entries[index]={state,url};location.href=url},
  go(n:number){index+=n;location.href=entries[index].url}
 }
 Object.assign(globalThis,{location,history})
 const layers=createPanelHistory()
 const cart=()=>layers.enter('cart','gio-hang')
 const delivery=()=>layers.enter('checkout','nhan-hang')
 const payment=()=>layers.enter('payment','thanh-toan')
 const handlers={cart,checkout:delivery,payment,close:()=>{},dialog:()=>{},ads:()=>{},stores:()=>{},order:()=>{},orders:()=>{}}
 cart();delivery();payment()
 assert.equal(layers.current,'payment')
 assert.equal(layers.parent,'checkout')
 assert.equal(entries.length,4)
 for(let i=0;i<3;i++){
  history.go(-1)
  assert.ok(layers.pop(handlers))
  assert.equal(layers.current,'checkout')
  if(i===0){history.go(1);assert.ok(layers.pop(handlers))}
  else payment()
  assert.equal(layers.current,'payment')
  assert.equal(entries.length,4)
 }
 history.go(-1);layers.pop(handlers)
 history.go(-1);layers.pop(handlers)
 assert.equal(layers.current,'cart')
 delivery();payment()
 const closed=layers.close()
 assert.ok(layers.pop(handlers))
 await closed
 assert.equal(location.href,'https://example.test/#san-pham')
 assert.equal(layers.current,undefined)
})
