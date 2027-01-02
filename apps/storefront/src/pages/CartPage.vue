<script setup lang="ts">
import { useVisibleRefresh } from "../composables/useVisibleRefresh";
import { homeUnitDetailLink } from "../utils/homeSaleUnit";
import { displayedSellerGroups, productSeller } from "../utils/v1SellerDisplay";
import { stageTone } from '@storefront-pack-tone';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import { computed, nextTick, ref, onMounted, onUnmounted, watch, provide, h, Fragment, type FunctionalComponent } from "vue";
import { RouterLink } from "vue-router";
import { CheckboxRoot, CheckboxIndicator } from "reka-ui";
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  Truck,
  UsersRound,
  Ticket,
  LockKeyhole,
  Store,
  AlertCircle,
  Check,
  Minus,
} from "@lucide/vue";
import { actions, personalCartRead, personalCartSession, personalCartStatus, personalCartSelectionPending, retryPersonalCart, useGuestCartRefresh, usePersonalCartRefresh, usesLiveGuestStock, guestRecoveryRevision } from "../runtime/storefront";
import CartReadNotice from "../components/common/CartReadNotice.vue";
import { notify } from "../stores/feedback";
import {
  products,
  loadProducts,
  refreshProducts,
  loading as catalogLoading,
  error as catalogError,
  hasCatalogSnapshot, catalogOffline,
} from "../stores/catalog";
import { discovery } from "../stores/discovery";
import { recommendations } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import { commerce, checkoutState } from "../stores/commerce";
import { chooseCheckoutVoucher, chooseCheckoutPartnerVoucher, checkoutDraft } from "../stores/checkoutDraft";
import { usableSavedCodes } from "../stores/deals";
import * as customer from "../services/customer";
import SmartCartItemCard, { type SmartCartItemView } from "../components/cart/SmartCartItemCard.vue";
import VoucherProgressMeter from "../components/common/VoucherProgressMeter.vue";
import { useCartActionScope } from "../composables/useCartActionScope";
import { readGuestTransfer, readGuestClaim, readGuestCart } from "../utils/guestCart";
import { readGuestAttempt, readGuestHandoff, readSharedGuestCheckout } from "../utils/guestCheckout";
import {
  computeVoucherProgress,
  isDopVoucherEligible,
  normalizePromoThresholds,
  type PromoThreshold,
} from "../utils/voucherProgress";
import { shoppingReturn } from "../stores/shoppingJourney";
import { activeGroup, groupMenuVisible, setShoppingMode } from "../stores/groupShopping";
import { formatMoney } from "../utils/formatMoney";
import { needsCartQuantityReview } from "../utils/cartTotals";
import { purchasePlan } from "../utils/productPurchase";
import { useCartTotals } from "../composables/useCartTotals";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import DopSelect from "../components/common/DopSelect.vue";
import ProductCard from "../components/ProductCard.vue";
import HorizontalCarousel from "../components/common/HorizontalCarousel.vue";
import '@storefront-cart-workspace.css';
import CartGroupEntry from "../components/common/CartGroupEntry.vue";

// This route is the personal basket, including the add buttons on its recommended items.
// Switching mode does not forget the active group or change either basket.
setShoppingMode("personal");
const v2 = __STOREFRONT_DESIGN__ !== "v1";
// One transaction surface in V1; the other storefronts retain their original DOM.
const CartMainSurface: FunctionalComponent = (_, { slots }) =>
  v2 ? h(Fragment, null, slots.default?.()) : h("div", { class: "cart-main-card" }, slots.default?.());
usePersonalCartRefresh();
useGuestCartRefresh();
const v3 = __STOREFRONT_DESIGN__ === "v3";
const sellerCommerce = !v2 || v3;
const cartTitle = computed(() => groupMenuVisible.value ? "Giỏ cá nhân" : "Giỏ hàng");
// The guest operation remains in this tab. A deferred residual can be moved
// explicitly without forcing every future checkout to open the guest receipt.
const pendingGuestOrder = computed(() => {
  void guestRecoveryRevision.value;
  return (customer.connected.value && !!readGuestAttempt(sessionStorage))||(!v2&&!!readSharedGuestCheckout(localStorage));
});
const blockedGuestClaim=computed(()=>{void guestRecoveryRevision.value;return !v2&&!customer.connected.value&&!!readGuestClaim(localStorage);});
const guestRecoveryAvailable = computed(() => {
  void guestRecoveryRevision.value;
  return blockedGuestClaim.value || pendingGuestOrder.value || (customer.connected.value && (
    !!readGuestHandoff(sessionStorage) || !!readGuestTransfer(sessionStorage) ||
    (!v2&&(!!readGuestClaim(localStorage)||readGuestCart(localStorage).length>0))
  ));
});
// V1: with nothing to pay for, the page answers "what is in my basket" first and leaves the checkout steps out.
const cartBlank = computed(() => !v2 && !commerce.cart.length);
const blankState = computed(() => personalCartRead.value === "loading"
  ? { title: "Đang tải giỏ hàng…", message: "" }
  : personalCartRead.value !== "ready"
    ? { title: "Chưa tải được giỏ hàng", message: "Kiểm tra kết nối rồi thử lại." }
    : { title: cartTitle.value + " đang trống", message: "Chọn món bạn thích để bắt đầu đặt hàng." });
const budgetOptions = [
  { value: 0, label: "Mọi mức giá" },
  { value: 15000, label: "Đến 15.000đ" },
  { value: 30000, label: "Đến 30.000đ" },
  { value: 50000, label: "Đến 50.000đ" },
];
const totals = useCartTotals(usesLiveGuestStock);
const comboOffers = computed(() =>
  products
    .filter(
      (p) =>
        p.category === "combo" &&
        (p.inventory?.quantity ?? 99) > 0 &&
        (p.oldPrice ?? 0) > p.price &&
        !commerce.cart.some((i) => i.id === p.id),
    )
    .sort(
      (a, b) =>
        (b.oldPrice ?? b.price) - b.price - ((a.oldPrice ?? a.price) - a.price),
    )
    .slice(0, 3),
);
const enriched = computed(() => totals.value.enriched);
const selected = computed(() => totals.value.selectedItems);
const sellerCartGroups = computed(() => displayedSellerGroups(enriched.value, row => row.product, sellerCommerce));
const hasPartnerSelection = computed(() => sellerCommerce && selected.value.some(row => productSeller(row.product).storeId));
const hasSelfFulfilledSelection = computed(() => sellerCommerce && selected.value.some(row => productSeller(row.product).selfFulfilled));
const dopSubtotal = computed(() => selected.value.filter(row => !productSeller(row.product).storeId).reduce((sum,row)=>sum+row.lineTotal,0));
const selectedPartnerVouchers=computed(()=>!sellerCommerce?[]:displayedSellerGroups(selected.value,row=>row.product,sellerCommerce).flatMap(s=>s.storeId&&checkoutDraft.sellerVouchers?.[s.storeId]?[{storeId:s.storeId,name:s.name,code:checkoutDraft.sellerVouchers[s.storeId]!}]:[]));
const promotionSubtotal = computed(() => selected.value.filter(row => isDopVoucherEligible(row.product,row.unitId,row.unitPrice))
  .reduce((sum,row)=>sum+row.lineTotal,0));

