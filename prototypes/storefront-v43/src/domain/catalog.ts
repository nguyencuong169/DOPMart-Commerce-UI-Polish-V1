import { shallowRef } from 'vue'
import type { LiveCatalog, LiveCatalogState, LiveProduct } from '../services/liveCatalog.ts'
import { rankProducts } from './catalogSearch.ts'
import { sellerSourceMatches, type SellerSource, type SellerSummary } from './seller.ts'
import { unitArtwork } from './catalogArtwork.ts'

export type ItemId = number | string

interface ProductSeed {
 name: string
 unit: string
 price: number
 cat: number
 shop: number
 desc: string
}

export interface Product extends ProductSeed {
 id: number
 theme: number
 facts: number[]
 amount: string
 originalPrice?: number
 brand?: string
 details?: [string,string][]
 partnerStore?: SellerSummary
 sourceId?: string
 image?: string
 basePrice?: number
 baseUnit?: string
 onHand?: number
 physicalStock?: number
 multiplier?: number
 available?: number
 baseId?:number
 unitKey?:string
 defaultSale?:{id:string;name:string;price:number;multiplier:number}
 parts?: never
}

interface ComboSeed {
 key: string
 name: string
 price?: number
 parts: number[]
}

export interface Combo extends ComboSeed {
 unit: string
 price: number
 originalPrice: number
 brand?: string
 partnerStore?: SellerSummary
 sourceId?: string
 available?: number
 isFeatured?: boolean
 isNew?: boolean
 quantities?: number[]
 lineTotals?: number[]
 /** Product ids for artwork and captions only; stock and prices use parts. */
 displayParts?: number[]
 desc?: string
}

