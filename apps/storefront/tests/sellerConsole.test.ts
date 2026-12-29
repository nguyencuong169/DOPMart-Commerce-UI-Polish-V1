import { createRenderer, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextSellerVoucherBoundary, sellerVoucherRemaining, sellerVoucherState } from '../src/utils/sellerVoucherState';
import { sellerProductStatus, sellerProductStatuses, useSellerConsole, type SellerPart, type SellerRequest } from '../src/composables/useSellerConsole';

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
  let tick=()=>{};
  vi.stubGlobal('window',Object.assign(win,{setInterval:(callback:()=>void)=>{tick=callback;return 1;},clearInterval:()=>{}}));
  vi.stubGlobal('document',Object.assign(new EventTarget(),{hidden:false,getElementById:()=>null}));
  let ui!:ReturnType<typeof useSellerConsole>;
  const app=renderer.createApp({setup() {ui=useSellerConsole(request,undefined,()=>link);return ()=>h('div');}});
  app.mount({});
  cleanup=()=>app.unmount();
  return {ui,win,poll:()=>tick()};
}
afterEach(()=>{cleanup?.();cleanup=undefined;vi.unstubAllGlobals();});

describe('seller console shared by V1, V3 and V43',()=>{
  it('uses available stock for both the label and the search/status filters',async()=>{
    const sample={name:'Trà mơ',category:'drinks',unit:'chai',price:9000,active:true};
    const products=[
      {...sample,id:'available',inventory:{quantity:5,reservedQuantity:2}},
      {...sample,id:'reserved',inventory:{quantity:5,reservedQuantity:5}},
      {...sample,id:'empty',inventory:{quantity:0,reservedQuantity:0}},
      {...sample,id:'missing'},
      {...sample,id:'hidden',active:false,inventory:{quantity:5,reservedQuantity:0}},
    ];
    const {ui}=mount(async<T>(path:string)=>(
      path==='/seller'?{...seller,products}:{pending:0,open:0}
    ) as T);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    const ids=()=>ui.filteredProducts.value.map(row=>row.id);
    expect(ids()).toEqual(['available','reserved','empty','missing','hidden']);
    expect(ui.filteredProducts.value.map(row=>sellerProductStatuses[sellerProductStatus(row)]))
      .toEqual(['Đang bán','Hết hàng','Hết hàng','Hết hàng','Đang ẩn']);
    ui.productSearch.value='tra mo';
    ui.productState.value='active';
    expect(ids()).toEqual(['available']);
    ui.productState.value='hidden';
    expect(ids()).toEqual(['hidden']);
    ui.productState.value='outOfStock';
    expect(ids()).toEqual(['reserved','empty','missing']);
    ui.productSearch.value='reserved';
    expect(ids()).toEqual(['reserved']);
    ui.data.value!.products![1]!.inventory!.reservedQuantity=4;
    expect(ids()).toEqual([]);
    ui.productState.value='active';
    expect(ids()).toEqual(['reserved']);
  });

  it('keeps a linked order visible when switching panels without duplicating history matches', async()=>{
    const cancelled = {...order,status:'cancelled'};
    let historyRows: SellerPart[] = [];
    const {ui}=mount(async<T>(path:string)=>{
      if(path==='/seller') return seller as T;
      if(path==='/seller/orders?scope=open') return [] as T;
      if(path==='/seller/orders/queue') return {pending:0,open:0} as T;
      if(path==='/seller/orders/'+order.id) return cancelled as T;
      if(path.startsWith('/seller/orders/history?')) return {page:1,pageSize:20,total:historyRows.length,items:historyRows} as T;
      throw Error(path);
    },order.id);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    expect(ui.orderGroups.value).toEqual([{kind:'linked',rows:[cancelled]},{kind:'open',rows:[]}]);
    ui.selectOrderPane('history');
    expect(ui.orderGroups.value).toEqual([{kind:'linked',rows:[cancelled]},{kind:'history',rows:[]}]);
    historyRows = [cancelled];
    await ui.loadHistory();
    expect(ui.orderGroups.value).toEqual([{kind:'history',rows:[cancelled]}]);
    ui.selectOrderPane('open');
    expect(ui.orderGroups.value).toEqual([{kind:'linked',rows:[cancelled]},{kind:'open',rows:[]}]);
  });

  it('retries the requested history page but follows the accepted clamped page', async()=>{
    const pages:number[]=[];
    let fail=true;
    const {ui}=mount(async<T>(path:string)=>{
      if(path==='/seller')return seller as T;
      if(path==='/seller/orders?scope=open')return [] as T;
      if(path==='/seller/orders/queue')return {pending:0,open:0} as T;
      if(path.startsWith('/seller/orders/history?')) {
        const requested=Number(new URLSearchParams(path.split('?')[1]).get('page'));
        pages.push(requested);
        if(requested===2&&fail){fail=false;throw Error('Network');}
        return {page:1,pageSize:20,total:1,items:[{...order,status:'completed'}]} as T;
      }
      throw Error(path);
    });
    await vi.waitFor(()=>expect(ui.queue.value).toEqual({pending:0,open:0}));
    ui.selectSection('orders');
    await vi.waitFor(()=>expect(ui.history.value?.page).toBe(1));
    await vi.waitFor(()=>expect(ui.historyBusy.value).toBe(false));
    await ui.loadHistory(2);
    expect(ui.historyError.value).not.toBe('');
    await ui.loadHistory();
    expect(ui.historyError.value).toBe('');
    await ui.loadHistory();
    expect(pages.slice(-3)).toEqual([2,2,1]);
  });

  it('keeps dirty product fields unless the owner confirms switching tabs or closing',async()=>{
    const calls=vi.fn((path:string)=>path==='/seller'?seller:path==='/categories'?[]:{pending:0,open:0});
    const {ui}=mount(async<T>(path:string)=>calls(path) as T);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.selectSection('products');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.editProduct();
    ui.productDraft.value!.name='Chưa lưu';
    calls.mockClear();
    ui.selectSection('vouchers');
    expect(ui.discardAction.value).not.toBeNull();
    expect(ui.tab.value).toBe('products');
    ui.keepDraft();
    expect(ui.productDraft.value?.name).toBe('Chưa lưu');
    expect(calls).not.toHaveBeenCalled();

    ui.requestCloseDraft();
    ui.keepDraft();
    expect(ui.productDraft.value?.name).toBe('Chưa lưu');
    ui.selectSection('vouchers');
    ui.discardDraft();
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    expect(ui.tab.value).toBe('vouchers');
    expect(ui.productDraft.value).toBeNull();
    expect(calls).toHaveBeenCalledWith('/seller');

    ui.editVoucher(voucher);
    ui.voucherDraft.value!.value=2500;
    ui.voucherDraft.value!.value=voucher.value;
    ui.selectSection('profile');
    expect(ui.discardAction.value).toBeNull();
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.profile.name='Chủ quầy đang sửa';
    ui.selectSection('products');
    ui.keepDraft();
    expect(ui.profile.name).toBe('Chủ quầy đang sửa');
    ui.selectSection('products');
    ui.discardDraft();
    expect(ui.profile.name).toBe(seller.store.name);
  });

  it('guards leaving the workspace without saving or resetting a preview on Keep', async()=>{
    const calls=vi.fn((path:string)=>path==='/seller'?seller:path==='/categories'?[]:{pending:0,open:0});
    const {ui}=mount(async<T>(path:string)=>calls(path) as T);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    expect(ui.confirmLeave()).toBe(true);
    ui.selectSection('products');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.startImport();
    expect(ui.confirmLeave()).toBe(true);
    ui.importText.value='Nội dung Excel chưa lưu';
    ui.importPreview.value={rows:[],reviewToken:'preview'} as NonNullable<typeof ui.importPreview.value>;
    calls.mockClear();
    const kept=ui.confirmLeave();
    expect(ui.confirmLeave()).toBe(false);
    ui.keepDraft();
    await expect(kept).resolves.toBe(false);
    expect(ui.importText.value).toBe('Nội dung Excel chưa lưu');
    expect(ui.importPreview.value?.reviewToken).toBe('preview');
    const abandoned=ui.confirmLeave();
    ui.discardDraft();
    await expect(abandoned).resolves.toBe(true);
    ui.discardConsoleDrafts();
    expect(ui.importPreview.value).toBeNull();
    expect(ui.confirmLeave()).toBe(true);
    expect(calls).not.toHaveBeenCalled();
  });

  it('does not leave during a save and settles pending confirmation on unmount', async()=>{
    const {ui}=mount(async<T>(path:string)=>(path==='/seller'?seller:{pending:0,open:0}) as T);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.profile.name='Hồ sơ chưa lưu';
    ui.saving.value=true;
    expect(ui.confirmLeave()).toBe(false);
    expect(ui.discardAction.value).toBeNull();
    ui.saving.value=false;
    const blocked=ui.confirmLeave();
    cleanup?.();
    cleanup=undefined;
    await expect(blocked).resolves.toBe(false);
  });

  it('refreshes voucher counts without touching an edit or reloading the workspace',async()=>{
    const capped={...voucher,quantityLimit:1,usedCount:0};
    const calls=vi.fn(async (path:string)=>{
      if(path==='/seller')return {...seller,vouchers:[capped]};
      if(path==='/seller/orders/queue')return {pending:0,open:0};
      if(path==='/seller/vouchers/usage')return {usage:[{id:capped.id,usedCount:1}]};
      throw Error(path);
    });
    const {ui}=mount(async<T>(path:string)=>await calls(path) as T);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    await ui.refreshVoucherUsage(true);
    expect(calls).not.toHaveBeenCalledWith('/seller/vouchers/usage');
    ui.selectSection('vouchers');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.editVoucher(capped);
    ui.voucherDraft.value!.value=1234;
    const before=ui.voucherDraft.value;
    calls.mockClear();
    await Promise.all([ui.refreshVoucherUsage(true),ui.refreshVoucherUsage(true)]);
    expect(calls.mock.calls).toEqual([['/seller/vouchers/usage']]);
    expect(ui.data.value!.vouchers![0]!.usedCount).toBe(1);
    expect(ui.voucherDraft.value).toBe(before);
    expect(ui.voucherDraft.value!.value).toBe(1234);
    expect(ui.voucherUsageFailed.value).toBe(false);
  });

  it('polls only a visible capped voucher view once the snapshot ages',async()=>{
    let clock=1000;
    const now=vi.spyOn(Date,'now').mockImplementation(()=>clock);
    try {
      const capped={...voucher,quantityLimit:2,usedCount:0};
      const calls=vi.fn(async(path:string)=>{
        if(path==='/seller')return {...seller,vouchers:[capped]};
        if(path==='/seller/orders/queue')return {pending:0,open:0};
        if(path==='/seller/vouchers/usage')return {usage:[{id:capped.id,usedCount:1}]};
        throw Error(path);
      });
      const {ui,poll}=mount(async<T>(path:string)=>await calls(path) as T);
      await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
      ui.selectSection('vouchers');
      await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
      clock+=29_999;
      poll();
      expect(calls).not.toHaveBeenCalledWith('/seller/vouchers/usage');
      Object.assign(document,{hidden:true});
      clock+=1;
      poll();
      expect(calls).not.toHaveBeenCalledWith('/seller/vouchers/usage');
      Object.assign(document,{hidden:false});
      poll();
      await vi.waitFor(()=>expect(ui.data.value!.vouchers![0]!.usedCount).toBe(1));
    } finally { now.mockRestore(); }
  });

  it('ignores a stale voucher response after navigation and retains counts when refresh fails',async()=>{
    const capped={...voucher,quantityLimit:1,usedCount:0};
    let resolve!:(value:unknown)=>void;
    let fail=false;
    const {ui}=mount(async<T>(path:string)=>{
      if(path==='/seller')return {...seller,vouchers:[capped]} as T;
      if(path==='/seller/orders/queue')return {pending:0,open:0} as T;
      if(path==='/seller/vouchers/usage') {
        if(fail)throw Error('Network');
        return await new Promise(ok=>{resolve=ok;}) as T;
      }
      throw Error(path);
    });
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.selectSection('vouchers');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    const stale=ui.refreshVoucherUsage(true);
    ui.selectSection('profile');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    resolve({usage:[{id:capped.id,usedCount:1}]});
    await stale;
    expect(ui.data.value!.vouchers![0]!.usedCount).toBe(0);
    ui.selectSection('vouchers');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    fail=true;
    await ui.refreshVoucherUsage(true);
    expect(ui.voucherUsageBusy.value).toBe(false);
    expect(ui.voucherUsageFailed.value).toBe(true);
    expect(ui.data.value!.vouchers![0]!.usedCount).toBe(0);
  });

  it('classifies voucher dates at the exact checkout boundaries',()=>{
    const start=Date.parse('2026-12-22T05:00:00Z'), end=start+60_000;
    const item={active:true,startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString()};
    expect(sellerVoucherState(item,start-1)).toBe('scheduled');
    expect(sellerVoucherState(item,start)).toBe('active');
    expect(sellerVoucherState(item,end-1)).toBe('active');
    expect(sellerVoucherState(item,end)).toBe('expired');
    expect(sellerVoucherState({...item,active:false},end)).toBe('disabled');
    expect(sellerVoucherState({active:true},end)).toBe('active');
    expect(nextSellerVoucherBoundary([item],start-1)).toBe(start);
    expect(nextSellerVoucherBoundary([item],start)).toBe(end);
    expect(nextSellerVoucherBoundary([item],end)).toBeNull();
  });

  it('never reports available uses for an unknown count and respects expiry and cancellation',()=>{
    const capped={active:true, quantityLimit:1};
    expect(sellerVoucherRemaining(capped)).toBeNull();
    expect(sellerVoucherRemaining({...capped,usedCount:1})).toBe(0);
    expect(sellerVoucherRemaining({...capped,usedCount:2})).toBe(0);
    expect(sellerVoucherRemaining({...capped,usedCount:0})).toBe(1);
    expect(sellerVoucherRemaining({quantityLimit:0,usedCount:8})).toBeNull();
    expect(sellerVoucherState({...capped,usedCount:1},0)).toBe('exhausted');
    expect(sellerVoucherState({...capped,usedCount:0},0)).toBe('active');
    expect(sellerVoucherState({...capped,usedCount:1,endsAt:'1970-01-01T00:00:00Z'},0)).toBe('expired');
    expect(sellerVoucherState({...capped,usedCount:1,active:false},0)).toBe('disabled');
  });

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

  it('V1 sends the original reviewed voucher snapshot and keeps conflicts until explicit reload',async()=>{
    vi.stubGlobal('__STOREFRONT_DESIGN__','v1');
    let latest={...voucher,accountLimit:1};
    const calls=vi.fn((path:string,_method?:string,_body?:unknown)=>{
      if(path==='/seller')return {...seller,vouchers:[latest]};
      if(path==='/seller/orders/queue')return {pending:0,open:0};
      if(path==='/seller/vouchers/'+voucher.id)throw Object.assign(Error('conflict'),{status:409,reason:'SELLER_EDIT_CHANGED',customerMessage:'Thông tin đã thay đổi. Tải lại dữ liệu.'});
      throw Error(path);
    });
    const request:SellerRequest=async<T>(path:string,method?:string,body?:unknown)=>calls(path,method,body) as T;
    const {ui}=mount(request);
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.selectSection('vouchers');
    await vi.waitFor(()=>expect(ui.loading.value).toBe(false));
    ui.editVoucher(latest);
    ui.voucherDraft.value!.value=4000;
    latest={...latest,value:3000,active:false};
    await ui.saveVoucher();
    expect(calls).toHaveBeenCalledWith('/seller/vouchers/voucher-1','PATCH',expect.objectContaining({value:4000,expected:expect.objectContaining({value:2000,active:true,startsAt:voucher.startsAt})}));
    expect(ui.reviewConflict.value).toBe(true);
    expect(ui.voucherDraft.value!.value).toBe(4000);
    expect(ui.needsRefresh.value).toBe(true);
    ui.reloadSeller();
    expect(ui.discardAction.value).toBeTruthy();
    ui.keepDraft();
    expect(ui.voucherDraft.value!.value).toBe(4000);
    ui.reloadSeller();
    ui.discardDraft();
    await vi.waitFor(()=>expect(ui.reviewConflict.value).toBe(false));
    expect(ui.voucherDraft.value).toBeNull();
    expect(ui.data.value!.vouchers![0].value).toBe(3000);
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

describe('seller access changes during navigation', () => {
  it.each(['products', 'vouchers'] as const)('leaves %s when the shop is archived', async section => {
    let status = 'ACTIVE';
    const {ui} = mount(async<T>(path:string) => (path === '/seller'
      ? {...seller,store:{...seller.store,status}}
      : path === '/categories' ? [] : {pending:0,open:0}) as T);
    await vi.waitFor(() => expect(ui.loading.value).toBe(false));
    status = 'ARCHIVED';
    ui.selectSection(section);
    await vi.waitFor(() => expect(ui.loading.value).toBe(false));
    expect(ui.canOperate.value).toBe(false);
    expect(ui.tab.value).toBe('profile');
    expect(ui.canSeeOrders.value).toBe(true);
    ui.selectSection('statistics');
    expect(ui.tab.value).toBe('statistics');
  });
});
