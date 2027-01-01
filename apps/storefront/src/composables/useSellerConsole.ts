import { formatMoney } from '../utils/formatMoney';
import { formatViDateTime } from '../utils/formatDate';
import { computed, nextTick, onMounted, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue';
import { sellerOrderLinkId } from '../utils/notificationDestination';
import { recordProductImageReplacement } from '../../../product-image-revision';
import { parseSellerProductFile, parseSellerProductPaste, saveSellerImportTemplate, type SellerImportPreview, type SellerImportRow } from '../utils/sellerProductImport';
export { importActionLabels } from '../utils/sellerProductImport';

export type SellerRequest = <T>(path: string, method?: string, body?: unknown) => Promise<T>;
type Shop = {
  id: string; name: string; status: string; tagline?: string; description?: string;
  dailyHours?: string | null; contactInfo?: string;
  operationsContact?: string | null; logoPath?: string | null; ownerPaused?: boolean;
};
type Unit = { id?: string; name: string; multiplier: number; price: number; oldPrice?: number | null; isDefault: boolean };
export type SellerProduct = {
  id: string; name: string; category: string; unit: string; price: number;
  oldPrice?: number | null; brand?: string; desc?: string; imagePath?: string | null; active: boolean;
  units?: Unit[]; inventory?: { quantity: number; reservedQuantity: number } | null;
};
type Product = SellerProduct;
export const sellerProductStatuses = {
  active: 'Đang bán',
  outOfStock: 'Hết hàng',
  hidden: 'Đang ẩn',
} as const;
export type SellerProductStatus = keyof typeof sellerProductStatuses;
const freeStock = (row: Product) => Math.max(0, (row.inventory?.quantity ?? 0) - (row.inventory?.reservedQuantity ?? 0));
// A hidden product stays hidden even when there is stock. Reserved units cannot be sold again.
export function sellerProductStatus(row: Product): SellerProductStatus {
  if (!row.active) return 'hidden';
  return freeStock(row) > 0 ? 'active' : 'outOfStock';
}
export type SellerVoucher = {
  id: string; code: string; kind: 'fixed' | 'percent'; value: number; minimum: number;
  quantityLimit: number; accountLimit?:number; usedCount?: number; startsAt?: string | null; endsAt?: string | null; active: boolean;
};
type Voucher = SellerVoucher;
type SellerData = { store: Shop | null; products?: Product[]; vouchers?: Voucher[] };
type Category = { id: string; name: string };
export type SellerPart = {
  id: string; orderId: string; sellerName: string; status: string;
  subtotal: number; shippingFee: number; discount: number; total: number; voucherCode?: string | null;
  createdAt: string; recipient?: string; phone?: string; address?: string;
  items: { id?: string; productId: string; productNameAtSale?: string | null; quantity: number; unitName?: string | null; unitPrice: number }[];
};

type SellerHistory = {page:number;pageSize:number;total:number;items:SellerPart[]};
const settled = (row:SellerPart) => row.status==='completed'||row.status==='cancelled';

export const sellerSections = [
  { id: 'profile', label: 'Hồ sơ', compact: 'Hồ sơ' },
  { id: 'products', label: 'Sản phẩm & tồn kho', compact: 'Sản phẩm' },
  { id: 'orders', label: 'Đơn của quầy', compact: 'Đơn hàng' },
  { id: 'vouchers', label: 'Voucher', compact: 'Voucher' },
  { id: 'statistics', label: 'Thống kê', compact: 'Thống kê' },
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
const legacySellerVnd = new Intl.NumberFormat('vi-VN', { style:'currency', currency:'VND' }).format;
export const sellerVnd = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1' ? (amount: number) => formatMoney(amount) : legacySellerVnd;
export const sellerDate = formatViDateTime;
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
  return { id:'', code:'', kind:'fixed', value:0, minimum:0, quantityLimit:0, accountLimit:1, active:false, startsAt:'', endsAt:'' };
}
export function useSellerConsole(request: SellerRequest, expire?: () => void, linkedOrder?: () => unknown, onProductCover?: (id:string,path:string)=>void) {
  const data = ref<SellerData | null>(null), categories = ref<Category[]>([]), orders = ref<SellerPart[]>([]);
  const routeOrderId = () => sellerOrderLinkId(linkedOrder?.());
  const focusedOrderId = ref(routeOrderId());
  const tab = ref<(typeof sellerSections)[number]['id']>(focusedOrderId.value ? 'orders' : 'profile');
  const loading = ref(true), saving = ref(false), error = ref(''), notice = ref(''), needsRefresh = ref(false);
  const reviewedEdits = typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1';
  const reviewConflict = ref(false);
  const offline = ref(reviewedEdits && typeof navigator !== 'undefined' && navigator.onLine === false);
  let networkEpoch = 0, reconnectPending = false;
  let uncertainEdit: { path:string; method:string; body:Record<string,unknown>; draftSnapshot:string; done:string; dismiss?:()=>void } | undefined;
  const writable = () => !offline.value && !needsRefresh.value && !loading.value && !saving.value;
  function markOffline() {
    if(!reviewedEdits)return;
    offline.value=true;networkEpoch++;needsRefresh.value=true;
    error.value='Mất kết nối. Bản nháp được giữ lại; chưa thể lưu.';
  }
  function resumeConnection() {
    if(!reviewedEdits || !alive)return;
    offline.value=false;reconnectPending=true;
    if(!loading.value&&!saving.value)void recheckConnection();
  }
  async function recheckConnection() {
    if(!reconnectPending||offline.value||loading.value||saving.value||!alive)return;
    reconnectPending=false;
    await load(!data.value);
  }
  const shop = computed(() => data.value?.store ?? null);
  const canOperate = computed(() => ['ACTIVE','PAUSED'].includes(shop.value?.status ?? ''));
  const ownerPaused = ref(false);
  const queue = ref<{pending:number;open:number}|null>(null);
  const canSeeOrders = computed(() => ['ACTIVE','PAUSED','ARCHIVED'].includes(shop.value?.status ?? ''));
  const linkedExtra=ref<SellerPart|null>(null);
  const history=ref<SellerHistory|null>(null), historySearch=ref(''), historyQuery=ref('');
  const historyBusy=ref(false), historyError=ref('');
  let historyRevision=0, historyRequestedPage=1;
  const missingOrderId=ref<string|null>(null);
  const openOrders=computed(()=>linkedExtra.value&&!settled(linkedExtra.value)&&
    !orders.value.some(row=>row.id===linkedExtra.value?.id)?[linkedExtra.value,...orders.value]:orders.value);
  const historyOrders=computed(()=>{
    const rows=history.value?.items??[];
    const extra=linkedExtra.value;
    return extra&&settled(extra)?rows.map(row=>row.id===extra.id?extra:row):rows;
  });
  const linkedSettledOrder=computed(()=>{
    const extra=linkedExtra.value;
    return extra&&settled(extra)&&!historyOrders.value.some(row=>row.id===extra.id)?extra:null;
  });
  const orderPane = ref<'open' | 'history'>('open');
  const orderGroups = computed(() => {
    const focusedId = focusedOrderId.value;
    const selected = focusedId && (openOrders.value.find(row => row.id === focusedId) ||
      linkedSettledOrder.value || historyOrders.value.find(row => row.id === focusedId));
    const groups: Array<{ kind: 'linked' | 'open' | 'history'; rows: SellerPart[] }> = [];
    // A notification stays visible even when its order settles or is off the current history page.
    const rows = orderPane.value === 'open' ? openOrders.value : historyOrders.value;
    if (selected && !rows.some(row => row.id === selected.id)) groups.push({ kind: 'linked', rows: [selected] });
    groups.push({ kind: orderPane.value, rows });
    return groups;
  });
  function selectOrderPane(pane: typeof orderPane.value) {
    if (saving.value || pane === orderPane.value) return;
    orderAction.value = null;
    orderPane.value = pane;
  }
  const productSearch=ref(''), productState=ref<'all' | SellerProductStatus>('all');
  const normalize=(value:string)=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');
  const filteredProducts=computed(()=>{
    const query=normalize(productSearch.value.trim());
    return (data.value?.products??[]).filter(row=>
      (productState.value==='all'||sellerProductStatus(row)===productState.value)&&
      (!query||normalize(row.name).includes(query)||normalize(row.id).includes(query)));
  });
  const historyPages=computed(()=>Math.max(1,Math.ceil((history.value?.total??0)/(history.value?.pageSize??20))));
  const linkedOrderMissing = computed(() => Boolean(focusedOrderId.value && data.value && !loading.value &&
    !needsRefresh.value && missingOrderId.value===focusedOrderId.value));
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
  const profileSnapshotFor = (row: Partial<Shop>, paused = Boolean(row.ownerPaused)) => JSON.stringify([
    row.id ?? '', row.name ?? '', row.tagline ?? '', row.description ?? '', row.contactInfo ?? '',
    row.operationsContact ?? '', row.dailyHours ?? '', paused,
  ]);
  const profileSnapshot = () => profileSnapshotFor(profile, ownerPaused.value);
  const savedProfile = ref(profileSnapshot());
  const profileEditBody = () => {
    const {id: _id, logoPath: _image, ...fields} = profile;
    return {...fields,ownerPaused:ownerPaused.value};
  };
  let profileBaseline: ReturnType<typeof profileEditBody> | undefined;
  let productBaseline: ReturnType<typeof productEditBody> | undefined;
  let voucherBaseline: ReturnType<typeof voucherReviewBody> | undefined;
  const profileDirty = computed(() => profileSnapshot() !== savedProfile.value);
  const editorSnapshot = () => JSON.stringify([productDraft.value, stockProduct.value ? stock : null, voucherDraft.value]);
  const savedEditor = ref(editorSnapshot());
  const editorDirty = computed(() => editorSnapshot() !== savedEditor.value ||
    Boolean(importOpen.value && (importText.value.trim() || importBusy.value || importPreview.value)));
  const discardAction = shallowRef<(() => void) | null>(null);
  let cancelLeave: (() => void) | undefined;
  // A router can wait for the existing dialog without destroying the form.
  // Clean exits remain synchronous and saves cannot be interrupted mid-flight.
  function confirmLeave(): boolean | Promise<boolean> {
    if (discardAction.value || saving.value) return false;
    if (!editorDirty.value && !profileDirty.value) return true;
    return new Promise(resolve => {
      cancelLeave = () => resolve(false);
      discardAction.value = () => resolve(true);
    });
  }
  function discardConsoleDrafts() {
    clearDrafts();
    hydrateProfile(shop.value);
  }
  function withDraftConfirmation(action: () => void, leavingSection = false) {
    if (discardAction.value || saving.value) return;
    if (editorDirty.value || (leavingSection && tab.value === 'profile' && profileDirty.value)) {
      discardAction.value = action;
    } else action();
  }
  function keepDraft() {
    discardAction.value = null;
    cancelLeave?.();
    cancelLeave = undefined;
  }
  function discardDraft() {
    const action = discardAction.value;
    cancelLeave = undefined;
    discardAction.value = null;
    action?.();
  }
  function requestCloseDraft() { withDraftConfirmation(clearDrafts); }
  function reloadSeller() {
    if(offline.value)return;
    if (!reviewConflict.value) return load(!profileDirty.value);
    // Explicitly discard an obsolete draft only after the existing confirmation
    // and a successful authoritative read. Never silently rebase a conflict.
    withDraftConfirmation(() => {
      const prior=uncertainEdit;uncertainEdit=undefined;
      void load(true).then(ok=>{if(ok){clearDrafts();reviewConflict.value=false;}else uncertainEdit=prior;});
    }, true);
  }

  const voucherUsageBusy = ref(false);
  const voucherUsageFailed = ref(false);
  let lastVoucherUsageCheck = -Infinity;
  async function refreshVoucherUsage(force = false) {
    const current = data.value;
    if (!alive || tab.value !== 'vouchers' || document.hidden || loading.value || saving.value ||
      needsRefresh.value || voucherUsageBusy.value || !current?.store ||
      !current.vouchers?.some(voucher => voucher.quantityLimit > 0)) return;
    if (!force && Date.now() - lastVoucherUsageCheck < 1_500) return;
    const snapshot = revision;
    const stillCurrent = () => alive && revision === snapshot && !saving.value && !needsRefresh.value && tab.value === 'vouchers';
    lastVoucherUsageCheck = Date.now();
    voucherUsageBusy.value = true;
    try {
      const { usage } = await request<{ usage: { id: string; usedCount: number }[] }>('/seller/vouchers/usage');
      if (!stillCurrent()) return;
      const byId = new Map(usage.map(row => [row.id, row.usedCount]));
      // Never rehydrate the editor or merge changing voucher terms from a background refresh.
      let changed = false;
      const vouchers = current.vouchers?.map(voucher => {
        const usedCount = byId.get(voucher.id);
        if (usedCount === undefined || usedCount === voucher.usedCount) return voucher;
        changed = true;
        return { ...voucher, usedCount };
      });
      if (changed) data.value = { ...current, vouchers };
      voucherUsageFailed.value = false;
    } catch (e) {
      if (!stillCurrent()) return;
      if (statusOf(e) === 401) expire?.();
      else voucherUsageFailed.value = true;
    } finally {
      if (alive) voucherUsageBusy.value = false;
    }
  }
  function onVoucherFocus() { void refreshVoucherUsage(); }

  const requests = new Map<string,string>();
  let alive = true, revision = 0;
  let revealOnLoad = Boolean(focusedOrderId.value), lastRouteTarget = focusedOrderId.value, reopenRequested = false;
  let queueTimer:number|undefined, polling=false;
  onScopeDispose(() => {
    alive=false; revision++; historyRevision++;
    keepDraft();
    if(queueTimer!==undefined) window.clearInterval(queueTimer);
    window.removeEventListener('offline',markOffline);
    window.removeEventListener('online',resumeConnection);
    window.removeEventListener('focus',pollQueue);
    window.removeEventListener('focus',onVoucherFocus);
    document.removeEventListener('visibilitychange',onVoucherFocus);
    window.removeEventListener('dop:seller-order-open',reopenLinkedOrder);
    document.removeEventListener('visibilitychange',pollQueue);
  });
  async function loadHistory(page = historyRequestedPage) {
    if(!alive||offline.value||!canSeeOrders.value||tab.value!=='orders')return;
    historyRequestedPage=page;
    const rev=++historyRevision;
    historyBusy.value=true; historyError.value='';
    const params=new URLSearchParams({page:String(page)});
    if(historyQuery.value)params.set('q',historyQuery.value);
    try {
      const result=await request<SellerHistory>('/seller/orders/history?'+params);
      if(alive&&rev===historyRevision&&tab.value==='orders') {
        history.value=result; historyRequestedPage=result.page;
      }
    } catch(e) {
      if(alive&&rev===historyRevision&&tab.value==='orders') {
        historyError.value='Không tải được lịch sử đơn. Thử lại.';
        if(statusOf(e)===401)expire?.();
      }
    } finally { if(alive&&rev===historyRevision)historyBusy.value=false; }
  }
  function searchHistory(clear=false) {
    if(clear)historySearch.value='';
    const q=historySearch.value.trim().slice(0,80);
    if(q!==historyQuery.value)history.value=null;
    historyQuery.value=q;
    void loadHistory(1);
  }
  async function pollQueue(force: boolean|Event=false) {
    if(offline.value)return;
    if(!alive||!canSeeOrders.value||document.hidden||loading.value||saving.value||polling||orderAction.value) return;
    const snapshot=revision;
    polling=true;
    try {
      const next=await request<{pending:number;open:number}>('/seller/orders/queue');
      const changed=!queue.value||queue.value.pending!==next.pending||queue.value.open!==next.open;
      if(!alive||revision!==snapshot||saving.value||orderAction.value)return;
      if(tab.value==='orders'&&(changed||force!==false)) {
        const latest=await request<SellerPart[]>('/seller/orders?scope=open');
        if(!alive||revision!==snapshot||saving.value||orderAction.value||tab.value!=='orders')return;
        const target=focusedOrderId.value;
        const wasOpen=Boolean(target&&orders.value.some(row=>row.id===target));
        const linked=await resolveLinkedOrder(target,latest);
        if(!alive||revision!==snapshot||saving.value||orderAction.value||tab.value!=='orders'||focusedOrderId.value!==target)return;
        applyOrders(latest,linked);
        if(changed||(wasOpen&&linked.extra&&settled(linked.extra)))void loadHistory(historyRequestedPage);
      }
      queue.value=next;
    } catch(e) {
      if(alive&&revision===snapshot&&statusOf(e)===401)expire?.();
    } finally {polling=false;}
  }


  function statusOf(error: unknown) {
    return error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  }

  // The scoped detail also contains settled parts that have left the open queue.
  async function resolveLinkedOrder(target: string|null, rows: SellerPart[]) {
    if(!target||rows.some(row=>row.id===target)) return {extra:null,missing:null};
    try {
      return {extra:await request<SellerPart>('/seller/orders/'+encodeURIComponent(target)),missing:null};
    } catch(e) {
      if(statusOf(e)!==404)throw e;
      return {extra:null,missing:target};
    }
  }
  function applyOrders(rows: SellerPart[], linked: Awaited<ReturnType<typeof resolveLinkedOrder>>) {
    orders.value=rows;
    linkedExtra.value=linked.extra;
    missingOrderId.value=linked.missing;
  }

  function hydrateProfile(row: Shop | null) {
    ownerPaused.value = Boolean(row?.ownerPaused);
    for (const key of Object.keys(profile) as (keyof typeof profile)[]) profile[key] = row?.[key] ?? '';
    savedProfile.value = profileSnapshot();
    profileBaseline = row ? profileEditBody() : undefined;
  }
  function canOpenSection(section: typeof tab.value) {
    return section === 'profile' || canOperate.value ||
      (canSeeOrders.value && (section === 'orders' || section === 'statistics'));
  }
  async function load(hydrate = false) {
    if(reviewedEdits && offline.value){needsRefresh.value=true;loading.value=false;return false;}
    const current = ++revision, network = networkEpoch;
    loading.value = true; error.value = '';
    try {
      const view = await request<SellerData>('/seller');
      const can = ['ACTIVE','PAUSED'].includes(view.store?.status ?? '');
      const canSee = can || view.store?.status === 'ARCHIVED';
      let newCategories: Category[] | undefined, newOrders: SellerPart[] | undefined;
      const target=focusedOrderId.value;
      let linked:Awaited<ReturnType<typeof resolveLinkedOrder>>={extra:null,missing:null};
      if (can && tab.value === 'products') newCategories = await request<Category[]>('/categories');
      if (canSee && tab.value === 'orders') {
        newOrders=await request<SellerPart[]>('/seller/orders?scope=open');
        linked=await resolveLinkedOrder(target,newOrders);
      }
      if (!alive || current !== revision || (reviewedEdits && (offline.value || network !== networkEpoch))) return false;
      data.value = view;
      lastVoucherUsageCheck = Date.now();
      voucherUsageFailed.value = false;
      if (newCategories) categories.value = newCategories.filter(row => row.id !== 'combo');
      if (newOrders) {
        applyOrders(newOrders,focusedOrderId.value===target?linked:{extra:null,missing:null});
        void loadHistory();
      }
      if (!canSee) {
        applyOrders([],{extra:null,missing:null}); history.value=null; historyRevision++; historyBusy.value=false;
      }
      // The seller status can change while a tab is loading.
      if (!canOpenSection(tab.value)) {
        clearDrafts();
        tab.value = 'profile';
        hydrate = true;
      }
      // A successful reread can acknowledge a profile write whose response was lost.
      // Do not mark unsaved fields clean unless every editable value matches the server.
      if (hydrate || (tab.value === 'profile' && view.store &&
        profileSnapshot() === profileSnapshotFor(view.store))) hydrateProfile(view.store);
      needsRefresh.value = false;
      if(reviewedEdits && uncertainEdit) reconcileUncertainEdit(view);
      return !needsRefresh.value;
    } catch (e) {
      if (alive && current === revision) { error.value = messageFor(e); needsRefresh.value = true; if(statusOf(e)===401) expire?.(); }
      return false;
    } finally {
      if (alive && current === revision) {
        loading.value = false;
        if (revealOnLoad && !needsRefresh.value) void revealLinkedOrder(current);
        if(reviewedEdits && reconnectPending)queueMicrotask(()=>void recheckConnection());
      }
    }
  }
  onMounted(() => {
    if(reviewedEdits){window.addEventListener('offline',markOffline);window.addEventListener('online',resumeConnection);if(offline.value)markOffline();}
    void load(true).then(()=>pollQueue(true));
    queueTimer=window.setInterval(()=>{
      void pollQueue(tab.value==='orders');
      if (Date.now() - lastVoucherUsageCheck >= 30_000) void refreshVoucherUsage();
    },15_000);
    window.addEventListener('focus',pollQueue);
    window.addEventListener('focus',onVoucherFocus);
    document.addEventListener('visibilitychange',onVoucherFocus);
    if(linkedOrder) window.addEventListener('dop:seller-order-open',reopenLinkedOrder);
    document.addEventListener('visibilitychange',pollQueue);
  });
  function clearDrafts() {
    productDraft.value = null; stockProduct.value = null; voucherDraft.value = null; orderAction.value = null;
    productBaseline=undefined; voucherBaseline=undefined;
    closeImport();
    savedEditor.value = editorSnapshot();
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
    const navigate = () => {
      focusedOrderId.value=id;
      linkedExtra.value=null; missingOrderId.value=null;
      revealOnLoad=Boolean(id);
      if(!id)return;
      if (tab.value === 'profile') hydrateProfile(shop.value);
      tab.value='orders'; orderPane.value='open'; clearDrafts(); notice.value='';
      void load(true).then(()=>pollQueue());
    };
    if (id) withDraftConfirmation(navigate, true);
    else navigate();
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
    if (section === tab.value || saving.value || !canOpenSection(section)) return;
    withDraftConfirmation(() => {
      if (tab.value === 'profile') hydrateProfile(shop.value);
      tab.value = section;
      if (section === 'orders') orderPane.value = 'open';
      clearDrafts(); reviewConflict.value=false; notice.value = '';
      if(section!=='orders'){ focusedOrderId.value=null; linkedExtra.value=null; missingOrderId.value=null; revealOnLoad=false; historyRevision++; historyBusy.value=false; }
      void load(section === 'profile').then(()=>pollQueue());
    }, true);
  }
  function reconcileUncertainEdit(view: SellerData) {
    const attempt=uncertainEdit;if(!attempt)return;
    const id=decodeURIComponent(attempt.path.split('/').at(-1)??'');
    const isProduct=attempt.method==='PATCH'&&attempt.path.startsWith('/seller/products/');
    const isVoucher=attempt.method==='PATCH'&&attempt.path.startsWith('/seller/vouchers/');
    const row=isProduct?view.products?.find(row=>row.id===id):isVoucher?view.vouchers?.find(row=>row.id===id):undefined;
    const actual=isProduct&&row?productEditBody(row as Product):isVoucher&&row?voucherReviewBody(row as Voucher):undefined;
    const {expected,...intended}=attempt.body;
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    if(actual&&same(actual,intended)){
      reviewConflict.value=false;uncertainEdit=undefined;
      if(editorSnapshot()===attempt.draftSnapshot)attempt.dismiss?.();
      else {
        // Do not discard a draft typed after the uncertain request.
        if(isProduct&&row)productBaseline=productEditBody(row as Product);
        if(isVoucher&&row)voucherBaseline=voucherReviewBody(row as Voucher);
      }
      notice.value=attempt.done;return;
    }
    if(actual&&same(actual,expected)){
      reviewConflict.value=false;uncertainEdit=undefined;notice.value='Chưa thấy thay đổi trên máy chủ. Kiểm tra bản nháp rồi lưu lại.';return;
    }
    // A create or another mutation without an exact readback identity must
    // not be retried using a new key. Retain the draft until explicit review.
    reviewConflict.value=true;needsRefresh.value=true;
    error.value='Chưa xác nhận được kết quả giao dịch. Kiểm tra dữ liệu mới trước khi gửi lại.';
  }
  async function mutate(path: string, method: string, body: unknown, done: string, dismiss?: () => void) {
    if (!alive || !writable()) return;
    const draftSnapshot=editorSnapshot();
    saving.value = true; error.value = ''; notice.value = '';
    try {
      const result = await request<{id?: string;imagePath?: string}>(path, method, body);
      if (/^\/seller\/products\/[^/]+\/image$/.test(path)) {
        recordProductImageReplacement(result?.imagePath);
        if (typeof result?.id==='string' && typeof result.imagePath==='string') onProductCover?.(result.id,result.imagePath);
      }
      if (!alive) return;
      if (path === '/seller/profile' || path === '/seller/register') savedProfile.value = profileSnapshot();
      dismiss?.();
      const refreshed = await load(tab.value === 'profile' && path !== '/seller/logo');
      if (alive) notice.value = refreshed ? done : done + ' Chưa tải lại được dữ liệu.';
    } catch (e) {
      if (!alive) return;
      error.value = messageFor(e);
      if (statusOf(e)===401) expire?.();
      if (reviewedEdits && method==='PATCH' && body && typeof body==='object' && 'expected' in body &&
          statusOf(e)===409 && (('reason' in (e as object) && (e as {reason?: string}).reason==='SELLER_EDIT_CHANGED') ||
            /thông tin vừa thay đổi/i.test(error.value))) {
        reviewConflict.value=true; needsRefresh.value=true;
        return;
      }
      const status=statusOf(e);
      if(reviewedEdits && (!status || status===408 || (typeof status==="number" && status>=500)) && body && typeof body==='object' && !(body instanceof FormData) &&
        (/^\/seller\/(products|vouchers)(\/[^/]+)?$/.test(path) || path.endsWith('/stock') || path==='/seller/products/import/commit')){
        // Capture the exact pre-submit body; keep the editor and draft alive.
        uncertainEdit={path,method,body:JSON.parse(JSON.stringify(body)),draftSnapshot,done,dismiss};
        needsRefresh.value=true;
        return;
      }
      if (path.endsWith('/stock') || path.startsWith('/seller/orders/') || String(error.value).includes('Tải lại')) {
        // A lost response could mean the operation has already been recorded. Never resend from stale state.
        clearDrafts(); needsRefresh.value = true;
      }
    } finally { if (alive) { saving.value = false; if(reviewedEdits && reconnectPending)void recheckConnection(); else void pollQueue(); } }
  }
  function saveProfile() {
    const { id, logoPath: _image, ...fields } = profile;
    return shop.value
      ? mutate('/seller/profile','PATCH',{...fields,ownerPaused:ownerPaused.value,...(reviewedEdits&&profileBaseline?{expected:profileBaseline}:{})},'Đã lưu hồ sơ gian hàng.')
      : mutate('/seller/register','POST',{id,...fields},'Đã gửi hồ sơ đăng ký.');
  }
  async function focusEditor(id: string) { await nextTick(); if(alive) document.getElementById(id)?.focus(); }
  function editProduct(row?: Product) {
    withDraftConfirmation(() => {
      clearDrafts();
      productDraft.value = row ? {...row,units:(row.units ?? []).map(u => ({...u}))} : {...blankProduct(),category:categories.value[0]?.id ?? ''};
      if(reviewedEdits&&row) productBaseline=productEditBody(row);
      savedEditor.value = editorSnapshot();
      void focusEditor('seller-product-name');
    });
  }
  function editStock(row: Product) {
    withDraftConfirmation(() => {
      clearDrafts(); stockProduct.value = row;
      Object.assign(stock,{delta:0,reason:''}); savedEditor.value = editorSnapshot();
      void focusEditor('seller-stock-delta');
    });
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
  function productEditBody(row: Product) {
    const {name, category, unit, price, oldPrice, desc, brand, active} = row;
    return {name,category,unit,price,oldPrice:oldPrice||null,description:desc??'',brand:brand??'',active,units:saleUnits(row)};
  }
  function saveProduct() {
    const row = productDraft.value; if (!row) return;
    const {id}=row;
    return mutate('/seller/products'+(id?'/'+encodeURIComponent(id):''),id?'PATCH':'POST',
      {...productEditBody(row),...(reviewedEdits&&id&&productBaseline?{expected:productBaseline}:{})},
      id?'Đã lưu sản phẩm.':'Đã tạo sản phẩm.',clearDrafts);
  }
  function resetImportReview() { importEpoch++; importBusy.value=false; importPreview.value=null; importRows.value=[]; importError.value=''; }
  function closeImport() { resetImportReview(); importOpen.value=false; importText.value=''; }
  function startImport() {
    withDraftConfirmation(() => {
      clearDrafts(); draftExportPart.value=1; importOpen.value=true; void focusEditor('seller-import-paste');
    });
  }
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
    if(!reviewToken || !importRows.value.length || importBusy.value || saving.value || loading.value || needsRefresh.value)return;
    const rows=importRows.value;
    // Keep V1's confirmed preview and exact button rendered until the write settles.
    // The token is always invalidated afterwards; a rejected/unknown write must be reviewed again.
    if(!reviewedEdits)resetImportReview();
    await mutate('/seller/products/import/commit','POST',{rows,reviewToken},'Đã lưu sản phẩm nháp.',closeImport);
    if(reviewedEdits&&importOpen.value)resetImportReview();
  }
  async function saveStock({ restoreFilterFocus = true } = {}) {
    const row = stockProduct.value; if (!row || !stock.delta) return;
    const attempt = {...stock,expectedQuantity:row.inventory?.quantity ?? 0,expectedReservedQuantity:row.inventory?.reservedQuantity ?? 0};
    const fingerprint = JSON.stringify([row.id,attempt]);
    if(!requests.has(fingerprint)) requests.set(fingerprint,crypto.randomUUID());
    await mutate('/seller/products/'+encodeURIComponent(row.id)+'/stock','POST',
      {...attempt,key:requests.get(fingerprint)!},
      'Đã cập nhật số lượng.',()=>{ requests.delete(fingerprint);clearDrafts(); });
    if (restoreFilterFocus && alive && !needsRefresh.value && !stockProduct.value && tab.value === 'products') {
      await focusEditor('seller-stock-filter');
    }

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
    withDraftConfirmation(() => {
      clearDrafts();
      voucherDraft.value = row ? {...row,startsAt:toLocal(row.startsAt),endsAt:toLocal(row.endsAt)} : blankVoucher();
      if(reviewedEdits&&row) voucherBaseline=voucherReviewBody(row);
      savedEditor.value = editorSnapshot();
      void focusEditor('seller-voucher-code');
    });
  }
  function voucherReviewBody(row: Voucher) {
    const {kind,value,minimum,quantityLimit,accountLimit,active}=row;
    return {kind,value,minimum,quantityLimit,accountLimit:accountLimit??1,active,
      startsAt:row.startsAt||null,endsAt:row.endsAt||null};
  }
  function readSchedule(field: 'startsAt'|'endsAt', row: Voucher) {
    const saved = reviewedEdits&&voucherBaseline ? voucherBaseline[field] : data.value?.vouchers?.find(v => v.id === row.id)?.[field];
    return saved && toLocal(saved) === row[field] ? saved : toTimestamp(row[field] ?? '');
  }
  function saveVoucher() {
    const row = voucherDraft.value; if (!row) return;
    const { id, code, kind, value, minimum, quantityLimit, accountLimit, active } = row;
    const startsAt=readSchedule('startsAt',row), endsAt=readSchedule('endsAt',row);
    if(startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt)) {
      error.value = 'Thời điểm kết thúc phải sau thời điểm bắt đầu.'; return;
    }
    return mutate('/seller/vouchers'+(id?'/'+encodeURIComponent(id):''),id?'PATCH':'POST',
      { ...(id?{}:{code}), kind,value,minimum,quantityLimit,accountLimit:reviewedEdits?accountLimit??1:accountLimit,active,startsAt,endsAt,
        ...(reviewedEdits&&id&&voucherBaseline?{expected:voucherBaseline}:{}) },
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
  return { offline, reviewConflict, confirmLeave, discardConsoleDrafts, refreshVoucherUsage, voucherUsageBusy, voucherUsageFailed, discardAction, discardDraft, keepDraft, requestCloseDraft, reloadSeller, importOpen, importText, importBusy, importError, importPreview, startImport, closeImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,openOrders,historyOrders,linkedSettledOrder,orderPane,orderGroups,selectOrderPane,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,saveStock,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock };
}
