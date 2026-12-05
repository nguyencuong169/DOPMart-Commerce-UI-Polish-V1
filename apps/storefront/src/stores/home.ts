import { defineStore } from 'pinia';
import { reactive, computed, ref } from 'vue';
import { catalogService } from '../services/catalog';
import { PANTRY_RITUALS, HERO_SLIDES } from '../data/homeData';
import type { Product } from '../types';

// The masthead follows the carousel without duplicating any header controls.
export const activeHeroTheme = ref<(typeof HERO_SLIDES)[number]['id']>('brand');

export const homeState = reactive<{ category: string | null; ritual: string | null; query: string }>({ category: null, ritual: null, query: '' });

export const products = ref<Product[]>([]);
export const loading = ref(false);
export const error = ref<string | null>(null);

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

export async function loadHomeProducts() {
  loading.value = true;
  error.value = null;
  try {
    products.value = await catalogService.list();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    products.value = [];
  } finally {
    loading.value = false;
  }
}

export const useHomeStore = defineStore('home', () => ({
  homeState,
  products,
  loading,
  error,
  searchResults,
  shelfItems,
  loadHomeProducts,
}));
