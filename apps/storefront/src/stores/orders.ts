import { defineStore } from 'pinia';
import { reactive } from 'vue';
import {remote} from '../services/customer';
import { DEFAULT_ORDERS } from '../data/mockData';
import { load } from './auth';
export interface Order {id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number}[];total:number;payment?:string;delivery?:Record<string,unknown>}
export const orderState=reactive({orders:remote?[] as Order[]:load<Order[]>('dop_v2_orders',DEFAULT_ORDERS)});

export const useOrdersStore = defineStore('orders', () => ({ orderState }));
