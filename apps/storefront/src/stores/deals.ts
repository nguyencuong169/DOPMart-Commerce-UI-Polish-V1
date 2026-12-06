import { defineStore } from 'pinia';
import { reactive, computed, watch } from 'vue';
import { products, loading, error, loadProducts } from './catalog';
export { products, loading, error, loadProducts };
import { readSavedVouchers, writeSavedVouchers, normalizeVoucher } from '../utils/savedVouchers';
export const dealsState=reactive({category:'all',saved:typeof localStorage==='undefined'?[] as string[]:readSavedVouchers(localStorage)});
watch(()=>dealsState.saved, codes=>{if(typeof localStorage!=='undefined')writeSavedVouchers(localStorage,codes);},{deep:true,flush:'sync'});
export function saveVoucher(raw:string){const code=normalizeVoucher(raw);if(code&&code.length<=50&&!dealsState.saved.includes(code)){dealsState.saved.unshift(code);dealsState.saved.splice(30);}}
export const hotItems=computed(()=>products.filter(p=>p.oldPrice!=null&&p.oldPrice>p.price&&(dealsState.category==='all'||p.category===dealsState.category)));
export const useDealsStore=defineStore('deals',()=>({dealsState,products,loading,error,hotItems,loadProducts}));
