import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateLiveCatalog, cardStockState, liveCategories, liveIds } from '../src/domain/catalog.ts'
import { catalogListCategories, filterCatalogList, listHash, liveCatalogList, readListFilters, type CatalogListItem } from '../src/domain/catalogList.ts'
import { DEFAULT_FILTERS, readCatalogQuery } from '../src/domain/catalogNavigation.ts'
import { newFilter } from '../src/domain/shelf.ts'
import { parseLiveCatalog } from '../src/services/liveCatalog.ts'

const drink=(id:number,patch:Partial<CatalogListItem>={}):CatalogListItem=>({
 id,name:'Nước uống '+id,category:'drinks',brand:'TH',unit:'Hộp 180ml',price:10000+id,
 inStock:true,isNew:false,isFeatured:false,...patch
})
const categories=[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]
const query=(products:CatalogListItem[],patch:Partial<typeof DEFAULT_FILTERS>={})=>
 filterCatalogList(products,categories,{...DEFAULT_FILTERS,...patch})

test('counts and brands apply the relevant filters, even with zero results',()=>{
 const products=[
  drink(1,{name:'Sữa TH 180ml',brand:'TH',isNew:true,oldPrice:20000}),
  drink(2,{name:'Coca Cola',brand:'Coca-Cola',inStock:false,oldPrice:16000}),
  drink(3,{name:'Snack khoai',category:'snacks',brand:'Lay’s',isFeatured:true}),
  drink(4,{name:'Combo snack',category:'combo',brand:'DOP Mart',price:50000}),
 ]
 const s=query(products,{quick:'sale',brand:'TH'})
 assert.deepEqual(s.items,[1]);assert.equal(s.counts.drinks,1);assert.equal(s.counts.snacks,0)
 assert.deepEqual(s.brands,['Coca-Cola','TH'],'the sold-out Coca-Cola is on sale too, so its brand stays selectable')
 assert.deepEqual(query(products,{query:'Coca Cola'}).items,[2],'a sold-out product is still found')
 assert.equal(query(products,{}).total,4)
 assert.equal(query(products,{}).items.at(-1),2,'sold-out products come last in the default order')
 assert.deepEqual(query(products,{category:'snacks',brand:'TH'}).brands,['Lay’s','TH'].sort((a,b)=>a.localeCompare(b,'vi')))
 assert.deepEqual(query(products,{category:'combo'}).items,[4])
 assert.deepEqual(query(products,{maxPrice:20000,category:'combo'}).items,[])
})

test('Vietnamese search and brand aliases do not guess pack sizes',()=>{
 const products=[drink(1,{name:'Sữa TH ít đường 180ml'}),drink(2,{name:'Sữa TH ít đường 110ml',unit:'Hộp 110ml'}),
  drink(3,{name:'Nước tăng lực Red Bull',brand:'Red Bull',unit:'Lon 250ml'})]
 assert.deepEqual(query(products,{query:'sua 110ml'}).items,[2])
 assert.deepEqual(query(products,{query:'sua 170ml'}).items,[])
 assert.deepEqual(query(products,{query:'bo huc'}).items,[3])
 assert.equal(query(products,{query:'duonh 110ml'}).approximate,true)
})

test('master sorts, paginates, and clamps filtered list results',()=>{
 const products=Array.from({length:33},(_,i)=>drink(i,{isNew:i===12,isFeatured:i===32,createdAt:i===12?9000:i,salesRank:i===32?1:i===31?2:undefined,oldPrice:i===7?25000:undefined}))
 const page=query(products,{sort:'price-desc',page:2})
 assert.equal(page.total,33);assert.equal(page.pages,3);assert.equal(page.page,2)
 assert.deepEqual(page.pageItems,Array.from({length:15},(_,i)=>17-i))
 assert.equal(query(products,{sort:'discount-desc'}).items[0],7)
 assert.equal(query(products,{sort:'new'}).items[0],12)
 assert.deepEqual(query(products).items.slice(0,3),[32,31,12],'default order: real sales rank first, then the newest')
 assert.equal(query(products,{page:99}).page,3)
 assert.equal(query(products,{brand:'Không có',page:99}).page,1)
})

test('shareable filters survive reload and preserve the legacy new shelf',()=>{
 const f=readListFilters({category:'drinks',q:' sữa ít đường ',brand:'TH true Milk',maxPrice:'50000',inStock:'1',sort:'price-desc',page:'2'})
 const url=listHash(f)
 assert.match(url,/#san-pham\?category=drinks/)
 assert.ok(!url.includes('inStock'))
 assert.deepEqual(readCatalogQuery({inStock:'0'}),DEFAULT_FILTERS)
 assert.deepEqual(readListFilters(Object.fromEntries(new URLSearchParams(url.split('?')[1]))),f)
 assert.equal(listHash(readListFilters({loc:'moi'})),'#san-pham?loc=moi')
 assert.equal(readListFilters({},newFilter).quick,'new')
 assert.deepEqual(readCatalogQuery({page:'0',sort:'invalid',maxPrice:'1e6',inStock:'invalid'}),DEFAULT_FILTERS)
})

test('live catalog uses API brand, stock and default prices without changing the original category rail',()=>{
 const data=parseLiveCatalog([
  {id:'test-001',name:'Sữa thử',category:'drinks',brand:'TH true Milk',price:7000,inventory:{quantity:6},
   units:[{isDefault:true,price:27400,multiplier:4,name:'Lốc 4 hộp'}]},
  {id:'test-002',name:'Bánh thử',category:'snacks',brand:'Bánh ABC',price:12000,inventory:{quantity:0}},
 ],[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'},{id:'dry',name:'Đồ khô'},{id:'combo',name:'Combo'}])
 activateLiveCatalog(data)
 assert.deepEqual(catalogListCategories().map(c=>c.id),['drinks','combo'])
 assert.deepEqual(liveCatalogList({...DEFAULT_FILTERS,brand:'TH true Milk'}).items,[liveIds[0]])
 assert.deepEqual(liveCatalogList({...DEFAULT_FILTERS,maxPrice:20000}).items,[liveIds[1]],'only the sold-out 12.000đ snack is under the cap')
 assert.equal(readListFilters({},liveCategories[0].value).category,'drinks')
 // A sold-out product stays listed (the card says so) but never ahead of what can be bought.
 assert.equal(liveCatalogList(DEFAULT_FILTERS).total,2)
 assert.deepEqual(liveCatalogList(DEFAULT_FILTERS).items,[liveIds[0],liveIds[1]])
 assert.equal(cardStockState(liveIds[1]),'sold-out')
})
