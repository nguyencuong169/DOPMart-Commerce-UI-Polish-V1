import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { initializeStores } from './stores';
import './assets/styles/main.css';
import { loadProducts } from './stores/catalog';
import { useCatalogStore } from './stores/catalog';
import { loadHomeProducts } from './stores/home';
import { CATEGORIES } from './data/mockData';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);

async function bootstrap() {
  if (import.meta.env.VITE_API_MODE === 'remote') {
    try {
      await Promise.all([loadProducts(), loadHomeProducts()]);
      const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
      const res = await fetch(base + '/categories');
      if (!res.ok) throw new Error('Categories ' + res.status);
      const categories = await res.json();
      CATEGORIES.splice(0, CATEGORIES.length, ...categories);
    } catch (error) {
      console.error(error);
      const root = document.querySelector('#app');
      if (root) root.textContent = 'Không tải được danh mục sản phẩm. Vui lòng tải lại trang.';
      return;
    }
  }
  initializeStores(pinia);
  const catalogStore = useCatalogStore();
  router.beforeEach((to) => (to.name === 'pdp' && !catalogStore.products.length ? { name: 'catalog' } : true));
  await router.isReady();
  if (router.currentRoute.value.name === 'pdp' && !catalogStore.products.length) await router.replace({ name: 'catalog' });
  app.mount('#app');
}
void bootstrap();
