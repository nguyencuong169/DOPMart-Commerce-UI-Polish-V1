import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { initializeStores } from './stores';
import './assets/styles/main.css';
import { catalogService } from './services/catalog';
import { validateProducts } from './services/productValidation';
import { PRODUCTS, CATEGORIES } from './data/mockData';
const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);
async function bootstrap() {
  if (import.meta.env.VITE_API_MODE === 'remote') {
    try { const [raw,categories] = await Promise.all([catalogService.list(), fetch((import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api')+'/categories').then(r=>{if(!r.ok)throw Error('Categories '+r.status);return r.json()})]); const products=validateProducts(raw); PRODUCTS.splice(0,PRODUCTS.length,...products); CATEGORIES.splice(0,CATEGORIES.length,...categories); }
    catch (error) { console.error(error); const root = document.querySelector('#app'); if (root) root.textContent = 'Không tải được danh mục sản phẩm. Vui lòng tải lại trang.'; return; }
  }
  router.beforeEach(to=>to.name==='pdp'&&!PRODUCTS.length?{name:'catalog'}:true);
  initializeStores(pinia);
  await router.isReady(); if(router.currentRoute.value.name==='pdp'&&!PRODUCTS.length)await router.replace({name:'catalog'}); app.mount('#app');
}
void bootstrap();
