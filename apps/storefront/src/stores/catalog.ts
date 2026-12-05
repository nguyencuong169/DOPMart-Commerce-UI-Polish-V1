import { defineStore } from 'pinia';
import { reactive, computed, watch, ref } from 'vue';
import { CATEGORIES } from '../data/mockData';
import { catalogService } from '../services/catalog';
import { remote, request } from '../services/customer';
import { createRequestGate } from '../utils/requestGate';
import type { Product } from '../types';

export const products = reactive<Product[]>([]);
export const categories = reactive<{id:string;name:string}[]>(CATEGORIES.map(c=>({...c})));
export const loading = ref(false);
export const error = ref<string | null>(null);

export const catalog = reactive({ category: 'all', sort: 'popular', quick: 'all', page: 1, query: '', brand: '', maxPrice: 0, inStock: false });

export const normalizeSearch = (s:string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
export const matchingProducts = computed(() => products.filter(p =>
  (catalog.quick !== 'featured' || p.isFeatured) &&
  (catalog.quick !== 'new' || p.isNew) &&
  (catalog.quick !== 'sale' || (p.oldPrice != null && p.oldPrice > p.price)) &&
  (!catalog.brand || p.brand === catalog.brand) &&
  (!catalog.maxPrice || p.price <= catalog.maxPrice) &&
  (!catalog.inStock || (p.inventory != null && p.inventory.quantity > 0)) &&
  (!catalog.query.trim() || normalizeSearch([p.name,p.brand,p.unit,p.category,categories.find(c=>c.id===p.category)?.name||''].join(' ')).includes(normalizeSearch(catalog.query.trim())))
));
export function matchesCategory(p: Product, id: string) {
  return id === 'all' || (id === 'sale' ? p.oldPrice != null && p.oldPrice > p.price : p.category === id);
}
export const filtered = computed(() => {
  const list = matchingProducts.value.filter(p=>matchesCategory(p, catalog.category));
  return catalog.sort==='price-asc'?list.sort((a,b)=>a.price-b.price):catalog.sort==='price-desc'?list.sort((a,b)=>b.price-a.price):catalog.sort==='new'?list.sort((a,b)=>Number(b.isNew)-Number(a.isNew)):list.sort((a,b)=>Number(b.isFeatured)-Number(a.isFeatured));
});
export const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 8)));
watch(totalPages, (n) => {
  catalog.page = Math.min(Math.max(1, catalog.page), n);
});
export const pageItems = computed(() => filtered.value.slice((catalog.page - 1) * 8, catalog.page * 8));

export function resetCatalog() {
  Object.assign(catalog, { category: 'all', quick: 'all', page: 1, query: '', brand: '', maxPrice: 0, inStock: false });
}

// Keep a short-lived catalog snapshot across routes; never duplicate in-flight reads.
const productGate=createRequestGate(()=>catalogService.list(),15_000);
const categoryGate=createRequestGate(()=>request<{id:string;name:string}[]>('/categories'),60_000);
let productTask:Promise<void>|undefined, categoryTask:Promise<void>|undefined;
export function loadProducts():Promise<void> {
  if(productTask)return productTask;
  if(productGate.fresh()&&!error.value)return Promise.resolve();
  loading.value=true;error.value=null;
  productTask=productGate.get().then(data=>{
    products.splice(0,products.length,...data);
  }).catch(e=>{error.value=e instanceof Error?e.message:String(e);}).finally(()=>{loading.value=false;productTask=undefined;});
  return productTask;
}
export function loadCategories():Promise<void> {
  if(!remote||categoryGate.fresh())return Promise.resolve();
  if(categoryTask)return categoryTask;
  categoryTask=categoryGate.get().then(data=>{categories.splice(0,categories.length,...data);}).catch(e=>{console.error('loadCategories',e);}).finally(()=>{categoryTask=undefined;});
  return categoryTask;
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