const acceptsDopVoucher = computed(() => !hasPartnerSelection.value || dopSubtotal.value > 0);

const cartQtyById = computed(() => new Map(commerce.cart.map((i) => [i.id, i.qty])));
const rawQty = (id: string) => cartQtyById.value.get(id) ?? 0;
const quantityNeedsReview = (id: string, stock: number) =>
  needsCartQuantityReview(rawQty(id), stock);
const stockConflict = computed(() => !v2 && totals.value.sharedStockConflict);
function quantityLimit(row: (typeof enriched.value)[number]) {
  if (v2 || row.product.inventory == null) return row.stock;
  // Cart writes are checked against all units of a physical SKU, not only
  // the selected checkout subset. Unchecking leaves the draft in the basket.
  const unit=row.unitId ? row.product.units?.find(unit=>unit.id===row.unitId) : undefined;
  return Math.min(row.stock,purchasePlan(row.product,commerce.cart,1,unit).limit);
}
const enrichedIds = computed(() => new Set(enriched.value.map((item) => item.id)));
const repeatedCartProducts = computed(() => {
  const seen = new Set<string>(), repeated = new Set<string>();
  for (const row of commerce.cart) {
    const productId = row.productId || row.id;
    if (seen.has(productId)) repeated.add(productId);
    seen.add(productId);
  }
  return repeated;
});
const productNameById = computed(() => new Map(products.map((p) => [p.id, p.name])));
const unavailableItemName = (item: { id: string; productId?: string; product?: { name?: string }; unitName?: string }, fallback = "Sản phẩm không khả dụng") =>
  (item.product?.name || productNameById.value.get(item.productId || item.id) || fallback) +
  (!v2 && repeatedCartProducts.value.has(item.productId || item.id) && item.unitName ? ' · ' + item.unitName : '');
const selectedUnavailable = computed(() => !v2 && commerce.cart.some(
  row => row.checked !== false && !enrichedIds.value.has(row.id)));
const reviewRequired = computed(() =>
  !!stockConflict.value || selectedUnavailable.value ||
  selected.value.some((i) => quantityNeedsReview(i.id, i.stock)),
);
const stockReviewMessage = computed(() => stockConflict.value
  ? `Tổng số lượng ${stockConflict.value} vượt tồn kho. Hãy giảm số lượng hoặc bỏ chọn một quy cách.`
  : selectedUnavailable.value ? "Bỏ chọn hoặc xóa món không khả dụng trước khi thanh toán."
    : "Cập nhật số lượng theo tồn kho trước khi thanh toán.");
const budget = ref(0);
async function resetBudget() {
  budget.value = 0;
  await nextTick();
  (document.getElementById('cart-budget') ?? document.querySelector<HTMLElement>('#cart-view .cart25-toolbar [role="checkbox"]'))?.focus({preventScroll:true});
}
const cartSuggestions = computed(() =>
  recommendations(
    products.filter((p) => (!budget.value || (!v2 && !enriched.value.length) || p.price <= budget.value) && !(v3 && p.category === 'combo')),
    {
      mode: enriched.value.length ? "pair" : "personal",
      anchor: enriched.value.map((i) => i.product),
      cart: commerce.cart,
      viewed: discovery.viewed,
      wishlist: commerce.wishlist,
      limit: v2 ? 4 : 8,
    },
  ),
);
// Guest drafts can still be reduced/removed offline. A cached catalogue is
// not evidence that more stock or checkout are available after reconnect.
const cartOffline = ref(!v2 && customer.remote && typeof navigator !== "undefined" && !navigator.onLine);
const offerReadPending = ref(false);
// Status/validation is unchanged: only routine successful rechecks should
// avoid inserting a full-width panel ahead of a verified basket.
const cartOfferRecovery = ref(cartOffline.value);
const quietCartOfferRead = computed(() => !v2 && !cartOffline.value && !cartOfferRecovery.value &&
  hasCatalogSnapshot.value && !catalogError.value && (offerReadPending.value || catalogLoading.value));
const cartReadRecovery = ref(false);
watch(personalCartStatus, (next, previous) => {
  if(next === 'loading') cartReadRecovery.value = previous === 'error' || previous === 'stale';
  else cartReadRecovery.value = false;
}, {flush:'sync'});
const quietCartRead = computed(() => !v2 && commerce.cart.length > 0 &&
  personalCartStatus.value === 'loading' && !cartReadRecovery.value && !cartOffline.value);

const cartPositiveReason = computed(() => v2 || !customer.remote ? "" :
  cartOffline.value ? "Mất kết nối mạng" :
  usesLiveGuestStock() && (offerReadPending.value || catalogLoading.value) ? "Đang cập nhật giá và tồn kho" :
  usesLiveGuestStock() && (catalogError.value || !hasCatalogSnapshot.value) ? "Chưa xác nhận được giá và tồn kho" : "");
