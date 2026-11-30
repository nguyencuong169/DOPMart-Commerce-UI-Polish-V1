import { defineStore } from 'pinia';
import { reactive, computed, watch } from 'vue';
import { PRODUCTS } from '../data/mockData';
export const catalog = reactive({category:'all',sort:'popular',quick:'all',page:1});
export const filtered = computed(() => {
 const list=PRODUCTS.filter(p=>(catalog.category==='all'||p.category===catalog.category)&&(catalog.quick!=='featured'||p.isFeatured)&&(catalog.quick!=='new'||p.isNew)&&(catalog.quick!=='sale'||!!p.oldPrice||p.category==='sale'));
 return catalog.sort==='price-asc'?list.sort((a,b)=>a.price-b.price):catalog.sort==='price-desc'?list.sort((a,b)=>b.price-a.price):list;
});
export const totalPages=computed(()=>Math.max(1,Math.ceil(filtered.value.length/8)));
watch(totalPages,n=>{catalog.page=Math.min(Math.max(1,catalog.page),n)});
export const pageItems=computed(()=>filtered.value.slice((catalog.page-1)*8,catalog.page*8));
export function resetCatalog(){Object.assign(catalog,{category:'all',quick:'all',page:1});}

export const useCatalogStore = defineStore('catalog', () => ({ catalog, filtered, totalPages, pageItems, resetCatalog }));
