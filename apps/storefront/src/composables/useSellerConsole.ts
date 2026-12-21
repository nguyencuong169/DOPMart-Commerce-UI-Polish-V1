import { computed, nextTick, onMounted, onScopeDispose, reactive, ref, watch } from 'vue';
import { sellerOrderLinkId } from '../utils/notificationDestination';
import { parseSellerProductFile, parseSellerProductPaste, saveSellerImportTemplate, type SellerImportPreview, type SellerImportRow } from '../utils/sellerProductImport';
export { importActionLabels } from '../utils/sellerProductImport';

export type SellerRequest = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type Shop = {
  id: string; name: string; status: string; tagline?: string; description?: string;
  dailyHours?: string | null; contactInfo?: string;
  operationsContact?: string | null; logoPath?: string | null; ownerPaused?: boolean;
};
type Unit = { id?: string; name: string; multiplier: number; price: number; oldPrice?: number | null; isDefault: boolean };
type Product = {
  id: string; name: string; category: string; unit: string; price: number;
  oldPrice?: number | null; brand?: string; desc?: string; imagePath?: string | null; active: boolean;
  units?: Unit[]; inventory?: { quantity: number; reservedQuantity: number } | null;
};
type Voucher = {
  id: string; code: string; kind: 'fixed' | 'percent'; value: number; minimum: number;
  quantityLimit: number; startsAt?: string | null; endsAt?: string | null; active: boolean;
};
type SellerData = { store: Shop | null; products?: Product[]; vouchers?: Voucher[] };
type Category = { id: string; name: string };
export type SellerPart = {
  id: string; orderId: string; sellerName: string; status: string;
  subtotal: number; shippingFee: number; discount: number; total: number; voucherCode?: string | null;
  createdAt: string; recipient?: string; phone?: string; address?: string;
  items: { id?: string; productId: string; productNameAtSale?: string | null; quantity: number; unitName?: string | null; unitPrice: number }[];
};

export const sellerSections = [
  { id: 'profile', label: 'Hồ sơ' }, { id: 'products', label: 'Sản phẩm & tồn kho' },
  { id: 'vouchers', label: 'Voucher' }, { id: 'orders', label: 'Đơn của quầy' }, { id: 'statistics', label: 'Thống kê' },
] as const;
export const sellerStatus: Record<string, string> = {
  ACTIVE: 'Đang hoạt động', PAUSED: 'Tạm nghỉ', ARCHIVED: 'Đã lưu trữ', PENDING: 'Chờ duyệt',
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao',
  completed: 'Đã giao', cancelled: 'Đã hủy',
};
export const sellerOrderActions: Record<string, Record<string, string>> = {
  pending: { confirmed: 'Xác nhận đơn', cancelled: 'Hủy phần đơn' },
  confirmed: { shipping: 'Bắt đầu giao', cancelled: 'Hủy phần đơn' },
  shipping: { completed: 'Xác nhận đã giao' },
};
export const sellerVnd = new Intl.NumberFormat('vi-VN', { style:'currency', currency:'VND' }).format;
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone:'Asia/Ho_Chi_Minh', dateStyle:'short', timeStyle:'short' });
export const sellerDate = (value: string) => Number.isFinite(Date.parse(value)) ? timeFormat.format(new Date(value)) : '';
const messageFor = (e: unknown) => {
  if (e && typeof e === 'object' && 'customerMessage' in e && typeof e.customerMessage === 'string') return e.customerMessage;
  if (e instanceof Error && !/^API |fetch|Network|Load failed|Failed to fetch|The operation/i.test(e.message)) return e.message;
  return 'Chưa kết nối được. Tải lại dữ liệu trước khi thử lại thao tác.';
};
const toLocal = (value?: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0,16) : '';
const toTimestamp = (value: string) => value ? new Date(value + ':00+07:00').toISOString() : null;

