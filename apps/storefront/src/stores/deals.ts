import { defineStore } from 'pinia';
import { reactive, computed } from 'vue';
import { products, loading, error, loadProducts } from './catalog';
export { products, loading, error, loadProducts };
export const dealsState=reactive({category:'all',saved:[] as string[]});
export const hotItems=computed(()=>products.filter(p=>p.oldPrice!=null&&p.oldPrice>p.price&&(dealsState.category==='all'||p.category===dealsState.category)));
export const useDealsStore=defineStore('deals',()=>({dealsState,products,loading,error,hotItems,loadProducts}));
