import assert from 'node:assert/strict'
import test from 'node:test'
import { createLiveCommerce, liveLine } from '../src/services/liveCommerce.ts'
import type { Product } from '../src/domain/catalog.ts'

const carton:Product = {
 id:8, cat:2, shop:0, theme:0, facts:[], sourceId:'sku-8', name:'Sữa', desc:'',
 unit:'Lốc 4 hộp', amount:'Lốc 4 hộp', price:24000, onHand:5, available:1, multiplier:4, unitKey:'pack4',
}
const single:Product = {...carton, id:7, unit:'Hộp', price:6500, available:5, multiplier:1, unitKey:'single'}
function cache(values:Record<string,string>={}){
 return {get length(){return Object.keys(values).length},getItem:(key:string)=>values[key]??null,
 setItem:(key:string,value:string)=>{values[key]=value},removeItem:(key:string)=>{delete values[key]},
 clear:()=>{for(const key of Object.keys(values))delete values[key]},key:(index:number)=>Object.keys(values)[index]??null}
}
test('V43 shares the real guest cart without reading or writing demo purchases',async()=>{
 const store=cache({'dopmart.preview.1':'sample-cart'})
 const c=createLiveCommerce('/api',store,async()=>{throw Error('Guest addition must not call API')})
 assert.equal(await c.add(carton,1),1)
 assert.equal(await c.add(single,1),2)
 await assert.rejects(c.add(single,1),/tồn kho/)
 assert.equal(store.getItem('dopmart.preview.1'),'sample-cart')
 const rows=JSON.parse(store.getItem('dop_remote_guest_cart')!)
 assert.deepEqual(rows.map((r:{unitId:string})=>r.unitId),['pack4','single'])
})
test('signed-in additions send the exact sale unit and reject simulated items',async()=>{
 const store=cache({dop_customer_access_token:'synthetic'})
 const requests:unknown[]=[]
 const c=createLiveCommerce('/api',store,async (path,init)=>{
  requests.push([path,init?.method,init?.body,(init?.headers as Record<string,string>).Authorization])
  return Response.json(init?.method==='GET'?[]:{ok:true})
 })
 assert.equal(await c.add(carton,1),1)
 assert.deepEqual(requests,[
  ['/api/commerce/cart','GET',undefined,'Bearer synthetic'],
  ['/api/commerce/cart/sku-8','PUT','{"unitId":"pack4","quantity":1}','Bearer synthetic'],
 ])
 assert.throws(()=>liveLine({...carton,sourceId:undefined}),/demo/)
 assert.equal(store.getItem('dop_remote_guest_cart'),null)
})
test('an unavailable API never writes a substitute local transaction',async()=>{
 const store=cache({dop_customer_access_token:'synthetic'})
 const c=createLiveCommerce('/api',store,async()=>new Response(null,{status:503}))
 await assert.rejects(c.add(carton,1),/Chưa kết nối được API/)
 assert.equal(store.getItem('dop_remote_guest_cart'),null)
})

