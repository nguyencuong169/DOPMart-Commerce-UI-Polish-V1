import { createRenderer, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSellerConsole, type SellerPart, type SellerRequest } from '../src/composables/useSellerConsole';

const order: SellerPart = {
  id:'part-1', orderId:'order-1', sellerName:'Quầy QA', status:'pending',
  subtotal:9000, discount:0, shippingFee:0, total:9000, createdAt:'2026-01-01', items:[],
};
const voucher = {
  id:'voucher-1', partnerStoreId:'qa-seller', code:'QA2K', kind:'fixed' as const,
  value:2000, minimum:9000, quantityLimit:0, active:true,
  startsAt:'2026-01-01T00:00:23.000Z', endsAt:null,
};
const seller = {store:{id:'qa-seller',name:'QA',status:'ACTIVE'}, vouchers:[voucher]};
const renderer=createRenderer({
  createElement:()=>({}), createText:()=>({}), createComment:()=>({}),
  insert:()=>{}, remove:()=>{}, patchProp:()=>{}, setText:()=>{}, setElementText:()=>{},
  parentNode:()=>null, nextSibling:()=>null,
});
let cleanup: (()=>void)|undefined;
function mount(request: SellerRequest, link?:string) {
  const win=new EventTarget();
  vi.stubGlobal('window',Object.assign(win,{setInterval:()=>1,clearInterval:()=>{}}));
  vi.stubGlobal('document',Object.assign(new EventTarget(),{hidden:false,getElementById:()=>null}));
  let ui!:ReturnType<typeof useSellerConsole>;
  const app=renderer.createApp({setup() {ui=useSellerConsole(request,undefined,()=>link);return ()=>h('div');}});
  app.mount({});
  cleanup=()=>app.unmount();
  return {ui,win};
}
afterEach(()=>{cleanup?.();cleanup=undefined;vi.unstubAllGlobals();});

describe('seller console shared by V1, V3 and V43',()=>{
  it('saves explicit voucher fields, preserving the code, owner and unchanged timestamp',async()=>{
    const calls=vi.fn((path:string,_method?:string,_body?:unknown)=> {
      if(path==='/seller')return seller;
      if(path==='/seller/orders/queue')return {pending:0,open:0};
      if(path==='/seller/vouchers/'+voucher.id)return {};
      throw Error(path);
    });
    const request:SellerRequest=async<T>(path:string,method?:string,body?:unknown)=>calls(path,method,body) as T;
    const {ui}=mount(request);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.selectSection('vouchers');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.editVoucher(voucher);
    ui.voucherDraft.value!.active=false;
    await ui.saveVoucher();
    expect(calls).toHaveBeenCalledWith('/seller/vouchers/voucher-1','PATCH',{
      kind:'fixed', value:2000, minimum:9000, quantityLimit:0, active:false,
      startsAt:voucher.startsAt, endsAt:null,
    });
  });

  it('keeps the linked order when it moves to history, without confusing a transient failure with 404',async()=>{
    let latest=[order];
    let result:SellerPart|undefined;
    let detailStatus=503;
    let historyRows:SellerPart[]=[];
    const calls=vi.fn((path:string)=>{
      if(path==='/seller')return seller;
      if(path==='/seller/orders/queue')return {pending:latest.length,open:latest.length};
      if(path==='/seller/orders?scope=open')return latest;
      if(path.startsWith('/seller/orders/history?'))return {page:1,pageSize:20,total:historyRows.length,items:historyRows};
      if(path==='/seller/orders/'+order.id) {
        if(result) return result;
        throw Object.assign(new Error('API '+detailStatus),{status:detailStatus});
      }
      throw Error(path);
    });
    const {ui,win}=mount(async<T>(path:string)=>calls(path) as T,order.id);
    await vi.waitFor(()=>expect(ui.historyBusy.value).toBe(false));
    await vi.waitFor(()=>expect(ui.queue.value?.open).toBe(1));
    expect(ui.openOrders.value.map(x=>x.id)).toEqual([order.id]);

    latest=[];
    win.dispatchEvent(new Event('focus'));
    await vi.waitFor(()=>expect(calls).toHaveBeenCalledWith('/seller/orders/'+order.id));
    await nextTick();
    expect(ui.linkedOrderMissing.value).toBe(false);
    expect(ui.openOrders.value).toHaveLength(1);

    result={...order,status:'cancelled'};
    win.dispatchEvent(new Event('focus'));
    await vi.waitFor(()=>expect(ui.linkedSettledOrder.value?.status).toBe('cancelled'));
    expect(ui.openOrders.value).toHaveLength(0);
    expect(ui.historyOrders.value).toHaveLength(0);
    expect(ui.linkedOrderMissing.value).toBe(false);

    historyRows=Array.from({length:20},(_,index)=>({...order,id:'settled-'+index,status:'completed'}));
    await ui.loadHistory(2);
    expect(ui.historyOrders.value).toHaveLength(20);
    expect(ui.linkedSettledOrder.value?.id).toBe(order.id);
    historyRows=[result];
    await ui.loadHistory(1);
    expect(ui.historyOrders.value.map(row=>row.id)).toEqual([order.id]);
    expect(ui.linkedSettledOrder.value).toBeNull();

    historyRows=[];
    await ui.loadHistory(1);
    result=undefined;detailStatus=404;
    win.dispatchEvent(new Event('focus'));
    await vi.waitFor(()=>expect(ui.linkedOrderMissing.value).toBe(true));
    expect(ui.historyOrders.value).toHaveLength(0);
  });
});
