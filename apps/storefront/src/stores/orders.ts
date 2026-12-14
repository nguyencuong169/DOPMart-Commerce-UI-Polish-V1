import { defineStore } from 'pinia';
import { reactive, ref, watch } from 'vue';
import {remote, connected, request, type ServerOrder} from '../services/customer';
import { normalizeOrderStatus } from '../utils/customerOrders';
export interface Order {combos?:ServerOrder['combos'];groupOrder?:ServerOrder['groupOrder'];id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number;unitPrice?:number;unitName?:string|null;unitMultiplier?:number;sourceComboId?:string|null}[];total:number;payment?:string;delivery?:Record<string,unknown>;itemsSummary?:string;subtotal?:number;shippingFee?:number;discount?:number;promotionCode?:string|null;promotionKind?:string|null;promotionValue?:number|null;merchandiseDiscount?:number;shippingDiscount?:number}
export const orderState=reactive({orders:[] as Order[]});
export const ordersLoading=ref(false), ordersError=ref('');
function normalizeServerOrder(o:ServerOrder):Order {
  const status=normalizeOrderStatus(o.status);
  return {id:o.id,dateLabel:new Date(o.createdAt).toLocaleString('vi-VN'),isoDate:o.createdAt,statusKey:status.key,status:status.label,statusNote:'',combos:o.combos,groupOrder:o.groupOrder,items:o.items.map(i=>({id:i.productId,qty:i.quantity,unitPrice:i.unitPrice,unitName:i.unitName,unitMultiplier:i.unitMultiplier,sourceComboId:i.sourceComboId})),total:o.total,payment:o.payment,subtotal:o.subtotal,shippingFee:o.shippingFee,discount:o.discount,promotionCode:o.promotionCode,promotionKind:o.promotionKind,promotionValue:o.promotionValue,merchandiseDiscount:o.merchandiseDiscount,shippingDiscount:o.shippingDiscount,delivery:{name:o.recipient,phone:o.phone,street:o.address}};
}
export function rememberServerOrder(o:ServerOrder){if(!connected.value)return;const order=normalizeServerOrder(o);orderState.orders.splice(0,orderState.orders.length,order,...orderState.orders.filter(old=>old.id!==order.id));}
let requestEpoch = 0;
let pendingOrders: Promise<ServerOrder[] | undefined> | undefined;
watch(connected, (value) => {
  if (remote && !value) {
    requestEpoch++;
    pendingOrders = undefined;
    orderState.orders = [];
    ordersLoading.value = false;
    ordersError.value = '';
  }
}, {flush: 'sync'});

// The home shelf and checkout recovery both need the result of the same read.
export function loadOrders() {
  if (pendingOrders) return pendingOrders;
  const epoch = ++requestEpoch;
  ordersLoading.value = true;
  ordersError.value = '';
  pendingOrders = request<ServerOrder[]>('/commerce/orders')
    .then(rows => {
      if (!connected.value || epoch !== requestEpoch) return;
      orderState.orders.splice(0, orderState.orders.length, ...rows.map(normalizeServerOrder));
      return rows;
    })
    .catch(() => {
      if (epoch === requestEpoch) ordersError.value = 'Chưa tải được đơn hàng. Vui lòng thử lại.';
      return undefined;
    })
    .finally(() => {
      if (epoch === requestEpoch) {
        pendingOrders = undefined;
        ordersLoading.value = false;
      }
    });
  return pendingOrders;
}
export const useOrdersStore = defineStore('orders', () => ({ orderState, loadOrders, ordersLoading, ordersError }));