const snacks: ProductSeed[] = [
 {name:'Snack khoai tây',unit:'Gói 60 g',price:12000,cat:1,shop:0,desc:'Khoai tây cắt lát gợn sóng, giòn rụm, phủ một lớp muối mỏng.'},
 {name:'Trà đào',unit:'Lon 330 ml',price:15000,cat:3,shop:1,desc:'Trà đen thơm nhẹ, có vị đào chín. Ướp lạnh rồi mở lon ngay giờ nghỉ trưa.'},
 {name:'Bánh xốp sô-cô-la',unit:'Gói 45 g',price:10000,cat:2,shop:2,desc:'Từng lớp bánh xốp xen kẽ kem ca cao, bọc ngoài bằng sô-cô-la sữa.'},
 {name:'Rong biển giòn',unit:'Gói 20 g',price:14000,cat:1,shop:0,desc:'Lá rong biển nướng giòn, rắc mè rang và một chút muối biển.'},
 {name:'Hạt điều rang',unit:'Gói 80 g',price:29000,cat:4,shop:0,desc:'Hạt điều rang vàng, bùi và hơi mặn. Túi có khóa kéo tiện để trong ngăn bàn.'},
 {name:'Cà phê sữa',unit:'Lon 250 ml',price:18000,cat:3,shop:1,desc:'Vị cà phê đậm quyện cùng sữa ngọt. Lắc nhẹ trước khi uống và dùng lạnh.'},
 {name:'Bánh quy hạt sô-cô-la',unit:'Gói 75 g',price:16000,cat:2,shop:2,desc:'Bánh quy bơ giòn với những hạt sô-cô-la nhỏ. Hợp với một ly cà phê sữa.'},
 {name:'Khô gà lá chanh',unit:'Gói 80 g',price:25000,cat:4,shop:0,desc:'Khô gà xé sợi tẩm ớt cay nhẹ, thơm sả và lá chanh.'}
]
const categories=['Tất cả','Snack','Bánh ngọt','Đồ uống','Hạt và đồ khô']
const stores=[
 {name:'Bếp Nhà Mây',cover:7,type:'Snack, hạt và đồ khô'},
 {name:'Trạm Giải Khát',cover:1,type:'Nước ngọt, trà và cà phê'},
 {name:'Tiệm Bánh Bơ',cover:6,type:'Bánh quy và bánh xốp'}
]
const samples=[
 {type:'Cần bán',title:'Giá đỡ laptop gấp gọn',body:'Mình đổi bàn làm việc nên để lại giá đỡ nhôm, còn đủ hộp. Giá 80.000đ, có thể xem vào giờ trưa.',contact:'Hà · Phòng Thiết kế, tầng 3'},
 {type:'Tặng đồ',title:'Tặng hai chậu trầu bà nhỏ',body:'Cây đã ra rễ, hợp để cạnh cửa sổ. Bạn nào muốn nhận thì ghé mình trước khi tan làm nhé.',contact:'An · Phòng Kế toán, tầng 5'},
 {type:'Cần mua',title:'Tìm mua vợt cầu lông',body:'Mình đang tìm một cây vợt nhẹ cho người mới tập. Ngân sách khoảng 300.000đ.',contact:'Nam · Phòng Kỹ thuật, tầng 2'}
]
const themes=[
 ['#16316c','#2d74bc','#398bdd','#336eba'],
 ['#111113','#343436','#cd162b','#07070a'],
 ['#4c071c','#9b3349','#c4395a','#822340'],
 ['#51545a','#a7aaaf','#d51b39','#16171a'],
 ['#102f49','#18826a','#427c29','#09614e'],
 ['#47231b','#ab704e','#aa6036','#763e28'],
 ['#17365f','#5b92b3','#e32138','#295c78'],
 ['#101833','#384486','#c72841','#1a254e']
]
const flavors: [string, number, string, number[]][] = [
 ['DOP Classic',12000,'Cola vị nguyên bản với lớp bọt ga sảng khoái. Ngon nhất khi ướp lạnh, ăn kèm khoai tây giòn.',[150,0,30,41,0]],
 ['DOP Zero Sugar',12000,'Vị cola đậm, không đường. Mở lon thật lạnh và nhâm nhi cùng đồng nghiệp trong giờ nghỉ.',[0,0,40,0,0]],
 ['DOP Cherry',14000,'Vị anh đào chua dịu kết hợp cùng cola thơm ngọt. Thêm vài viên đá để thưởng thức.',[160,0,28,40,0]],
 ['DOP Diet',12000,'Cola vị nhẹ, không đường và ít năng lượng. Thử cùng bánh xốp sô-cô-la cho bữa xế.',[1,0,35,0,0]],
 ['DOP Lime',14000,'Vị chanh xanh thanh mát trong từng ngụm cola. Hợp với một phần khô gà lá chanh.',[135,0,31,34,0]],
 ['DOP Vanilla',15000,'Hương vani mềm dịu, hậu vị caramel. Dùng lạnh cùng vài chiếc bánh quy giòn.',[145,0,32,36,0]],
 ['DOP Crystal',14000,'Soda trong veo với bọt ga nhỏ và hương cam quýt thoảng nhẹ. Uống lạnh để cảm nhận vị thanh mát.',[132,0,25,33,0]],
 ['DOP Cola',15000,'Cola đậm vị với hương caramel rang và bọt ga sảng khoái cho buổi chiều bận rộn.',[148,0,30,37,0]]
]
const snackFacts=[[310,19,300,31,4],[96,0,15,24,0],[220,12,50,25,3],[106,7,190,5,6],[454,37,210,24,14],[144,4,55,24,3],[364,18,220,47,4],[253,6,536,13,37]]
const demoProducts: Product[] = snacks.map((p,i)=>({...p,id:i,theme:[2,5,5,4,7,5,0,2][i],facts:snackFacts[i],amount:p.unit.substring(4)}))
const volumes=[300,330,500,1000,1500,2000],labels=['0,3','0,33','0,5','1','1,5','2']
const variantId=(i: number,s: number)=>s===1?i:16+(i-8)*6+s
flavors.forEach(([name,price,desc,facts],j)=>{
 const id=j+8
 volumes.forEach((v,s)=>{
  const amount=v+' ml'
  demoProducts[variantId(id,s)]={id,name,unit:(s===1?'Lon ':'Chai ')+amount,amount,price:Math.round(price*[.92,1,1.25,1.8,2.25,2.65][s]/1000)*1000,cat:3,shop:1,desc,facts:facts.map(n=>Math.round(n*v/330)),theme:j}
 })
})
// Preserve the lead row of DOP cans, then follow the base catalog order.
const catalog: Record<number,Product> = {...demoProducts}
const ids=demoProducts.flatMap((p,index)=>p.id===index?[index]:[])
 .sort((a,b)=>Number(b>=8)-Number(a>=8))

