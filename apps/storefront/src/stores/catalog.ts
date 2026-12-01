import { defineStore } from 'pinia';
import { reactive, computed, watch, ref } from 'vue';
import { catalogService } from '../services/catalog';
import { remote, request } from '../services/customer';
import type { Product } from '../types';

export const products = reactive<Product[]>([]);
export const categories = reactive<{id:string;name:string}[]>([]);
export const loading = ref(false);
export const error = ref<string | null>(null);

export const catalog = reactive({ category: 'all', sort: 'popular', quick: 'all', page: 1 });

export const filtered = computed(() => {
  const list = products.filter(
    (p) =>
      (catalog.category === 'all' || p.category === catalog.category) &&
      (catalog.quick !== 'featured' || p.isFeatured) &&
      (catalog.quick !== 'new' || p.isNew) &&
      (catalog.quick !== 'sale' || !!p.oldPrice || p.category === 'sale')
  );
  return catalog.sort === 'price-asc'
    ? list.sort((a, b) => a.price - b.price)
    : catalog.sort === 'price-desc'
      ? list.sort((a, b) => b.price - a.price)
      : list;
});

export const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 8)));
watch(totalPages, (n) => {
  catalog.page = Math.min(Math.max(1, catalog.page), n);
});
export const pageItems = computed(() => filtered.value.slice((catalog.page - 1) * 8, catalog.page * 8));

export function resetCatalog() {
  Object.assign(catalog, { category: 'all', quick: 'all', page: 1 });
}

export async function loadProducts() {
  loading.value = true;
  error.value = null;
  try {
    const data = await catalogService.list();
    products.splice(0, products.length, ...data);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

export async function loadCategories() {
  if (!remote) return;
  try {
    const data = await request<{id:string;name:string}[]>('/categories');
    categories.splice(0, categories.length, ...data);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

export const useCatalogStore = defineStore('catalog', () => ({
  products,
  categories,
  catalog,
  filtered,
  totalPages,
  pageItems,
  loading,
  error,
  loadProducts,
  loadCategories,
  resetCatalog,
}));
