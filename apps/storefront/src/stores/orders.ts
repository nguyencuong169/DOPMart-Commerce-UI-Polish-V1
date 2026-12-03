import { defineStore } from 'pinia';
import { reactive } from 'vue';
import {remote, request} from '../services/customer';
import { DEFAULT_ORDERS } from '../data/mockData';
import { load } from './auth';
export interface Order {id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number}[];total:number;payment?:string;delivery?:Record<string,unknown>;itemsSummary?:string}
export const orderState=reactive({orders:remote?[] as Order[]:load<Order[]>('dop_v2_orders',DEFAULT_ORDERS)});
export async function loadOrders(){if(!remote)return;try{const rows=await request<{id:string;createdAt:string;status:string;total:number;payment:string;items:{productId:string;quantity:number}[]}[]>('/commerce/orders');orderState.orders.splice(0,orderState.orders.length,...rows.map(o=>({id:o.id,dateLabel:new Date(o.createdAt).toLocaleDateString('vi-VN'),isoDate:o.createdAt,statusKey:o.status==='completed'?'delivered':o.status,status:o.status,statusNote:'',items:o.items.map(i=>({id:i.productId,qty:i.quantity})),total:o.total,payment:o.payment})));}catch(e){console.error('loadOrders',e);}}

export const useOrdersStore = defineStore('orders', () => ({ orderState, loadOrders }));
