import { readSellerSummary, type SellerSummary } from '../domain/seller.ts';
import { productDisplayPath } from '../../../../apps/product-image-path.ts';
import { revisedProductImageUrl } from '../../../../apps/product-image-revision.ts';
export interface LiveSaleUnit {
 id:string; name:string; price:number; multiplier:number; oldPrice?:number; image?:string; isDefault:boolean
}
const detailLabels:[string,string][]=[['origin','Xuất xứ'],['shelfLife','Hạn sử dụng'],['calories','Năng lượng'],['sugar','Đường'],['sodium','Natri'],['protein','Protein']]
/** Admin-entered facts shown in the product info panel, in the same labels as the other storefronts. */
function productDetails(value:Record<string,unknown>):[string,string][]{
 return detailLabels.flatMap(([key,label])=>typeof value[key]==='string'&&value[key].trim()?[[label,value[key].trim()] as [string,string]]:[])
}
export interface LiveProduct {
 id: string
 category: string
 name: string
 brand?: string
 details?: [string,string][]
 partnerStore?: SellerSummary
 desc: string
 unit: string
 baseUnit?: string
 price: number
 basePrice: number
 oldPrice?: number
 image?: string
 defaultImage?:string
 isNew: boolean
 isFeatured: boolean
 homeShelf?:'new'|'sale'|'best'|null
 bestSellerRank?:number
 createdAt?:number
 salesRank?:number
 available: number
 onHand: number
 physicalStock?: number
 multiplier: number
 saleUnits:LiveSaleUnit[]
 components?: {productId:string;qty:number;lineNet?:number}[]
}
export interface LiveCategory { id:string; name:string }
export interface LiveCatalog { products:LiveProduct[]; categories:LiveCategory[] }
export type LiveCatalogState = 'demo'|'ready'|'error'
const record = (value:unknown): value is Record<string,unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const integer = (value:unknown): value is number => typeof value==='number' && Number.isSafeInteger(value) && value>=0

