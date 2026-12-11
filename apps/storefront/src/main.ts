import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { initializeStores } from './stores';
import './assets/styles/main.css';
import { loadProducts, loadCategories } from './stores/catalog';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);
initializeStores(pinia);
// Start the shared catalog request concurrently with the initial route chunk.
// Render the masthead and gallery without waiting on the network.
void loadProducts();
void loadCategories();
void router.isReady().then(()=>app.mount('#app'));
