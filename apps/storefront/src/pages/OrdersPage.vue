<script setup lang="ts">
import DopSearchField from "../components/common/DopSearchField.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopTaskHeading from "../components/common/DopTaskHeading.vue";
import DopResponsiveFormSheet from "../components/common/DopResponsiveFormSheet.vue";
import { recordedUnitArtwork } from "../utils/productArtwork";
import { homeUnitDetailLink } from "../utils/homeSaleUnit";
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import EmptyState from "../components/common/EmptyState.vue";
import DopSelect from "../components/common/DopSelect.vue";
import { shoppingReturn } from "../stores/shoppingJourney";
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  Search,
  SlidersHorizontal,
  ArrowDownUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  ShoppingBag,
  ArrowRight,
  Check,
  Truck,
  CheckCircle2,
  RefreshCw,
  X,
  Copy,
  Package,
  ReceiptText,
  ListChecks,
  Store,
  Banknote,
  CircleX,
} from "@lucide/vue";
import {
  orderState,
  loadOrders,
  findServerOrder,
  serverPaged,
  ordersTotal,
  orderCounts,
  ordersLoading,
  ordersError,
  type Order,
} from "../stores/orders";
import {
  products,
  loading as catalogLoading,
  loadProducts,
  refreshProducts,
  error as catalogError,
  normalizeSearch,
} from "../stores/catalog";
import { checkoutDraft, clearCheckoutDraft } from "../stores/checkoutDraft";
import { voucherWalletChanged } from "../stores/deals";
import { commerce, checkoutState } from "../stores/commerce";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { actions, reloadRemoteCart, personalCartSession } from "../runtime/storefront";
import { formatMoney } from "../utils/formatMoney";
import { nonCancelledSellerTotal } from "../utils/v1SellerDisplay";
import { prepaidPaymentLabel } from "../utils/prepaidCards";
import {
  orderStatuses,
  normalizeOrderStatus,
  matchesOrderStatus,
  planRebuy,
  orderRebuyItems,
  summarizeRebuy,
  orderStatusMessage,
  compactOrderDate,
  compactOrderReference,
  orderReferenceSearch,
  isActiveOrder,
} from "../utils/customerOrders";
import { pendingCheckout, finishCheckout } from "../utils/pendingCheckout";
import { busy, remote, connected, checkoutOwner, refreshProfile, subscribeCustomerCommerce, request } from "../services/customer";
import { activeGroup, shoppingGroupCode, groupFresh, canAddGroup, groupRestoring, refreshGroup, groupSnapshotLines } from "../stores/groupShopping";
import { pendingRebuy, saveRebuy, finishRebuy, type RebuyAttempt } from "../utils/pendingRebuy";
import CustomerNav from "../components/common/CustomerNav.vue";
import OrderTracking from "../components/common/OrderTracking.vue";
import GroupMemberAllocations from "../components/common/GroupMemberAllocations.vue";
import { stageTone } from "@storefront-pack-tone";
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const v3 = __STOREFRONT_DESIGN__ === "v3";
function itemTone(id: string) {
  if (!v3) return undefined;
  const item = product(id);
  return item && item.category !== "combo" ? stageTone(item) : undefined;
}
function orderStageTone(statusKey: string): "active" | "delivered" | "cancelled" {
  if (statusKey === "delivered" || statusKey === "completed") return "delivered";
  if (statusKey === "cancelled") return "cancelled";
  return "active";
}
const sellerCommerce = __STOREFRONT_DESIGN__ !== "v2";
const groupPacking=(o:Order)=>sellerCommerce && !!o.groupOrder?.memberAllocations?.length;
const nonCancelledTotals = computed(() => new Map(
  sellerCommerce ? orderState.orders.flatMap(order => {
    const total = order.statusKey === "cancelled" ? null : nonCancelledSellerTotal(order.sellerOrders);
    return total === null ? [] : [[order.id, total] as const];
  }) : [],
));
const tabs = v2
  ? [["all", "Tất cả"], ["active", "Đang xử lý"], ["delivered", "Đã nhận"], ["cancelled", "Đã hủy"]]
  : [["all", "Tất cả"], ...orderStatuses];
const route = useRoute(),
  router = useRouter();
const recoveryNotice = ref("");
const orderOffline = ref(!v2 && typeof navigator !== 'undefined' && !navigator.onLine);
const manualOrderRead=ref(false);
async function readOrdersAgain(){
  if (manualOrderRead.value||ordersLoading.value||orderOffline.value) return;
  manualOrderRead.value=true;
  try { await refreshOrders(); } finally { manualOrderRead.value=false; }
}
async function refreshOrders() {
  if (orderOffline.value) return;
  await loadCurrentPage();
  if (!connected.value || busy.value || orderOffline.value) return;
  if (!v2 && !checkoutOwner.value) await refreshProfile();
  if (!connected.value || busy.value || orderOffline.value) return;
  const owner = checkoutOwner.value;
  const key = checkoutDraft.attempt?.key ?? (!v2 ? pendingCheckout(owner) : null);
  if (!key) return;
  const rows = await findServerOrder({checkoutKey:key});
  const match = rows?.find((order) => order.checkoutKey === key);
  if (!match) return;
  busy.value = true;
  try {
    await reloadRemoteCart();
    if (!connected.value || (v2
      ? checkoutDraft.attempt?.key !== key
      : owner !== checkoutOwner.value || (checkoutDraft.attempt?.key ?? pendingCheckout(owner)) !== key)) return;
    if (!v2) finishCheckout(owner, key);
    clearCheckoutDraft();
    voucherWalletChanged();
    checkoutState.coupon = null;
    recoveryNotice.value = "";
    if (route.name === "orders") await router.replace({
      name: "orders",
      query: { order: match.id, ...(match.status === "cancelled" ? {recovered: "1"} : {created: "1"}) },
    });
  } catch {
    recoveryNotice.value =
      "Đã tìm thấy đơn hàng trước đó nhưng chưa đồng bộ được giỏ hàng. Vui lòng làm mới.";
  } finally {
    busy.value = false;
  }
}
const initialStatus = () => {
  const status = route.query.status;
  if (typeof status !== "string") return "all";
  if (status === "active" || (v2 && isActiveOrder(status))) return "active";
  return tabs.some(([key]) => key === status) ? status : "all";
};
const status = ref(initialStatus()),
  search = ref(typeof route.query.order === "string" ? route.query.order : ""),
  sort = ref("new"),
  page = ref(1),
  expanded = ref(
    route.query.rebuy !== "1" && typeof route.query.order === "string"
      ? route.query.order
      : "",
  ),
  rebuying = ref(""),
  rebuyMessage = ref("");
const product = (id: string) => products.find((p) => p.id === id);
function orderArtwork(row: {id:string;unitId?:string|null;unitName?:string|null;unitMultiplier?:number|null;nameAtSale?:string|null;name?:string;unavailableUnit?:boolean}) {
  const item = product(row.id);
  return item ? recordedUnitArtwork(item,row) : {
    id: row.id, name:row.nameAtSale || row.name || "Sản phẩm không còn bán", unit:row.unitName ?? "", imagePath:null,
  };
}
function orderProductLink(row: {id:string;unitId?:string|null;unitName?:string|null;unitMultiplier?:number|null}) {
  const item=product(row.id);
  const matches=item?.units?.filter(unit => (row.unitId ? unit.id===row.unitId : !!row.unitName && unit.name===row.unitName)
    && (row.unitMultiplier==null || unit.multiplier===row.unitMultiplier)) ?? [];
  return !v2 ? homeUnitDetailLink(row.id,matches.length===1?matches[0]:undefined) : {name:'pdp',query:{id:row.id}};
}

const rebuyId = ref(
  route.query.rebuy === "1" && typeof route.query.order === "string"
    ? route.query.order
    : "",
);
const manuallyExcluded = ref<string[] | null>(null);
const rebuyGroupCode=ref(v2?'':shoppingGroupCode.value);
const rebuyDestination=ref<'group'|'personal'>(rebuyGroupCode.value?'group':'personal');
const pendingAttempt=ref<RebuyAttempt|null>(null);
const pendingHere=computed(()=>!v2&&pendingAttempt.value?.orderId===rebuyId.value?pendingAttempt.value:null);
const groupTargetValid=computed(()=>!!rebuyGroupCode.value&&activeGroup.value?.inviteCode===rebuyGroupCode.value&&groupFresh.value&&!groupRestoring.value&&canAddGroup());
const toGroup=computed(()=>!v2&&rebuyDestination.value==='group');
const rebuyOwnCart=computed(()=>toGroup.value?groupSnapshotLines(rebuyGroupCode.value):commerce.cart);
const rebuyOtherCart=computed(()=>toGroup.value?groupSnapshotLines(rebuyGroupCode.value,false):[]);
const rebuyOptions=computed(()=>({strict:!v2,otherCart:rebuyOtherCart.value}));
function resetRebuyTarget(){
  if(v2)return;
  const saved=pendingAttempt.value;
  rebuyGroupCode.value=saved?.orderId===rebuyId.value?saved.groupCode:shoppingGroupCode.value;
  rebuyDestination.value=saved?.orderId===rebuyId.value?(saved.groupId?'group':'personal'):(rebuyGroupCode.value?'group':'personal');
}
if(!v2)watch(checkoutOwner,owner=>{
  pendingAttempt.value=pendingRebuy(owner);
  if(pendingHere.value)resetRebuyTarget();
},{immediate:true,flush:'sync'});

const rebuyOrder = computed(() =>
  orderState.orders.find((o) => o.id === rebuyId.value),
);
const receivedOnly = ref(!v2 && route.query.rebuyReceived === "1");
const rebuyLines = computed(() => rebuyOrder.value ? orderRebuyItems(rebuyOrder.value, receivedOnly.value, !v2) : []);
const rebuyTarget = computed(() =>
  route.query.rebuy === "1" && route.query.order === rebuyId.value && typeof route.query.rebuyItem === "string"
    ? route.query.rebuyItem
    : null,
);
const excluded = computed(() => manuallyExcluded.value ?? (rebuyTarget.value === null
  ? []
  : planRebuy(rebuyLines.value, products, rebuyOwnCart.value, [], rebuyOptions.value).map(row=>row.key).filter(key=>key!==rebuyTarget.value)));
