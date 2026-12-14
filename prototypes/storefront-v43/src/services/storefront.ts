import { newFilter } from '../domain/shelf.ts'
import { catalog, combos, ids, newProducts, promotions, suggestedBest, type ItemId } from '../domain/catalog.ts'
import { readSession,writeSession,type Session } from '../domain/session.ts'

// Synchronous cache boundary. Network adapters must hydrate the cache before mounting.
export interface StorefrontRepository {
 load(isolated:boolean):Session
 save(session:Session):boolean
 products(section:number,category:number,ordered:Session['ordered']):ItemId[]
}
export function bestSellers(ordered:Session['ordered']){
 const ranked=ids.filter(id=>ordered[id]>0).sort((a,b)=>ordered[b]-ordered[a])
 return ranked.length?ranked.slice(0,6):suggestedBest
}
export const localStorefront:StorefrontRepository={
 load:readSession,save:writeSession,
 products(section,category,ordered){
  switch(section){
   case 0:return category===newFilter?newProducts:category?ids.filter(id=>catalog[id].cat===category):ids
   case 1:return newProducts
   case 2:return Object.keys(promotions).map(Number)
   case 3:return bestSellers(ordered)
   case 4:return combos.map(c=>c.key)
   default:return []
  }
 }
}
