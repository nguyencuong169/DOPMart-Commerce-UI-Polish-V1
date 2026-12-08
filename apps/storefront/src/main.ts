import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { reloadRemoteCart, reloadRemoteWishlist, actions } from './runtime/storefront';
import * as customer from './services/customer';
import { router } from './router';
import { initializeStores } from './stores';
import './assets/styles/main.css';
import { loadProducts, loadCategories } from './stores/catalog';
import { preloadLandingHero } from './utils/heroArtwork';

preloadLandingHero(window.location.pathname);

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);
initializeStores(pinia);
// Start the shared catalog request concurrently with the initial route chunk.
// Render the masthead and hero without waiting on the network.
void loadProducts();
void loadCategories();
void router.isReady().then(async()=>{
  if(customer.remote&&customer.connected.value){
    const results=await Promise.allSettled([reloadRemoteCart(),reloadRemoteWishlist()]);
    if(results[0].status==='rejected')actions.showToast('Chưa đồng bộ được giỏ hàng. Vui lòng tải lại trang.','error');
  }
  app.mount('#app');
});