const rebuyPlan = computed(() => planRebuy(rebuyLines.value, products, rebuyOwnCart.value, excluded.value, rebuyOptions.value));
const rebuySummary = computed(() =>
  summarizeRebuy(rebuyPlan.value, excluded.value),
);
const rebuyReading = ref(false);
const rebuyReadError = ref(false);
// Keep the original order-rebuy conditions, but expose the review/submit
// footer outside the responsive sheet's scrollable product list.
const rebuyCanReview = computed(() =>
  !pendingHere.value
  && (v2 || !(toGroup.value && !groupTargetValid.value && !rebuyReading.value))
  && !catalogLoading.value && !rebuyReading.value
  && !catalogError.value && !rebuyReadError.value,
);
async function refreshRebuy() {
  if (v2 || !remote) { await loadProducts(); return !catalogError.value; }
  if (!connected.value || rebuyReading.value || orderOffline.value) return false;
  const destination=rebuyDestination.value, code=rebuyGroupCode.value;
  const session = personalCartSession();
  rebuyReading.value = true;
  rebuyReadError.value = false;
  try {
    await refreshProducts();
    if (!connected.value || personalCartSession() !== session || catalogError.value) return false;
    if(destination==='group'){
      if(!code){rebuyReadError.value=true;return false;}
      await refreshGroup(code);
      if(!groupTargetValid.value||rebuyDestination.value!==destination||rebuyGroupCode.value!==code){rebuyReadError.value=true;return false;}
      return connected.value&&personalCartSession()===session;
    }
    try {
      await reloadRemoteCart();
    } catch (error) {
      // The initial session cart read may supersede a direct rebuy deep link.
      if (!(error instanceof Error && error.message === "Cart read superseded") ||
        !connected.value || personalCartSession() !== session) throw error;
      await reloadRemoteCart();
    }
    return connected.value && personalCartSession() === session;
  } catch {
    if (personalCartSession() === session) rebuyReadError.value = true;
    return false;
  } finally {
    rebuyReading.value = false;
  }
}
if (!v2) watch(rebuyId, id => {
  if(id){resetRebuyTarget();if(!pendingHere.value)void refreshRebuy();}
}, {immediate: true});
function chooseRebuyDestination(target:'group'|'personal'){
  if(pendingHere.value||rebuying.value||rebuyReading.value||rebuyDestination.value===target)return;
  rebuyDestination.value=target;
  rebuyMessage.value='';
  void refreshRebuy();
}
function toggleRebuyItem(id: string, checked: boolean) {
  manuallyExcluded.value = checked
    ? excluded.value.filter((x) => x !== id)
    : [...new Set([...excluded.value, id])];
}
const rebuyAvailableKeys = computed(() =>
  rebuyPlan.value.filter((row) => row.quantity > 0).map((row) => row.key),
);
const allRebuyChecked = computed(
  () =>
    rebuyAvailableKeys.value.length > 0 &&
    rebuyAvailableKeys.value.every((key) => !excluded.value.includes(key)),
);
function toggleAllRebuy() {
  manuallyExcluded.value = allRebuyChecked.value
    ? [...rebuyAvailableKeys.value]
    : [];
}
async function closeRebuy() {
  if (rebuying.value) return;
  const orderId = rebuyId.value;
  rebuyId.value = "";
  manuallyExcluded.value = [];
  rebuyMessage.value = "";
  if (!v2 && orderId) {
    await nextTick();
    if (!rebuyId.value) document.getElementById(`order-rebuy-${orderId}`)?.focus();
  }
}
function focusRebuyHeading() {
  const heading = document.getElementById("rebuy-heading");
  if (!v2 && window.matchMedia("(min-width: 768px)").matches) {
    document.getElementById("order-rebuy-panel")?.scrollIntoView({ behavior: "instant", block: "start" });
    heading?.focus({ preventScroll: true });
  } else heading?.focus();
}
async function openRebuy(o: Order) {
  if (rebuying.value) return;
  if(pendingAttempt.value&&pendingAttempt.value.orderId!==o.id){
    await router.push({name:'orders',query:{order:pendingAttempt.value.orderId,rebuy:'1'}});return;
  }
  receivedOnly.value = false;
  rebuyId.value = o.id;
  if (splitOrders.value) expanded.value = o.id;
  manuallyExcluded.value = [];
  rebuyMessage.value = "";
  await nextTick();
  focusRebuyHeading();
}
watch([() => rebuyOrder.value?.id, rebuyTarget], async ([id, target]) => {
  if (!id || !target) return;
  await nextTick();
  if (rebuyOrder.value?.id === id && rebuyTarget.value === target) {
    focusRebuyHeading();
  }
}, { flush: "post", immediate: true });
const revealedOrderCode = ref('');
const copiedOrderCode = ref('');
const copyingOrderCode = ref('');
let copyTimeout:ReturnType<typeof setTimeout>|undefined;
let copySequence=0;
if (!v2) {
  watch(checkoutOwner,()=>{++copySequence;clearTimeout(copyTimeout);copiedOrderCode.value='';copyingOrderCode.value='';},{flush:'sync'});
  onUnmounted(()=>{++copySequence;clearTimeout(copyTimeout);});
}
const displayOrderCode = (id:string) => v2 || revealedOrderCode.value === id ? id : compactOrderReference(id);
if (!v2) watch(checkoutOwner, () => { revealedOrderCode.value = ''; });
async function copyOrder(id: string) {
  if (!v2 && copyingOrderCode.value) return;
  const seq=++copySequence;
  if (!v2) { clearTimeout(copyTimeout); copiedOrderCode.value=''; copyingOrderCode.value=id; }
  try {
    await navigator.clipboard.writeText(id);
    if (!v2 && seq!==copySequence) return;
    if (!v2) {
      copiedOrderCode.value=id;
      copyTimeout=setTimeout(()=>{ if(seq===copySequence) copiedOrderCode.value=''; }, 1500);
    }
    if (!v2 && revealedOrderCode.value === id) revealedOrderCode.value = '';
    actions.showToast("Đã sao chép mã đơn", "success");
  } catch {
    // If clipboard permission is unavailable, expose the full selectable
    // reference rather than leaving the user with only the display suffix.
    if (!v2 && seq!==copySequence) return;
    if (!v2) revealedOrderCode.value = id;
    actions.showToast(
      "Chưa sao chép được mã đơn. Bạn có thể chọn mã để sao chép.",
      "error",
    );
  } finally { if (!v2 && seq===copySequence) copyingOrderCode.value=''; }
}

const searchQuery = computed(() => v2 ? search.value.trim() : orderReferenceSearch(search.value));
const filtered = computed(() =>
  serverPaged.value ? orderState.orders : orderState.orders
    .filter(
      (o) =>
        matchesOrderStatus(o.statusKey, status.value) &&
        normalizeSearch(
          [o.id, o.groupOrder?.name||'', ...(o.groupOrder?.memberAllocations??[]).flatMap(m=>[m.customerName,...m.items.map(i=>i.productName)]), ...(o.combos??[]).map(c=>c.name), ...o.items.map((i) => i.nameAtSale ?? product(i.id)?.name ?? i.id)].join(" "),
        ).includes(normalizeSearch(searchQuery.value)),
    )
    .sort((a, b) =>
      sort.value === "old"
        ? a.isoDate.localeCompare(b.isoDate)
        : b.isoDate.localeCompare(a.isoDate),
    ),
);
const resultOrder = computed(() =>
  (route.query.created === "1" || route.query.recovered === "1") && typeof route.query.order === "string"
    ? orderState.orders.find((o) => o.id === route.query.order)
    : undefined,
);
const cancelledResult = computed(() => resultOrder.value?.statusKey === "cancelled" ? resultOrder.value : undefined);
const justCreated = computed(() => route.query.created === "1" && !cancelledResult.value ? resultOrder.value : undefined);
const confirmationCompleted = computed(() => !v2 && justCreated.value?.statusKey === "delivered");
const confirmationNeedsRefresh = computed(() => !v2 && !!justCreated.value && (ordersLoading.value || !!ordersError.value || orderOffline.value));
const confirmationPartiallyCancelled = computed(() => !v2 &&
  justCreated.value?.sellerOrders?.some(part => part.status === "cancelled") === true);
const confirmationAmount = computed(() => {
  const order = justCreated.value;
  if (!order) return undefined;
  if (confirmationPartiallyCancelled.value) {
    const remainingTotal = nonCancelledTotals.value.get(order.id);
    if (confirmationCompleted.value) return remainingTotal;
    return order.remainingAmountDue ?? (order.prepaidAmount === 0 ? remainingTotal : undefined);
  }
  return confirmationCompleted.value ? order.total : order.remainingAmountDue ?? order.amountDue ?? order.total;
});
const confirmationAmountLabel = computed(() => {
  if (confirmationCompleted.value)
    return confirmationPartiallyCancelled.value ? "Giá trị phần đơn còn hiệu lực" : "Giá trị đơn hàng";
  if (confirmationPartiallyCancelled.value)
    return confirmationAmount.value === 0 ? "Không thu COD" : "Cần trả cho phần còn lại";
  if (!justCreated.value?.prepaidAmount) return "Tổng thanh toán";
  return confirmationAmount.value === 0 ? "Không thu COD" : "COD khi nhận hàng";
});
const pages = computed(() => Math.max(1, Math.ceil((serverPaged.value ? ordersTotal.value : filtered.value.length) / 5)));
const items = computed(() =>
  serverPaged.value ? filtered.value : filtered.value.slice((page.value - 1) * 5, page.value * 5),
);
// The same detail markup moves into the desktop pane; smaller viewports keep
// the accordion and real order data/controls do not get duplicated.
const splitOrders = ref(false);
let splitMedia: MediaQueryList | undefined;
function updateSplitOrders() {
  splitOrders.value = splitMedia?.matches ?? false;
  if (splitOrders.value && rebuyId.value) expanded.value = rebuyId.value;
}
const selectedOrderId = computed(() =>
  splitOrders.value && !items.value.some(o => o.id === expanded.value)
    ? items.value[0]?.id ?? ""
    : expanded.value,
);
async function chooseOrder(o: Order) {
  if (!splitOrders.value) {
    expanded.value = expanded.value === o.id ? "" : o.id;
    return;
  }
  if (rebuying.value) return;
  if (rebuyId.value && rebuyId.value !== o.id) closeRebuy();
  expanded.value = o.id;
  await nextTick();
  document.getElementById(`order-detail-${o.id}`)?.focus({ preventScroll: true });
}
async function trackCreated(o: Order) {
  if (rebuying.value) return;
  if (v2) {
    await router.replace({ name: "orders", query: { order: o.id } });
    await nextTick();
  }
  expanded.value = o.id;
  await nextTick();
  const detail = document.getElementById(`order-detail-${o.id}`);
  detail?.scrollIntoView({ behavior: "instant", block: "start" });
  detail?.focus({ preventScroll: true });
}
function loadCurrentPage() {
  if (orderOffline.value) return;
  const exact = typeof route.query.order === "string" && search.value === route.query.order && status.value === "all";
  return loadOrders({page:page.value,limit:5,status:status.value,sort:sort.value,...(exact?{id:route.query.order as string}:{q:searchQuery.value})});
}
let filterTimer:ReturnType<typeof setTimeout>|undefined;
watch([status, search, sort], () => {
  page.value = 1;
  expanded.value = "";
  closeRebuy();
  if(filterTimer) clearTimeout(filterTimer);
  filterTimer=setTimeout(()=>void loadCurrentPage(),220);
});
watch(
  () => route.fullPath,
  async () => {
    status.value = initialStatus();
    search.value =
      typeof route.query.order === "string" ? route.query.order : "";
    page.value = 1;
    await nextTick();
    expanded.value =
      route.query.rebuy !== "1" && typeof route.query.order === "string"
        ? route.query.order
        : "";
    rebuyId.value =
      route.query.rebuy === "1" && typeof route.query.order === "string"
        ? route.query.order
        : "";
    receivedOnly.value = !v2 && route.query.rebuyReceived === "1";
    manuallyExcluded.value = null;
    await loadCurrentPage();
  },
);
watch(pages, (n) => (page.value = Math.min(page.value, n)));
watch(page, () => {closeRebuy();void loadCurrentPage();});
const count = (key: string) =>
  serverPaged.value ? (orderCounts.value[key]??0) : orderState.orders.filter((o) => matchesOrderStatus(o.statusKey, key)).length;
