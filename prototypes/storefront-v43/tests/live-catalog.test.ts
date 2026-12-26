import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, browseCombos, browseProductIds, catalog, cardStockState, refreshCatalogStock, findCatalog, itemCount, itemFor, liveUnitOptions, liveCategories, liveStockProblem, liveArtworkRevision, updateLiveCatalogCover, comboDisplayParts } from '../src/domain/catalog.ts'
import { comboPricing } from '../src/domain/comboPricing.ts'
import { showroomName, showroomSize } from "../src/domain/showroomName.ts"
import { liveCatalogList, readListFilters } from '../src/domain/catalogList.ts'
import { artworkUrl, fetchLiveCatalog, parseLiveCatalog } from '../src/services/liveCatalog.ts'
import { decodeSession } from '../src/domain/session.ts'
import { localStorefront } from '../src/services/storefront.ts'
import { recordProductImageReplacement } from '../../../apps/product-image-revision.ts'
import { computed } from 'vue'

const rows=[
 {id:'sku-drink',category:'drinks',name:'Trà ổi',price:10000,oldPrice:12000,isNew:true,isFeatured:true,
  active:true,imagePath:'uploads/products/guava.webp',inventory:{quantity:20,availableQuantity:8}},
 {id:'sku-snack',category:'snacks',name:'Bánh gạo',price:6000,active:true,inventory:{quantity:4},
  units:[{isDefault:true,name:'Lốc 2 gói',price:11000,multiplier:2}]},
 {id:'combo:tea',category:'combo',name:'Bữa xế',desc:'Lấy lại năng lượng',price:22000,inventory:{quantity:2},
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
 assert.deepEqual(localStorefront.products(1,0,{}),[])
 assert.deepEqual(localStorefront.products(2,0,{}),[tea])
 assert.deepEqual(localStorefront.products(4,0,{}),[bundle.key])
 assert.equal(itemFor(tea).name,'Trà ổi')
 assert.equal(liveCategories[0].label,'Nước giải khát')
 assert.deepEqual(localStorefront.products(0,liveCategories[0].value,{}),[tea])
 assert.equal(itemCount(bundle),3)
 assert.deepEqual(findCatalog('lay lai nang luong',0,null).sets,[bundle.key])
 const prices=comboPricing(bundle)
 assert.equal(prices.retail,31000)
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
 assert.deepEqual(requests,['/api/products?availableOnly=1','/api/categories'])
 activateLiveCatalog(data)
 assert.deepEqual(localStorefront.products(1,0,{}),[])
 await assert.rejects(fetchLiveCatalog('/api',async()=>new Response(null,{status:503})),/503/)
 activateLiveCatalog(null)
 assert.deepEqual(localStorefront.products(4,0,{}),[])
 assert.equal(parseLiveCatalog([{...rows[0],imagePath:'//wrong.test/tracker.png'}],categories).products[0].image,undefined)
})

test('TH true MILK artwork takes exact API paths without a frontend fallback',()=>{
 const names=[
  ['sku-00058','Không đường 180 ml','khong-duong-180'],
  ['sku-00355','Ít đường 180 ml','it-duong-180'],
  ['sku-00362','Ít đường 110 ml','it-duong-110'],
 ]
 const source=names.map(([id,name])=>({
  ...rows[0],id,name,price:11500,units:[
   {id:'pack',isDefault:true,multiplier:4,price:43700,name:'Lốc 4 hộp'},
   {id:'box',multiplier:1,price:11500,name:'Hộp',imagePath:'uploads/products/'+id+'/box.jpg'},
  ],
 }))
 source.push({...source[0],id:'another-brand-same-label',name:source[0].name,units:[]})
 activateLiveCatalog(parseLiveCatalog(source,categories))
 const products=browseProductIds().map(id=>catalog[id])
 for (const [id,name,filename] of names){
  const product=products.find(item=>item.sourceId===id)
  assert.ok(product)
  assert.equal(product.name,name)
  assert.equal(product.unit,'Hộp')
  assert.equal(product.price,11500)
  assert.equal(product.available,8)
  assert.equal(product.image,'/uploads/products/'+id+'/box.jpg')
 }
 assert.equal(products[3].image,'/uploads/products/guava.webp')
})


