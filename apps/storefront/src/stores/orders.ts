import { defineStore } from 'pinia';
import { reactive, ref, watch } from 'vue';
import {remote, connected, request, type ServerOrder} from '../services/customer';
import { DEFAULT_ORDERS } from '../data/mockData';
import { load } from './auth';
import { normalizeOrderStatus } from '../utils/customerOrders';
export interface Order {combos?:ServerOrder['combos'];groupOrder?:ServerOrder['groupOrder'];id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number;unitPrice?:number;sourceComboId?:string|null}[];total:number;payment?:string;delivery?:Record<string,unknown>;itemsSummary?:string;subtotal?:number;shippingFee?:number;discount?:number;promotionCode?:string|null;promotionKind?:string|null;promotionValue?:number|null;merchandiseDiscount?:number;shippingDiscount?:number}
export const orderState=reactive({orders:remote?[] as Order[]:load<Order[]>('dop_v2_orders',DEFAULT_ORDERS)});
export const ordersLoading=ref(false), ordersError=ref('');
function normalizeServerOrder(o:ServerOrder):Order {
  const status=normalizeOrderStatus(o.status);
  return {id:o.id,dateLabel:new Date(o.createdAt).toLocaleString('vi-VN'),isoDate:o.createdAt,statusKey:status.key,status:status.label,statusNote:'',combos:o.combos,groupOrder:o.groupOrder,items:o.items.map(i=>({id:i.productId,qty:i.quantity,unitPrice:i.unitPrice,sourceComboId:i.sourceComboId})),total:o.total,payment:o.payment,subtotal:o.subtotal,shippingFee:o.shippingFee,discount:o.discount,promotionCode:o.promotionCode,promotionKind:o.promotionKind,promotionValue:o.promotionValue,merchandiseDiscount:o.merchandiseDiscount,shippingDiscount:o.shippingDiscount,delivery:{name:o.recipient,phone:o.phone,street:o.address}};
}
export function rememberServerOrder(o:ServerOrder){if(!remote||!connected.value)return;const order=normalizeServerOrder(o);orderState.orders.splice(0,orderState.orders.length,order,...orderState.orders.filter(old=>old.id!==order.id));}
let requestEpoch=0;
watch(connected,(value)=>{if(remote&&!value){requestEpoch++;orderState.orders=[];ordersLoading.value=false;ordersError.value='';}},{flush:'sync'});
export async function loadOrders(){
  if(!remote || ordersLoading.value)return;
  const epoch=++requestEpoch;ordersLoading.value=true;ordersError.value='';
  try{
    const rows=await request<ServerOrder[]>('/commerce/orders');
    if(!connected.value||epoch!==requestEpoch)return;
    orderState.orders.splice(0,orderState.orders.length,...rows.map(normalizeServerOrder));
    return rows;
  }catch{if(epoch===requestEpoch)ordersError.value='Chưa tải được đơn hàng. Vui lòng thử lại.';}
  finally{if(epoch===requestEpoch)ordersLoading.value=false;}
}
export const useOrdersStore = defineStore('orders', () => ({ orderState, loadOrders, ordersLoading, ordersError }));