const promotions={0:10000,2:8000,7:21000,8:10000,10:12000,12:12000}
for(const [id,price] of Object.entries(promotions)){
 const p=catalog[Number(id)]
 p.originalPrice=p.price
 p.price=price
}

const comboSeeds: ComboSeed[] = [
 {key:'combo-2',name:'Nghỉ giữa giờ',price:18000,parts:[0,8]},
 {key:'combo-3',name:'Bữa xế văn phòng',price:36000,parts:[2,6,5]},
 {key:'combo-4',name:'Chia cùng team',price:64000,parts:[3,4,7,12]},
 {key:'combo-5',name:'Trà chiều',parts:[6,1]},
 {key:'combo-6',name:'Giòn vị chanh',parts:[7,12]},
 {key:'combo-7',name:'Hẹn cuối giờ',parts:[0,10,3]}
]
const combos: Combo[] = comboSeeds.map(combo => {
 const originalPrice = combo.parts.reduce((sum, id) => sum + catalog[id].price, 0)
 return {...combo, unit: combo.parts.length+' sản phẩm', originalPrice, price: combo.price ?? originalPrice}
})
const comboByKey=Object.fromEntries(combos.map(combo=>[combo.key,combo]))
function itemFor(id: ItemId): Product | Combo {
 const item = typeof id === 'string' && id.startsWith('combo-') ? comboByKey[id] : catalog[Number(id)]
 if (!item) throw new RangeError('Unknown catalog item: '+id)
 return item
}
const vouchers=[
 {code:'DOP10',amount:10000,min:60000},
 {code:'TEAM20',amount:20000,min:120000}
]
const shopSections=[
 ['Danh mục sản phẩm','danh-muc','Tất cả'],
 ['Sản phẩm mới','san-pham-moi','Mới về'],
 ['Khuyến mãi','khuyen-mai','Khuyến mãi'],
 ['Sản phẩm bán chạy','ban-chay','Bán chạy'],
 ['Combo','combo','Combo'],
 ['Voucher','voucher','Voucher']
]
const newProducts=[14,15,13,12,11,10]
const suggestedBest=[8,0,5,7,9,6]
export { catalog, categories, stores, samples, themes, volumes, labels, variantId, ids,
 combos, comboByKey, itemFor, vouchers, shopSections, newProducts, suggestedBest, promotions }

export function knownItem(id: string): boolean {
 return /^\d+$/.test(id) ? String(Number(id)) === id && Boolean(catalog[Number(id)]) : Object.hasOwn(comboByKey, id)
}

export function plain(value: string): string {
 return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').trim()
}

export const categoryOptions = categories.map((label, value) => ({
 label, value, icon: ['grid', 'snack', 'cake', 'drink', 'nut'][value],
}))

