import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './storefront/router'
import { useShellStore, useShoppingStore } from './stores/storefront'
import { startStorefront } from './storefront/controller.js'
import './styles/tokens.css'
import './storefront.css'
import { activateLiveCatalog, catalogState, refreshCatalogStock, liveArtworkRevision } from './domain/catalog'
import { createLiveCommerce, liveApiBase } from './services/liveCommerce'
import { fetchLiveCatalog } from './services/liveCatalog'
import { registerLiveRoutes } from './storefront/router'

async function boot(){
 const query=new URLSearchParams(window.location.search)
 const demo=query.has('khung')||query.get('demo')==='1'||location.protocol==='file:'
 if(!demo){
  const loading=document.createElement('p')
  loading.className='catalog-status'
  loading.setAttribute('role','status')
  loading.textContent='Đang tải danh mục DOP Mart…'
  document.querySelector('#app')?.replaceChildren(loading)
  const base=liveApiBase(import.meta.env.VITE_V43_API_BASE_URL)
  const readCatalog=()=>fetchLiveCatalog(base,fetch,AbortSignal.timeout(5000),true)
  try{activateLiveCatalog(await readCatalog())}
  catch{activateLiveCatalog(null)}
  registerLiveRoutes()
  if(catalogState==='ready'){
   let pending=false,lastCheck=Date.now()
   const refreshStock=async()=>{
    if(document.hidden||pending||Date.now()-lastCheck<2000)return
    pending=true
    lastCheck=Date.now()
    const artworkVersion=liveArtworkRevision.value
    try{refreshCatalogStock(await readCatalog(),artworkVersion)}
    catch{/* Retain the last confirmed snapshot on transient failures. */}
    finally{pending=false}
   }
   document.addEventListener('visibilitychange',refreshStock)
   window.addEventListener('focus',refreshStock)
   window.addEventListener('pageshow',refreshStock)
   window.addEventListener('hashchange',refreshStock)
  }
 }
 const pinia=createPinia()
 const shell=useShellStore(pinia)
 const shopping=useShoppingStore(pinia)
 const commerce=demo?null:createLiveCommerce(liveApiBase(import.meta.env.VITE_V43_API_BASE_URL),localStorage)
 createApp(App,{chrome:shell.chrome,commerce}).use(pinia).use(router).mount('#app')
 startStorefront(shell,shopping,commerce)
}
void boot()
