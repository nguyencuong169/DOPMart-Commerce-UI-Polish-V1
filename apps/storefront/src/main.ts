import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { initializeStores } from './stores';
import './assets/styles/main.css';
import { loadProducts } from './stores/catalog';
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
      /* keep mock categories when remote API is unreachable; app still mounts */
    }
  }
  initializeStores(pinia);
  await router.isReady();
  app.mount('#app');
}
void bootstrap();