export let catalogState: LiveCatalogState = 'demo'
export const liveIds:number[]=[]
export const liveCombos:Combo[]=[]
export const liveNew:number[]=[]
/** Real catalog facts for the product list: unlike the home shelves, they never depend on which shelf a product landed on. */
export const liveFresh=new Set<number>()
export const liveSalesRank=new Map<number,number>()
export const liveCreatedAt=new Map<number,number>()
export const livePromo:number[]=[]
export const liveFeatured:number[]=[]
export const liveBest:number[]=[]
export const liveCategories:{id:string;value:number;label:string;icon:string}[]=[]
const liveCategoryByValue=new Map<number,string>()
const liveItemKeys=new Map<string,ItemId>()
const variationIds=new Map<number,number[]>()
const legacyUnitIds=new Map<number,number>()
export const liveUnitOptions=(id:ItemId)=>typeof id==='number'?variationIds.get(id)??[]:[]
export const legacyPurchaseId=(id:string)=>String(legacyUnitIds.get(Number(id))??id)
const thumbnailCategory:Record<string,string>={snacks:'snack',candy:'cake',drinks:'drink',dry:'nut',noodles:'noodles'}
function cleanLiveDescription(text?:string):string {
 if(!text)return ''
 return text
  .replace(/\s*[,;–-]?\s*\(?áp dụng trong đợt demo\)?\.?/giu, m => m.trim().endsWith('.') ? '.' : '')
  .replace(/\s+\./g, '.')
  .trim()
}
function liveShopForCategory(category:string):number {
 if(category==='drinks')return 1
 if(category==='candy')return 2
 return 0
}
function stableKey(value:string):number {
 // FNV-1a over UTF-8. Separate from demo IDs, independent of API order.
 let h=2166136261
 for(const byte of new TextEncoder().encode(value))h=Math.imul(h^byte,16777619)
 return 1000+(h>>>0)
}
// Refresh in place so a visible product does not change slots when its last
// unit is reserved or released. Physical stock is not a sellable quantity.
export const liveStockRevision=shallowRef(0)
// Artwork has its own narrow signal so stable cover changes refresh mounted
// images without rebuilding the shelf or replaying product transitions.
export const liveArtworkRevision=shallowRef(0)
export function updateLiveCatalogCover(productId:string,image:string){
 const id=commerceRowItemId({productId})
 if(typeof id!=='number'||!catalog[id]||catalog[id].image===image)return
 catalog[id].image=unitArtwork(productId,image)
 liveArtworkRevision.value++
}

const retainedCatalogStock=new Set<number>()
export function cardStockState(id:ItemId):'held'|'sold-out'|'seller-closed'|null{
 void liveStockRevision.value
 if(typeof id!=='number')return null
 const p=catalog[id]
 if(p?.partnerStore?.isOpenNow===false)return 'seller-closed'
 if(!p?.sourceId || (p.available??0)>0)return null
 return (p.physicalStock??0)>=(p.multiplier??1)?'held':'sold-out'
}
export const showCatalogProduct=(id:number)=>(catalog[id].available??0)>0||retainedCatalogStock.has(id)
export function refreshCatalogStock(data:LiveCatalog,observedArtworkRevision=liveArtworkRevision.value){
 // A catalog read started before a confirmed upload must not restore stale art.
 const allowArtworkChanges=observedArtworkRevision===liveArtworkRevision.value
 const rows=new Map(data.products.map(row=>[row.id,row]))
 let artworkChanged=false
 for(const [sourceId,id] of liveItemKeys){
  const row=rows.get(sourceId)
  if(typeof id==='string'){
   comboByKey[id].available=row?.available??0
   continue
  }
  for(const key of [id,...liveUnitOptions(id).slice(1)]){
   const p=catalog[key]
   if(row){
    p.partnerStore=row.partnerStore
    // Only replace an existing slot's exact sale unit. Never borrow another
    // pack's picture when a SKU has a new or removed unit since the snapshot.
    const unit=p.unitKey?row.saleUnits.find(u=>u.id===p.unitKey):undefined
    if(allowArtworkChanges&&(unit||(!p.unitKey&&!row.saleUnits.length))){
     const next=unit
      ?key===id&&row.saleUnits[0]?.id===unit.id?row.image:unitArtwork(row.id,unit.image??(unit.isDefault?row.defaultImage:undefined))
      :row.image
     if(next!==p.image){p.image=next;artworkChanged=true}
    }
   }
   p.onHand=row?.onHand??0
   p.physicalStock=row?.physicalStock
   p.available=Math.floor(p.onHand/(p.multiplier??1))
  }
  if((catalog[id].available??0)>0||cardStockState(id)==='held')retainedCatalogStock.add(id)
 }
 if(artworkChanged)liveArtworkRevision.value++
 liveStockRevision.value++
}
function registerLiveProduct(row:LiveProduct,category:number,defaultArtIds?:Map<number,number>){
 const id=stableKey(row.id)
 const extraUnits=row.saleUnits.slice(1)
 const variantKeys=extraUnits.map(unit=>2**33+stableKey(JSON.stringify([row.id,unit.id])))
 if(new Set(variantKeys).size!==variantKeys.length||variantKeys.some(key=>catalog[key]))throw Error('Duplicate unit key')
 if(catalog[id])throw Error('Duplicate product key')
 liveItemKeys.set(row.id,id)
 catalog[id]={id,name:row.name,unit:row.unit,price:row.price,desc:cleanLiveDescription(row.desc),cat:category,
  shop:liveShopForCategory(row.category),theme:row.category==='drinks'?0:5,facts:[],amount:row.unit,originalPrice:row.oldPrice,
  sourceId:row.id,brand:row.brand,details:row.details,partnerStore:row.partnerStore,baseUnit:row.baseUnit,basePrice:row.basePrice,onHand:row.onHand,physicalStock:row.physicalStock,multiplier:row.multiplier,image:row.image,available:row.available,
  unitKey:row.saleUnits[0]?.id,defaultSale:row.saleUnits.find(u=>u.isDefault)??row.saleUnits.find(u=>u.multiplier===1)}
 if(row.saleUnits.length>1){
  const keys=[id]
  for(const [index,unit] of extraUnits.entries()){
   const variantKey=variantKeys[index]!
   catalog[variantKey]={...catalog[id],id:variantKey,baseId:id,unitKey:unit.id,unit:unit.name,amount:unit.name,price:unit.price,
    originalPrice:unit.oldPrice,available:Math.floor(row.onHand/unit.multiplier),multiplier:unit.multiplier,image:unitArtwork(row.id,unit.image??(unit.isDefault?row.defaultImage:undefined))}
   keys.push(variantKey)
   if(unit.isDefault&&catalog[id].multiplier!==unit.multiplier){
    legacyUnitIds.set(id,variantKey)
    // The current ComboItem contract uses each product’s default sale unit.
    defaultArtIds?.set(id,variantKey)
   }
  }
  variationIds.set(id,keys)
 }
 liveIds.push(id)
 if(row.available>0||cardStockState(id)==='held')retainedCatalogStock.add(id)
 return id
}