test('sold-out SKUs and combos cannot leak into browsing, search or homepage collections',()=>{
 const loose={...rows[1],inventory:{quantity:4,availableQuantity:1},isNew:true,isFeatured:true}
 const best={...rows[0],homeShelf:'best',bestSellerRank:1}
 const bundle={...rows[2],inventory:{quantity:1},comboComponents:[loose]}
 const soldCombo={...bundle,id:'combo:sold',inventory:{quantity:0}}
 for(const raw of [[best,bundle,soldCombo],[best,loose,bundle,soldCombo]]){
  activateLiveCatalog(parseLiveCatalog(raw,categories))
  const [tea]=browseProductIds()
  assert.deepEqual(browseProductIds(),[tea])
  assert.deepEqual(findCatalog('Bánh gạo',0,null).products,[])
  assert.deepEqual(localStorefront.products(1,0,{}),[])
  assert.deepEqual(localStorefront.products(3,0,{}),[tea])
  const [offer]=browseCombos()
  assert.equal(browseCombos().length,1)
  assert.equal(itemCount(offer),3)
  assert.equal(catalog[offer.parts[1]].available,0)
  assert.equal(catalog[offer.parts[1]].onHand,1)
  assert.match(liveStockProblem(offer.key,[],1),/không đủ tồn kho/)
 }
})


test('a single and its pack share physical stock and keep separate prices and cart lines',()=>{
 const row={id:'th',category:'drinks',name:'TH 110 ml',price:7000,inventory:{quantity:10,availableQuantity:5},
  imagePath:'uploads/products/th/pack.webp',units:[
   {id:'pack',name:'Lốc 4 hộp',price:27400,multiplier:4,isDefault:true},
   {id:'carton',name:'Thùng 48 hộp',price:319000,multiplier:48},
   {id:'box',name:'Hộp 110 ml',price:7000,multiplier:1,imagePath:'uploads/products/th/box.webp'},
  ]}
 activateLiveCatalog(parseLiveCatalog([row],categories))
 const [box]=browseProductIds()
 const [chooseBox,pack,carton]=liveUnitOptions(box)
 assert.equal(box,chooseBox)
 assert.deepEqual([box,pack,carton].map(id=>[itemFor(id).price,itemFor(id).available]),[[7000,5],[27400,1],[319000,0]])
 assert.equal(catalog[box].image,'/uploads/products/th/box.webp')
 assert.equal(liveStockProblem(box,[[pack,1]],1),'')
 assert.match(liveStockProblem(box,[[pack,1]],2),/không đủ tồn kho/)
 assert.equal(liveStockProblem(pack,[[box,1]],1),'')
 assert.match(liveStockProblem(pack,[[box,2]],1),/không đủ tồn kho/)
 assert.deepEqual(decodeSession({personal:{[box]:1}}).personal,{[pack]:1})
 assert.deepEqual(decodeSession({unitCart:true,personal:{[box]:1,[pack]:1}}).personal,{[box]:1,[pack]:1})
 activateLiveCatalog(parseLiveCatalog([{...row,inventory:{quantity:1}}],categories))
 assert.equal(browseProductIds()[0],box)
 assert.equal(liveUnitOptions(box)[1],pack)
 assert.equal(itemFor(pack).available,0)
 activateLiveCatalog(parseLiveCatalog([{...row,inventory:{quantity:10,availableQuantity:0}}],categories))
 assert.deepEqual(browseProductIds(),[])
})

