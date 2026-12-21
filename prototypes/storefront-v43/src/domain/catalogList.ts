import { browseCombos, catalog, liveCategories, liveFeatured, liveIds, liveNew, showCatalogProduct, type ItemId } from './catalog.ts'
import { clampPage, DEFAULT_FILTERS, PAGE_SIZE, readCatalogQuery, writeCatalogQuery, type CatalogFilters } from './catalogNavigation.ts'
import { rankProducts } from './catalogSearch.ts'
import { sellerSourceMatches, type SellerSummary } from './seller.ts'
import { newFilter } from './shelf.ts'

export interface CatalogListItem {
 id:ItemId; name:string; brand:string; unit:string; category:string; keywords?:string; partnerStore?:SellerSummary;
 price:number; oldPrice?:number; inStock:boolean; isNew:boolean; isFeatured:boolean
}
export interface CatalogListCategory { id:string; name:string; icon?:string }

export const quickFilters = [
 ['all','Mọi trạng thái'],['new','Hàng mới về'],['sale','Đang giảm giá'],['featured','Nổi bật'],
] as const
const discount = (p:CatalogListItem) => p.oldPrice && p.oldPrice>p.price
 ?Math.floor((p.oldPrice-p.price)/p.oldPrice*100):0
const matchesCategory=(p:CatalogListItem,id:string)=>id==='all'||(id==='sale'
 ?(p.oldPrice??0)>p.price:p.category===id)

export function filterCatalogList(products:readonly CatalogListItem[],categories:readonly CatalogListCategory[],filters:CatalogFilters){
 const hits=rankProducts(products.filter(p=>p.inStock&&sellerSourceMatches(filters.source,p.partnerStore)).map(p=>({...p,sellerName:p.partnerStore?.name,inventory:{availableQuantity:1}})),filters.query,categories)
 const withoutBrand=hits.filter(({product:p})=>
  (filters.quick!=='featured'||p.isFeatured)&&(filters.quick!=='new'||p.isNew)&&
  (filters.quick!=='sale'||(p.oldPrice??0)>p.price)&&(!filters.maxPrice||p.price<=filters.maxPrice))
 const matches=withoutBrand.filter(({product:p})=>!filters.brand||p.brand===filters.brand)
 const scoped=matches.filter(({product:p})=>matchesCategory(p,filters.category))
 const brands=[...new Set([...withoutBrand
  .filter(({product:p})=>matchesCategory(p,filters.category)).map(({product:p})=>p.brand),filters.brand].filter(Boolean))]
  .sort((a,b)=>a.localeCompare(b,'vi'))
 const counts=Object.fromEntries([['all',matches.length],...categories
  .map(c=>[c.id,matches.filter(({product:p})=>matchesCategory(p,c.id)).length])])
 const items=scoped.map(hit=>hit.product)
 if(filters.sort==='discount-desc')items.sort((a,b)=>discount(b)-discount(a)||a.price-b.price)
 else if(filters.sort==='price-asc')items.sort((a,b)=>a.price-b.price)
 else if(filters.sort==='price-desc')items.sort((a,b)=>b.price-a.price)
 else if(filters.sort==='new')items.sort((a,b)=>Number(b.isNew)-Number(a.isNew))
 else if(!filters.query.trim())items.sort((a,b)=>Number(b.isFeatured)-Number(a.isFeatured))
 const total=items.length, pages=Math.max(1,Math.ceil(total/PAGE_SIZE)), page=clampPage(filters.page,pages)
 return {items:items.map(p=>p.id),pageItems:items.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map(p=>p.id),total,pages,page,brands,counts,
  approximate:scoped.some(hit=>hit.approximate)}
}

export function catalogListCategories():CatalogListCategory[]{
 return [...liveCategories.filter(c=>c.id!=='combo').map(c=>({id:c.id,name:c.label,icon:c.icon})),{id:'combo',name:'Combo',icon:'bundle'}]
}
export function liveCatalogList(filters:CatalogFilters){
 const foundCategory=new Map(liveCategories.map(c=>[c.value,c.id]))
 const newItems=new Set(liveNew),featured=new Set(liveFeatured)
 const rows:CatalogListItem[]=liveIds.map(id=>{
  const p=catalog[id]
  return {id,name:p.name,brand:p.brand??'',partnerStore:p.partnerStore,keywords:p.desc,unit:[p.unit,p.baseUnit].filter(Boolean).join(' '),category:foundCategory.get(p.cat)??'',
   price:p.price,oldPrice:p.originalPrice,inStock:showCatalogProduct(id),isNew:newItems.has(id),isFeatured:featured.has(id)}
 })
 for(const c of filters.category==='combo'?browseCombos():[]){
  if(!c.sourceId)continue
  rows.push({id:c.key,name:c.name,brand:c.brand??'',partnerStore:c.partnerStore,unit:c.unit,category:'combo',
   price:c.price,oldPrice:c.originalPrice,inStock:(c.available??0)>0,isNew:!!c.isNew,isFeatured:!!c.isFeatured})
 }
 const result=filterCatalogList(rows,catalogListCategories(),filters)
 // Default ordering and card counts stay identical to the v43 shelf.
 const matched=new Set(result.items)
 if(filters.sort==='popular'&&!filters.query.trim()){
  result.items=rows.filter(p=>matched.has(p.id)).map(p=>p.id)
  result.pageItems=result.items.slice((result.page-1)*PAGE_SIZE,result.page*PAGE_SIZE)
 }
 return result
}
export function readListFilters(query:Record<string,unknown>={},legacyShelf=0){
 const filters=readCatalogQuery(query)
 if(typeof query.category!=='string'&&legacyShelf!==newFilter)
  filters.category=liveCategories.find(c=>c.value===legacyShelf)?.id??'all'
 if(typeof query.quick!=='string'&&(legacyShelf===newFilter||query.loc==='moi'))filters.quick='new'
 return filters
}
export function listHash(filters:CatalogFilters=DEFAULT_FILTERS){
 const query=new URLSearchParams(writeCatalogQuery(filters))
 // Continue to accept and generate the saved v43 “Mới về” shelf URL.
 if(query.size===1&&query.get('quick')==='new')return '#san-pham?loc=moi'
 return '#san-pham'+(query.size?'?'+query.toString():'')
}