// Load a newly listed partner SKU into the current session without resetting
// routes, existing products, reservations, or either basket.
export function registerLivePartnerProduct(row:LiveProduct,sellerId:string):number|null {
 if(catalogState!=='ready'||row.components||row.category==='combo'||row.partnerStore?.id!==sellerId||row.partnerStore.isOpenNow!==true)return null
 const known=liveItemKeys.get(row.id)
 if(typeof known==='number')return catalog[known]?.partnerStore?.id===sellerId?known:null
 if(known!==undefined)return null
 const id=registerLiveProduct(row,liveCategories.find(item=>item.id===row.category)?.value??0)
 liveStockRevision.value++
 return id
}
export function activateLiveCatalog(data:LiveCatalog|null){
 retainedCatalogStock.clear()
 for(const id of liveIds)delete catalog[id]
 for(const variants of variationIds.values())for(const id of variants.slice(1))delete catalog[id]
 variationIds.clear()
 legacyUnitIds.clear()
 for(const combo of liveCombos)delete comboByKey[combo.key]
 for(const list of [liveIds,liveCombos,liveNew,livePromo,liveFeatured,liveBest,liveCategories])list.length=0
 liveFresh.clear();liveSalesRank.clear();liveCreatedAt.clear()
 liveCategoryByValue.clear()
 liveItemKeys.clear()
 catalogState=data?'ready':'error'
 if(!data)return
 const types=new Map<string,number>()
 const names=new Map(data.categories.map(c=>[c.id,c.name]))
 const usedCategories=new Set(data.products.filter(p=>!p.components&&p.partnerStore?.isOpenNow!==false&&(p.available>0||(p.physicalStock??0)>=p.multiplier)).map(p=>p.category))
 for(const id of [...new Set([...names.keys(),...usedCategories])]){
  if(!usedCategories.has(id))continue
  const key=stableKey(id)
  if(liveCategoryByValue.has(key))throw Error('Duplicate category key')
  types.set(id,key)
  const label=names.get(id)||id
  liveCategoryByValue.set(key,label)
  liveCategories.push({id,value:key,label,icon:thumbnailCategory[id]??'grid'})
 }
 const defaultArtIds=new Map<number,number>()
 const bestRanks=new Map<number,number>()
 // Shelf order is by merit, not by SKU: newest first, deepest markdown first, best seller rank first.
 const newRows:{id:number;at:number}[]=[],promoRows:{id:number;pct:number}[]=[]
 for(const row of data.products){
  if(row.components)continue
  const id=registerLiveProduct(row, types.get(row.category)??0, defaultArtIds)
  if(row.isNew)liveFresh.add(id)
  if(row.salesRank!==undefined)liveSalesRank.set(id,row.salesRank)
  if(row.createdAt!==undefined)liveCreatedAt.set(id,row.createdAt)
  if(row.available>0){
   if(row.homeShelf==='sale'||(row.homeShelf===undefined&&row.oldPrice))promoRows.push({id,pct:row.oldPrice?(row.oldPrice-row.price)/row.oldPrice:0})
   else if(row.homeShelf==='new'||(row.homeShelf===undefined&&row.isNew))newRows.push({id,at:row.createdAt??0})
   else if(row.homeShelf==='best'&&row.bestSellerRank!==undefined)bestRanks.set(id,row.bestSellerRank)
   if(row.isFeatured)liveFeatured.push(id)
  }
 }
 livePromo.push(...promoRows.sort((a,b)=>b.pct-a.pct).map(r=>r.id))
 liveNew.push(...newRows.sort((a,b)=>b.at-a.at).map(r=>r.id))
 liveBest.push(...[...bestRanks].sort((a,b)=>a[1]-b[1]).map(([id])=>id))
 for(const row of data.products){
  if(!row.components)continue
  const parts=row.components.map(p=>liveItemKeys.get(p.productId))
  if(!parts.every((p):p is number=>typeof p==='number'))continue
  const key='combo-db-'+stableKey(row.id)
  if(comboByKey[key])throw Error('Duplicate combo key')
  const quantities=row.components.map(p=>p.qty)
  const amounts=row.components.map(p=>p.lineNet)
  const lineTotals=amounts.every((n):n is number=>n!==undefined)&&amounts.reduce((s,n)=>s+n,0)===row.price
   ? amounts : undefined
  const combo={key,lineTotals,name:row.name,unit:row.unit,price:row.price,desc:cleanLiveDescription(row.desc),parts,quantities,
   displayParts:parts.map(id=>defaultArtIds.get(id)??id),
   originalPrice:row.oldPrice??row.price,sourceId:row.id,brand:row.brand,partnerStore:row.partnerStore,isFeatured:row.isFeatured,isNew:row.isNew,available:row.available}
  liveItemKeys.set(row.id,key)
  comboByKey[key]=combo
  liveCombos.push(combo)
 }
}
export const isDemoSize=(id:ItemId)=>typeof id==='number'&&id>=8&&id<16
export const productCategoryName=(id:number)=>liveCategoryByValue.get(id)??categories[id]??'Sản phẩm'
export const browseProductIds=(store:number|null=null)=>(catalogState==='demo'?ids:liveIds.filter(id=>(catalog[id].available??0)>0))
 .filter(id=>store===null||catalog[id].shop===store)
