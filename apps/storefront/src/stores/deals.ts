import { defineStore } from 'pinia';
import {reactive,computed} from "vue";import {PRODUCTS} from "../data/mockData";export const dealsState=reactive({category:"all",saved:["FREESHIP"]});export const hotItems=computed(()=>PRODUCTS.filter(p=>dealsState.category==="all"?Boolean(p.oldPrice)||["combo","sale"].includes(p.category):p.category===dealsState.category));
export const useDealsStore = defineStore('deals', () => ({ dealsState, hotItems }));
