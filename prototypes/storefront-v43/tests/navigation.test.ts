import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDrafts } from '../src/services/drafts.ts'
import { createPanelHistory, writeStorefrontHistory } from '../src/storefront/panelHistory.ts'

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
 const handlers={cart,checkout:delivery,payment,close:()=>{},dialog:()=>{},ads:()=>{},stores:()=>{},order:()=>{},orders:()=>{},account:()=>{},vouchers:()=>{},groupHome:()=>{},groupHistory:()=>{},rebuy:()=>{}}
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

test('Native task refresh retains its valid parent without adding an entry', () => {
 const location=new URL('https://example.test/#tai-khoan')
 const entries:Array<{url:string;state:object}>=[{url:location.href,state:{}}]
 let i=0
 let cold=false
 const history={
  get state(){return cold?{}:entries[i]!.state},
  pushState(state:object,_:string,url:string){entries.splice(++i,entries.length,{state,url});location.href=url},
  replaceState(state:object,_:string,url:string){entries[i]={state,url};location.href=url},
  go(n:number){i+=n;location.href=entries[i]!.url}
 }
 Object.assign(globalThis,{location,history})
 const flow=createPanelHistory()
 flow.enter('account','tai-khoan')
 flow.enter('orders','don-hang')
 const refreshed=createPanelHistory()
 assert.ok(refreshed.restoreTask())
 assert.equal(refreshed.parent,'account')
 const entriesBefore=entries.length
 refreshed.enter('orders','don-hang')
 assert.equal(entries.length,entriesBefore)
 history.go(-1)
 assert.equal(location.hash,'#tai-khoan')
 const publicPage=createPanelHistory()
 publicPage.enter('groupHome','dat-hang-nhom')
 assert.equal(createPanelHistory().restoreTask(),false)
 cold=true
 const direct=createPanelHistory()
 assert.equal(direct.restoreTask(),false)
 assert.equal(direct.parent,undefined)
 cold=false
 location.hash='#thanh-toan'
 assert.equal(direct.restoreTask(),false)
})

test('App history positions preserve Back and Forward offsets across panel and page writes', () => {
 const location=new URL('https://example.test/#trang-chu')
 const entries:Array<{state:{dopPosition?:number};url:string}>=[{state:{},url:location.href}]
 let i=0
 Object.assign(globalThis,{location,history:{
  get state(){return entries[i]!.state},
  pushState(state:object,_:string,url:string){entries.splice(++i,entries.length,{state,url});location.href=url},
  replaceState(state:object,_:string,url=location.href){entries[i]={state,url};location.href=url},
 }})
 const layers=createPanelHistory()
 writeStorefrontHistory({homeY:120},'')
 layers.enter('account','tai-khoan')
 layers.enter('account','gian-hang-cua-toi')
 assert.equal(i,2)
 assert.deepEqual(entries.map(entry=>entry.state.dopPosition),[0,1,2])
 const sellerPos=entries[i]!.state.dopPosition
 i=1
 assert.equal(sellerPos!-entries[i]!.state.dopPosition!,1)
 writeStorefrontHistory({},'',new URL('#san-pham',location).href,true)
 assert.equal(entries.length,3)
 assert.equal(entries[i]!.state.dopPosition,2)
})

test('A cold seller deep link closes to home, preserves order and query, and reopens only on Forward', async () => {
 const home='https://example.test/?campaign=office#trang-chu'
 const seller='gian-hang-cua-toi?order=part-123'
 const href=new URL('#'+seller,home).href
 for(const legacy of [false,true]){
  const location=new URL(href)
  const entries:Array<{url:string;state:object}>=[{url:href,state:legacy
   ?{dopPanel:{layer:'account',depth:1,url:href,base:href},dopPosition:1}
   :{}}]
  let i=0
  Object.assign(globalThis,{location,history:{
   get state(){return entries[i]!.state},
   pushState(state:object,_:string,url:string){entries.splice(++i,entries.length,{state,url});location.href=url},
   replaceState(state:object,_:string,url:string){const href=new URL(url,location.href).href;entries[i]={state,url:href};location.href=href},
   go(n:number){i+=n;location.href=entries[i]!.url},
  }})
  const direct=createPanelHistory()
  assert.equal(direct.restoreTask(),false)
  direct.enter('account',seller)
  assert.equal(location.href,href)
  assert.equal(entries[0]!.url,home)
  const refresh=createPanelHistory()
  assert.equal(refresh.restoreTask(),true)
  refresh.enter('account',seller)
  assert.equal(entries.length,2)
  const handlers={cart:()=>{},checkout:()=>{},payment:()=>{},close:()=>{},dialog:()=>{},ads:()=>{},stores:()=>{},order:()=>{},orders:()=>{},account:()=>{},vouchers:()=>{},groupHome:()=>{},groupHistory:()=>{},rebuy:()=>{}}
  const closing=refresh.close()
  assert.equal(refresh.pop(handlers),true)
  await closing
  assert.equal(location.href,home)
  assert.equal(createPanelHistory().restoreTask(),false)
  history.go(1)
  assert.equal(refresh.pop(handlers),true)
  assert.equal(refresh.current,'account')
  assert.equal(location.href,href)
 }
})