test('sign-in migrates guest lines by exact unit and keeps a rejected line',async()=>{
 const store=cache()
 const writes:string[]=[]
 const c=createLiveCommerce('/api',store,async(path,init)=>{
  const url=String(path)
  if(url.endsWith('/customer/login'))return Response.json({token:'signed-in'})
  if(init?.method==='GET')return Response.json([{productId:'sku-8',unitId:'single',quantity:1}])
  writes.push(String(init?.body))
  return String(init?.body).includes('single')?new Response(null,{status:409}):Response.json({ok:true})
 })
 await c.add(carton,1)
 await c.add(single,1)
 await c.authenticate('login',{email:'test@example.test',password:'test-only-password'})
 assert.deepEqual(writes,['{"unitId":"pack4","quantity":1}','{"unitId":"single","quantity":2}'])
 assert.deepEqual(JSON.parse(store.getItem('dop_remote_guest_cart')!).map((row:{unitId:string})=>row.unitId),['single'])
})
test('wallet reconciles lost saves by issuer, preserves cap and checkout errors',async()=>{
 const store=cache({dop_customer_access_token:'buyer'})
 const base={code:'SAME10',kind:'fixed',value:1000,minimum:0,startsAt:null,endsAt:null,status:'available' as const,isNew:false,saved:true,ownUses:0}
 const a={...base,id:'id-a',issuerName:'Gian A',partnerStoreId:'shop-a',saved:false}
 const b={...base,id:'id-b',issuerName:'Gian B',partnerStoreId:'shop-b'}
 let committed=false,full=false
 const writes:string[]=[]
 const api=createLiveCommerce('/api',store,async (path,init)=>{
  if(path==='/api/commerce/voucher-catalog')return Response.json({signedIn:true,offers:[base]})
  if(path==='/api/commerce/partner-voucher-catalog')return Response.json([{...a,saved:committed},b])
  if(path==='/api/commerce/quote')return Response.json({code:'VOUCHER_EXPIRED',message:'Hết hạn',sellerStoreId:'shop-a'},{status:400})
  writes.push(init?.method+' '+path)
  if(full)return Response.json({code:'VOUCHER_WALLET_LIMIT',message:'Đã đủ 30 mã'},{status:409})
  throw Error('response lost')
 })
 await assert.rejects(api.writeSaved(a,false),/response lost/)
 committed=true
 await api.writeSaved(a,false)
 assert.deepEqual(writes,Array(2).fill('PUT /api/commerce/saved-partner-vouchers/id-a'))
 full=true
 await assert.rejects(api.writeSaved(a,false),{status:409,code:'VOUCHER_WALLET_LIMIT',message:'Đã đủ 30 mã'})
 await assert.rejects(api.account('/quote','POST',{}),{code:'VOUCHER_EXPIRED',sellerStoreId:'shop-a'})
})

test('wishlist retries verify the exact product, preserve acknowledged changes and never repeat a lost write',async()=>{
 const store=cache({dop_customer_access_token:'first'})
 const item={...single,sourceId:'combo:one/two'}
 const calls:string[]=[]
 let saved=false,offline=false,acknowledge=false
 const c=createLiveCommerce('/api',store,async(path,init)=>{
  if(init?.method==='GET'){
   if(offline)throw Error('offline')
   return Response.json([{productId:'other'},...(saved?[{productId:item.sourceId}]:[])])
  }
  calls.push(init!.method+' '+path)
  saved=init?.method==='PUT';offline=true
  return acknowledge?Response.json({ok:true}):new Response(null,{status:503})
 })
 await assert.rejects(c.favorite(item),/Chưa xác nhận/)
 await assert.rejects(c.favorite(item),/offline/)
 offline=false
 await assert.rejects(c.favorite(item),/đã được lưu/)
 acknowledge=true
 assert.equal(await c.favorite(item),false)
 offline=false
 assert.equal(await c.favorite(item),true)
 assert.deepEqual(calls,['PUT','DELETE','PUT'].map(method=>method+' /api/commerce/wishlist/combo%3Aone%2Ftwo'))
})

test('wishlist rejects malformed lists, definite failures and late acknowledgements for an old account',async()=>{
 const store=cache({dop_customer_access_token:'first'})
 let reads=0,writes=0
 const c=createLiveCommerce('/api',store,async(_,init)=>{
  if(init?.method==='GET')return Response.json(++reads===1?[{}]:[])
  if(++writes===1)return new Response(null,{status:409})
  store.setItem('dop_customer_access_token','second')
  return Response.json({ok:true})
 })
 await assert.rejects(c.favorite(single),/Chưa tải/)
 assert.equal(writes,0)
 await assert.rejects(c.favorite(single),{status:409})
 assert.equal(reads,2)
 await assert.rejects(c.favorite(single),/Phiên/)
 await assert.rejects(c.removeFavorite('sku-8','first'))
 assert.deepEqual([reads,writes],[3,2])
})