function orderedItemGroups(order: Order) {
  if(!sellerCommerce || !order.sellerOrders?.length) return [{id:'default',name:'',items:order.items}];
  const groupIds = new Set(order.sellerOrders.map(seller=>seller.id));
  const result = order.sellerOrders.map(seller=>({
    id:seller.id,name:seller.sellerName,
    items:order.items.filter(item=>item.sellerOrderId===seller.id)
  })).filter(group=>group.items.length);
  const unattributed = order.items.filter(item=>!item.sellerOrderId||!groupIds.has(item.sellerOrderId));
  if(unattributed.length) result.push({id:'unattributed',name:'',items:unattributed});
  return result;
}
const quantity = (o: Order) => o.items.reduce((sum, i) => sum + i.qty, 0);
const deliveryStreet = (o: Order) =>
  typeof o.delivery?.street === "string" ? o.delivery.street.trim() : "";
const delivery = (o: Order) =>
  [o.delivery?.name, o.delivery?.phone, o.delivery?.street]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" · ");
const orderBalance = (o: Order) =>
  o.remainingAmountDue ?? o.amountDue ?? Math.max(0, o.total - (o.prepaidAmount ?? 0));
async function rebuyV1(o:Order){
  if(rebuying.value||busy.value||!connected.value||orderOffline.value||rebuyId.value!==o.id)return;
  const owner=checkoutOwner.value,session=personalCartSession();
  if(!owner){await refreshProfile();rebuyMessage.value='Chưa xác nhận tài khoản. Thử lại.';return;}
  const sameSession=()=>connected.value&&checkoutOwner.value===owner&&personalCartSession()===session;
  let attempt=pendingHere.value;
  if(pendingAttempt.value&&!attempt)return;
  if(!attempt&&(catalogLoading.value||catalogError.value||rebuyReading.value||rebuyReadError.value||!rebuySummary.value.quantity||(toGroup.value&&!groupTargetValid.value)))return;
  rebuying.value=o.id;rebuyMessage.value='';
  try{
    if(!attempt){
      const before=JSON.stringify(rebuySummary.value.selected);
      if(!await refreshRebuy()||!sameSession()||orderOffline.value)return;
      if(before!==JSON.stringify(rebuySummary.value.selected)){
        rebuyMessage.value='Giá hoặc số lượng khả dụng vừa thay đổi. Kiểm tra lại thành phần và số lượng trước khi thêm.';return;
      }
      const selected=rebuySummary.value.selected;
      if(!selected.length)return;
      const groupId=toGroup.value&&groupTargetValid.value?activeGroup.value!.id:null;
      if(toGroup.value&&!groupId){rebuyMessage.value='Nhóm không còn nhận món. Chưa thêm vào giỏ cá nhân.';return;}
      attempt={requestId:crypto.randomUUID(),orderId:o.id,groupId,groupCode:groupId?rebuyGroupCode.value:'',
        lines:selected.map(row=>({productId:row.id,unitId:row.unitId,quantity:row.quantity,unitMultiplier:row.unitMultiplier,unitPrice:row.unitPrice!,...(row.comboSignature?{comboSignature:row.comboSignature}:{})}))};
      if(!saveRebuy(owner,attempt)){rebuyMessage.value='Chưa lưu được yêu cầu mua lại trên thiết bị. Thử lại trước khi gửi.';return;}
      pendingAttempt.value=attempt;
    }
    const {groupCode,...body}=attempt;
    let result:{added:number;groupId:string|null;replayed:boolean};
    try{
      result=await request('/commerce/cart/rebuy','POST',body,AbortSignal.timeout(12000));
      if(!Number.isSafeInteger(result.added)||result.added!==body.lines.reduce((n,l)=>n+l.quantity,0)||result.groupId!==body.groupId)
        throw Error('Unconfirmed rebuy response');
    }catch(error){
      if(!sameSession())return;
      const e=error as {status?:number;customerMessage?:string};
      if(e.status&&[400,403,404,409,422].includes(e.status)){
        finishRebuy(owner,attempt.requestId);pendingAttempt.value=null;
        rebuyMessage.value=e.customerMessage??'Chưa thêm món. Kiểm tra lại giỏ và danh mục.';
        await refreshRebuy();
      }else rebuyMessage.value='Chưa xác nhận được kết quả mua lại. Thử lại yêu cầu này, không gửi thêm lần mới.';
      return;
    }
    // Acknowledgement is authoritative. Even if the next cart GET fails, do not
    // ever recreate a delta for an already committed operation.
    finishRebuy(owner,attempt.requestId);
    if(!sameSession())return;
    pendingAttempt.value=null;
    if(result.groupId){
      await refreshGroup(groupCode);
      if(!sameSession())return;
      actions.showToast(`Đã thêm ${result.added} sản phẩm vào giỏ nhóm`,'success');
      if(route.name==='orders')await router.push({name:'group-order',params:{code:groupCode}});
    }else{
      try{await reloadRemoteCart();}catch{/* The cart page shows its own stale state. */}
      if(!sameSession())return;
      actions.showToast(`Đã thêm ${result.added} sản phẩm vào giỏ cá nhân`,'success','cart');
      if(route.name==='orders')actions.switchView('cart');
    }
  }finally{rebuying.value='';}
}
async function rebuy(o: Order) {
  if(!v2&&remote)return rebuyV1(o);
  if (
    rebuying.value ||
    busy.value ||
    rebuyId.value !== o.id ||
    !rebuySummary.value.quantity ||
    catalogLoading.value ||
    catalogError.value ||
    rebuyReading.value ||
    rebuyReadError.value
  )
    return;
  rebuying.value = o.id;
  rebuyMessage.value = "";
  const session = personalCartSession();
  const sameSession = () => v2 || !remote || (connected.value && personalCartSession() === session);
  try {
    // The basket may have changed in another tab since the chooser opened.
    // Never compute an absolute PUT from that stale quantity or use a stale price.
    if (!v2 && remote) {
      const before = JSON.stringify(rebuySummary.value.selected);
      if (!await refreshRebuy() || !sameSession()) return;
      if (before !== JSON.stringify(rebuySummary.value.selected)) {
        rebuyMessage.value = "Giá hoặc số lượng khả dụng vừa thay đổi. Kiểm tra lại trước khi thêm.";
        return;
      }
    }
    const plan = [...rebuySummary.value.selected];
    const requested = plan.reduce((sum, row) => sum + row.quantity, 0);
    let added = 0;
    for (const row of plan) {
      if ((remote && !connected.value) || !sameSession()) break;
      if (!product(row.id)) continue;
      const lineQty = () => commerce.cart.find(i => i.id === row.key ||
        (i.productId === row.id && (i.unitId ?? '') === row.unitId))?.qty ?? 0;
      const current = lineQty();
      const available = planRebuy([{id:row.id,qty:row.quantity,unitId:row.unitId,unitName:row.unitName,unitMultiplier:row.unitMultiplier}],products,commerce.cart)[0]?.quantity ?? 0;
      if(available>0&&await actions.addToCart(row.id,available,row.unitId)){
        added+=Math.max(0,lineQty()-current);
      }
    }
    if ((remote && !connected.value) || !sameSession()) {
      rebuyMessage.value =
        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập và kiểm tra giỏ trước khi mua lại.";
      return;
    }
    if (added) {
      actions.showToast(
        added === requested
          ? `Đã thêm ${added} sản phẩm vào giỏ`
          : `Đã thêm ${added}/${requested} sản phẩm đã chọn. Vui lòng kiểm tra giỏ hàng.`,
        "success",
      );
      actions.switchView("cart");
    } else
      rebuyMessage.value =
        "Không thể thêm sản phẩm từ đơn này. Có thể sản phẩm đã hết hàng hoặc đạt giới hạn giỏ hàng.";
  } finally {
    rebuying.value = "";
  }
}
const ORDER_REFRESH_INTERVAL = 15_000;
let orderRefreshTimer: number | undefined;
let orderEventsStop: (() => void) | undefined;
let liveTimer: ReturnType<typeof setTimeout> | undefined;
let liveRead = false, liveQueued = false, disposed = false;
function queueLiveRead() {
  if (v2 || disposed) return;
  liveQueued = true;
  if (liveRead || ordersLoading.value || orderOffline.value || !connected.value || liveTimer) return;
  liveTimer = setTimeout(async () => {
    liveTimer = undefined;
    if (disposed || orderOffline.value || !connected.value) return;
    liveRead = true; liveQueued = false;
    try { await loadCurrentPage(); }
    finally { liveRead = false; if (liveQueued) queueLiveRead(); }
  }, 80);
}
watch(ordersLoading, loading => { if (!loading && liveQueued) queueLiveRead(); });
function orderWentOffline(){ orderOffline.value = true; }
function orderWentOnline(){
  orderOffline.value = false;
  queueLiveRead();
  if(rebuyId.value && !pendingHere.value && !rebuying.value) void refreshRebuy();
}

