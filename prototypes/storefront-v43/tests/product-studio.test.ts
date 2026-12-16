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
 assert.equal(unchanged.src,'/uploads/products/sku-03188/packshot.webp')
 const newPath='/uploads/products/sku-09943/studio-product.webp'
 const newArt=productStudioFrame('sku-09943',newPath)
 assert.equal(newArt?.src,newPath)
 assert.equal(newArt.style.clipPath,undefined)
 assert.equal(productStudioFrame('sku-09943','/uploads/products/sku-09943/packshot.webp'),undefined)
 assert.equal(productStudioFrame('sku-09943','/uploads/products/sku-09943/new-photo.webp'),undefined)
 assert.equal(productStudioFrame('constructor','/uploads/products/other/packshot.webp'),undefined)
})

test('floor follows the opaque foot without changing the product crop',()=>{
 for(const sku of ['sku-00334','sku-00341','sku-00457']){
  const frame=productStudioFrame(sku,`/uploads/products/${sku}/studio-product.webp`)
  // The jar hits the clipped floor even though its fitting box ends higher.
  assert.equal(frame?.groundY,1)
 }
 const bull=productStudioFrame('sku-04990','/uploads/products/sku-04990/can.webp')
 assert.ok(bull && bull.groundY>.94 && bull.groundY<1)
 const outlined=productStudioFrame('sku-04990','/uploads/products/sku-04990/can.jpg')
 assert.equal(outlined?.groundY,.94)
})
