import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { initializeStores } from './stores';
import '@storefront-design.css';

document.documentElement.dataset.storefrontDesign = __STOREFRONT_DESIGN__;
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
void router.isReady().then(()=>app.mount('#app'));
