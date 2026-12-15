import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, catalog, findCatalog, liveIds } from '../src/domain/catalog.ts'
import { liveCatalogList } from '../src/domain/catalogList.ts'
import { DEFAULT_FILTERS } from '../src/domain/catalogNavigation.ts'
import { unitCaption } from '../src/domain/format.ts'
import { productStudioFrame } from '../src/domain/productStudio.ts'
import { parseLiveCatalog } from '../src/services/liveCatalog.ts'

test('short identical names keep different SKU, volume, search and purchase data',()=>{
 const catalogRows=[['sku-00362',110,27400],['sku-00355',180,43700]].map(([id,size,price])=>({
  id,name:'TH true MILK ít đường',unit:'Lốc 4 hộp '+size+'ml',desc:'Sữa tươi ít đường '+size+'ml',
  category:'drinks',brand:'TH true Milk',price,inventory:{quantity:8,availableQuantity:8},
  units:[{name:'Lốc 4 hộp',price,multiplier:4,isDefault:true}],
 }))
 activateLiveCatalog(parseLiveCatalog(catalogRows,[{id:'drinks',name:'Đồ uống'}]))
 const [small,big]=liveIds
 assert.notEqual(small,big)
 assert.equal(catalog[small].name,catalog[big].name)
 assert.equal(catalog[small].price,27400)
 assert.equal(catalog[big].available,2)
 assert.equal(catalog[small].baseUnit,'Lốc 4 hộp 110ml')
 assert.equal(catalog[small].unit,'Lốc 4 hộp')
 assert.equal(unitCaption(catalog[small].unit,catalog[small].baseUnit),'Lốc 4 hộp · 110 ml')
 assert.equal(unitCaption('Hộp 180ml','Lốc 4 hộp 180ml'),'Hộp 180ml')
 assert.deepEqual(findCatalog('sua 110ml',0,null).products,[small])
 assert.deepEqual(liveCatalogList({...DEFAULT_FILTERS,query:'sua 180ml'}).items,[big])
 assert.deepEqual(liveCatalogList({...DEFAULT_FILTERS,query:'sua 170ml'}).items,[])
})

test('the Products frame upgrades only the matching source photo and leaves others alone',()=>{
 const unchanged=productStudioFrame('sku-03188','/uploads/products/sku-03188/packshot.webp')
 assert.ok(unchanged)
 assert.equal(unchanged.contrastEdge,false)
 assert.equal(unchanged.src,'/uploads/products/sku-03188/packshot.webp')
 const newArt=productStudioFrame('sku-09943','/uploads/products/sku-09943/packshot.webp')
 assert.ok(newArt?.src.endsWith('/09943.webp'))
 assert.match(newArt.style.clipPath??'',/^polygon\(/)
 assert.equal(productStudioFrame('sku-09943','/uploads/products/sku-09943/new-photo.webp'),undefined)
 assert.equal(productStudioFrame('constructor','/uploads/products/other/packshot.webp'),undefined)
})

test('contrast edge is opt-in only for the three exact TH carton photos',()=>{
 for(const [sku,filename] of [
  ['sku-00058','th-true-milk-khong-duong-180'],
  ['sku-00355','th-true-milk-it-duong-180'],
  ['sku-00362','th-true-milk-it-duong-110'],
 ]){
  assert.equal(productStudioFrame(sku,'/assets/'+filename+'-actual.png')?.contrastEdge,true)
  assert.equal(productStudioFrame(sku,'/uploads/products/'+sku+'/different.webp'),undefined)
 }
})
