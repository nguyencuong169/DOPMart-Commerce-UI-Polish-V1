import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, browseProductIds, itemFor, liveUnitOptions, wishlistItemId, wishlistDetailTarget, commerceRowItemId } from '../src/domain/catalog.ts'
import { parseLiveCatalog } from '../src/services/liveCatalog.ts'
import { createLiveCommerce, liveLine } from '../src/services/liveCommerce.ts'

const can={id:'can',name:'Lon 250ml',multiplier:1,price:12500,oldPrice:15000,imagePath:'uploads/products/fixture/can.webp',isDefault:false}
const pack={id:'pack',name:'Lốc 6 lon',multiplier:6,price:70700,oldPrice:null,imagePath:'uploads/products/fixture/pack.webp',isDefault:true}
const drink={id:'drink',name:'Red Bull fixture',category:'drinks',price:12500,oldPrice:15000,unit:can.name,imagePath:can.imagePath,units:[can,pack],inventory:{quantity:7},active:true}
const categories=[{id:'drinks',name:'Đồ uống'}]
const data=(stock=7)=>parseLiveCatalog([{...drink,inventory:{quantity:stock}}],categories)

test('V43 favorites show the same default pack as V1/V2/V3, not the smallest shelf unit',()=>{
 activateLiveCatalog(data())
 const [base]=browseProductIds()
 const key=wishlistItemId(drink.id)!
 assert.equal(key,liveUnitOptions(base)[1])
 assert.equal(itemFor(base).price,12500)
 assert.equal(itemFor(key).price,70700)
 assert.equal(itemFor(key).unit,'Lốc 6 lon')
 assert.equal(itemFor(key).image,'/uploads/products/fixture/pack.webp')
 assert.equal(itemFor(key).available,1)
 assert.equal(commerceRowItemId({productId:drink.id,unitId:'pack',unitMultiplier:6}),key)
 assert.deepEqual(wishlistDetailTarget(key),{item:base,unit:key})
 assert.equal(wishlistDetailTarget(base).item,base)
 assert.equal(wishlistItemId('missing'),undefined)
})

test('V43 default pack remains selected even when only individual cans are available',()=>{
 activateLiveCatalog(data(5))
 const [base]=browseProductIds()
 const saved=itemFor(wishlistItemId(drink.id)!)
 assert.equal(itemFor(base).available,5)
 assert.equal(saved.unit,'Lốc 6 lon')
 assert.equal(saved.available,0)
})

test('V43 sends the saved pack ID to the personal cart and retains sale-unit identity for quote',async()=>{
 activateLiveCatalog(data())
 const item=itemFor(wishlistItemId(drink.id)!)
 assert.deepEqual(liveLine(item),{id:'drink:pack',productId:'drink',unitId:'pack',unitMultiplier:6,unitName:'Lốc 6 lon',unitPrice:70700,stock:1})
 const values=new Map([['dop_customer_access_token','fixture']])
 const storage={get length(){return values.size},getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)},removeItem:(k:string)=>{values.delete(k)},clear:()=>values.clear(),key:(i:number)=>[...values.keys()][i]??null}
 const writes:unknown[]=[]
 const api=createLiveCommerce('/api',storage,async(path,init)=>{
  if(init?.method==='PUT')writes.push([String(path),JSON.parse(String(init.body))])
  return Response.json(init?.method==='GET'?[]:{ok:true})
 })
 await api.add(item,1,'fixture')
 assert.deepEqual(writes,[['/api/commerce/cart/drink',{unitId:'pack',quantity:1}]])
})

test('V43 legacy single item, combo and no-default fallback keep real product identities',()=>{
 activateLiveCatalog(parseLiveCatalog([drink,{id:'snack',name:'Snack',category:'drinks',price:5000,unit:'Gói',inventory:{quantity:10}},
 {id:'combo:fixture',name:'Combo',category:'combo',price:73000,inventory:{quantity:3},comboItems:[{productId:'drink',qty:1},{productId:'snack',qty:1}]}],categories))
 const snack=wishlistItemId('snack')!, combo=wishlistItemId('combo:fixture')!
 assert.equal(itemFor(snack).price,5000)
 assert.equal(itemFor(combo).price,73000)
 assert.deepEqual(wishlistDetailTarget(combo),{item:combo})
 activateLiveCatalog(parseLiveCatalog([{...drink,units:[{...pack,isDefault:false},can]}],categories))
 assert.equal(itemFor(wishlistItemId(drink.id)!).price,12500)
})
