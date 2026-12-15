import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './storefront/router'
import { useShellStore, useShoppingStore } from './stores/storefront'
import { startStorefront } from './storefront/controller.js'
import './styles/tokens.css'
import './storefront.css'
import { activateLiveCatalog } from './domain/catalog'
import { liveApiBase } from './services/liveCommerce'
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
  try{activateLiveCatalog(await fetchLiveCatalog(liveApiBase(import.meta.env.VITE_V43_API_BASE_URL)))}
  catch{activateLiveCatalog(null)}
  registerLiveRoutes()
 }
 const pinia=createPinia()
 const shell=useShellStore(pinia)
 const shopping=useShoppingStore(pinia)
 createApp(App,{chrome:shell.chrome}).use(pinia).use(router).mount('#app')
 startStorefront(shell,shopping)
}
void boot()
