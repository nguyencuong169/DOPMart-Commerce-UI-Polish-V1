import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compactProductPhotoSize, productPhotoSize } from '../../../apps/product-photo-size.ts'
import { activateLiveCatalog, catalog, commerceRowItemId, findCatalog, itemFor, liveIds } from '../src/domain/catalog.ts'
import { liveCatalogList } from '../src/domain/catalogList.ts'
import { DEFAULT_FILTERS } from '../src/domain/catalogNavigation.ts'
import { unitCaption } from '../src/domain/format.ts'
import { measuredStudioFrame, productStudioFrame } from '../src/domain/productStudio.ts'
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

test('fits the full measured pack inside the same stage without stretching it',()=>{
 for(const [ratio,box] of [
  [1,{left:.26,top:.02,width:.48,height:.97}],
  [2,{left:.03,top:.29,width:.94,height:.42}],
  [.5,{left:.26,top:.04,width:.48,height:.92}],
 ] as const){
  const frame=measuredStudioFrame('/uploads/products/pack.webp',box,ratio)
  const {left,top,width,height}=frame.artworkBox
  assert.ok(left>=0&&top>=0&&left+width<=1&&top+height<=1)
  assert.ok(Math.abs(width/height-box.width/box.height)<.0001)
  assert.ok(Math.abs(top+height-.94)<.0001)
  assert.ok(Math.abs(parseFloat(frame.style.width)/parseFloat(frame.style.height)-ratio)<.0001)
 }
})

test('optical sizing holds the baseline and natural aspect for cartons and wide packs',()=>{
 for(const [width,height,edge] of [[.47,.97,.76],[.55,.90,.60],[.9,.53,.92],[.9,.47,.81]]){
  const frame=measuredStudioFrame('photo',{left:.03,top:.01,width,height},1,edge)
  const b=frame.artworkBox
  assert.ok(Math.abs(Math.max(b.width,b.height)-edge)<1e-6)
  assert.ok(Math.abs(b.width/b.height-width/height)<1e-6)
  assert.ok(Math.abs(b.left+b.width/2-.5)<1e-6)
  assert.ok(Math.abs(b.top+b.height-frame.groundY)<1e-6)
 }
})


test('thumbnail sizes distinguish units and keep a readability floor',()=>{
 const size=(path:string)=>compactProductPhotoSize('/uploads/products/'+path)
 const big=size('sku-00355/box.webp')!
 const small=size('sku-00362/box.webp')!
 assert.ok(big.edge>small.edge*1.2)
 assert.ok(big.edge>productPhotoSize('/uploads/products/sku-00355/box.webp')!.edge)
 assert.equal(size('sku-05823/studio-cup.webp')?.edge,.64)
 assert.equal(size('sku-07617/studio-pack.webp')?.edge,.98)
 assert.equal(size('sku-00355/custom.webp'),undefined)
})

test('cart artwork follows the API sale unit instead of the smallest catalog unit',()=>{
 const productId='sku-00355',box='unit-00355-box',pack='unit-00355-pack'
 const row={id:productId,name:'TH true MILK ít đường',unit:'Lốc 4 hộp',price:43700,
  imagePath:'uploads/products/sku-00355/pack.jpg',category:'drinks',inventory:{quantity:40},
  units:[{id:pack,name:'Lốc 4 hộp',price:43700,multiplier:4,isDefault:true},
   {id:box,name:'Hộp 180ml',price:11000,multiplier:1,imagePath:'uploads/products/sku-00355/box.webp'}],
 }
 activateLiveCatalog(parseLiveCatalog([row],[{id:'drinks',name:'Đồ uống'}]))
 try {
  for(const line of [{unitId:'',unitMultiplier:4},{unitId:'',unit:{id:pack},unitMultiplier:4},{unitId:pack,unitMultiplier:4}]){
   const id=commerceRowItemId({productId,...line})
   assert.notEqual(id,undefined)
   assert.equal(itemFor(id!).image,'/uploads/products/sku-00355/packshot.webp')
  }
  const id=commerceRowItemId({productId,unitId:box,unitMultiplier:1})
  assert.notEqual(id,undefined)
  assert.equal(itemFor(id!).image,'/uploads/products/sku-00355/box.webp')
  assert.equal(commerceRowItemId({productId,unitId:'retired'}),undefined)
  assert.equal(commerceRowItemId({productId,unitId:pack,unitMultiplier:1}),undefined)
 } finally { activateLiveCatalog(null) }
})
