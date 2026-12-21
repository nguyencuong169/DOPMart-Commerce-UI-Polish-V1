import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activateLiveCatalog, catalog, findCatalog, liveIds, cardStockState, liveUnitOptions } from '../src/domain/catalog.ts'
import { liveCatalogList, listHash, readListFilters } from '../src/domain/catalogList.ts'
import { clearCatalogSearch } from '../src/domain/catalogNavigation.ts'
import { groupSellerRows, readSellerOrders, readSellerSummary, scopedSellerCodes, sellerHref } from '../src/domain/seller.ts'
import { parseLiveCatalog } from '../src/services/liveCatalog.ts'
import { hashFor, resolvePage, syncPage, router } from '../src/storefront/router.ts'

const seller={id:'bep-may',name:'Bếp Mây',isOpenNow:true,selfFulfilled:true,logoPath:'/uploads/products/shop-bep-may/logo.webp'}
const merch=(id:string,name:string,partnerStore:unknown=null)=>({
 id,name,category:'snacks',price:15000,active:true,unit:'Hộp',inventory:{quantity:10},partnerStore,
 units:[{id:id+'-single',name:'Hộp',price:15000,multiplier:1,isDefault:true},{id:id+'-pack',name:'Lốc',price:54000,multiplier:4}],
})
const category=[{id:'snacks',name:'Đồ ăn'}]

test('live catalog keeps seller identity on exact units and groups/searches live listings without listing a closed seller',()=>{
 const live=parseLiveCatalog([
  merch('dop-snack','Bánh bơ'),
  merch('may-snack','Bánh hạt',seller),
  merch('paused-snack','Bánh gạo',{...seller,id:'bep-dong',name:'Bếp Đóng',isOpenNow:false}),
 ],category,'https://demo.example/api')
 activateLiveCatalog(live)
 const [dop,partner,closed]=liveIds
 assert.equal(catalog[partner].partnerStore?.selfFulfilled,true)
 assert.match(catalog[partner].partnerStore?.logo??'',/^https:\/\/demo\.example\/uploads\/products\//)
 assert.equal(catalog[liveUnitOptions(partner)[1]].partnerStore?.id,'bep-may')
 assert.equal(cardStockState(closed),'seller-closed')
 assert.deepEqual(liveCatalogList(readListFilters()).items,[dop,partner])
 assert.deepEqual(liveCatalogList(readListFilters({source:'dop'})).items,[dop])
 assert.deepEqual(liveCatalogList(readListFilters({source:'partner'})).items,[partner])
 assert.deepEqual(findCatalog('bep may',0,null).products,[partner])
 assert.deepEqual(findCatalog('banh',0,null,'dop').products,[dop])
 assert.deepEqual(findCatalog('banh',0,null,'partner').products,[partner])
 assert.equal(parseLiveCatalog([merch('unsafe','Món',{...seller,logoPath:'//example.test/track.webp'})],category).products[0].partnerStore?.logo,undefined)
})
test('source filters and the targeted partner page round-trip without clearing category or search',async()=>{
 const destination=listHash(readListFilters({q:'bánh',source:'partner',category:'snacks'}))
 assert.equal(destination,'#san-pham?category=snacks&q=b%C3%A1nh&source=partner')
 assert.deepEqual(clearCatalogSearch({q:'bánh',source:'partner',category:'snacks'}),{source:'partner',category:'snacks'})
 assert.equal(sellerHref(seller.id),'#gian-hang?quay=bep-may')
 assert.equal(hashFor('partners',seller.id),sellerHref(seller.id))
 assert.equal(resolvePage('gian-hang?quay=bep-may').i,seller.id)
 assert.equal(resolvePage('gian-hang?quay=../invalid').i,0)
 await syncPage('partners',seller.id,1)
 assert.equal(router.currentRoute.value.fullPath,'/gian-hang?quay=bep-may')
})
test('group rows by seller id, keep order identity and scope vouchers to selected sellers',()=>{
 const rows=[{id:'a',owner:seller},{id:'b',owner:null},{id:'c',owner:{...seller,id:'bep-khac'}},{id:'d',owner:seller}]
 const groups=groupSellerRows(rows,p=>readSellerSummary(p.owner))
 assert.deepEqual(groups.map(p=>[p.id,p.rows.map(r=>r.id)]),[['bep-may',['a','d']],[null,['b']],['bep-khac',['c']]])
 assert.deepEqual(scopedSellerCodes(groups,{[seller.id]:' bep-5 ',other:'WRONG',DOP:'DOPCODE','bep-khac':' '}),{'bep-may':'BEP-5'})
 assert.deepEqual(scopedSellerCodes(groups.slice(1),{[seller.id]:'BEP-5'}),{})
})
test('quote breakdown ignores malformed or repeated rows, retains only server totals',()=>{
 const part={partnerStoreId:seller.id,sellerName:seller.name,subtotal:40000,shippingFee:2000,discount:5000,total:37000,voucherCode:'BEP-5',voucherEligible:true}
 assert.equal(readSellerOrders([part])[0]?.total,37000)
 assert.equal(readSellerOrders([part])[0]?.voucherEligible,true)
 assert.deepEqual(readSellerOrders([{...part,total:36000}]),[])
 assert.deepEqual(readSellerOrders([part,part]),[])
 assert.deepEqual(readSellerOrders([{...part,shippingFee:-1}]),[])
})