test('a combo pictures and reserves its default six-pack without changing its published price',()=>{
 const ruby={id:'sku-04990',category:'drinks',name:'Red Bull',unit:'Lốc 6 lon 250ml',
  price:70700,inventory:{quantity:12},units:[
   {id:'single',name:'Lon 250ml',price:12500,multiplier:1,imagePath:'uploads/products/sku-04990/can.webp'},
   {id:'pack',name:'Lốc 6 lon',price:70700,multiplier:6,isDefault:true,imagePath:'uploads/products/sku-04990/pack.webp'},
   {id:'carton',name:'Thùng 24 lon',price:275000,multiplier:24},
  ]}
 const combo={...rows[2],comboItems:[{productId:ruby.id,qty:1},{productId:rows[0].id,qty:1}],price:76000}
 activateLiveCatalog(parseLiveCatalog([ruby,rows[0],combo],categories))
 const [single]=browseProductIds()
 const [,pack,carton]=liveUnitOptions(single)
 const [offer]=browseCombos()
 assert.equal(offer.parts[0],single)
 assert.equal(offer.displayParts?.[0],pack)
 assert.equal(catalog[single].image,'/uploads/products/sku-04990/can.webp')
 assert.equal(catalog[pack].image,'/uploads/products/sku-04990/pack.webp')
 assert.equal(catalog[carton].image,undefined)
 assert.equal(showroomName(catalog[single]),'Red Bull')
 assert.equal(comboPricing(offer).lines[0].item.unit,'Lốc 6 lon')
 assert.equal(comboPricing(offer).lines[0].retail,70700)
 assert.equal(comboPricing(offer).retail,80700)
 assert.equal(comboPricing(offer).lines.reduce((sum,line)=>sum+line.price,0),76000)
 assert.equal(itemCount(offer),2)
 assert.match(liveStockProblem(offer.key,[[pack,2]],1),/không đủ tồn kho/)
})

test('showroom keeps the main name and separates sizes for otherwise identical milk captions',()=>{
 for(const [sourceId,ml] of [['sku-00355',180],['sku-00362',110]] as const){
  const product={sourceId,name:'TH true MILK ít đường',unit:`Hộp ${ml} ml`}
  assert.equal(showroomName(product),'TH true MILK ít đường')
  assert.equal(showroomSize(product),`${ml} ml`)
 }
 const legacy={sourceId:'sku-00058',name:'Lốc 4 sữa TH true Milk không đường 180ml'}
 assert.equal(showroomName(legacy),'TH true MILK không đường')
 assert.equal(showroomName({...legacy,name:'Sữa hữu cơ tại quầy'}),'Sữa hữu cơ tại quầy')
 assert.equal(showroomSize({...legacy,unit:'Hộp 180 ml'}),undefined)
})

test('showroom captions retain flavor and product variants without editing API names',()=>{
 for(const [name,label] of [
  ['Lotte Xylitol việt quất','Xylitol việt quất'],
  ['Lotte Xylitol dâu bạc hà','Xylitol dâu bạc hà'],
  ['Snack Oishi tôm cay','Oishi tôm cay'],
  ['Snack Oishi tôm cay đặc biệt','Oishi tôm cay đặc biệt'],
  ['Red Bull Extra','Red Bull Extra'],
  ['Tên riêng từ danh mục','Tên riêng từ danh mục'],
 ]){
  const product={name,sourceId:'fixture'}
  assert.equal(showroomName(product),label)
  assert.equal(product.name,name)
 }
})

test('API-ranked sales, New and Sale are mutually exclusive and ordered by sales rank instead of Featured',()=>{
 const entries = [
  {...rows[0],id:'on-sale',homeShelf:'sale'},
  {...rows[0],id:'fresh',homeShelf:'new',oldPrice:null},
  {...rows[0],id:'second',homeShelf:'best',bestSellerRank:2,isFeatured:true},
  {...rows[0],id:'first',homeShelf:'best',bestSellerRank:1,isFeatured:false},
  {...rows[0],id:'featured-only',homeShelf:null,isFeatured:true},
 ]
 activateLiveCatalog(parseLiveCatalog(entries,categories))
 const ids = (section:number) => localStorefront.products(section,0,{}).map(id=>itemFor(id).sourceId)
 assert.deepEqual(ids(1),['fresh'])
 assert.deepEqual(ids(2),['on-sale'])
 assert.deepEqual(ids(3),['first','second'])
})