function refreshWhenVisible() {
  if (document.visibilityState === "visible") void refreshOrders();
}
onMounted(() => {
  if (v2 && typeof window.matchMedia === "function") {
    splitMedia = window.matchMedia("(min-width: 1180px)");
    updateSplitOrders();
    splitMedia.addEventListener("change", updateSplitOrders);
  }
  void refreshOrders();
  if (!products.length && !catalogLoading.value) void loadProducts();
  if (!v2) {
    orderEventsStop = subscribeCustomerCommerce(kind => { if (kind === 'customer-orders'||kind === 'customer-resync') queueLiveRead(); });
    window.addEventListener('offline', orderWentOffline);
    window.addEventListener('online', orderWentOnline);
  }
  if (remote) {
    orderRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && connected.value) {
        void loadCurrentPage();
      }
    }, ORDER_REFRESH_INTERVAL);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
  }
});
onUnmounted(() => {
  disposed = true; orderEventsStop?.(); clearTimeout(liveTimer);
  window.removeEventListener('offline', orderWentOffline);
  window.removeEventListener('online', orderWentOnline);
  if(filterTimer)clearTimeout(filterTimer);
  splitMedia?.removeEventListener("change", updateSplitOrders);
  if (orderRefreshTimer !== undefined) window.clearInterval(orderRefreshTimer);
  document.removeEventListener("visibilitychange", refreshWhenVisible);
  window.removeEventListener("focus", refreshWhenVisible);
});
</script>
<template>
  <main id="orders-view" class="account-view active customer26 purchase-page" :class="{ 'v2-orders': v2 }">
    <div class="container">
      <BreadcrumbTrail :parents="[{ label: 'Tài khoản', to: '/account' }]" current="Đơn hàng" />
      <p v-if="!v2 && pendingAttempt && !pendingHere" class="customer26-error" role="status">
        Có yêu cầu mua lại chưa xác nhận.
        <RouterLink :to="{name:'orders',query:{order:pendingAttempt.orderId,rebuy:'1'}}" class="purchase-text-link">Kiểm tra yêu cầu</RouterLink>
      </p>

      <section v-if="cancelledResult" class="purchase-panel" aria-label="Kết quả đặt hàng" role="status">
        <div class="purchase-panel-heading">
          <div>
            <DopTaskHeading v-if="!v2" :icon="CircleX" title="Đơn hàng đã hủy" /><h2 v-else>Đơn hàng đã hủy</h2>
            <p>#{{ cancelledResult.id }}</p>
          </div>
        </div>
        <div class="customer26-detail-line"><span>Không cần thanh toán.</span><strong>{{ formatMoney(0) }}</strong></div>
      </section>
      <section
        v-else-if="justCreated"
        class="purchase-panel order210-confirmation commerce226-confirmation"
        :class="{ 'v2-order-success': v2 }"
        aria-label="Xác nhận đơn hàng"
      >
        <div class="commerce226-confirm-icon">
          <Check v-if="v2" :size="46" :stroke-width="3.5" aria-hidden="true" />
          <CheckCircle2 v-else :size="32" aria-hidden="true" />
        </div>
        <div class="commerce226-confirm-copy">
          <p class="purchase-kicker">HOÀN TẤT ĐẶT HÀNG</p>
          <h2>Cảm ơn bạn đã mua sắm!</h2>
          <p>{{ orderStatusMessage(justCreated.statusKey) }}</p>
          <p v-if="confirmationPartiallyCancelled" class="customer26-group-order-tag">Đã hủy một phần đơn hàng</p>
          <p v-if="v2 && deliveryStreet(justCreated)" class="v2-order-success-destination">
            <Truck :size="16" aria-hidden="true" /> Giao tới {{ deliveryStreet(justCreated) }}
          </p>
          <p v-if="justCreated.groupOrder" class="customer26-group-order-tag">Đơn nhóm · {{ justCreated.groupOrder.name }}</p>
          <div class="commerce226-confirm-code">
            <strong :title="v2 ? undefined : justCreated.id">
              <template v-if="displayOrderCode(justCreated.id) !== justCreated.id"><span aria-hidden="true">#{{ displayOrderCode(justCreated.id) }}</span><span class="commerce27-sr-only">#{{ justCreated.id }}</span></template>
              <template v-else>#{{ justCreated.id }}</template>
            </strong
            >
            <DopAsyncButton v-if="!v2" class="customer216-copy" variant="ghost" icon="copy" icon-only :aria-label="'Sao chép mã đơn vừa tạo '+justCreated.id"
              :label="(copiedOrderCode===justCreated.id?'Đã sao chép mã đơn vừa tạo ':copyingOrderCode===justCreated.id?'Đang sao chép mã đơn vừa tạo ':'Sao chép mã đơn vừa tạo ')+justCreated.id"
              :phase="copiedOrderCode===justCreated.id?'success':copyingOrderCode===justCreated.id?'pending':'idle'"
              :disabled="!!copyingOrderCode" @click="copyOrder(justCreated.id)" />
            <button v-else
              type="button"
              class="customer216-copy"
              :aria-label="'Sao chép mã đơn vừa tạo ' + justCreated.id"
              @click="copyOrder(justCreated.id)"
            >
              <Copy :size="16" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div class="commerce226-confirm-total">
          <span>{{ quantity(justCreated) }} sản phẩm{{ confirmationPartiallyCancelled ? ' lúc đặt' : '' }} · {{ confirmationNeedsRefresh ? 'Số tiền lần cập nhật gần nhất' : confirmationAmountLabel }}</span
          ><strong>{{ confirmationAmount === undefined ? 'Chưa xác nhận' : formatMoney(confirmationAmount) }}</strong
          ><span v-if="confirmationCompleted">Đơn đã giao · Không cần thanh toán thêm</span
          ><span v-else-if="justCreated.prepaidAmount">{{ prepaidPaymentLabel(justCreated) }}</span
          ><div v-if="confirmationNeedsRefresh" class="commerce226-confirm-refresh">
            <p role="status">{{ ordersLoading ? 'Đang cập nhật trạng thái đơn hàng…' : 'Chưa xác nhận được trạng thái hoặc số tiền mới nhất.' }}</p>
            <button v-if="ordersError || orderOffline" type="button" class="purchase-text-link" :disabled="orderOffline || ordersLoading" @click="refreshOrders">Thử lại trạng thái đơn</button>
          </div>
          <div v-if="!v2" class="order-confirm-actions">
            <RouterLink :to="shoppingReturn" class="purchase-btn purchase-btn-outline">Tiếp tục mua sắm</RouterLink>
            <button type="button" class="purchase-btn purchase-btn-primary" @click="trackCreated(justCreated)">
              Xem chi tiết đơn <ArrowRight :size="16" aria-hidden="true" />
            </button>
          </div>
          <template v-else>
            <button type="button" class="purchase-btn purchase-btn-primary" @click="trackCreated(justCreated)">
              Theo dõi đơn <ArrowRight :size="16" aria-hidden="true" />
            </button><RouterLink :to="shoppingReturn" class="purchase-btn purchase-btn-outline">Tiếp tục mua sắm <ArrowRight :size="16" aria-hidden="true" /></RouterLink>
          </template>
        </div>
      </section>
      <p v-if="recoveryNotice" class="commerce214-stale" role="status">
        {{ recoveryNotice }}
        <button type="button" class="purchase-text-link" :disabled="orderOffline || ordersLoading" @click="refreshOrders">
          Làm mới đơn hàng
        </button>
      </p>
      <div class="customer26-layout">
        <CustomerNav current="orders">
          <template v-if="!v2 && count('all')" #context="{close}">
            <RouterLink to="/products" @click="close"><ShoppingBag :size="19" aria-hidden="true"/><span>Mua sắm</span><ChevronRight :size="15" aria-hidden="true"/></RouterLink>
          </template>
        </CustomerNav>
        <div class="customer26-content">
          <header v-if="v3" class="v2-order-page-heading v3-orders-mast">
            <div>
              <p class="purchase-kicker">DOP MART · ĐƠN HÀNG</p>
              <h1>Đơn hàng</h1>
            </div>
            <div v-if="count('all')" class="v3-orders-mast-stats" aria-label="Tóm tắt đơn hàng">
              <span class="v3-mast-stat"><strong>{{ count('active') }}</strong> Đang xử lý</span>
              <span class="v3-mast-stat"><strong>{{ count('delivered') }}</strong> Đã nhận</span>
            </div>
          </header>
          <header v-else-if="v2" class="v2-order-page-heading"><h1>Đơn hàng</h1></header>
          <section class="purchase-panel customer26-orders-filter" :class="{ 'v1-account-toolbar': !v2, 'v1-orders-empty-toolbar': !v2 && !count('all') }">
            <header v-if="!v2" class="customer26-section-heading customer26-orders-heading">
              <DopTaskHeading level="h1" class="commerce-page-title" :icon="Package" title="Đơn hàng của tôi" />
              <RouterLink v-if="count('all')" to="/products" class="purchase-btn purchase-btn-outline order-shop-desktop">Mua sắm <ArrowRight :size="17" aria-hidden="true" /></RouterLink>
            </header>
            <DopSelect v-if="!v2 && count('all')" class="orders-status-select v1-select-toolbar v1-mobile-toolbar-icon" label="Lọc trạng thái đơn"
              :model-value="status" :active="status !== 'all'" :show-label="false" size="lg"
              :options="tabs.map(([key,label])=>({value:key,label:label+' ('+count(key)+')'}))"
              @change="status=String($event)">
              <template #trigger-icon><SlidersHorizontal class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
            </DopSelect>
            <div v-if="v2 || count('all')" class="customer26-filters" aria-label="Lọc trạng thái đơn">
              <button
                v-for="[key, label] in tabs"
                :key="key"
                type="button"
                :aria-pressed="status === key"
                @click="status = key"
              >
                {{ label }} <span>{{ count(key) }}</span>
              </button>
            </div>
            <div v-if="v2 || count('all')" class="customer26-search-row">
              <DopSearchField v-if="!v2" v-model="search" class="customer26-search"
                label="Tìm theo mã đơn hoặc sản phẩm" placeholder="Tìm đơn hàng" clear-label="Xóa từ khóa tìm đơn" />
              <label v-else class="customer26-search"
                ><Search :size="18" aria-hidden="true" /><input
                  v-model="search"
                  aria-label="Tìm theo mã đơn hoặc sản phẩm"
                  :placeholder="v2 ? 'Tìm mã đơn, tên sản phẩm...' : 'Tìm đơn hàng'" /><button
                  v-if="search"
                  type="button"
                  class="customer216-clear"
                  aria-label="Xóa từ khóa tìm đơn"
                  @click="search = ''"
                >
                  <X :size="17" aria-hidden="true" /></button></label
              ><DopSelect
                :model-value="sort"
                :options="[
                  { value: 'new', label: 'Mới nhất' },
                  { value: 'old', label: 'Cũ nhất' },
                ]"
                label="Sắp xếp đơn hàng"
                :class="{ 'v1-select-toolbar v1-mobile-toolbar-icon': !v2, 'v1-mobile-toolbar-selected': !v2 && sort !== 'new' }"
                :show-label="false"
                size="lg"
                @change="sort = String($event)"
              >
                <template v-if="!v2" #trigger-icon><ArrowDownUp class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
              </DopSelect>
            </div>
            <div class="customer212-order-filter-bottom">
              <p v-if="v2 || count('all')" class="customer26-muted" aria-live="polite">
                {{ serverPaged ? ordersTotal : filtered.length }} đơn hàng
              </p>
              <DopAsyncButton v-if="remote && !v2" class="purchase-text-link order-refresh-action" variant="ghost" icon="refresh"
                :label="manualOrderRead?'Đang tải…':'Làm mới trạng thái'" :reserve-labels="['Đang tải…', 'Làm mới trạng thái']" mobile-icon-only :phase="manualOrderRead?'checking':'idle'"
                :disabled="ordersLoading || orderOffline" aria-label="Làm mới trạng thái" title="Làm mới trạng thái" @click="readOrdersAgain" />
              <button type="button"
                v-else-if="remote"
                class="purchase-text-link order-refresh-action"
                :disabled="ordersLoading"
                aria-label="Làm mới trạng thái"
                title="Làm mới trạng thái"
                @click="refreshOrders"
              >
                <RefreshCw :size="18" aria-hidden="true" /> <span>Làm mới trạng thái</span>
              </button>
            </div>
          </section>
          <p
            v-if="ordersLoading && orderState.orders.length && !confirmationNeedsRefresh && (v2 || !selectedOrderId)"
            class="commerce214-stale"
            role="status"
          >
            Đang cập nhật trạng thái đơn hàng…
          </p>
          <p
            v-if="(ordersError || orderOffline) && orderState.orders.length && !confirmationNeedsRefresh && (v2 || !selectedOrderId)"
            class="commerce214-stale"
            role="status"
          >
            Chưa cập nhật được trạng thái. Đang hiển thị dữ liệu gần nhất.
            <button
              type="button"
              class="purchase-text-link"
              :disabled="orderOffline || ordersLoading"
              @click="refreshOrders"
            >
              Thử lại
            </button>
          </p>
          <div
            v-if="ordersLoading && !orderState.orders.length"
            class="purchase-panel commerce27-order-skeleton"
            aria-busy="true"
          >
            <span class="commerce27-sr-only" role="status"
              >Đang tải đơn hàng…</span
            ><span class="commerce27-placeholder"></span
            ><span class="commerce27-placeholder"></span
            ><span class="commerce27-placeholder"></span>
          </div>
          <EmptyState
            v-else-if="(ordersError || orderOffline) && !orderState.orders.length"
            class="purchase-panel purchase-empty"
            variant="error"
            heading-level="h2"
            title="Chưa tải được đơn hàng"
            :message="orderOffline ? 'Mất kết nối mạng. Chưa có dữ liệu đơn hàng trên thiết bị.' : ordersError"
            action-label="Thử lại" :action-busy="manualOrderRead" :action-disabled="ordersLoading || orderOffline"
            @action="v2 ? refreshOrders() : readOrdersAgain()"
          />
          <EmptyState
            v-else-if="!items.length"
            class="purchase-panel purchase-empty"
            heading-level="h2"
            :variant="count('all') ? 'search' : 'empty'"
            :title="
              count('all')
                ? 'Không tìm thấy đơn hàng'
                : 'Bạn chưa có đơn hàng'
            "
            :message="
              count('all')
                ? 'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.'
                : 'Thêm món ngon vào giỏ để bắt đầu.'
            "
          >
            <template #actions
              ><button
                v-if="count('all')"
                type="button"
                class="purchase-btn purchase-btn-outline"
                @click="
                  status = 'all';
                  search = '';
                "
              >
                Xóa bộ lọc</button
              ><RouterLink
                v-else
                to="/products"
                class="purchase-btn purchase-btn-primary"
                >Khám phá cửa hàng</RouterLink
              ></template
            >
          </EmptyState>
          <template v-else>
            <p v-if="catalogError" class="purchase-note">
              Chưa tải được danh mục.
              <button type="button" class="purchase-text-link" :disabled="!v2 && (orderOffline || catalogLoading)" @click="loadProducts">
                Tải lại sản phẩm
              </button>
            </p>
            <div class="v2-orders-board" :class="{ 'is-split': splitOrders }" :style="!splitOrders ? { display: 'contents' } : undefined">
              <div class="v2-orders-list" :style="!splitOrders ? { display: 'contents' } : undefined">
            <article
              v-for="o in items"
              :key="o.id"
              class="purchase-panel customer26-order"
              :data-v2-selected="splitOrders && selectedOrderId === o.id ? 'true' : undefined"
            >
              <div class="customer26-order-head">
                <div>
                  <p class="customer26-muted"><time v-if="!v2" :datetime="o.isoDate" :title="o.dateLabel">{{ compactOrderDate(o.isoDate, o.dateLabel) }}</time><template v-else>{{ o.dateLabel }}</template></p><span v-if="o.groupOrder" class="customer26-group-order-tag">Đơn nhóm · {{ o.groupOrder.name }}</span>
                  <div class="customer216-order-code">
                    <h2 v-if="!v2" class="dop-task-heading" :title="o.id" :aria-label="'#' + o.id"><ReceiptText class="dop-task-heading-icon" aria-hidden="true" focusable="false"/><span class="dop-task-heading-label">#{{ displayOrderCode(o.id) }}</span></h2>
                    <h2 v-else>#{{ displayOrderCode(o.id) }}</h2>
                    <DopAsyncButton v-if="!v2" class="customer216-copy" variant="ghost" icon="copy" icon-only :aria-label="'Sao chép mã đơn '+o.id"
                      :label="(copiedOrderCode===o.id?'Đã sao chép mã đơn ':copyingOrderCode===o.id?'Đang sao chép mã đơn ':'Sao chép mã đơn ')+o.id"
                      :phase="copiedOrderCode===o.id?'success':copyingOrderCode===o.id?'pending':'idle'"
                      :disabled="!!copyingOrderCode" @click="copyOrder(o.id)" />
                    <button v-else
                      type="button"
                      class="customer216-copy"
                      :aria-label="'Sao chép mã đơn ' + o.id"
                      @click="copyOrder(o.id)"
                    >
                      <Copy :size="15" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <span class="customer26-status" :data-status="o.statusKey">{{
                  o.status
                }}</span>
              </div>
              <OrderTracking
                v-if="!splitOrders && isActiveOrder(o.statusKey) && selectedOrderId !== o.id"
                :status="o.statusKey"
                compact
                class="customer216-inline-tracking"
              />
              <p v-else-if="!splitOrders" class="customer212-order-status-note" :data-status="!v2 ? o.statusKey : undefined">
                {{ orderStatusMessage(o.statusKey) }}
              </p>
              <div v-if="!splitOrders && o.combos?.length && (v2 || selectedOrderId !== o.id || groupPacking(o))" class="purchase-note"><strong>Combo đã mua</strong><div v-for="c in o.combos" :key="c.comboId">{{ c.name }} × {{ c.quantity }} · {{ formatMoney(c.unitPrice*c.quantity) }}</div><small>Giá combo đã nằm trong tổng đơn; bên dưới là các sản phẩm thành phần và sản phẩm lẻ.</small></div>
              <div v-if="!splitOrders && groupPacking(o)" class="group-order-list-summary">
                <strong>{{o.groupOrder!.memberAllocations!.length}} thành viên</strong><span> · Xem chi tiết để chia món theo từng người.</span>
              </div>
              <div v-else-if="!splitOrders" class="customer26-order-products">
                <component
                  v-for="(it,index) in o.items.slice(0, 3)"
                  :key="it.id+':'+index"
                  :is="product(it.id) ? RouterLink : 'div'"
                  :to="
                    product(it.id) ? orderProductLink(it) : {}
                  "
                  class="customer26-order-product"
                  :aria-label="v2 ? (it.nameAtSale || product(it.id)?.name || 'Sản phẩm không còn bán') : undefined"
                  ><CatalogProductArtwork :product="!v2 ? orderArtwork(it) : product(it.id)" :alt="!v2 ? '' : undefined" />
                  <div>
                    <strong>{{
                      it.nameAtSale || product(it.id)?.name || "Sản phẩm không còn bán"
                    }}</strong><small>Số lượng: {{ it.qty }}<template v-if="it.unitName"> · {{ it.unitName }}</template></small>
                  </div></component
                >
                <span v-if="o.items.length > 3" class="customer26-muted"
                  >+{{ o.items.length - 3 }} loại sản phẩm khác</span
                >
              </div>
              <div v-if="v3 && splitOrders && o.items.length" class="v3-order-card-packs" aria-hidden="true">
                <span
                  v-for="(it, index) in o.items.slice(0, 3)"
                  :key="it.id + ':thumb:' + index"
                  class="v3-order-card-thumb"
                  :data-v2-tone="product(it.id) && product(it.id)?.category !== 'combo' ? 'pack' : undefined"
                  :style="itemTone(it.id)"
                ><CatalogProductArtwork :product="product(it.id)" alt="" /></span>
                <span v-if="o.items.length > 3" class="v3-order-card-more">+{{ o.items.length - 3 }}</span>
              </div>
              <div class="customer26-order-footer">
                <div>
                  <small>{{ quantity(o) }} sản phẩm{{ !v2 && nonCancelledTotals.has(o.id) ? ' lúc đặt' : '' }} · {{ o.statusKey === "cancelled" ? "Giá trị trước khi hủy" : !v2 && nonCancelledTotals.has(o.id) ? "Tổng phần đơn không hủy" : "Tổng thanh toán" }}</small
                  ><strong>{{ formatMoney(!v2 ? nonCancelledTotals.get(o.id) ?? o.total : o.total) }}</strong>
                </div>
                <div class="customer26-order-actions">
                  <button
                    type="button"
                    class="purchase-btn purchase-btn-outline"
                    :aria-expanded="selectedOrderId === o.id"
                    :aria-controls="selectedOrderId === o.id ? `order-detail-${o.id}` : undefined"
                    @click="chooseOrder(o)"
                  >
                    {{ selectedOrderId === o.id ? (splitOrders ? 'Đang xem' : v2 ? 'Chi tiết' : 'Thu gọn chi tiết') : 'Chi tiết' }}
                    <ChevronRight v-if="splitOrders" :size="16" aria-hidden="true" />
                    <ChevronDown v-else :size="16" aria-hidden="true" />
                  </button><button
                    v-if="!splitOrders"
                    :id="v2 ? undefined : `order-rebuy-${o.id}`"
                    class="purchase-btn" :class="v2?'purchase-btn-primary':'purchase-btn-outline'"
                    type="button"
                    :disabled="
                      !!rebuying || busy || (v2 && (catalogLoading || !!catalogError))
                    "
                    :aria-expanded="rebuyId === o.id"
                    :aria-controls="!v2 && rebuyId === o.id ? 'order-rebuy-panel' : undefined"
                    @click="rebuyId === o.id ? closeRebuy() : openRebuy(o)"
                  >
                    <ShoppingCart :size="17" aria-hidden="true" />Mua lại
                  </button>
                </div>
              </div>
              <Teleport defer to="#v2-order-detail-pane" :disabled="!splitOrders">
              <DopResponsiveFormSheet v-if="rebuyId === o.id" :enabled="!v2" title-id="rebuy-heading"
                :busy="!!rebuying" :style="v2 ? { display:'contents' } : undefined" @cancel="closeRebuy">
              <section
                class="customer216-rebuy"
                :id="!v2 ? 'order-rebuy-panel' : undefined"
                :class="{ 'v2-rebuy': v2 }"
                :aria-busy="!!rebuying || undefined"
                aria-labelledby="rebuy-heading"
              >
                <div class="customer216-rebuy-head">
                  <div>
                    <p class="purchase-kicker">MUA LẠI ĐƠN CŨ</p>
                    <DopTaskHeading v-if="!v2" id="rebuy-heading" tabindex="-1" level="h3" :icon="ShoppingCart" title="Chọn món muốn mua lại" />
                    <h3 v-else id="rebuy-heading" tabindex="-1">Chọn món muốn mua lại</h3>
                    <p>
                      Giá và số lượng theo danh mục hiện tại, không theo giá đơn
                      cũ.
                    </p>
                  </div>
                  <button
                    type="button"
                    class="customer216-clear"
                    aria-label="Đóng chọn món"
                    :disabled="!!rebuying"
                    @click="closeRebuy"
                  >
                    <X :size="20" aria-hidden="true" />
                  </button>
                </div>
                <div class="dop-sheet-body" :style="v2 ? { display:'contents' } : undefined">
                <div v-if="!v2" class="purchase-note">
                  <strong>Thêm vào {{ toGroup ? 'giỏ nhóm' : 'giỏ cá nhân' }}</strong>
                  <template v-if="rebuyGroupCode">
                    <span v-if="toGroup && activeGroup?.inviteCode===rebuyGroupCode"> · {{ activeGroup.name }}</span>
                    <button v-if="toGroup" type="button" class="purchase-text-link" :disabled="!!pendingHere || !!rebuying || rebuyReading" @click="chooseRebuyDestination('personal')">Đổi sang cá nhân</button>
                    <button v-else type="button" class="purchase-text-link" :disabled="!!pendingHere || !!rebuying || rebuyReading || !groupTargetValid" @click="chooseRebuyDestination('group')">Đổi sang nhóm</button>
                  </template>
                </div>
                <p v-if="orderOffline" class="purchase-note" role="status">Mất kết nối mạng. Giữ nguyên lựa chọn; kiểm tra lại khi có mạng.</p>
                <div v-if="pendingHere" class="purchase-note order-rebuy-recovery" role="status">
                  Chưa xác nhận kết quả thêm {{ pendingHere.lines.reduce((n,l)=>n+l.quantity,0) }} món vào {{ pendingHere.groupId?'giỏ nhóm':'giỏ cá nhân' }}.
                  <DopAsyncButton v-if="!v2" class="purchase-btn purchase-btn-primary" :label="rebuying?'Đang kiểm tra…':'Thử lại yêu cầu'" :reserve-labels="['Đang kiểm tra…', 'Thử lại yêu cầu']" :phase="rebuying?'checking':'recovery'" :disabled="!!rebuying||!connected||orderOffline" @click="rebuy(o)"/>
                  <button v-else type="button" class="purchase-btn purchase-btn-primary" :disabled="!!rebuying || !connected" @click="rebuy(o)">{{ rebuying ? 'Đang kiểm tra…' : 'Thử lại yêu cầu' }}</button>
                </div>
                <p v-else-if="!v2 && toGroup && !groupTargetValid && !rebuyReading" class="customer26-error" role="status">
                  Nhóm chưa sẵn sàng hoặc đã chốt món. Không tự chuyển sang giỏ cá nhân.
                  <button type="button" class="purchase-text-link" :disabled="orderOffline || rebuyReading" @click="refreshRebuy">Kiểm tra nhóm</button>
                </p>
                <p v-else-if="catalogLoading || rebuyReading" class="purchase-note" :role="v2 ? undefined : 'status'">
                  Đang kiểm tra sản phẩm…
                </p>
                <p v-else-if="catalogError || rebuyReadError" class="customer26-error">
                  {{ rebuyReadError ? "Chưa xác nhận được giỏ hàng." : "Chưa xác nhận được tồn kho." }}
                  <button type="button" class="purchase-text-link" :disabled="orderOffline || rebuyReading" @click="refreshRebuy">
                    Thử lại
                  </button>
                </p>
                <template v-else>
                  <div v-if="!v2 && rebuyAvailableKeys.length > 1" class="customer216-rebuy-bulk">
                    <button
                      type="button"
                      class="purchase-text-link"
                      :disabled="!!rebuying"
                      @click="toggleAllRebuy"
                    >
                      {{ allRebuyChecked ? "Bỏ chọn tất cả" : "Chọn tất cả" }} ({{ rebuyAvailableKeys.length }})
                    </button>
                  </div>
                  <div
                    v-for="row in rebuyPlan"
                    :key="row.key"
                    :class="v2 ? undefined : 'customer216-rebuy-entry'"
                    :style="v2 ? { display: 'contents' } : undefined"
                  >
                  <label
                    class="customer216-rebuy-line"
                    :class="{ unavailable: row.quantity === 0 }"
                  >
                    <input
                      type="checkbox"
                      :aria-label="'Mua lại ' + row.name + (row.unitName ? ' · ' + row.unitName : '')"
                      :checked="row.quantity > 0 && !excluded.includes(row.key)"
                      :disabled="row.quantity === 0 || !!rebuying"
                      @change="
                        toggleRebuyItem(
                          row.key,
                          ($event.target as HTMLInputElement).checked,
                        )
                      "
                    />
                    <span
                      v-if="v2"
                      class="v2-rebuy-art"
                      :data-v2-tone="v3 && product(row.id) && product(row.id)?.category !== 'combo' ? 'pack' : undefined"
                      :style="itemTone(row.id)"
                      aria-hidden="true"
                    >
                      <CatalogProductArtwork :product="product(row.id)" alt="" />
                    </span>
                    <span v-else class="transaction-product-thumb"><CatalogProductArtwork :product="orderArtwork(row)" alt="" /></span>
                    <span
                      ><strong>{{ row.name }}</strong
                      ><small v-if="row.unitName">{{ row.unitName }}</small>
                      <small v-if="row.comboChanged">Combo đã thay đổi hoặc chưa xác minh thành phần cũ. Xem món hiện tại.</small>
                      <small v-else-if="row.unavailableUnit">Không còn đúng đơn vị đã mua</small>
                      <small v-else-if="row.quantity === 0"
                        >Không thể thêm vào giỏ</small
                      ><small v-else-if="row.quantity < row.requested"
                        >Còn có thể thêm {{ row.quantity }} /
                        {{ row.requested }}</small
                      ><small v-else>Số lượng: {{ row.quantity }}</small>
                      <strong v-if="!v2 && row.quantity > 0" class="customer216-rebuy-price">{{ formatMoney((row.unitPrice ?? 0) * row.quantity) }}</strong>
                    </span>
                    <strong v-if="v2 && row.quantity > 0">{{
                      formatMoney((row.unitPrice ?? 0) * row.quantity)
                    }}</strong>
                  </label>
                  <RouterLink
                    v-if="!v2 && product(row.id)"
                    :to="orderProductLink(row)"
                    class="purchase-text-link customer216-rebuy-view"
                    :aria-label="'Xem chi tiết ' + row.name"
                  >
                    Xem món
                  </RouterLink>
                  </div>
                </template>
                <p v-if="!v2 && rebuyMessage" class="customer26-error" role="alert">{{ rebuyMessage }}</p>
                </div>
                  <div v-if="rebuyCanReview" class="customer216-rebuy-total dop-sheet-actions">
                    <div>
                      <small
                        >{{ rebuySummary.quantity }} sản phẩm đã chọn · Tạm
                        tính</small
                      ><strong>{{ formatMoney(rebuySummary.subtotal) }}</strong
                      ><small>Chưa gồm phí giao hàng và ưu đãi.</small>
                    </div>
                    <DopAsyncButton v-if="!v2" class="purchase-btn purchase-btn-primary" :label="rebuying===o.id?'Đang thêm…':'Thêm món đã chọn'"
                      :reserve-labels="['Đang thêm…', 'Thêm món đã chọn']" :phase="rebuying===o.id?'pending':'idle'" :disabled="orderOffline||!connected||!rebuySummary.quantity||!!rebuying||busy||(toGroup&&!groupTargetValid)" @click="rebuy(o)"/>
                    <button v-else
                      type="button"
                      class="purchase-btn purchase-btn-primary"
                      :disabled="!rebuySummary.quantity || !!rebuying || busy || (!v2 && toGroup && !groupTargetValid)"
                      @click="rebuy(o)"
                    >
                      {{
                        rebuying === o.id ? "Đang thêm…" : "Thêm món đã chọn"
                      }}
                      <ArrowRight :size="16" aria-hidden="true" />
                    </button>
                  </div>
                <p v-if="v2 && rebuyMessage" class="customer26-error" role="alert">
                  {{ rebuyMessage }}
                </p>
              </section>
              </DopResponsiveFormSheet>
              <div v-if="selectedOrderId === o.id" :id="`order-detail-${o.id}`"
                class="customer26-order-detail" tabindex="-1"
                :role="v2 ? undefined : 'region'" :aria-label="v2 ? undefined : 'Chi tiết đơn ' + o.id">
                <header v-if="splitOrders" class="v2-order-detail-head" :data-v3-stage="v3 ? orderStageTone(o.statusKey) : undefined">
                  <div>
                    <div v-if="v3" class="v3-detail-meta">
                      <p class="purchase-kicker">ĐƠN #{{ o.id }}</p>
                      <span class="v3-stage-pill">{{ o.status }}</span>
                    </div>
                    <p v-else class="purchase-kicker">ĐƠN #{{ o.id }}</p>
                    <h2>{{ orderStatusMessage(o.statusKey) }}</h2>
                    <p v-if="v3" class="v3-detail-date">{{ o.dateLabel }} · {{ quantity(o) }} sản phẩm</p>
                  </div>
                  <button type="button" class="purchase-btn purchase-btn-primary"
                    :disabled="!!rebuying || busy || catalogLoading || !!catalogError"
                    :aria-expanded="rebuyId === o.id"
                    @click="rebuyId === o.id ? closeRebuy() : openRebuy(o)">
                    <ShoppingCart :size="17" aria-hidden="true" /> Mua lại
                  </button>
                </header>
                <DopTaskHeading v-if="!v2" level="h3" :icon="ListChecks" title="Trạng thái đơn hàng" /><h3 v-else>Trạng thái đơn hàng</h3>
                <OrderTracking :status="o.statusKey" />
                <template v-if="sellerCommerce && o.sellerOrders?.length">
                  <DopTaskHeading v-if="!v2" level="h3" :icon="Store" title="Phần đơn theo từng bên bán" /><h3 v-else>Phần đơn theo từng bên bán</h3>
                  <ul class="market-seller-quote" aria-label="Trạng thái và số tiền theo từng bên bán">
                    <li v-for="seller in o.sellerOrders" :key="seller.id">
                      <span>{{ seller.sellerName }}</span>
                      <strong>{{ seller.status === 'cancelled' ? 'Không thu tiền' : formatMoney(seller.total) }}</strong>
                      <small>{{ normalizeOrderStatus(seller.status).label }}<template v-if="seller.voucherCode && seller.discount"> · {{ seller.status === 'cancelled' ? 'Giảm lúc đặt' : 'Đã giảm' }} {{ formatMoney(seller.discount) }} ({{ seller.voucherCode }})</template></small>
                    </li>
                  </ul>
                </template>
                <p v-if="o.statusNote" class="customer26-muted">
                  {{ o.statusNote }}
                </p>
                <div v-if="sellerCommerce && o.groupOrder" class="group-order-detail-head">
                  <span>{{o.groupOrder.name}}</span>
                  <RouterLink v-if="o.groupOrder.inviteCode" :to="{name:'group-order',params:{code:o.groupOrder.inviteCode}}" class="purchase-text-link">Theo dõi đơn nhóm <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
                </div>
                <GroupMemberAllocations v-if="groupPacking(o)" :members="o.groupOrder!.memberAllocations!"
                  :owner-id="o.groupOrder?.ownerId" :viewer-id="o.groupOrder?.ownerId" :source="o.groupOrder?.allocationSource"
                  :sellers="o.sellerOrders" class="group-order-detail-allocation" />
                <p v-else-if="sellerCommerce && o.groupOrder" class="purchase-note">Chưa có dữ liệu phân chia theo thành viên cho đơn cũ này. Danh sách bên dưới là sản phẩm đã lưu trong đơn.</p>
                <div :class="[v2 ? 'v2-order-breakdown' : undefined, {'group-order-breakdown':groupPacking(o)}]" :style="!v2 ? { display: 'contents' } : undefined">
                <div v-if="!groupPacking(o)" :class="v2 ? 'v2-order-items' : undefined" :style="!v2 ? { display: 'contents' } : undefined">
                <DopTaskHeading v-if="!v2" level="h3" :icon="Package" title="Danh sách sản phẩm" /><h3 v-else>Danh sách sản phẩm</h3>
                <div v-if="(!v2 || splitOrders) && o.combos?.length" class="purchase-note">
                  <strong>Combo đã mua</strong>
                  <div v-for="c in o.combos" :key="c.comboId">{{ c.name }} × {{ c.quantity }} · {{ formatMoney(c.unitPrice * c.quantity) }}</div>
                  <small>Giá combo đã tính trong tổng đơn. Sản phẩm thành phần không tính thêm.</small>
                </div>
                <template v-for="sellerGroup in orderedItemGroups(o)" :key="sellerGroup.id">
                <h4 v-if="sellerGroup.name" class="market-seller-group">{{ sellerGroup.name }}</h4>
                <div
                  v-for="(it,index) in sellerGroup.items"
                  :key="it.id+':'+index"
                  class="customer26-detail-line"
                  :class="{ 'v3-order-item-row': v3, 'v1-order-item-row': !v2 }"
                >
                  <span
                    v-if="v3"
                    class="v3-order-item-art"
                    :data-v2-tone="product(it.id) && product(it.id)?.category !== 'combo' ? 'pack' : undefined"
                    :style="itemTone(it.id)"
                    aria-hidden="true"
                  ><CatalogProductArtwork :product="product(it.id)" alt="" /></span>
                  <div v-if="v3" class="v3-order-item-copy">
                    <component
                      :is="product(it.id) ? RouterLink : 'span'"
                      :to="product(it.id) ? { name: 'pdp', query: { id: it.id } } : undefined"
                      class="v3-order-item-name"
                    >{{ it.nameAtSale || product(it.id)?.name || "Sản phẩm không còn bán" }}</component>
                    <small class="v3-order-item-meta">
                      <template v-if="it.unitName">{{ it.unitName }} · </template>SL: {{ it.qty }}
                      <template v-if="o.combos?.some(c => c.comboId === it.sourceComboId)"> · Thành phần combo, không tính thêm</template>
                    </small>
                  </div>
                  <template v-else-if="!v2">
                    <span class="transaction-product-thumb" title="Ảnh danh mục hiện tại">
                      <CatalogProductArtwork :product="orderArtwork(it)" alt="" />
                    </span>
                    <div class="customer26-detail-copy">
                      <component :is="product(it.id) ? RouterLink : 'span'"
                        :to="product(it.id) ? orderProductLink(it) : undefined"
                        :class="product(it.id) ? 'purchase-text-link' : undefined"
                        >{{ it.nameAtSale || product(it.id)?.name || "Sản phẩm không còn bán" }}</component>
                      <small><template v-if="it.unitName">{{ it.unitName }} · </template>× {{ it.qty }}</small>
                      <small v-if="o.combos?.some(c => c.comboId === it.sourceComboId)">Thành phần combo · không tính thêm</small>
                    </div>
                  </template>
                  <template v-else>
                    <component
                      :is="product(it.id) ? RouterLink : 'span'"
                      :to="product(it.id) ? { name: 'pdp', query: { id: it.id } } : undefined"
                      :class="!v2 && product(it.id) ? 'purchase-text-link' : undefined"
                      >{{ it.nameAtSale || product(it.id)?.name || "Sản phẩm không còn bán" }}<template v-if="it.unitName"> ({{ it.unitName }})</template> ×
                      {{ it.qty }}</component
                    ><small v-if="o.combos?.some(c => c.comboId === it.sourceComboId)">Thành phần combo · không tính thêm</small>
                  </template>
                  <strong v-if="!o.combos?.some(c => c.comboId === it.sourceComboId) && it.unitPrice != null" :class="v3 ? 'v3-order-item-price' : undefined">{{ formatMoney(it.unitPrice * it.qty) }}</strong>
                </div>
                </template>
                </div>
                <div :class="v2 ? 'v2-order-side' : 'v1-order-side'">
                <div :class="v2 ? 'v2-order-cost' : 'v1-order-cost'">
                <div v-if="!v2 && (ordersLoading || ordersError || orderOffline)" class="commerce214-stale" role="status">
                  {{ ordersLoading ? 'Đang cập nhật trạng thái đơn hàng…' : 'Chưa cập nhật được trạng thái. Đang hiển thị dữ liệu gần nhất.' }}
                  <button v-if="!ordersLoading" type="button" class="purchase-text-link" :disabled="orderOffline" @click="refreshOrders">
                    Thử lại
                  </button>
                </div>
                <template v-if="o.subtotal != null"
                  ><DopTaskHeading v-if="!v2" level="h3" :icon="Banknote" title="Chi phí đơn hàng" /><h3 v-else>Chi phí đơn hàng</h3>
                  <div class="customer26-detail-line">
                    <span>Tạm tính</span
                    ><strong>{{ formatMoney(o.subtotal) }}</strong>
                  </div>
                  <div
                    v-if="o.shippingFee != null"
                    class="customer26-detail-line"
                  >
                    <span>Phí giao hàng</span
                    ><strong>{{ o.shippingFee === 0 ? 'Miễn phí' : formatMoney(o.shippingFee) }}</strong>
                  </div>
                  <div v-if="o.merchandiseDiscount" class="customer26-detail-line">
                    <span>{{ sellerCommerce && o.sellerOrders?.length ? 'Tổng ưu đãi sản phẩm lúc đặt' : 'Ưu đãi sản phẩm' + (o.promotionCode ? ' · ' + o.promotionCode : '') }}</span>
                    <strong>−{{ formatMoney(o.merchandiseDiscount) }}</strong>
                  </div>
                  <div v-if="o.shippingDiscount" class="customer26-detail-line">
                    <span>Ưu đãi vận chuyển</span><strong>−{{ formatMoney(o.shippingDiscount) }}</strong>
                  </div>
                  <div v-if="o.discount && !o.merchandiseDiscount && !o.shippingDiscount" class="customer26-detail-line">
                    <span>Ưu đãi</span><strong>−{{ formatMoney(o.discount) }}</strong>
                  </div></template
                >
                <div class="customer26-detail-line customer212-total">
                  <span>{{ o.statusKey === "cancelled" ? "Giá trị đơn trước khi hủy" : sellerCommerce && o.sellerOrders?.some(seller => seller.status === "cancelled") ? "Tổng lúc đặt" : "Tổng thanh toán" }}</span>
                  <strong>{{ formatMoney(o.total) }}</strong>
                </div>
                <template v-if="o.prepaidAmount">
                  <div class="customer26-detail-line">
                    <span>Thanh toán bằng thẻ{{ o.sellerOrders?.some(seller => seller.status === 'cancelled') || o.statusKey === 'cancelled' ? ' lúc đặt' : '' }}</span>
                    <strong>−{{ formatMoney(o.prepaidAmount) }}</strong>
                  </div>
                  <div v-if="o.prepaidRefunded" class="customer26-detail-line">
                    <span>Đã hoàn về số dư thẻ</span><strong>{{ formatMoney(o.prepaidRefunded) }}</strong>
                  </div>
                  <div v-if="o.statusKey !== 'cancelled'" class="customer26-detail-line">
                    <span>{{ (!v2 && o.statusKey === 'delivered') || o.statusKey === 'completed' ? 'Tiền ngoài thẻ' : orderBalance(o) === 0 ? 'Không thu COD' : 'COD khi nhận hàng' }}</span><strong>{{ formatMoney(orderBalance(o)) }}</strong>
                  </div>
                </template>
                <div v-if="nonCancelledTotals.has(o.id)" class="customer26-detail-line" data-testid="order-non-cancelled-total">
                  <span>Tổng phần đơn không hủy</span>
                  <strong>{{ formatMoney(nonCancelledTotals.get(o.id) ?? 0) }}</strong>
                </div>
                </div>
                <div v-if="v2 && (delivery(o) || o.payment || o.statusKey === 'cancelled')" class="v2-order-receive">
                  <h3 v-if="delivery(o)">Nhận hàng</h3>
                  <p v-if="delivery(o)">{{ delivery(o) }}</p>
                  <h3 v-if="o.payment || o.statusKey === 'cancelled'">Thanh toán</h3>
                  <p v-if="o.statusKey === 'cancelled'">Không cần thanh toán.</p>
                  <p v-else-if="o.payment">{{ prepaidPaymentLabel(o) }}</p>
                </div>
                <div v-else-if="!v2" class="v1-order-receive">
                  <section class="order-delivery" :aria-labelledby="`order-delivery-${o.id}`">
                    <DopTaskHeading level="h3" :id="`order-delivery-${o.id}`" :icon="Truck" title="Thông tin giao hàng" />
                    <dl>
                      <div v-if="typeof o.delivery?.name === 'string' && o.delivery.name.trim()" class="customer26-detail-line">
                        <dt>Người nhận</dt><dd>{{ o.delivery.name }}</dd>
                      </div>
                      <div v-if="typeof o.delivery?.phone === 'string' && o.delivery.phone.trim()" class="customer26-detail-line">
                        <dt>Số điện thoại</dt><dd>{{ o.delivery.phone }}</dd>
                      </div>
                      <div class="customer26-detail-line">
                        <dt>Địa chỉ nhận</dt><dd>{{ deliveryStreet(o) || 'Chưa có địa chỉ trong dữ liệu đơn.' }}</dd>
                      </div>
                    </dl>
                  </section>
                  <p v-if="o.statusKey === 'cancelled'" class="customer26-muted">Không cần thanh toán.</p>
                  <p v-else-if="o.payment && o.statusKey !== 'delivered'" class="customer26-muted">
                    Thanh toán:
                    {{ prepaidPaymentLabel(o) }}
                  </p>
                </div>
                </div>
                </div>
              </div>
              </Teleport>
            </article>
            <nav
              v-if="pages > 1"
              class="customer26-pagination"
              aria-label="Phân trang đơn hàng"
            >
              <button type="button"
                class="purchase-btn purchase-btn-outline"
                :disabled="page === 1"
                aria-label="Trang trước"
                @click="page--"
              >
                <ChevronLeft :size="18" aria-hidden="true" /></button
              ><span>Trang {{ page }} / {{ pages }}</span
              ><button type="button"
                class="purchase-btn purchase-btn-outline"
                :disabled="page === pages"
                aria-label="Trang sau"
                @click="page++"
              >
                <ChevronRight :size="18" aria-hidden="true" />
              </button>
            </nav>
              </div>
              <section v-if="v2" v-show="splitOrders" id="v2-order-detail-pane"
                class="purchase-panel v2-order-detail-pane" aria-label="Chi tiết đơn đã chọn"></section>
            </div>
          </template>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