export function artworkUrl(raw:unknown, apiBase:string):string|undefined {
 if(typeof raw!=='string')return
 // The public API serves product art under /uploads; never resolve arbitrary URLs from catalog records.
 const path=raw.replace(/^\//,'')
 if(!/^uploads\/products\/(?:[\w.-]+\/)*[\w.-]+\.(?:png|webp|jpe?g|avif|gif)$/i.test(path)||path.split('/').some(v=>v==='..'||v==='.'))return
 return revisedProductImageUrl(apiBase.replace(/\/api\/?$/,'').replace(/\/$/,'')+'/'+productDisplayPath(path),path)
}

export function parseLiveCatalog(raw:unknown, rawCategories:unknown, apiBase='/api'):LiveCatalog {
 if(!Array.isArray(raw)||!Array.isArray(rawCategories))throw Error('Invalid catalog response')
 const rows=new Map<string,LiveProduct>()
 const nested=new Map<string,unknown>()
 // Eligible combos may contain a loose unit that can't fill its own retail pack.
 // Its product data is for combo presentation, not an independent listing.
 for(const value of raw){
  if(record(value)&&value.active!==false&&value.category==='combo'&&Array.isArray(value.comboComponents)){
   for(const part of value.comboComponents)
    if(record(part)&&typeof part.id==='string'&&part.category!=='combo')nested.set(part.id,part)
  }
 }
 for(const value of raw)if(record(value)&&typeof value.id==='string')nested.delete(value.id)
 for(const value of [...raw,...nested.values()]){
  if(!record(value)||typeof value.id!=='string'||!value.id||typeof value.name!=='string'||!value.name.trim()
    ||typeof value.category!=='string'||!integer(value.price))throw Error('Invalid catalog item')
  if(value.active===false)continue
  if(rows.has(value.id))throw Error('Duplicate catalog item')
  const combo=value.category==='combo'
  const saleUnits:LiveSaleUnit[]=!combo&&Array.isArray(value.units)?value.units.flatMap((unit:unknown,index:number)=>{
   if(!record(unit)||!integer(unit.price)||!integer(unit.multiplier)||unit.multiplier<1)return []
   const name=typeof unit.name==='string'&&unit.name.trim()?unit.name.trim():String(value.unit??'')
   return [{id:typeof unit.id==='string'&&unit.id?unit.id:'legacy-'+unit.multiplier+'-'+index,name,
    price:unit.price,multiplier:unit.multiplier,oldPrice:integer(unit.oldPrice)?unit.oldPrice:undefined,
    image:artworkUrl(unit.imagePath,apiBase),isDefault:unit.isDefault===true}]
  }).sort((a:LiveSaleUnit,b:LiveSaleUnit)=>a.multiplier-b.multiplier||Number(b.isDefault)-Number(a.isDefault)):[]
  const selectedUnit=saleUnits[0]
  const price=selectedUnit?.price??value.price
  const previous=selectedUnit?selectedUnit.oldPrice:value.oldPrice
  const partnerStore=readSellerSummary(value.partnerStore)
  if(partnerStore&&record(value.partnerStore))partnerStore.logo=artworkUrl(value.partnerStore.logoPath,apiBase)
  const stock=record(value.inventory)?value.inventory.availableQuantity??value.inventory.quantity:0
  const onHand=partnerStore?.isOpenNow===false?0:integer(stock)?stock:0
  const rawQuantity=record(value.inventory)?value.inventory.quantity:undefined
  const physicalStock=integer(rawQuantity)?rawQuantity:undefined
  const multiplier=selectedUnit?.multiplier??1
  const available=Math.floor(onHand/multiplier)
  const sourceParts=Array.isArray(value.comboItems)?value.comboItems:[]
  const components=combo?sourceParts.flatMap(item=>
   record(item)&&typeof item.productId==='string'&&integer(item.qty)&&item.qty>0
    ?[{productId:item.productId,qty:item.qty,lineNet:integer(item.lineNet)?item.lineNet:undefined}]:[]):undefined
  if(combo&&(!components||components.length<2||components.length!==sourceParts.length))continue
  rows.set(value.id,{
   id:value.id,category:value.category,name:value.name,
   brand:typeof value.brand==='string'?value.brand.trim():undefined,partnerStore,
   details:productDetails(value),
   desc:typeof value.desc==='string'?value.desc:'',
   unit:selectedUnit?.name??(typeof value.unit==='string'?value.unit:''),
   baseUnit:typeof value.unit==='string'?value.unit:undefined,price,basePrice:value.price,
   oldPrice:integer(previous)&&previous>price?previous:undefined,
   // A pack-only legacy image is not a substitute for a verified single unit.
   image:selectedUnit?.image??(!selectedUnit||selectedUnit.isDefault||saleUnits.length===1?artworkUrl(value.imagePath,apiBase):undefined),
   defaultImage:artworkUrl(value.imagePath,apiBase),
   isNew:value.isNew===true,isFeatured:value.isFeatured===true,
   homeShelf:value.homeShelf==='best'||value.homeShelf==='new'||value.homeShelf==='sale'||value.homeShelf===null?value.homeShelf:undefined,
   bestSellerRank:integer(value.bestSellerRank)?value.bestSellerRank:undefined,
   salesRank:integer(value.salesRank)?value.salesRank:undefined,
   createdAt:typeof value.createdAt==='string'&&Number.isFinite(Date.parse(value.createdAt))?Date.parse(value.createdAt):undefined,available,onHand,physicalStock,multiplier,saleUnits,components,
  })
 }
 const products=[...rows.values()].filter(p=>!p.components||p.components.every(part=>{
  const item=rows.get(part.productId)
  return item&&item.category!=='combo'
 }))
 const categories=rawCategories.flatMap(v=>record(v)&&typeof v.id==='string'&&v.id&&typeof v.name==='string'&&v.name
  ?[{id:v.id,name:v.name}]:[])
 return {products,categories}
}

export async function fetchLiveCatalog(base='/api', request=fetch, signal=AbortSignal.timeout(5000),includeHeld=false):Promise<LiveCatalog> {
 const root=base.replace(/\/$/,'')
 async function json(path:string){
  const response=await request(root+path,{signal,headers:{Accept:'application/json'},cache:'no-store'})
  if(!response.ok)throw Error('Catalog request failed: '+response.status)
  return response.json()
 }
 const [products,categories]=await Promise.all([json(includeHeld?'/products':'/products?availableOnly=1'),json('/categories')])
 return parseLiveCatalog(products,categories,root)
}