test('the TH 180 ml four-pack and its combo use the transparent cover without replacing the single or custom photos', () => {
 const path = 'uploads/products/sku-00355/'
 const milk = { id:'sku-00355', name:'TH true MILK ít đường', category:'drinks', price:43700,
  inventory:{quantity:8}, imagePath:path+'packshot.webp',
  units:[
   {id:'single',name:'Hộp',price:11500,multiplier:1,imagePath:path+'box.webp'},
   {id:'pack',name:'Lốc',price:43700,multiplier:4,imagePath:path+'pack.jpg',isDefault:true},
  ] }
 const offer = { id:'combo:milk',name:'Bữa sáng',category:'combo',price:48000,inventory:{quantity:2},
  comboItems:[{productId:milk.id,qty:1},{productId:'sku-snack',qty:1}] }
 const base = 'https://example.test'
 const data = parseLiveCatalog([milk,rows[1],offer],categories,base+'/api')
 activateLiveCatalog(data)
 const single = browseProductIds().find(id=>catalog[id].sourceId===milk.id)!
 const [,pack] = liveUnitOptions(single)
 assert.equal(catalog[single].image,base+'/'+path+'box.webp')
 assert.equal(catalog[pack].image,base+'/'+path+'packshot.webp')
 assert.equal(browseCombos()[0].displayParts?.[0],pack)
 assert.equal(milk.units[1].imagePath,path+'pack.jpg')
 milk.units[1].imagePath='uploads/products/user/custom.webp'
 const edited=parseLiveCatalog([milk],categories)
 assert.equal(edited.products[0].saleUnits[1].image,'/uploads/products/user/custom.webp')
})


test('a held listing stays in its slot until the last unit is released; a sold-out product is listed after what can be bought',()=>{
 const held={...rows[0],inventory:{quantity:2,availableQuantity:0}}
 const empty={...rows[1],inventory:{quantity:0,availableQuantity:0}}
 const released={...held,inventory:{quantity:2,availableQuantity:1}}
 activateLiveCatalog(parseLiveCatalog([held,empty],categories))
 const filters=readListFilters()
 const [id]=liveCatalogList(filters).items
 assert.ok(id)
 assert.equal(liveCatalogList(filters).total,2)
 assert.equal(cardStockState(id),'held')
 assert.match(liveStockProblem(id,[],1),/đã hết hàng/)
 refreshCatalogStock(parseLiveCatalog([released,empty],categories))
 assert.equal(liveCatalogList(filters).items[0],id)
 assert.equal(cardStockState(id),null)
 assert.equal(liveStockProblem(id,[],1),'')
 refreshCatalogStock(parseLiveCatalog([{...held,inventory:{quantity:0,availableQuantity:0}},empty],categories))
 assert.equal(liveCatalogList(filters).total,2)
 assert.ok(liveCatalogList(filters).items.includes(id))
 assert.equal(cardStockState(id),'sold-out')
})

test('linked-store refresh distinguishes pause from stock and retains the exact unit',()=>{
 const store={id:'fixture-shop',name:'Gian hàng thử',isOpenNow:true}
 const product={...rows[0],partnerStore:store,units:[
  {id:'single',isDefault:true,name:'Một lon',price:10000,multiplier:1},
  {id:'pack',isDefault:false,name:'Lốc 4 lon',price:36000,multiplier:4},
 ]}
 const read=(isOpenNow:boolean,availableQuantity:number)=>parseLiveCatalog([{
  ...product,partnerStore:{...store,isOpenNow},inventory:{quantity:20,availableQuantity},
 }],categories)
 activateLiveCatalog(read(true,8))
 const [base]=browseProductIds()
 const [,pack]=liveUnitOptions(base)
 assert.equal(itemFor(pack).available,2)
 refreshCatalogStock(read(false,0))
 assert.equal(cardStockState(base),'seller-closed')
 assert.match(liveStockProblem(pack,[],1),/Gian hàng thử tạm đóng, chưa nhận đơn/)
 refreshCatalogStock(read(true,8))
 assert.deepEqual(liveUnitOptions(base),[base,pack])
 assert.equal(itemFor(pack).available,2)
 assert.equal(liveStockProblem(pack,[],1),'')
 refreshCatalogStock(read(true,0))
 assert.match(liveStockProblem(pack,[],1),/đã hết hàng/)
})