:global(html[data-storefront-design="v1"] #orders-view .customer26-group-order-tag) {
  font-weight:650;
}
.order-delivery dl {
  display: grid;
  gap: var(--space-2);
  margin: var(--space-2) 0 0;
}
.order-delivery dt {
  flex: 0 0 auto;
}
.order-delivery dd {
  margin: 0;
  min-width: 0;
  text-align: end;
  overflow-wrap: anywhere;
}

.customer26-group-order-tag{display:inline-flex;align-items:center;width:max-content;max-width:100%;margin-top:5px;padding:4px 8px;border-radius:6px;background:var(--commerce-action-soft);color:var(--commerce-action);font-size:12px;font-weight:750;overflow-wrap:anywhere}

.group-order-list-summary { padding:10px 0;color:var(--commerce-muted);font-size:.83rem;line-height:1.4; }
.group-order-list-summary strong { color:var(--commerce-ink); }
.group-order-detail-head { display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:14px 0 8px;min-width:0; }
.group-order-detail-head > span { color:var(--commerce-muted);font-size:.85rem;overflow-wrap:anywhere; }
.group-order-detail-head .purchase-text-link { min-height:44px;display:inline-flex;align-items:center;gap:5px; }
.group-order-detail-allocation { margin-block:10px 18px; }
.v2-orders .group-order-breakdown { grid-template-columns:minmax(0,1fr); }
.v2-orders .group-order-breakdown .v2-order-side { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start; }
.v2-orders .group-order-breakdown .v2-order-side > .v2-order-receive { margin:0; }
@media(max-width:1100px){.v2-orders .group-order-breakdown .v2-order-side { grid-template-columns:minmax(0,1fr); }}
/* Row controls remain secondary across long histories, while the one actual
   task commit (reviewed basket addition / receipt detail) is primary. */
