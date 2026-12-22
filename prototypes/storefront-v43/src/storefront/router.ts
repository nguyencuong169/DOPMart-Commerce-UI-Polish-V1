import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'
import { newFilter, newPath } from '../domain/shelf.ts'
import { categories, plain, shopSections, combos, ids, volumes, liveIds, liveCombos, liveCategories, isDemoSize, liveUnitOptions } from '../domain/catalog.ts'
import { sellerHref, validSellerId } from '../domain/seller.ts'
import { contentRoutes, type StorefrontView } from './routes.ts'

// Retain shared #mon-8?ml=... links. Browser history also contains same-URL drawer
// entries, so it has one writer. Vue Router resolves and tracks the page layer.
export const categoryRoutes=categories.map((label,n)=>'san-pham'+(n?'/'+plain(label).replaceAll(' ','-'):''))
type Target={ view:StorefrontView; i:number|string }
const records:RouteRecordRaw[]=[]
function page(view:StorefrontView,i:Target['i'],slug:string,alias:string[]=[]){
 records.push({path:'/'+slug,name:view+'-'+i,alias:alias.map(a=>'/'+a),meta:{view,i},component:{render:()=>null}})
}
page('home',0,'trang-chu',[''])
page('home',1,'gio-nghi')
page('group',0,'dat-hang-nhom',['nhom'])
page('group',1,'lich-su-nhom')
categoryRoutes.forEach((slug,i)=>page('shelf',i,slug,i?[]:['danh-muc','an-vat','products','catalog']))
shopSections.forEach(([,slug],i)=>{if(i===1)page('shelf',newFilter,slug)
 else if(i)page('shop',i,slug)})
combos.forEach(c=>page('combo',c.key,c.key))
ids.forEach(i=>page('detail',i,'mon-'+i))
for(const [view,{slug}] of Object.entries(contentRoutes))page(view as StorefrontView,0,slug)
records.push({path:'/:pathMatch(.*)*',redirect:'/trang-chu'})
export const router=createRouter({history:createMemoryHistory(),routes:records})
export function registerLiveDetailRoute(i:number){
 const name='detail-'+i
 if(!router.hasRoute(name))router.addRoute({path:'/mon-db-'+i,name,meta:{view:'detail',i},component:{render:()=>null}})
}
export function registerLiveRoutes(){
 for(const i of liveIds)registerLiveDetailRoute(i)
 for(const c of liveCombos)router.addRoute({path:'/'+c.key,name:'combo-'+c.key,meta:{view:'combo',i:c.key},component:{render:()=>null}})
 for(const c of liveCategories)router.addRoute({path:'/san-pham/loai-'+c.value,name:'shelf-'+c.value,meta:{view:'shelf',i:c.value},component:{render:()=>null}})
}
export function hashFor(view:StorefrontView,i:Target['i']=0){
 if(view==='partners'&&validSellerId(i))return sellerHref(i)
 if(view==='shelf'&&i===newFilter)return '#'+newPath
 return '#'+router.resolve({name:view+'-'+i}).path.slice(1)
}
export function resolvePage(raw:string){
 const route=router.resolve('/'+raw)
 const {view='home',i:base=0}=route.meta as Partial<Target>
 const i=view==='partners'&&validSellerId(route.query.quay)?route.query.quay:view==='shelf'&&base===0&&route.query.loc==='moi'?newFilter:base
 const ml=route.query.ml
 const index=volumes.indexOf(Number(ml))
 const unit=route.query.unit
 const unitKey=typeof unit==='string'&&/^\d+$/.test(unit)?Number(unit):0
 const validUnit=view==='detail'&&liveUnitOptions(i).includes(unitKey)
 return {view,i,size:validUnit?unitKey:index<0?1:index,invalid:view==='detail'&&(
  (ml!==undefined&&(index<0||!isDemoSize(i)))||(unit!==undefined&&!validUnit))}
}
export function syncPage(view:StorefrontView,i:Target['i'],size:number){
 if(view==='partners')return router.replace({name:'partners-0',query:validSellerId(i)?{quay:i}:{}})
 if(view==='shelf'&&i===newFilter)return router.replace('/'+newPath)
 const query=view==='detail'&&isDemoSize(i)&&size!==1?{ml:String(volumes[size])}
  :view==='detail'&&size!==i&&liveUnitOptions(i).includes(size)?{unit:String(size)}:{}
 return router.replace({name:view+'-'+i,query})
}