test('live combo uses the checkout split only when complete and reconciled',()=>{
 const combo={...rows[2],price:28000,comboItems:[
  {productId:'sku-drink',qty:2,lineNet:18000},{productId:'sku-snack',qty:1,lineNet:10000}]}
 activateLiveCatalog(parseLiveCatalog([rows[0],rows[1],combo],categories))
 assert.deepEqual(comboPricing(browseCombos()[0]).lines.map(l=>l.price),[18000,10000])
 combo.comboItems[0].lineNet=19000
 activateLiveCatalog(parseLiveCatalog([rows[0],rows[1],combo],categories))
 assert.equal(browseCombos()[0].lineTotals,undefined)
 assert.equal(comboPricing(browseCombos()[0]).lines.reduce((s,l)=>s+l.price,0),28000)
})

test('seller cover receipt refreshes mounted V43 art without replacing slots or independent units',()=>{
 const cover='uploads/products/sku-99123/cover.webp'
 const individual='uploads/products/sku-99123/can.webp'
 const sku='sku-99123'
 const item={...rows[0],id:sku,imagePath:cover,units:[
  {id:'single',isDefault:false,name:'Một lon',price:10000,multiplier:1,imagePath:individual},
  {id:'default-pack',isDefault:true,name:'Lốc 4 lon',price:36000,multiplier:4,imagePath:cover},
 ]}
 const bundle={...rows[2],comboItems:[{productId:sku,qty:1},{productId:rows[1].id,qty:1}]}
 const data=(product:typeof item)=>parseLiveCatalog([product,rows[1],bundle],categories)
 activateLiveCatalog(data(item))
 const base=browseProductIds().find(id=>catalog[id].sourceId===sku)!
 const [single,pack]=liveUnitOptions(base)
 const slots=browseProductIds()
 const combo=browseCombos()[0]
 const parts=comboDisplayParts(combo)
 assert.ok(parts.includes(pack), 'Combo displays the exact default sale unit')
 // Model the dependency used by mounted ProductPack components.
 const mounted=computed(()=>{void liveArtworkRevision.value;return catalog[pack].image})
 assert.equal(mounted.value,'/'+cover)
 const previousRevision=liveArtworkRevision.value
 recordProductImageReplacement(cover)
 const next=artworkUrl(cover,'/api')!
 updateLiveCatalogCover(sku,next)
 assert.equal(mounted.value,next)
 assert.match(next,/\?rev=/)
 assert.equal(catalog[single].image,'/'+individual)
 assert.equal(liveArtworkRevision.value,previousRevision+1)
 assert.deepEqual(browseProductIds(),slots)
 assert.deepEqual(comboDisplayParts(combo),parts)
 refreshCatalogStock(data(item))
 assert.equal(mounted.value,next,'Refresh must not undo same-path cover revision')
 assert.equal(liveArtworkRevision.value,previousRevision+1)
 const jpg=cover.replace(/webp$/, 'jpg')
 const stale=data(item),beforeUpload=liveArtworkRevision.value
 recordProductImageReplacement(jpg)
 const selected=artworkUrl(jpg,'/api')!
 updateLiveCatalogCover(sku,selected)
 refreshCatalogStock(stale,beforeUpload)
 assert.equal(mounted.value,selected,'A stock request started before a confirmed upload may not revert the cover')
 refreshCatalogStock(data({...item,imagePath:jpg,units:[item.units[0],{...item.units[1],imagePath:jpg}]}))
 assert.equal(mounted.value,selected)
 assert.equal(catalog[single].image,'/'+individual)
 assert.deepEqual(browseProductIds(),slots)
 assert.deepEqual(liveUnitOptions(base),[single,pack])
})
