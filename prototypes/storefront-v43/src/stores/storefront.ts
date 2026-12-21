import { loadDrafts, storeDrafts } from '../services/drafts'
import { defineStore } from 'pinia'
import { reactive, watch } from 'vue'
import { localStorefront, bestSellers } from '../services/storefront'
import { catalogState } from '../domain/catalog'
import type { SellerSource } from '../domain/seller'
import type { Chrome } from '../App.vue'

export const useShellStore=defineStore('shell',()=>{
 const chrome=reactive<Chrome>({view:'home', department:-1, panel:'', count:0,group:false,locked:false,member:'',groupShortcut:null,groupMode:null})
 const search=reactive({category:0,query:'',source:'all' as SellerSource})
 return {chrome,search}
})
export const useShoppingStore=defineStore('shopping',()=>{
 const isolated=catalogState!=='demo'||Boolean(new URLSearchParams(location.search).get('khung'))
 const session=reactive(localStorefront.load(isolated))
 const drafts=reactive(loadDrafts(isolated))
 if (!isolated) watch(drafts,storeDrafts,{deep:true,flush:'sync'})
 function persist(){return catalogState==='demo'&&!isolated&&localStorefront.save(session)}
 function collectionIds(section:number,category=0){return localStorefront.products(section,category,session.ordered)}
 function suggested(){return bestSellers(session.ordered)}
 return {session,drafts,persist,collectionIds,suggested}
})