function blankProduct(): Product {
  return { id:'', name:'', category:'', unit:'', price:0, desc:'', brand:'', imagePath:'', active:false, units:[] };
}
function blankVoucher(): Voucher {
  return { id:'', code:'', kind:'fixed', value:0, minimum:0, quantityLimit:0, active:false, startsAt:'', endsAt:'' };
}
export function useSellerConsole(request: SellerRequest, expire?: () => void, linkedOrder?: () => unknown) {
  const data = ref<SellerData | null>(null), categories = ref<Category[]>([]), orders = ref<SellerPart[]>([]);
  const routeOrderId = () => sellerOrderLinkId(linkedOrder?.());
  const focusedOrderId = ref(routeOrderId());
  const tab = ref<(typeof sellerSections)[number]['id']>(focusedOrderId.value ? 'orders' : 'profile');
  const loading = ref(true), saving = ref(false), error = ref(''), notice = ref(''), needsRefresh = ref(false);
  const shop = computed(() => data.value?.store ?? null);
  const canOperate = computed(() => ['ACTIVE','PAUSED'].includes(shop.value?.status ?? ''));
  const ownerPaused = ref(false);
  const queue = ref<{pending:number;open:number}|null>(null);
  const canSeeOrders = computed(() => ['ACTIVE','PAUSED','ARCHIVED'].includes(shop.value?.status ?? ''));
  const linkedOrderMissing = computed(() => Boolean(focusedOrderId.value && data.value && !loading.value &&
    !needsRefresh.value && !orders.value.some(order=>order.id===focusedOrderId.value)));
  const profile = reactive({ id:'', name:'', tagline:'', description:'', contactInfo:'', operationsContact:'', dailyHours:'', logoPath:'' });
  const productDraft = ref<Product | null>(null), stockProduct = ref<Product | null>(null), voucherDraft = ref<Voucher | null>(null);
  const importOpen=ref(false), importText=ref(''), importBusy=ref(false), importError=ref('');
  const importPreview=ref<SellerImportPreview|null>(null);
  const importRows=ref<SellerImportRow[]>([]);
  const draftExportPart=ref(1);
  const importableDrafts=computed(()=>(data.value?.products??[]).filter(product=>!product.active));
  const draftExportParts=computed(()=>Math.ceil(importableDrafts.value.length/100));
  let importEpoch=0;
  const orderAction = ref<{ order: SellerPart; status: string } | null>(null);
  const stock = reactive({ delta: 0, reason: '' });
  const requests = new Map<string,string>();
  let alive = true, revision = 0;
  let revealOnLoad = Boolean(focusedOrderId.value), lastRouteTarget = focusedOrderId.value, reopenRequested = false;
  let queueTimer:number|undefined, polling=false;
  onScopeDispose(() => {
    alive=false; revision++;
    if(queueTimer!==undefined) window.clearInterval(queueTimer);
    window.removeEventListener('focus',pollQueue);
    window.removeEventListener('dop:seller-order-open',reopenLinkedOrder);
    document.removeEventListener('visibilitychange',pollQueue);
  });
  async function pollQueue(force: boolean|Event=false) {
    if(!alive||!canSeeOrders.value||document.hidden||loading.value||saving.value||polling||orderAction.value) return;
    const snapshot=revision;
    polling=true;
    try {
      const next=await request<{pending:number;open:number}>('/seller/orders/queue');
      const changed=!queue.value||queue.value.pending!==next.pending||queue.value.open!==next.open;
      if(!alive||revision!==snapshot||saving.value||orderAction.value)return;
      if(tab.value==='orders'&&(changed||force!==false)) {
        const latest=await request<SellerPart[]>('/seller/orders');
        if(!alive||revision!==snapshot||saving.value||orderAction.value||tab.value!=='orders')return;
        orders.value=latest;
      }
      queue.value=next;
    } catch(e) {
      if(alive&&revision===snapshot&&statusOf(e)===401)expire?.();
    } finally {polling=false;}
  }


  function statusOf(error: unknown) {
    return error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  }

  function hydrateProfile(row: Shop) {
    ownerPaused.value = Boolean(row.ownerPaused);
    for (const key of Object.keys(profile) as (keyof typeof profile)[]) profile[key] = row[key] ?? '';
  }
  async function load(hydrate = false) {
    const current = ++revision;
    loading.value = true; error.value = '';
    try {
      const view = await request<SellerData>('/seller');
      const can = ['ACTIVE','PAUSED'].includes(view.store?.status ?? '');
      const canSee = can || view.store?.status === 'ARCHIVED';
      let newCategories: Category[] | undefined, newOrders: SellerPart[] | undefined;
      if (can && tab.value === 'products') newCategories = await request<Category[]>('/categories');
      if (canSee && tab.value === 'orders') newOrders = await request<SellerPart[]>('/seller/orders');
      if (!alive || current !== revision) return false;
      data.value = view;
      if (newCategories) categories.value = newCategories.filter(row => row.id !== 'combo');
      if (newOrders) orders.value = newOrders;
      if (!canSee) {
        orders.value = [];
        if (tab.value === 'orders') tab.value = 'profile';
      }
      if (hydrate && view.store) hydrateProfile(view.store);
      needsRefresh.value = false;
      return true;
    } catch (e) {
      if (alive && current === revision) { error.value = messageFor(e); needsRefresh.value = true; if(statusOf(e)===401) expire?.(); }
      return false;
    } finally {
      if (alive && current === revision) {
        loading.value = false;
        if (revealOnLoad && !needsRefresh.value) void revealLinkedOrder(current);
      }
    }
  }
  onMounted(() => {
    void load(true).then(()=>pollQueue(true));
    queueTimer=window.setInterval(()=>{void pollQueue(tab.value==='orders');},15_000);
    window.addEventListener('focus',pollQueue);
    if(linkedOrder) window.addEventListener('dop:seller-order-open',reopenLinkedOrder);
    document.addEventListener('visibilitychange',pollQueue);
  });
  function clearDrafts() {
    productDraft.value = null; stockProduct.value = null; voucherDraft.value = null; orderAction.value = null;
    closeImport();
  }
  // The URL is a selection hint only; ownership is decided by the auth-scoped API.
  async function revealLinkedOrder(current: number) {
    await nextTick();
    const id=focusedOrderId.value;
    if(!alive || current!==revision || !id || !revealOnLoad)return;
    revealOnLoad=false;
    const target=document.getElementById('seller-part-'+id) ?? document.getElementById('seller-order-link-fallback');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
  function openLinkedOrder(id: string|null) {
    focusedOrderId.value=id;
    revealOnLoad=Boolean(id);
    if(!id)return;
    tab.value='orders'; clearDrafts(); notice.value='';
    void load(true).then(()=>pollQueue());
  }
  function reopenLinkedOrder() {
    if(!alive)return;
    if(saving.value){reopenRequested=true;return;}
    openLinkedOrder(routeOrderId());
  }
  if(linkedOrder)watch([routeOrderId,saving],([target,busy])=>{
    if(!alive||busy||(!reopenRequested&&lastRouteTarget===target))return;
    reopenRequested=false; lastRouteTarget=target;
    openLinkedOrder(target);
  });
  function selectSection(section: typeof tab.value) {
    if (section === tab.value || saving.value || (!canOperate.value && !(canSeeOrders.value && ['profile','orders','statistics'].includes(section)))) return;
    tab.value = section; clearDrafts(); notice.value = '';
    if(section!=='orders'){ focusedOrderId.value=null; revealOnLoad=false; }
    void load(section === 'profile').then(()=>pollQueue());
  }
  async function mutate(path: string, method: string, body: unknown, done: string, dismiss?: () => void) {
    if (!alive || loading.value || saving.value || needsRefresh.value) return;
    saving.value = true; error.value = ''; notice.value = '';
    try {
      await request(path, method, body);
      if (!alive) return;
      dismiss?.();
      const refreshed = await load(tab.value === 'profile');
      if (alive) notice.value = refreshed ? done : done + ' Chưa tải lại được dữ liệu.';
    } catch (e) {
      if (!alive) return;
      error.value = messageFor(e);
      if (statusOf(e)===401) expire?.();
      if (path.endsWith('/stock') || path.startsWith('/seller/orders/') || String(error.value).includes('Tải lại')) {
        // A lost response could mean the operation has already been recorded. Never resend from stale state.
        clearDrafts(); needsRefresh.value = true;
      }
    } finally { if (alive) { saving.value = false; void pollQueue(); } }
  }
  function saveProfile() {
    const { id, logoPath: _image, ...fields } = profile;
    return shop.value
      ? mutate('/seller/profile','PATCH',{...fields,ownerPaused:ownerPaused.value},'Đã lưu hồ sơ gian hàng.')
      : mutate('/seller/register','POST',{id,...fields},'Đã gửi hồ sơ đăng ký.');
  }
  async function focusEditor(id: string) { await nextTick(); if(alive) document.getElementById(id)?.focus(); }
  function editProduct(row?: Product) {
    clearDrafts();
    productDraft.value = row ? {...row,units:(row.units ?? []).map(u => ({...u}))} : {...blankProduct(),category:categories.value[0]?.id ?? ''};
    void focusEditor('seller-product-name');
  }
  function editStock(row: Product) {
    clearDrafts(); stockProduct.value = row;
    Object.assign(stock,{delta:0,reason:''}); void focusEditor('seller-stock-delta');
  }
  function addUnit() { productDraft.value?.units?.push({name:'',multiplier:2,price:0,isDefault:false}); }
  function saleUnits(row: Product) {
    const current = row.units ?? [];
    if (!current.length) return undefined;
    const base = current.find(u => u.multiplier === 1);
    const clean = ({id,name,multiplier,price,oldPrice}: Unit) => ({ id,name,multiplier,price,oldPrice:oldPrice||null,isDefault:multiplier===1 });
    return [clean({...base,multiplier:1,name:row.unit,price:row.price,oldPrice:row.oldPrice,isDefault:true}),
      ...current.filter(u=>u.multiplier!==1).map(clean)];
  }
  function saveProduct() {
    const row = productDraft.value; if (!row) return;
    const { id, name, category, unit, price, oldPrice, desc, brand, active } = row;
    return mutate('/seller/products'+(id?'/'+encodeURIComponent(id):''),id?'PATCH':'POST',
      {name,category,unit,price,oldPrice:oldPrice||null,description:desc,brand,active,units:saleUnits(row)},
      id?'Đã lưu sản phẩm.':'Đã tạo sản phẩm.',clearDrafts);
  }
  function resetImportReview() { importEpoch++; importBusy.value=false; importPreview.value=null; importRows.value=[]; importError.value=''; }
  function closeImport() { resetImportReview(); importOpen.value=false; importText.value=''; }
  function startImport() { clearDrafts(); draftExportPart.value=1; importOpen.value=true; void focusEditor('seller-import-paste'); }
  async function downloadImportTemplate() {
    try { await saveSellerImportTemplate(categories.value); }
    catch(e) { if(alive&&importOpen.value)importError.value=messageFor(e); }
  }
  async function downloadImportDrafts() {
    const part=draftExportPart.value;
    const labels=new Map(categories.value.map(category=>[category.id,category.name]));
    const drafts=importableDrafts.value.slice((part-1)*100,part*100).map(row=>({
      productId:row.id,name:row.name,category:labels.get(row.category)??row.category,unit:row.unit,
      price:row.price,oldPrice:row.oldPrice??undefined,brand:row.brand,description:row.desc,
    }));
    if(!drafts.length)return;
    try { await saveSellerImportTemplate(categories.value,drafts,part); }
    catch(e) { if(alive&&importOpen.value)importError.value=messageFor(e); }
  }
  function importTextChanged() { resetImportReview(); }
  async function reviewImport(read: () => ReturnType<typeof parseSellerProductPaste>|ReturnType<typeof parseSellerProductFile>) {
    if (importBusy.value||saving.value||loading.value||needsRefresh.value) return;
    resetImportReview();
    const epoch=importEpoch;
    importBusy.value=true;
    try {
      const {rows,sheetRows}=await read();
      if(!alive||epoch!==importEpoch)return;
      const result=await request<SellerImportPreview>('/seller/products/import/preview','POST',{rows});
      if(!alive||epoch!==importEpoch)return;
      importRows.value=rows;
      importPreview.value={...result,rows:result.rows.map(row=>({...row,row:sheetRows[row.row-1]??row.row}))};
    } catch (e) {
      if(alive&&epoch===importEpoch){importError.value=messageFor(e);if(statusOf(e)===401)expire?.();}
    } finally {if(alive&&epoch===importEpoch)importBusy.value=false;}
  }
  function previewImportPaste() { return reviewImport(()=>parseSellerProductPaste(importText.value)); }
  function previewImportFile(event:Event) {
    const input=event.target as HTMLInputElement, file=input.files?.[0];
    input.value='';
    if(!file||importBusy.value||saving.value)return;
    importText.value='';
    return reviewImport(async()=>{
      if(!file.name.toLowerCase().endsWith('.xlsx')||file.size>5*1024*1024)throw new Error('Chọn tệp .xlsx không quá 5 MB.');
      return parseSellerProductFile(await file.arrayBuffer());
    });
  }
  async function commitImport() {
    const reviewToken=importPreview.value?.reviewToken;
    if(!reviewToken || !importRows.value.length || importBusy.value || saving.value)return;
    const rows=importRows.value;
    resetImportReview();
    await mutate('/seller/products/import/commit','POST',{rows,reviewToken},'Đã lưu sản phẩm nháp.',closeImport);
  }
  function saveStock() {
    const row = stockProduct.value; if (!row || !stock.delta) return;
    const attempt = {...stock,expectedQuantity:row.inventory?.quantity ?? 0,expectedReservedQuantity:row.inventory?.reservedQuantity ?? 0};
    const fingerprint = JSON.stringify([row.id,attempt]);
    if(!requests.has(fingerprint)) requests.set(fingerprint,crypto.randomUUID());
    return mutate('/seller/products/'+encodeURIComponent(row.id)+'/stock','POST',
      {...attempt,key:requests.get(fingerprint)!},
      'Đã cập nhật số lượng.',()=>{ requests.delete(fingerprint);clearDrafts(); });
  }
  function uploadImage(event: Event, productId?: string) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || loading.value || saving.value || needsRefresh.value) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      error.value = 'Chọn ảnh JPEG, PNG hoặc WebP không quá 5 MB.'; return;
    }
    const body = new FormData(); body.set('file',file);
    return mutate(productId?'/seller/products/'+encodeURIComponent(productId)+'/image':'/seller/logo','POST',body,
      productId?'Đã cập nhật ảnh sản phẩm.':'Đã cập nhật logo.');
  }
  function editVoucher(row?: Voucher) {
    clearDrafts();
    voucherDraft.value = row ? {...row,startsAt:toLocal(row.startsAt),endsAt:toLocal(row.endsAt)} : blankVoucher();
    void focusEditor('seller-voucher-code');
  }
  function readSchedule(field: 'startsAt'|'endsAt', row: Voucher) {
    const saved = data.value?.vouchers?.find(v => v.id === row.id)?.[field];
    return saved && toLocal(saved) === row[field] ? saved : toTimestamp(row[field] ?? '');
  }
  function saveVoucher() {
    const row = voucherDraft.value; if (!row) return;
    const { id, startsAt, endsAt, ...fields } = row;
    if(startsAt && endsAt && startsAt >= endsAt) {
      error.value = 'Thời điểm kết thúc phải sau thời điểm bắt đầu.'; return;
    }
    return mutate('/seller/vouchers'+(id?'/'+encodeURIComponent(id):''),id?'PATCH':'POST',
      {...fields,startsAt:readSchedule('startsAt',row),endsAt:readSchedule('endsAt',row)},
      id?'Đã lưu voucher.':'Đã tạo voucher.',clearDrafts);
  }
  function confirmAction(order: SellerPart, status: string) {
    orderAction.value = {order,status}; void focusEditor('seller-order-review');
  }
  function saveOrder() {
    const action = orderAction.value; if (!action) return;
    return mutate('/seller/orders/'+encodeURIComponent(action.order.id),'PATCH',{status:action.status,expectedStatus:action.order.status},
      'Đã cập nhật trạng thái đơn.',clearDrafts);
  }
  const freeStock = (row: Product) => Math.max(0,(row.inventory?.quantity ?? 0) - (row.inventory?.reservedQuantity ?? 0));
  return { importOpen, importText, importBusy, importError, importPreview, startImport, closeImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,orders,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,saveStock,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock };
}
