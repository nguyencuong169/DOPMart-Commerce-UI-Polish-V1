import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, browseCombos, browseProductIds, catalog, homeHeroItem, itemCount, itemFor, liveCategories, liveStockProblem } from '../src/domain/catalog.ts'
import { comboPricing } from '../src/domain/comboPricing.ts'
import { fetchLiveCatalog, parseLiveCatalog } from '../src/services/liveCatalog.ts'
import { localStorefront } from '../src/services/storefront.ts'

const rows=[
 {id:'sku-drink',category:'drinks',name:'Trà ổi',price:10000,oldPrice:12000,isNew:true,isFeatured:true,
  active:true,imagePath:'uploads/products/guava.webp',inventory:{quantity:20,availableQuantity:8}},
 {id:'sku-snack',category:'snacks',name:'Bánh gạo',price:6000,active:true,inventory:{quantity:4},
  units:[{isDefault:true,name:'Lốc 2 gói',price:11000,multiplier:2}]},
 {id:'combo:tea',category:'combo',name:'Bữa xế',price:22000,inventory:{quantity:2},
  comboItems:[{productId:'sku-drink',qty:2},{productId:'sku-snack',qty:1}]},
 {id:'combo:bad',category:'combo',name:'Combo thiếu món',price:9000,
  comboItems:[{productId:'sku-drink',qty:1},{productId:'missing',qty:1}]},
 {id:'a',category:'snacks',name:'Ẩn',price:100,active:false},
]
const categories=[{id:'drinks',name:'Nước giải khát'},{id:'snacks',name:'Đồ ăn vặt'}]

test('catalog uses API photos, price, availability, default units and real combo quantities',()=>{
 const data=parseLiveCatalog(rows,categories,'https://example.test/api')
 assert.equal(data.products.length,3)
 assert.equal(data.products[0].image,'https://example.test/uploads/products/guava.webp')
 assert.equal(data.products[0].available,8)
 assert.equal(data.products[1].available,2)
 assert.equal(data.products[1].price,11000)
 activateLiveCatalog(data)
 const [tea,snack]=browseProductIds()
 const [bundle]=browseCombos()
 assert.deepEqual(localStorefront.products(1,0,{}),[tea])
 assert.deepEqual(localStorefront.products(2,0,{}),[tea])
 assert.deepEqual(localStorefront.products(4,0,{}),[bundle.key])
 assert.equal(homeHeroItem(0),tea)
 assert.equal(itemFor(tea).name,'Trà ổi')
 assert.equal(liveCategories[0].label,'Nước giải khát')
 assert.deepEqual(localStorefront.products(0,liveCategories[0].value,{}),[tea])
 assert.equal(itemCount(bundle),3)
 const prices=comboPricing(bundle)
 assert.equal(prices.retail,26000)
 assert.equal(prices.lines.reduce((n,line)=>n+line.price,0),22000)
 assert.match(liveStockProblem(bundle.key,[[tea,7]],1),/không đủ tồn kho/)
 assert.match(liveStockProblem(snack,[[bundle.key,2]],2),/không đủ tồn kho/)
 activateLiveCatalog(parseLiveCatalog([...rows].reverse(),categories))
 assert.equal(catalog[tea].sourceId,'sku-drink')
 assert.equal(browseCombos()[0].key,bundle.key)
})

test('API error and empty shelves stay empty rather than substituting demo products',async()=>{
 const requests:string[]=[]
 const data=await fetchLiveCatalog('/api',async input=>{
  requests.push(String(input))
  return Response.json([])
 })
 assert.deepEqual(requests,['/api/products','/api/categories'])
 activateLiveCatalog(data)
 assert.equal(homeHeroItem(0),undefined)
 assert.deepEqual(localStorefront.products(1,0,{}),[])
 await assert.rejects(fetchLiveCatalog('/api',async()=>new Response(null,{status:503})),/503/)
 activateLiveCatalog(null)
 assert.deepEqual(localStorefront.products(4,0,{}),[])
 assert.equal(parseLiveCatalog([{...rows[0],imagePath:'//wrong.test/tracker.png'}],categories).products[0].image,undefined)
})