export const browseCombos=()=>catalogState==='demo'?combos:liveCombos.filter(c=>(c.available??0)>0)
// Cart rows without a unit ID predate unit selection. The server sells the
// advertised default, which need not be the smallest unit used on the shelf.
export function commerceRowItemId(row:{
 productId:string;unitId?:string|null;unit?:{id?:string}|null;unitMultiplier?:number|null
}):ItemId|undefined {
 const key=liveItemKeys.get(row.productId)
 if(key===undefined)return
 const unitId=row.unitId||row.unit?.id
 if(typeof key==='string')return unitId?undefined:key
 const product=catalog[key]
 const expectedId=unitId||product.defaultSale?.id
 const id=expectedId
  ? [key,...liveUnitOptions(key).slice(1)].find(id=>catalog[id]?.unitKey===expectedId)
  : product.unitKey?undefined:key
 if(id===undefined)return
 // An in-flight or stale catalog may disagree with the server; leave the
 // thumbnail empty rather than depicting a different pack size.
 const multiplier=catalog[id]?.multiplier??1
 if(row.unitMultiplier!=null&&row.unitMultiplier!==multiplier)return
 return id
}
// Wishlist entries are saved by product ID, not by the currently viewed shelf unit.
export function wishlistItemId(productId:string):ItemId|undefined {
 const base=liveItemKeys.get(productId)
 if(base===undefined)return
 return commerceRowItemId({productId})??base
}
export function wishlistDetailTarget(id:ItemId){
 if(typeof id==='string')return {item:id}
 const base=catalog[id]?.baseId??id
 return {item:base,unit:base!==id?id:undefined}
}
export const comboDisplayParts=(item:Pick<Combo,'parts'|'displayParts'>)=>item.displayParts??item.parts
export const itemCount=(item:Product|Combo)=>item.parts?(item.quantities??item.parts.map(()=>1)).reduce((a,b)=>a+b,0):1