if (!v2) {
  catalogOffline.value=cartOffline.value;
  // Recommendations are also a purchase surface, not a separate unchecked
  // route around the cart's network and catalogue checks.
  provide("catalog-browse-purchase-reason", computed(() => cartOffline.value ? "Mất kết nối mạng" :
    catalogError.value ? "Chưa xác nhận được giá và tồn kho" :
    catalogLoading.value || offerReadPending.value ? "Đang cập nhật giá và tồn kho" : ""));
}
let refreshRunning=false,refreshScheduled=false,refreshQueued=false,cartUnmounted=false;
function drainGuestCatalog(){
  if(cartUnmounted||refreshRunning||refreshScheduled||!refreshQueued||cartOffline.value)return;
  refreshScheduled=true;
  queueMicrotask(async()=>{
    refreshScheduled=false;
    if(cartUnmounted||refreshRunning||!refreshQueued||cartOffline.value)return;
    refreshQueued=false;refreshRunning=true;offerReadPending.value=true;
    try { await refreshProducts(); }
    finally {
      refreshRunning=false;offerReadPending.value=false;cartOfferRecovery.value=false;
      if(!cartUnmounted)drainGuestCatalog();
    }
  });
}
function refreshGuestCatalog(event?:Event) {
  if(!usesLiveGuestStock() || cartUnmounted)return;
  if(event && document.hidden && event.type!=="online")return;
  cartOffline.value=!navigator.onLine;catalogOffline.value=cartOffline.value;
  if(cartOffline.value)return;
  if(catalogError.value || !hasCatalogSnapshot.value)cartOfferRecovery.value=true;
  if(refreshRunning && event?.type!=="online")return;
  refreshQueued=true;offerReadPending.value=true;drainGuestCatalog();
}
function onCartOnline(event:Event){
  cartOffline.value=false;catalogOffline.value=false;
  refreshGuestCatalog(event);
}
function onCartOffline(){cartOffline.value=true;cartOfferRecovery.value=true;catalogOffline.value=true;}
if (usesLiveGuestStock() && commerce.cart.length) refreshGuestCatalog();
else void loadProducts();
useVisibleRefresh(refreshGuestCatalog, { enabled: !v2, onOnline: onCartOnline });
if (!v2) {
  onMounted(() => {
    window.addEventListener("offline", onCartOffline);
  });
  onUnmounted(() => {
    cartUnmounted=true;refreshQueued=false;
    window.removeEventListener("offline", onCartOffline);
  });
}
function itemOldPrice(item: { unitId?: string; product: { oldPrice?: number | null; units?: { id: string; oldPrice?: number | null }[] } }): number | null {
  if (item.unitId) {
    const unit = item.product.units?.find((u) => u.id === item.unitId);
    if (unit) return unit.oldPrice ?? null;
  }
  return item.product.oldPrice ?? null;
}
const savings = computed(() =>
  selected.value.reduce((sum, i) => {
    const unit = i.unitId ? i.product.units?.find((u) => u.id === i.unitId) : undefined;
    const price = i.unitPrice ?? unit?.price ?? i.product.price;
    const oldPrice = itemOldPrice(i) ?? price;
    return sum + Math.max(0, oldPrice - price) * i.qty;
  }, 0),
);
const selectedCount = computed(() =>
  selected.value.reduce((sum, i) => sum + (v2 ? i.qty : rawQty(i.id)), 0),
);
const unselectedCount = computed(
  () => enriched.value.filter((i) => !i.checked).length,
);
// Keeping a voucher in the wallet is not the same as being eligible for this basket.
const dopVoucherReason = computed(() => !v2 && promotionSubtotal.value <= 0
  ? 'Voucher DOP Mart chỉ áp dụng món lẻ nguyên giá được chọn.' : '');
function pickCartVoucher(code: string | null) {
  if (!code || !dopVoucherReason.value) chooseCheckoutVoucher(code);
}
const savedCodes = computed(() =>
  sellerCommerce&&!acceptsDopVoucher.value?[]:usableSavedCodes.value
    .filter((code) => code !== checkoutState.coupon?.code)
    .slice(0, 3),
);
const availablePromos = ref<PromoThreshold[]>([]);
onMounted(async () => {
  try {
    const rows = await customer.request<PromoThreshold[]>("/promotions");
    availablePromos.value = normalizePromoThresholds(rows);
  } catch {
    availablePromos.value = [];
  }
});
const voucherProgress = computed(() =>
  promotionSubtotal.value > 0
    ? computeVoucherProgress(promotionSubtotal.value, availablePromos.value)
    : null,
);
const allChecked = computed(
  () => enriched.value.length > 0 && enriched.value.every((i) => i.checked),
);
const partlyChecked = computed(
  () => selected.value.length > 0 && !allChecked.value,
);
const unavailable = computed(() =>
  commerce.cart.filter((i) => !enrichedIds.value.has(i.id)),
);
const cartScope = useCartActionScope();
const pending = ref(false);
const profileRetryPending = ref(false);
async function retryCartProfile() {
  if (profileRetryPending.value) return;
  profileRetryPending.value = true;
  try { await customer.refreshProfile(); }
  finally { profileRetryPending.value = false; }
}
const removing = ref<{id:string; bulk:boolean}|null>(null);
const busy = computed(() => pending.value || customer.busy.value || personalCartSelectionPending.value || personalCartStatus.value !== "ready" || (!v2 && customer.connected.value && cartOffline.value));
const checkoutBlocked = computed(() => reviewRequired.value || !!cartPositiveReason.value);
const quietCheckoutRecheck = computed(() => quietCartOfferRead.value && !reviewRequired.value);

const smartCartItemById = computed(() => {
  const map = new Map<string, SmartCartItemView>();
  for (const item of enriched.value) {
    const unitPrice = item.unitPrice ?? item.product.price;
    const lineState = cartScope.getLineState(item.id);
    map.set(item.id, {
      id: item.id,
      productId: item.productId || item.id,
      name: item.product.name,
      product: item.product,
      unitId: item.unitId,
      unitName: item.unitName,
      unitPrice,
      oldUnitPrice: itemOldPrice(item),
      qty: rawQty(item.id),
      optimisticQty: lineState.optimisticQty,
      lineTotal: item.lineTotal,
      stock: item.stock,
      maxLimit: quantityLimit(item),
      checked: item.checked,
    });
  }
  return map;
});
function toSmartCartItem(item: (typeof enriched.value)[number]): SmartCartItemView {
  return smartCartItemById.value.get(item.id) ?? {
    id: item.id,
    productId: item.productId || item.id,
    name: item.product.name,
    product: item.product,
    unitId: item.unitId,
    unitName: item.unitName,
    unitPrice: item.unitPrice ?? item.product.price,
    oldUnitPrice: itemOldPrice(item),
    qty: rawQty(item.id),
    optimisticQty: cartScope.getLineState(item.id).optimisticQty,
    lineTotal: item.lineTotal,
    stock: item.stock,
    maxLimit: quantityLimit(item),
    checked: item.checked,
  };
}
const totalLabel = computed(() => personalCartStatus.value === "stale" ? "Tạm tính trước đó"
  : selectedUnavailable.value ? "Tạm tính phần còn hàng"
  : customer.remote ? v2 ? "Tổng tạm tính" : "Tạm tính" : "Tổng cộng");