:global(html[data-storefront-design="v1"] #orders-view :is(.customer26-order-actions,.order-confirm-actions) .purchase-btn-outline:not(:disabled)) {
  color: var(--cta-ghost-text);
  border-color: var(--border-strong-field);
  background: var(--commerce-paper);
}
:global(html[data-storefront-design="v1"] #orders-view :is(.customer26-order-actions,.order-confirm-actions) .purchase-btn-outline:hover:not(:disabled)) {
  background: var(--cta-ghost-hover);
}
:global(html[data-storefront-design="v1"] #orders-view .customer26-order-actions .purchase-btn){
  white-space: normal;
  line-height: 1.25;
}
:global(html[data-storefront-design="v1"] #orders-view .order-confirm-actions){
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: flex-end;
  width: 100%;
}
:global(html[data-storefront-design="v1"] #orders-view .order-confirm-actions .purchase-btn){
  white-space: normal;
  min-inline-size: 0;
  text-align: center;
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-total .purchase-btn),
:global(html[data-storefront-design="v1"] #orders-view .order-rebuy-recovery .purchase-btn){
  margin-inline-start: auto;
  min-block-size: var(--commerce-touch);
  white-space: normal;
}
:global(html[data-storefront-design="v1"] #orders-view .order-rebuy-recovery){
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}
:global(html[data-storefront-design="v1"] #orders-view #order-rebuy-panel){
  scroll-margin-block-start: calc(var(--commerce-sticky-height) + var(--space-3));
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-line){
  grid-template-columns: 20px clamp(76px,8vw,96px) minmax(0,1fr);
  gap: var(--space-3);
  min-block-size: 100px;
  padding-block: var(--space-3);
  color: var(--text-primary);
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-line .transaction-product-thumb){
  inline-size: 100%;
  block-size: auto;
  aspect-ratio: 1;
  padding: var(--space-1);
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-line > span:not(.transaction-product-thumb)){
  min-inline-size: 0;
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-price){
  margin-block-start: var(--space-1);
  color: var(--text-primary);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-total strong){
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}
:global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-view){
  display: inline-flex;
  align-items: center;
  min-block-size: var(--commerce-touch);
}
@media (min-width: 768px) {
  :global(html[data-storefront-design="v1"] #orders-view #rebuy-heading){
    scroll-margin-block-start: var(--space-8);
  }
  :global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-line > span:not(.transaction-product-thumb)){
    display: grid;
    grid-template-columns: minmax(0,1fr) auto;
    align-items: center;
    column-gap: var(--space-4);
  }
  :global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-line > span:not(.transaction-product-thumb) > :not(.customer216-rebuy-price)){
    grid-column: 1;
  }
  :global(html[data-storefront-design="v1"] #orders-view .customer216-rebuy-price){
    grid-column: 2;
    grid-row: 1 / span 4;
    align-self: center;
    margin: 0;
  }
}
@media (max-width: 767px) {
  :global(html[data-storefront-design="v1"] #orders-view .order-shop-desktop) { display: none; }
  :global(html[data-storefront-design="v1"] #orders-view .order-confirm-actions){
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2,minmax(0,1fr));
  }
  :global(html[data-storefront-design="v1"] #orders-view .order-confirm-actions > .purchase-btn) {
    grid-column: auto;
    inline-size: 100%;
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy){
    display: grid;
    grid-template-rows: auto minmax(0,1fr) auto;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--commerce-paper);
    overflow: hidden;
    max-block-size: min(calc(var(--dop-sheet-viewport-height, 100dvh) - var(--space-4)), 92dvh);
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-head){
    margin: 0;
    padding: var(--space-4);
    border-block-end: 1px solid var(--border-subtle);
    align-items: center;
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-total){
    margin: 0;
    padding: var(--space-3) var(--space-4) max(var(--space-3),env(safe-area-inset-bottom,0px));
    background: var(--commerce-paper);
    border-block-start: 1px solid var(--border-subtle);
    display: grid;
    grid-template-columns: minmax(0,1fr) auto;
    align-items: center;
    gap: var(--space-3);
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-total .purchase-btn){
    min-inline-size: 0;
    max-inline-size: 10rem;
    margin: 0;
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-entry){
    grid-template-columns: minmax(0,1fr) auto;
    gap: var(--space-2);
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-line){
    grid-template-columns: 20px 76px minmax(0,1fr);
    gap: var(--space-2);
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-view){
    justify-self: end;
  }
}
@media (max-width: 359px) {
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-entry){
    grid-template-columns: minmax(0,1fr);
    gap: 0;
  }
  :global(html[data-storefront-design="v1"] #orders-view dialog.dop-responsive-form-sheet .customer216-rebuy-line){
    padding-block-end: 0;
  }
}
</style>