export function findCatalog(query: string, category: number, store: number | null, source:SellerSource='all') {
 if(catalogState!=='demo'){
  const categoryIds=new Map(liveCategories.map(c=>[c.value,c.id]))
  const tags=liveCategories.map(c=>({id:c.id,name:c.label}))
  const featured=new Set(liveFeatured)
  const products=category===categories.length?[]:rankProducts(browseProductIds(store)
   .filter(id=>(!category||catalog[id].cat===category)&&sellerSourceMatches(source,catalog[id].partnerStore))
   .map(id=>{
    const p=catalog[id]
    return {id,name:p.name,brand:p.brand??'',sellerName:p.partnerStore?.name,keywords:p.desc,unit:[p.unit,p.baseUnit].filter(Boolean).join(' '),category:categoryIds.get(p.cat)??'',
     inventory:{availableQuantity:p.available??0},isFeatured:featured.has(id)}
   }),query,tags).map(hit=>hit.product.id)
  const sets=store===null&&(!category||category===categories.length)?rankProducts(browseCombos().filter(c=>sellerSourceMatches(source,c.partnerStore)).map(c=>({
   key:c.key,name:c.name,brand:c.brand??'',sellerName:c.partnerStore?.name,keywords:c.desc,unit:[c.unit,...c.parts.map(id=>catalog[id].name)].join(' '),
   category:'combo',isFeatured:!!c.isFeatured,inventory:{availableQuantity:c.available??0},
  })),query).map(hit=>hit.product.key):[]
  return {products,sets}
 }
 const text = plain(query)
 const products = browseProductIds(store).filter(id => {
  const p = catalog[id]
  return (!category || category === p.cat) && (store === null || store === p.shop)
    && plain(p.name+' '+productCategoryName(p.cat)+' '+(stores[p.shop]?.name??'')).includes(text)
 })
 const sets = store === null && (!category || category === categories.length)
  ? browseCombos().filter(c => plain('combo '+c.name+' '+c.parts.map(id => catalog[id].name).join(' ')).includes(text)).map(c => c.key)
  : []
 return { products, sets }
}

// Inventory is in base units; combo components use each product’s default sale unit.
export function stockUnits(item:Product|Combo):[number,number][] {
 return item.parts?item.parts.map((id,index)=>[id,(item.quantities?.[index]??1)*(item.sourceId?catalog[id]?.defaultSale?.multiplier??1:1)]):[[item.baseId??item.id,item.multiplier??1]]
}

export function liveStockProblem(id:ItemId, basket:ReadonlyArray<[ItemId,number]>, increment=0):string {
 const item=itemFor(id)
 if(!item.sourceId)return ''
 const same=basket.reduce((n,[key,qty])=>n+(String(key)===String(id)?qty:0),0)
 if(!item.parts&&item.partnerStore?.isOpenNow===false)return item.partnerStore.name+' tạm đóng, chưa nhận đơn.'
 if(!item.available)return item.name+' đã hết hàng.'
 if(same+increment>item.available)return item.name+' chỉ còn '+item.available+' phần.'
 const used=new Map<number,number>()
 for(const [key,count] of [...basket,[id,increment] as [ItemId,number]]){
  if(!knownItem(String(key)))continue
  for(const [sku,amount] of stockUnits(itemFor(key)))used.set(sku,(used.get(sku)??0)+amount*count)
 }
 for(const [sku] of stockUnits(item)){
  const product=catalog[sku]
  if((used.get(sku)??0)>(product.onHand??0))return product.name+' không đủ tồn kho cho số lượng đã chọn.'
 }
 return ''
}
