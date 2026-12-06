import { defineStore } from 'pinia';
import { reactive, computed, ref } from 'vue';
import { products as sharedProducts, loading, error, loadProducts } from './catalog';
import { PANTRY_RITUALS, HERO_SLIDES } from '../data/homeData';

// The masthead follows the carousel without duplicating any header controls.
export const activeHeroTheme = ref<(typeof HERO_SLIDES)[number]['id']>('brand');

export const homeState = reactive<{ category: string | null; ritual: string | null; query: string }>({ category: null, ritual: null, query: '' });

// Legacy home consumers use the same catalog snapshot, not another API request.
export const products = computed(()=>sharedProducts);
export {loading,error};

export const searchResults = computed(() => {
  const q = homeState.query.trim().toLowerCase();
  if (!q) return [];
  return products.value.filter((p) =>
    [p.name, p.unit, p.category, p.brand].some((x) => x.toLowerCase().includes(q))
  );
});

export const shelfItems = computed(() => {
  const ritual = PANTRY_RITUALS.find((x) => x.id === homeState.ritual);
  const list = homeState.category
    ? products.value.filter((p) => p.category === homeState.category)
    : ritual
      ? products.value.filter((p) => ritual.cats.includes(p.category))
      : products.value.filter((p) => p.isNew);
  return list;
});

export const loadHomeProducts = loadProducts;

export const useHomeStore = defineStore('home', () => ({
  homeState,
  products,
  loading,
  error,
  searchResults,
  shelfItems,
  loadHomeProducts,
}));