const manualVoucher = ref(checkoutDraft.voucher ?? "");
if (v2) watch(() => checkoutDraft.voucher, (code) => { manualVoucher.value = code ?? ""; });
function keepVoucher() {
  if (!selected.value.length || busy.value || !acceptsDopVoucher.value) return;
  const code = manualVoucher.value.trim().toUpperCase();
  if (!code) return;
  chooseCheckoutVoucher(code);
}
const totalAmount = computed(() =>
  customer.remote ? totals.value.subtotal : totals.value.grandTotal,
);
async function toggleAll() {
  if(!v2){
    if(busy.value)return;
    // Apply exactly the displayed rows and the intended check state under the guest lock.
    pending.value=true;
    try { await actions.toggleAllCartChecks(enriched.value.map(item=>item.id), !allChecked.value); }
    finally { pending.value=false; }
    return;
  }
  const next = !allChecked.value;
  for (const item of enriched.value)
    if (item.checked !== next) await actions.toggleCartItemCheck(item.id);
}
async function changeQty(id: string, old: number, next: number) {
  if (busy.value || next === old || cartScope.getLineState(id).busy || (next > old && cartPositiveReason.value)) return;
  const active = document.activeElement;
  const trigger = !v2 && active instanceof HTMLButtonElement ? active : null;
  const controls = trigger?.closest(".cart25-quantity");
  try {
    await cartScope.runLineMutation(id, {
      side: next > old ? "inc" : "dec",
      confirmedQty: old,
      nextQty: next,
      work: async () => {
        await actions.changeCart(id, next - old);
        return rawQty(id) === next;
      },
    });
  } finally {
    if (controls) {
      await nextTick();
      if (controls.isConnected && document.activeElement === document.body) {
        const target = trigger?.isConnected && !trigger.disabled
          ? trigger : controls.querySelector<HTMLElement>(".purchase-quantity");
        target?.focus({ preventScroll: true });
      }
    }
  }
}
// Removal is immediate; the toast offers "Hoàn tác" (8s) to put the same lines back.
async function removeLines(ids: string[], bulk=false) {
  if (busy.value || !ids.length) return;
  const focusWasInsideCart = Boolean(document.activeElement?.closest(".cart25-items, .cart-unavailable"));
  pending.value = true;
  const session = personalCartSession();
  const snapshot = commerce.cart.filter((line) => ids.includes(line.id))
    .map((line) => ({ id: line.id, productId: line.productId || line.id.split(":")[0], unitId: line.unitId || "", qty: line.qty, checked: line.checked !== false }));
  try {
    for (const id of ids) {
      if (personalCartSession() !== session || personalCartStatus.value !== "ready") break;
      if (!v2) removing.value={id,bulk};
      await actions.removeCartItem(id);
    }
  } finally {
    removing.value=null;
    pending.value = false;
  }
  if (personalCartSession() !== session || personalCartStatus.value !== "ready") return;
  const removed = snapshot.filter((line) => !commerce.cart.some((item) => item.id === line.id));
  if (!removed.length) return;
  if (!v2 && focusWasInsideCart) {
    await nextTick();
    if (!document.activeElement || document.activeElement === document.body || (document.activeElement as HTMLButtonElement).disabled) {
      const nextTarget = document.querySelector<HTMLElement>(
        "#cart-view .cart25-toolbar [role='checkbox']:not(:disabled), #cart-view .cart-unavailable [role='checkbox']:not(:disabled), #cart-view .cart-empty-panel a, #cart-view .cart-empty-panel button:not(:disabled)"
      );
      nextTarget?.focus({ preventScroll: true });
    }
  }
  const count = removed.reduce((sum, line) => sum + line.qty, 0);
  notify(removed.length === 1 ? "Đã xóa " + count + " sản phẩm khỏi giỏ" : "Đã xóa " + removed.length + " dòng (" + count + " sản phẩm) khỏi giỏ", "success", null, async () => {
    if (personalCartSession() !== session || busy.value) return;
    if(cartPositiveReason.value){notify("Chưa xác nhận được giá và tồn kho. Kiểm tra lại trước khi hoàn tác.","info");return;}
    pending.value = true;
    try {
      let restored = true;
      for (const line of removed) {
        if (personalCartSession() !== session || personalCartStatus.value !== "ready") return;
        const ok = await actions.addToCart(line.productId, line.qty, line.unitId);
        restored = restored && ok;
        if (!v2 && ok && personalCartSession() === session) {
          const item = commerce.cart.find(item => item.id === line.id);
          if (item && (item.checked !== false) !== line.checked) await actions.toggleCartItemCheck(item.id);
        }
      }
      if (personalCartSession() !== session) return;
      if (restored && personalCartStatus.value === "ready") notify("Đã hoàn tác", "success");
      else if (personalCartStatus.value === "ready") notify("Chưa hoàn tác đầy đủ. Kiểm tra giỏ và tồn kho.", "error");
      else notify("Chưa xác nhận được hoàn tác. Tải lại giỏ để kiểm tra.", "info");
    } finally {
      pending.value = false;
    }
  });
}
const remove = (id: string) => removeLines([id]);
const removeSelected = () => removeLines(selected.value.map((item) => item.id),true);
const retryGuestPhaseLabels = { idle: 'Thử lại', pending: 'Đang tải…', retry: 'Thử lại', recovery: 'Thử lại' };
const reloadCartPhaseLabels = { idle: 'Tải lại giỏ hàng', pending: 'Đang tải lại…', retry: 'Tải lại giỏ hàng' };
const removeSelectedPhaseLabels = { idle: 'Xóa đã chọn', pending: 'Đang xóa…' };
const checkStockPhaseLabels = { idle: 'Kiểm tra lại tồn kho', pending: 'Đang kiểm tra…', retry: 'Kiểm tra lại tồn kho' };
const removeItemPhaseLabels = { idle: 'Xóa', pending: 'Đang xóa…' };
</script>
<template>
  <main
    id="cart-view"
    class="commerce-view active purchase-page cart25 cart-workspace"
    :class="{ 'has-purchase-rail': enriched.length, 'v2-cart': v2 }"
  >
    <div class="container">
      <header v-if="v2" class="v2-purchase-intro v2-cart-intro">
        <div><h1>{{ cartTitle }}</h1><p>Chọn món để thanh toán. Món bỏ chọn vẫn nằm trong giỏ.</p></div>
        <RouterLink :to="shoppingReturn" class="purchase-text-link">
          <ArrowLeft :size="17" aria-hidden="true" /> Tiếp tục mua sắm
        </RouterLink>
      </header>
      <BreadcrumbTrail v-if="!v2" :current="cartTitle" />
      <CartMainSurface>
      <h1 v-if="cartBlank" class="sr-only">{{ cartTitle }}</h1>
      <PurchasePageHeader v-if="!v2 && !cartBlank"
        step="cart"
        kicker="DOP MART · MUA SẮM"
        :title="cartTitle"
        :description="enriched.length + ' loại sản phẩm trong giỏ'"
      >
        <template #action
          ><RouterLink :to="shoppingReturn" class="purchase-text-link"
            ><ArrowLeft :size="17" aria-hidden="true" /> Tiếp tục mua
            sắm</RouterLink>
          <RouterLink v-if="groupMenuVisible && activeGroup" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}" class="purchase-text-link cart25-group-return"><UsersRound :size="17" aria-hidden="true"/> Giỏ nhóm</RouterLink></template
        >
      </PurchasePageHeader>
      <p v-if="guestRecoveryAvailable" class="purchase-note" role="status">
        {{pendingGuestOrder ? "Đơn khách trước chưa xác nhận." : "Giỏ khách còn món chưa chuyển."}}
        <RouterLink :to="blockedGuestClaim?{name:'login',query:{redirect:'/cart'}}:{name:'checkout',query:{guest:'1'}}" class="purchase-text-link">
          {{blockedGuestClaim?'Đăng nhập để đối soát':pendingGuestOrder?'Kiểm tra đơn khách':'Kiểm tra giỏ khách'}} <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </p>
      <p v-if="personalCartSelectionPending" class="purchase-note" role="status">
        Chưa xác nhận được tài khoản để khôi phục lựa chọn giỏ hàng.
        <DopAsyncButton variant="ghost" icon="refresh" lock-width class="purchase-text-link"
          :phase="profileRetryPending ? 'pending' : 'retry'" :label="profileRetryPending ? 'Đang tải…' : 'Thử lại'"
          :phase-labels="retryGuestPhaseLabels" :disabled="profileRetryPending || cartOffline" @click="retryCartProfile" />
      </p>
      <p v-if="cartOffline && !(!v2 && !cartBlank && cartPositiveReason)" class="dop-offline-banner" role="status">Đang mất kết nối mạng. Dữ liệu giỏ hàng có thể chưa cập nhật.</p>
      <p v-if="!v2" class="sr-only" role="status">{{ quietCartRead ? 'Đang tải lại giỏ hàng…' : '' }}</p>
      <CartReadNotice v-if="!quietCartRead && (v2 || !cartBlank) && personalCartStatus !== 'ready'"
        :phase="personalCartStatus" :has-snapshot="commerce.cart.length > 0"
        :disabled="customer.busy.value" @retry="retryPersonalCart" />
      <p v-if="!v2" id="cart-offer-quiet-status" class="sr-only" role="status">{{ !cartBlank && cartPositiveReason && quietCartOfferRead ? 'Đang cập nhật giá và tồn kho…' : '' }}</p>
      <div v-if="!v2 && !cartBlank && cartPositiveReason && !quietCartOfferRead" id="cart-offer-freshness" class="commerce214-stale cart-offer-freshness" role="status"
        :data-tone="cartOffline || catalogError ? 'warning' : 'info'">
        <span>{{ cartOffline ? 'Mất kết nối. Giỏ hàng vẫn được giữ.': offerReadPending || catalogLoading ? 'Đang cập nhật giá và tồn kho…' : 'Chưa xác nhận được giá và tồn kho. Bạn đang xem dữ liệu gần nhất.' }}</span>
        <DopAsyncButton variant="ghost" icon="none" lock-width class="purchase-text-link"
          :phase="offerReadPending || catalogLoading ? 'pending' : (catalogError ? 'retry' : 'recovery')"
          :label="offerReadPending || catalogLoading ? 'Đang tải…' : 'Thử lại'"
          :phase-labels="retryGuestPhaseLabels"
          :disabled="cartOffline || offerReadPending || catalogLoading"
          @click="refreshGuestCatalog()" />
      </div>
      <section v-if="v2 && personalCartStatus === 'ready' && !commerce.cart.length" class="purchase-panel v2-cart-empty" aria-labelledby="v2-cart-empty-heading">
        <div class="v2-cart-empty-art" aria-hidden="true"><span>Giỏ trống</span></div>
        <h2 id="v2-cart-empty-heading">Giỏ đang trống</h2>
        <p>Chưa có món nào. Chọn theo mood hoặc ghé Deals xem món đang giảm giá.</p>
        <div class="v2-cart-empty-actions">
          <RouterLink to="/deals" class="purchase-btn purchase-btn-primary">Xem Deals</RouterLink>
          <button type="button" class="purchase-btn purchase-btn-outline" @click="actions.openStorefrontSection('v2-mood-title')">Chọn theo mood</button>
        </div>
      </section>
      <template v-else-if="cartBlank">
        <EmptyState
          class="purchase-panel purchase-empty cart-empty-panel"
          icon="cart"
          heading-level="h2"
          :variant="personalCartRead === 'ready' || personalCartRead === 'loading' ? 'empty' : 'error'"
          :title="blankState.title"
          :message="blankState.message"
        >
          <template v-if="personalCartRead !== 'loading'" #actions>
            <DopAsyncButton v-if="personalCartRead !== 'ready'" variant="primary" icon="refresh" lock-width class="purchase-btn purchase-btn-primary"
              :phase="personalCartStatus === 'loading' || customer.busy.value ? 'pending' : 'retry'"
              :label="personalCartStatus === 'loading' || customer.busy.value ? 'Đang tải lại…' : 'Tải lại giỏ hàng'"
              :phase-labels="reloadCartPhaseLabels"
              :disabled="cartOffline"
              @click="retryPersonalCart" />
            <template v-else>
              <RouterLink to="/products" class="purchase-btn purchase-btn-primary">
                Khám phá cửa hàng
                <ArrowRight :size="18" aria-hidden="true" />
              </RouterLink>
              <RouterLink v-if="groupMenuVisible && activeGroup" :to="{ name: 'group-order', params: { code: activeGroup.inviteCode } }" class="purchase-text-link">Mở giỏ nhóm</RouterLink>
              <RouterLink v-else to="/deals" class="purchase-text-link">Xem ưu đãi</RouterLink>
            </template>
          </template>
        </EmptyState>
        <CartGroupEntry />
      </template>
      <div v-else-if="commerce.cart.length" class="purchase-layout">
        <div class="purchase-column">
          <section
            v-if="enriched.length"
            class="purchase-panel cart25-items"
            aria-label="Sản phẩm trong giỏ hàng"
          >
            <div class="cart25-toolbar">
              <div v-if="!v2" class="cart25-toolbar-title"><h2>{{ cartTitle }}</h2><small>{{ enriched.length }} mặt hàng</small></div>
              <CheckboxRoot v-if="!v2" class="purchase-check cart-workspace-check"
                :model-value="partlyChecked ? 'indeterminate' : allChecked"
                :aria-label="'Chọn tất cả (' + enriched.length + ')'" :disabled="busy"
                @update:model-value="toggleAll">
                <span class="cart-workspace-check-track" aria-hidden="true">
                  <CheckboxIndicator><Minus v-if="partlyChecked" :size="14" /><Check v-else :size="14" /></CheckboxIndicator>
                </span>
                <span>Tất cả</span>
              </CheckboxRoot>
              <label v-else class="purchase-check">
                <input type="checkbox" :checked="allChecked" :indeterminate="partlyChecked"
                  :disabled="busy" @change="toggleAll" />
                <span>Chọn tất cả ({{ selected.length }}/{{ enriched.length }})</span>
              </label>
              <DopAsyncButton v-if="!v2" type="button" class="purchase-text-link cart25-remove-selected"
                icon="trash" variant="ghost" lock-width :phase="removing?.bulk ? 'pending' : 'idle'"
                :label="removing?.bulk ? 'Đang xóa…' : 'Xóa đã chọn'"
                :phase-labels="removeSelectedPhaseLabels" aria-label="Xóa đã chọn"
                :disabled="!selected.length || busy" @click="removeSelected" />
              <button v-else
                type="button"
                class="purchase-text-link cart25-remove-selected"
                aria-label="Xóa đã chọn"
                :disabled="!selected.length || busy"
                @click="removeSelected"
              >
                <Trash2 :size="16" aria-hidden="true" /><span>Xóa<span class="cart25-remove-suffix"> đã chọn</span></span>
              </button>
            </div>
            <div v-if="!v2" class="cart25-table-head" aria-hidden="true">
              <span>Sản phẩm</span><span>Đơn giá</span><span>Số lượng</span
              ><span>Thành tiền</span><span></span>
            </div>
            <template v-for="sellerGroup in sellerCartGroups" :key="sellerGroup.storeId ? 'seller:' + sellerGroup.storeId : 'dop'">
              <component :is="v2 ? 'h2' : 'h3'" v-if="sellerGroup.name" class="market-seller-group" :data-store-id="sellerGroup.storeId ?? ''">
                <span v-if="!v2" class="cart-seller-name"><Store :size="18" aria-hidden="true" />{{ sellerGroup.name }}</span>
                <template v-else>{{ sellerGroup.name }}</template>
                <small>{{ sellerGroup.lines.length }} mặt hàng · {{ sellerGroup.selfFulfilled ? 'Gian hàng tự giao' : 'DOP Mart giao' }}</small>
              </component>
            <SmartCartItemCard
              v-for="item in sellerGroup.lines"
              :key="item.id"
              variant="full"
              selectable
              :item="toSmartCartItem(item)"
              :include-unit-in-label="!v2 && repeatedCartProducts.has(item.productId || item.id)"
              :to="!v2 ? homeUnitDetailLink(item.productId || item.id, item.product.units?.find(u => u.id === item.unitId)) : { name: 'pdp', query: { id: item.productId || item.id } }"
              :busy="busy || cartScope.getLineState(item.id).busy"
              :pending-side="cartScope.getLineState(item.id).side"
              :removing="removing?.id === item.id"
              :stock-review="quantityNeedsReview(item.id, item.stock)"
              :increase-disabled="!v2 && !!cartPositiveReason"
              :quiet-increase-lock="quietCartOfferRead"
              :increase-title="!v2 ? cartPositiveReason || undefined : undefined"
              :shared-stock-note="!v2 && quantityLimit(item) < item.stock && rawQty(item.id) >= quantityLimit(item) ? 'Dùng chung tồn kho với quy cách trong giỏ.' : null"
              :error="cartScope.getLineState(item.id).error"
              :v2="v2"
              :v3="v3"
              :stage-tone-style="v3 && item.product.category !== 'combo' ? stageTone(item.product) : undefined"
              @toggle-check="actions.toggleCartItemCheck(item.id)"
              @change-qty="changeQty(item.id, rawQty(item.id), $event)"
              @fix-stock="changeQty(item.id, rawQty(item.id), $event)"
              @remove="remove(item.id)"
            />
            </template>
            <div class="cart25-selection" :class="{ 'sr-only': v2 }" aria-live="polite">
              Đã chọn <strong>{{ selectedCount }}</strong> sản phẩm
              <span v-if="!selectedCount">· Chọn sản phẩm để thanh toán</span
              ><span v-else-if="unselectedCount"
                >· {{ unselectedCount }} loại chưa chọn, vẫn được giữ trong
                giỏ</span
              >
            </div>
          </section>
          <section
            v-if="v2 && catalogLoading && unavailable.length"
            class="purchase-panel"
            role="status"
          >
            Đang kiểm tra thông tin sản phẩm…
          </section>
          <section
            v-else-if="v2 && catalogError && unavailable.length"
            class="purchase-panel"
            role="alert"
          >
            Chưa tải được thông tin sản phẩm.
            <button
              class="purchase-text-link"
              type="button"
              @click="loadProducts"
            >
              Thử lại
            </button>
          </section>
          <section
            v-else-if="unavailable.length"
            class="purchase-panel cart-unavailable"
            aria-label="Sản phẩm không khả dụng"
          >
            <div class="purchase-panel-heading">
              <h2>
                <AlertCircle :size="20" aria-hidden="true" /> {{ !v2 && cartPositiveReason ? 'Sản phẩm chờ xác minh' : 'Sản phẩm không khả dụng' }}
              </h2>
              <p v-if="!v2">{{ cartPositiveReason ? 'Giữ nguyên món đã lưu; bạn vẫn có thể bỏ chọn hoặc xóa.' : 'Giữ nguyên số lượng đã chọn. Bỏ chọn hoặc xóa món không khả dụng để thanh toán các món khác.' }}</p>
              <p v-else>Không tính vào đơn hàng hoặc giỏ nhóm. Bạn có thể giữ hoặc xóa các món này.</p>
              <DopAsyncButton v-if="!v2" variant="ghost" icon="none" lock-width class="purchase-text-link"
                :phase="offerReadPending || catalogLoading || personalCartStatus === 'loading' ? 'pending' : 'retry'"
                :label="offerReadPending || catalogLoading || personalCartStatus === 'loading' ? 'Đang kiểm tra…' : 'Kiểm tra lại tồn kho'"
                :phase-labels="checkStockPhaseLabels"
                :disabled="busy || cartOffline || offerReadPending || catalogLoading"
                @click="customer.connected.value ? retryPersonalCart() : refreshGuestCatalog()" />
            </div>
            <div
              v-for="item in unavailable"
              :key="item.id"
              class="cart25-unavailable"
            >
              <CheckboxRoot v-if="!v2" class="purchase-check cart-workspace-check cart-unavailable-check"
                :model-value="item.checked !== false" :disabled="busy"
                :aria-label="'Chọn ' + unavailableItemName(item, 'món không khả dụng')"
                @update:model-value="actions.toggleCartItemCheck(item.id)">
                <span class="cart-workspace-check-track" aria-hidden="true">
                  <CheckboxIndicator><Check :size="14" /></CheckboxIndicator>
                </span>
                <span>{{ unavailableItemName(item) }} · × {{ item.qty }}</span>
              </CheckboxRoot>
              <span v-else>{{ unavailableItemName(item) }}</span>
              <DopAsyncButton v-if="!v2" variant="ghost" icon="none" lock-width class="purchase-text-link cart25-remove-unavailable"
                :label="removing?.id===item.id ? 'Đang xóa…' : 'Xóa'"
                :aria-label="(removing?.id===item.id ? 'Đang xóa ' : 'Xóa ') + unavailableItemName(item)"
                :phase-labels="removeItemPhaseLabels"
                :phase="removing?.id===item.id ? 'pending' : 'idle'"
                :disabled="busy" @click="remove(item.id)" />
              <button v-else
                type="button"
                class="purchase-text-link"
                :disabled="busy"
                @click="remove(item.id)"
              >
                Xóa
              </button>
            </div>
          </section>
        </div>
        <aside
          class="purchase-panel purchase-summary"
          aria-label="Tóm tắt đơn hàng"
        >
          <div class="purchase-panel-heading">
            <h2>Tóm tắt đơn hàng</h2>
            <p v-if="!v2">{{ selectedCount + ' sản phẩm được chọn' }}</p>
          </div>
          <div v-if="v2 && customer.remote" class="v2-cart-subtotal">
            <span>Tạm tính · {{ selected.length }} dòng đã chọn</span>
            <strong>{{ formatMoney(totals.subtotal) }}</strong>
          </div>
          <div v-if="savings > 0 && (v2 || !checkoutBlocked || quietCheckoutRecheck)" class="cart210-savings">
            <Ticket :size="18" aria-hidden="true" /><span
              >Tiết kiệm so với giá gốc</span
            ><strong>{{ quietCheckoutRecheck && checkoutBlocked ? "—" : (v2 ? "−" : "") + formatMoney(savings) }}</strong>
          </div>
          <div v-if="customer.remote && !v2 && (!checkoutBlocked || quietCheckoutRecheck)" class="purchase-estimate">
            <span>Tạm tính</span
            ><strong>{{ quietCheckoutRecheck && checkoutBlocked ? "—" : formatMoney(totals.subtotal) }}</strong>
          </div>
          <CheckoutSummary
            v-if="!customer.remote"
            :subtotal="totals.subtotal"
            :shipping-fee="totals.shippingFee"
            :shipping-discount="totals.shippingDiscount"
            :coupon-discount="totals.couponDiscount"
            :coupon-code="checkoutState.coupon?.code"
            :grand-total="totals.grandTotal"
          />
          <p v-if="customer.remote && (!v2 || (v3 && hasPartnerSelection))" class="purchase-note">
            <Truck :size="18" aria-hidden="true" />
            {{ hasSelfFulfilledSelection ? 'Quầy tự vận hành sẽ giao phần của mình. Phí giao (nếu có) và ưu đãi được xác nhận tại bước thanh toán.' : hasPartnerSelection ? 'DOP Mart giao hàng. Ưu đãi kiểm tra riêng theo bên bán ở bước thanh toán.' : 'Miễn phí giao hàng nội bộ văn phòng. Ưu đãi được xác nhận tại bước thanh toán.' }}
          </p>
          <div v-else-if="!customer.remote" class="cart25-voucher">
            <button
              type="button"
              class="purchase-text-link"
              @click="actions.openCouponModal()"
            >
              <Ticket :size="20" aria-hidden="true" />{{
                checkoutState.coupon?.code || "Nhập mã ưu đãi"
              }}
            </button>
            <button
              v-if="checkoutState.coupon"
              type="button"
              class="purchase-text-link"
              @click="actions.applyCouponCode('')"
            >
              Bỏ mã
            </button>
          </div>
          <div v-if="v2 && customer.remote && acceptsDopVoucher" class="v2-cart-voucher">
            <input v-model="manualVoucher" class="checkout-input" type="text" :aria-label="hasPartnerSelection ? 'Voucher DOP Mart' : 'Mã ưu đãi'"
              :placeholder="hasPartnerSelection ? 'Voucher DOP Mart' : 'Nhập mã ưu đãi'" maxlength="50" autocapitalize="characters"
              :disabled="busy || !selected.length" @keydown.enter.prevent="keepVoucher" />
            <button type="button" class="purchase-btn" :disabled="busy || !selected.length || !manualVoucher.trim()"
              @click="keepVoucher">Chọn mã</button>
          </div>
          <div v-if="v2 && customer.remote && acceptsDopVoucher" class="v2-cart-voucher-meta">
            <p v-if="voucherProgress && (!checkoutDraft.voucher || checkoutDraft.voucher === voucherProgress.code)" class="v2-cart-voucher-hint">
              {{ voucherProgress.unlocked ? 'Đã đạt mức tối thiểu cho mã ' + voucherProgress.code + '.' : voucherProgress.label }}
            </p>
            <div v-if="checkoutDraft.voucher" class="v2-cart-voucher-picked" role="status">
              <span>Đã chọn {{ checkoutDraft.voucher }}. Kiểm tra mã tại thanh toán.</span>
              <button type="button" class="purchase-text-link" @click="chooseCheckoutVoucher(null)">Bỏ chọn</button>
            </div>
            <div v-for="p in selectedPartnerVouchers" :key="p.storeId" class="v2-cart-voucher-picked" role="status">
              <span>{{p.name}} · Đã chọn {{p.code}}. Kiểm tra tại thanh toán.</span>
              <button type="button" class="purchase-text-link" @click="chooseCheckoutPartnerVoucher(p.storeId,null)">Bỏ chọn</button>
            </div>
            <details v-if="savedCodes.length || voucherProgress?.unlocked" class="v2-cart-voucher-wallet">
              <summary>Ưu đãi của bạn</summary>
              <div class="cart215-code-list">
                <button v-if="voucherProgress?.unlocked && !savedCodes.includes(voucherProgress.code)"
                  type="button" :aria-pressed="checkoutDraft.voucher === voucherProgress.code" :disabled="busy"
                  @click="chooseCheckoutVoucher(checkoutDraft.voucher === voucherProgress.code ? null : voucherProgress.code)">{{ voucherProgress.code }}</button>
                <button v-for="code in savedCodes" :key="code" type="button" :aria-pressed="checkoutDraft.voucher === code" :disabled="busy"
                  @click="chooseCheckoutVoucher(checkoutDraft.voucher === code ? null : code)">{{ code }}</button>
              </div>
              <RouterLink to="/deals" class="purchase-text-link">Xem ưu đãi</RouterLink>
            </details>
          </div>
          <section v-else class="cart215-vouchers" aria-label="Ưu đãi của bạn">
            <div class="cart215-voucher-heading">
              <strong
                ><Ticket :size="17" aria-hidden="true" /> Ưu đãi của bạn</strong
              ><RouterLink to="/deals" class="purchase-text-link"
                >Xem ưu đãi</RouterLink
              >
            </div>
            <VoucherProgressMeter
              class="cart-voucher-meter-slot"
              :progress="voucherProgress"
              :excluded-note="dopVoucherReason && (savedCodes.length || checkoutDraft.voucher) ? dopVoucherReason : undefined"
              :id="dopVoucherReason && (savedCodes.length || checkoutDraft.voucher) ? 'cart-dop-voucher-eligibility' : undefined"
              :applied-code="checkoutDraft.voucher"
              :show-quick-pick="!v2"
              :disabled="busy"
              @pick="pickCartVoucher"
            />
            <div v-if="savedCodes.length" class="cart215-code-list">
              <button
                v-for="code in savedCodes"
                :key="code"
                type="button"
                :aria-pressed="checkoutDraft.voucher === code"
                :disabled="busy || (!!dopVoucherReason && checkoutDraft.voucher !== code)"
                :aria-describedby="dopVoucherReason ? 'cart-dop-voucher-eligibility' : undefined"
                @click="
                  pickCartVoucher(checkoutDraft.voucher === code ? null : code)
                "
              >
                {{ code }}
              </button>
            </div>
            <div
              v-if="
                (acceptsDopVoucher || !v2) && checkoutDraft.voucher &&
                checkoutDraft.voucher !== checkoutState.coupon?.code
              "
              class="cart215-voucher-note"
              role="status"
            >
              <span
                >Đã chọn {{ checkoutDraft.voucher }}. {{ dopVoucherReason ? 'Chưa có món đủ điều kiện; bỏ chọn mã hoặc chọn thêm món nguyên giá.' : 'Kiểm tra mã tại thanh toán.' }}</span
              ><button
                class="purchase-text-link"
                type="button"
                @click="chooseCheckoutVoucher(null)"
              >
                Bỏ chọn
              </button>
            </div>
            <p v-else-if="!selectedPartnerVouchers.length" class="purchase-note">
              {{
                savedCodes.length
                  ? "Chọn mã đã lưu để kiểm tra tại thanh toán, hoặc nhập mã khác ở bước tiếp theo."
                  : "Khám phá và lưu mã ưu đãi, hoặc nhập mã trực tiếp ở bước thanh toán."
              }}
            </p>
            <div v-for="p in selectedPartnerVouchers" :key="p.storeId" class="cart215-voucher-note" role="status">
              <span>{{p.name}} · Đã chọn {{p.code}}. Kiểm tra tại thanh toán.</span>
              <button class="purchase-text-link" type="button" @click="chooseCheckoutPartnerVoucher(p.storeId,null)">Bỏ chọn</button>
            </div>
          </section>
          <p
            v-if="customer.remote && !customer.connected.value"
            class="purchase-note checkout210-guest"
            :class="{ 'cart25-guest-restricted': !v2 && hasPartnerSelection }"
          >
            <LockKeyhole :size="17" aria-hidden="true" /> {{ v2 && !v3 ? 'Đăng nhập ở bước tiếp theo. Giỏ hàng của bạn vẫn được giữ lại.' : !v2 && hasPartnerSelection ? 'Giỏ có món gian hàng liên kết. Cần đăng nhập để đặt hàng.' : 'Đặt nhanh không cần đăng nhập cho món DOP Mart. Đăng nhập để đặt món gian hàng liên kết hoặc dùng ví voucher.' }}
          </p>
          <div
            v-if="enriched.length && !selected.length"
            class="commerce234-cart-selection"
          >
            <span role="status"
              >Chọn sản phẩm muốn thanh toán. Các món khác sẽ được giữ
              lại.</span
            ><button
              type="button"
              class="purchase-text-link"
              :disabled="busy"
              @click="toggleAll"
            >
              Chọn tất cả
            </button>
          </div>
          <p v-if="reviewRequired && !cartPositiveReason && (v2 || !enriched.length)" class="checkout25-error" role="alert">{{ stockReviewMessage }}</p>
          <div v-if="v2 && customer.remote" class="v2-cart-total">
            <span>Tổng tạm tính</span><strong>{{ formatMoney(totalAmount) }}</strong>
          </div>
          <div
            v-if="enriched.length"
            class="purchase-action-bar purchase-mobile-rail"
          >
            <p v-if="!v2 && reviewRequired && !cartPositiveReason" id="cart-payment-review" class="checkout25-error cart25-payment-review" role="alert">{{ stockReviewMessage }}</p>
            <div class="purchase-rail-amount">
              <small>{{ totalLabel }}</small
              ><strong>{{ !v2 && checkoutBlocked ? (quietCheckoutRecheck ? "—" : "Chờ cập nhật") : formatMoney(totalAmount) }}</strong>
            </div>
            <button
              class="purchase-btn purchase-btn-primary"
              type="button"
              :disabled="!selected.length || busy || checkoutBlocked"
              :aria-describedby="!v2 ? [cartPositiveReason ? (quietCartOfferRead ? 'cart-offer-quiet-status' : 'cart-offer-freshness') : '', reviewRequired && !cartPositiveReason ? 'cart-payment-review' : ''].filter(Boolean).join(' ') || undefined : undefined"
              @click="!checkoutBlocked && actions.proceedToCheckout()"
            >
              Thanh toán<template v-if="selectedCount && (v2 || !checkoutBlocked || quietCheckoutRecheck)">{{ v2 ? ` · ${selected.length} dòng` : ` (${selectedCount})` }}</template> <ArrowRight :size="18" aria-hidden="true" />
            </button>
          </div>
          <p v-if="!v2" class="purchase-summary-foot">
            <LockKeyhole :size="16" aria-hidden="true" /> Kiểm tra đơn hàng
            trước khi xác nhận.
          </p>
        </aside>
        <CartGroupEntry v-if="!v2" />
      </div>
      </CartMainSurface>
      <section
        v-if="(personalCartStatus === 'ready' || quietCartRead) && enriched.length && (cartSuggestions.length || (!v2 && budget > 0))"
        class="purchase-panel commerce224-cross-sell"
        aria-label="Chọn món mua kèm"
      >
        <header class="commerce224-head">
          <div class="purchase-panel-heading">
            <p v-if="v2" class="purchase-kicker">Thêm chút ngon</p>
            <h2>{{ v2 ? 'Hợp với giỏ của bạn' : 'Chọn món mua kèm' }}</h2>
            <p v-if="!v2">Thêm chút ngon cho giờ nghỉ, theo các món trong giỏ.</p>
          </div>
          <div class="commerce224-budget">
            <DopSelect
              :model-value="budget"
              :options="budgetOptions"
              label="Ngân sách mỗi món" :trigger-id="!v2 ? 'cart-budget' : undefined"
              :show-label="false"
              :active="budget > 0"
              :disabled="busy"
              @change="budget = Number($event)"
            />
          </div>
        </header>
        <div v-if="!v2 && !cartSuggestions.length" class="purchase-note" role="status">
          Không có món phù hợp mức giá này.
          <button type="button" class="purchase-text-link" @click="resetBudget">Đặt lại ngân sách</button>
        </div>
        <HorizontalCarousel v-else
          label="Món gợi ý mua kèm"
          track-class="cart-cross-sell-carousel"
          item-variant="product"
        >
          <ProductCard
            v-for="item in cartSuggestions"
            :key="item.id"
            :product="item"
            @wish="actions.toggleWish"
          />
        </HorizontalCarousel>
      </section>
      <DiscoveryShelf
        v-if="(personalCartStatus === 'ready' || quietCartRead) && enriched.length && comboOffers.length"
        :items="comboOffers"
        title="Combo đang ưu đãi"
        description="So sánh với giá gốc niêm yết của từng combo. Không tự thay thế sản phẩm trong giỏ."
      />
      <DiscoveryShelf
        v-if="personalCartStatus === 'ready' && !enriched.length"
        :items="cartSuggestions"
        title="Món ngon dành cho bạn"
        description="Khám phá những món nổi bật và gợi ý phù hợp tại DOP Mart."
      />
      <CartGroupEntry v-if="v2" />
    </div>
  </main>
</template>

<style scoped>
:deep(.cart25-item-unit-badge) {
  display: inline-block;
  width: fit-content;
  justify-self: start;
  align-self: flex-start;
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  padding: 0;
  color: var(--text-muted);
  margin-top: 0;
}
.cart-voucher-meter-slot {
  margin-bottom: var(--space-2-5);
}
</style>
