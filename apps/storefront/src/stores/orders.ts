import { defineStore } from 'pinia';
import { reactive, ref, watch } from 'vue';
import {remote, connected, request, type ServerOrder} from '../services/customer';
import { normalizeOrderStatus, type RebuySummaryRow } from '../utils/customerOrders';
export interface Order {sellerOrders?:ServerOrder['sellerOrders'];combos?:ServerOrder['combos'];groupOrder?:ServerOrder['groupOrder'];id:string;dateLabel:string;isoDate:string;statusKey:string;status:string;statusNote:string;items:{id:string;qty:number;nameAtSale?:string|null;unitPrice?:number;unitId?:string|null;unitName?:string|null;unitMultiplier?:number;sourceComboId?:string|null;sellerOrderId?:string|null}[];total:number;payment?:string;prepaidAmount?:number;amountDue?:number;remainingAmountDue?:number;prepaidRefunded?:number;delivery?:Record<string,unknown>;itemsSummary?:string;subtotal?:number;shippingFee?:number;discount?:number;promotionCode?:string|null;promotionKind?:string|null;promotionValue?:number|null;merchandiseDiscount?:number;shippingDiscount?:number}
export const orderState=reactive({orders:[] as Order[]});
export const ordersLoading=ref(false), ordersError=ref('');
function normalizeServerOrder(o:ServerOrder):Order {
  const status=normalizeOrderStatus(o.status);
  return {id:o.id,dateLabel:new Date(o.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),isoDate:o.createdAt,statusKey:status.key,status:status.label,statusNote:'',sellerOrders:o.sellerOrders,combos:o.combos,groupOrder:o.groupOrder,items:o.items.map(i=>({id:i.productId,qty:i.quantity,nameAtSale:i.productNameAtSale,unitPrice:i.unitPrice,unitId:i.unitId,unitName:i.unitName,unitMultiplier:i.unitMultiplier,sourceComboId:i.sourceComboId,sellerOrderId:i.sellerOrderId})),total:o.total,payment:o.payment,prepaidAmount:o.prepaidAmount,amountDue:o.amountDue,remainingAmountDue:o.remainingAmountDue,prepaidRefunded:o.prepaidRefunded,subtotal:o.subtotal,shippingFee:o.shippingFee,discount:o.discount,promotionCode:o.promotionCode,promotionKind:o.promotionKind,promotionValue:o.promotionValue,merchandiseDiscount:o.merchandiseDiscount,shippingDiscount:o.shippingDiscount,delivery:{name:o.recipient,phone:o.phone,street:o.address}};
}
export function rememberServerOrder(o:ServerOrder){if(!connected.value)return;const order=normalizeServerOrder(o);orderState.orders.splice(0,orderState.orders.length,order,...orderState.orders.filter(old=>old.id!==order.id));}
export interface OrderPageQuery {page?:number;limit?:number;status?:string;q?:string;sort?:string;id?:string;checkoutKey?:string}
export interface OrderPage {items:ServerOrder[];total:number;counts:Record<string,number>;activeCount:number}
export const ordersTotal=ref(0),orderCounts=ref<Record<string,number>>({});
export const serverPaged=ref(false);
export const rebuySummary=ref<RebuySummaryRow[]|null>(null),rebuySummaryError=ref('');
let requestEpoch=0, authEpoch=0;
let inFlightOrders: Promise<ServerOrder[] | undefined> | null = null;
let inFlightKey='';
watch(connected,(value)=>{if(remote&&!value){authEpoch++;requestEpoch++;inFlightOrders=null;inFlightKey='';orderState.orders=[];ordersTotal.value=0;orderCounts.value={};serverPaged.value=false;rebuySummary.value=null;rebuySummaryError.value='';ordersLoading.value=false;ordersError.value='';}},{flush:'sync'});
function pathFor(query:OrderPageQuery,meta=false){
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(query)){if(v!==undefined&&v!=='')params.set(k,String(v));}
 if(meta)params.set('meta','1');
 return '/commerce/orders'+(params.size?'?'+params:'');
}
export async function findServerOrder(query:Pick<OrderPageQuery,'id'|'checkoutKey'>){
 const epoch=authEpoch;
 try{
   const rows=await request<ServerOrder[]>(pathFor(query));
   if(epoch!==authEpoch||!connected.value)return;
   return rows.filter(row=>query.id?row.id===query.id:row.checkoutKey===query.checkoutKey);
 }catch{return undefined;}
}
export function loadOrders(query?:OrderPageQuery){
 const key=JSON.stringify(query??{});
 if(inFlightOrders&&inFlightKey===key)return inFlightOrders;
 inFlightKey=key;
 const epoch=++requestEpoch;ordersLoading.value=true;ordersError.value='';
 const task=(async()=>{
   try{
     const response=await request<ServerOrder[]|OrderPage>(pathFor(query??{limit:20},true));
     if(!connected.value||epoch!==requestEpoch)return;
     const rows=Array.isArray(response)?response:response.items;
     serverPaged.value=!Array.isArray(response);
     ordersTotal.value=Array.isArray(response)?rows.length:response.total;
     if(!Array.isArray(response))orderCounts.value=response.counts;
     else {rebuySummary.value=null;rebuySummaryError.value='';}
     // Account overview needs the latest active and delivered orders even when
     // neither appears on the latest unfiltered page.
     if(!query&&!Array.isArray(response)){
       const extra=await Promise.all([request<ServerOrder[]>(pathFor({status:'active',limit:1})),request<ServerOrder[]>(pathFor({status:'delivered',limit:1}))]);
       if(!connected.value||epoch!==requestEpoch)return;
       const combined=[...new Map([...rows,...extra.flat()].map(row=>[row.id,row])).values()];
       orderState.orders.splice(0,orderState.orders.length,...combined.map(normalizeServerOrder));
       rebuySummaryError.value='';
       try {
         const summary:RebuySummaryRow[]=[];
         // Bounded pages of distinct candidate summaries, not order payloads.
         for(let page=1;;page++){
           if(epoch!==requestEpoch||!connected.value)return;
           const data=await request<{items:RebuySummaryRow[];hasMore:boolean}>('/commerce/orders/rebuy-summary?page='+page+'&limit=100');
           if(epoch!==requestEpoch||!connected.value)return;
           if(!Array.isArray(data.items)||typeof data.hasMore!=='boolean'||(data.hasMore&&!data.items.length))throw Error('Invalid rebuy summary');
           summary.push(...data.items);
           if(!data.hasMore)break;
         }
         if(epoch===requestEpoch&&connected.value)rebuySummary.value=summary;
       }catch{if(epoch===requestEpoch)rebuySummaryError.value='Chưa kiểm tra được gợi ý mua lại.';}

     }else{
       orderState.orders.splice(0,orderState.orders.length,...rows.map(normalizeServerOrder));
     }
     return rows;
   }catch{if(epoch===requestEpoch)ordersError.value='Chưa tải được đơn hàng. Vui lòng thử lại.';}
   finally{if(epoch===requestEpoch){ordersLoading.value=false;inFlightOrders=null;}}
 })();
 inFlightOrders=task;
 return task;
}
export const useOrdersStore = defineStore('orders', () => ({ orderState, loadOrders, ordersLoading, ordersError }));
