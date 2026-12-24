import { defineStore } from 'pinia';
import { reactive, ref, watch } from 'vue';
import {remote, connected, request, type ServerOrder} from '../services/customer';
import { normalizeOrderStatus } from '../utils/customerOrders';
export interface Order {sellerOrders?:ServerOrder['sellerOrders'];combos?:ServerOrder['combos'];groupOrder?:ServerOrder['groupOrder'];id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number;nameAtSale?:string|null;unitPrice?:number;unitId?:string|null;unitName?:string|null;unitMultiplier?:number;sourceComboId?:string|null;sellerOrderId?:string|null}[];total:number;payment?:string;prepaidAmount?:number;amountDue?:number;remainingAmountDue?:number;prepaidRefunded?:number;delivery?:Record<string,unknown>;itemsSummary?:string;subtotal?:number;shippingFee?:number;discount?:number;promotionCode?:string|null;promotionKind?:string|null;promotionValue?:number|null;merchandiseDiscount?:number;shippingDiscount?:number}
export const orderState=reactive({orders:[] as Order[]});
export const ordersLoading=ref(false), ordersError=ref('');
function normalizeServerOrder(o:ServerOrder):Order {
  const status=normalizeOrderStatus(o.status);
  return {id:o.id,dateLabel:new Date(o.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),isoDate:o.createdAt,statusKey:status.key,status:status.label,statusNote:'',sellerOrders:o.sellerOrders,combos:o.combos,groupOrder:o.groupOrder,items:o.items.map(i=>({id:i.productId,qty:i.quantity,nameAtSale:i.productNameAtSale,unitPrice:i.unitPrice,unitId:i.unitId,unitName:i.unitName,unitMultiplier:i.unitMultiplier,sourceComboId:i.sourceComboId,sellerOrderId:i.sellerOrderId})),total:o.total,payment:o.payment,prepaidAmount:o.prepaidAmount,amountDue:o.amountDue,remainingAmountDue:o.remainingAmountDue,prepaidRefunded:o.prepaidRefunded,subtotal:o.subtotal,shippingFee:o.shippingFee,discount:o.discount,promotionCode:o.promotionCode,promotionKind:o.promotionKind,promotionValue:o.promotionValue,merchandiseDiscount:o.merchandiseDiscount,shippingDiscount:o.shippingDiscount,delivery:{name:o.recipient,phone:o.phone,street:o.address}};
}
export function rememberServerOrder(o:ServerOrder){if(!connected.value)return;const order=normalizeServerOrder(o);orderState.orders.splice(0,orderState.orders.length,order,...orderState.orders.filter(old=>old.id!==order.id));}
let requestEpoch=0;
let inFlightOrders: Promise<ServerOrder[] | undefined> | null = null;
watch(connected,(value)=>{if(remote&&!value){requestEpoch++;inFlightOrders=null;orderState.orders=[];ordersLoading.value=false;ordersError.value='';}},{flush:'sync'});
export function loadOrders(){
  if(inFlightOrders)return inFlightOrders;
  const epoch=++requestEpoch;ordersLoading.value=true;ordersError.value='';
  const task=(async()=>{
    try{
      const rows=await request<ServerOrder[]>('/commerce/orders');
      if(!connected.value||epoch!==requestEpoch)return;
      orderState.orders.splice(0,orderState.orders.length,...rows.map(normalizeServerOrder));
      return rows;
    }catch{if(epoch===requestEpoch)ordersError.value='Chưa tải được đơn hàng. Vui lòng thử lại.';}
    finally{if(epoch===requestEpoch){ordersLoading.value=false;inFlightOrders=null;}}
  })();
  inFlightOrders=task;
  return task;
}
export const useOrdersStore = defineStore('orders', () => ({ orderState, loadOrders, ordersLoading, ordersError }));
