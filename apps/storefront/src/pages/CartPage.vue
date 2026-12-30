<script setup lang="ts">
import { homeUnitDetailLink } from "../utils/homeSaleUnit";
import { displayedSellerGroups, productSeller } from "../utils/v1SellerDisplay";
import { stageTone } from '@storefront-pack-tone';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import { computed, nextTick, ref, onMounted, onUnmounted, watch, provide } from "vue";
import { RouterLink } from "vue-router";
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
  Plus,
  Check,
} from "@lucide/vue";
import { actions, personalCartRead, personalCartSession, personalCartStatus, retryPersonalCart, useGuestCartRefresh, usePersonalCartRefresh, usesLiveGuestStock, guestRecoveryRevision } from "../runtime/storefront";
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
import CartProductName from "../components/common/CartProductName.vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import PriceDisplay from "../components/common/PriceDisplay.vue";
import { stockLimit, readGuestTransfer, readGuestClaim, readGuestCart } from "../utils/guestCart";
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
import QuantitySelector from "../components/common/QuantitySelector.vue";
import DopSelect from "../components/common/DopSelect.vue";
import ProductCard from "../components/ProductCard.vue";
import HorizontalCarousel from "../components/common/HorizontalCarousel.vue";
import '@storefront-cart-workspace.css';
import CartGroupEntry from "../components/common/CartGroupEntry.vue";

// This route is the personal basket, including the add buttons on its recommended items.
// Switching mode does not forget the active group or change either basket.
setShoppingMode("personal");
const v2 = __STOREFRONT_DESIGN__ !== "v1";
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

const rawQty = (id: string) => commerce.cart.find((i) => i.id === id)?.qty ?? 0;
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
const selectedUnavailable = computed(() => !v2 && commerce.cart.some(
  row => row.checked !== false && !enriched.value.some(item=>item.id===row.id)));
const reviewRequired = computed(() =>
  !!stockConflict.value || selectedUnavailable.value ||
  selected.value.some((i) => quantityNeedsReview(i.id, i.stock)),
);
const stockReviewMessage = computed(() => stockConflict.value
  ? `Tổng số lượng ${stockConflict.value} vượt tồn kho. Hãy giảm số lượng hoặc bỏ chọn một quy cách.`
  : selectedUnavailable.value ? "Bỏ chọn hoặc xóa món không khả dụng trước khi thanh toán."
    : "Cập nhật số lượng theo tồn kho trước khi thanh toán.");
const budget = ref(0);
const cartSuggestions = computed(() =>
  recommendations(
    products.filter((p) => (!budget.value || p.price <= budget.value) && !(v3 && p.category === 'combo')),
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
      refreshRunning=false;offerReadPending.value=false;
      if(!cartUnmounted)drainGuestCatalog();
    }
  });
}
function refreshGuestCatalog(event?:Event) {
  if(!usesLiveGuestStock() || cartUnmounted)return;
  if(event && document.hidden && event.type!=="online")return;
  cartOffline.value=!navigator.onLine;catalogOffline.value=cartOffline.value;
  if(cartOffline.value)return;
  if(refreshRunning && event?.type!=="online")return;
  refreshQueued=true;offerReadPending.value=true;drainGuestCatalog();
}
function onCartOnline(event:Event){
  cartOffline.value=false;catalogOffline.value=false;
  refreshGuestCatalog(event);
}
function onCartOffline(){cartOffline.value=true;catalogOffline.value=true;}
if (usesLiveGuestStock() && commerce.cart.length) refreshGuestCatalog();
else void loadProducts();
if (!v2) {
  onMounted(() => {
    window.addEventListener("focus", refreshGuestCatalog);
    window.addEventListener("online", onCartOnline);
    window.addEventListener("offline", onCartOffline);
    document.addEventListener("visibilitychange", refreshGuestCatalog);
  });
  onUnmounted(() => {
    cartUnmounted=true;refreshQueued=false;
    window.removeEventListener("focus", refreshGuestCatalog);
    window.removeEventListener("online", onCartOnline);
    window.removeEventListener("offline", onCartOffline);
    document.removeEventListener("visibilitychange", refreshGuestCatalog);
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
  commerce.cart.filter((i) => !enriched.value.some((x) => x.id === i.id)),
);
const pending = ref(false);
const removing = ref<{id:string; bulk:boolean}|null>(null);
const busy = computed(() => pending.value || customer.busy.value || personalCartStatus.value !== "ready" || (!v2 && customer.connected.value && cartOffline.value));
const checkoutBlocked = computed(() => reviewRequired.value || !!cartPositiveReason.value);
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
  if (busy.value || next === old || (next>old && cartPositiveReason.value)) return;
  const active = document.activeElement;
  const trigger = !v2 && active instanceof HTMLButtonElement ? active : null;
  const controls = trigger?.closest(".cart25-quantity");
  pending.value = true;
  try {
    await actions.changeCart(id, next - old);
  } finally {
    pending.value = false;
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
  const focusWasInsideCart = Boolean(document.activeElement?.closest(".cart25-items"));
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
      const nextTarget = document.querySelector<HTMLElement>(".cart25-toolbar input[type='checkbox'], .cart-empty-panel a, .cart-empty-panel button");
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
      <CartReadNotice v-if="(v2 || !cartBlank) && personalCartStatus !== 'ready'"
        :phase="personalCartStatus" :has-snapshot="commerce.cart.length > 0"
        :disabled="customer.busy.value" @retry="retryPersonalCart" />
      <div v-if="!v2 && !cartBlank && cartPositiveReason" id="cart-offer-freshness" class="commerce214-stale cart-offer-freshness" role="status"
        :data-tone="cartOffline || catalogError ? 'warning' : 'info'">
        <span>{{ cartOffline ? 'Mất kết nối. Giỏ hàng vẫn được giữ.': offerReadPending || catalogLoading ? 'Đang cập nhật giá và tồn kho…' : 'Chưa xác nhận được giá và tồn kho. Bạn đang xem dữ liệu gần nhất.' }}</span>
        <button type="button" class="purchase-text-link" :disabled="cartOffline || offerReadPending || catalogLoading"
          :aria-busy="offerReadPending || catalogLoading || undefined" @click="refreshGuestCatalog()">{{ offerReadPending || catalogLoading ? 'Đang tải…' : 'Thử lại' }}</button>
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
            <button v-if="personalCartRead !== 'ready'" type="button" class="purchase-btn purchase-btn-primary" @click="retryPersonalCart">Tải lại giỏ hàng</button>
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
              <label class="purchase-check"
                ><input
                  type="checkbox"
                  :checked="allChecked"
                  :aria-label="!v2 ? 'Chọn tất cả (' + enriched.length + ')' : undefined"
                  :indeterminate="partlyChecked"
                  :disabled="busy"
                  @change="toggleAll"
                />
                <span>{{ v2 ? 'Chọn tất cả (' + selected.length + '/' + enriched.length + ')' : 'Tất cả' }}</span></label
              >
              <DopAsyncButton v-if="!v2" type="button" class="purchase-text-link cart25-remove-selected"
                icon="trash" variant="ghost" :phase="removing?.bulk ? 'pending' : 'idle'"
                :label="removing?.bulk ? 'Đang xóa…' : 'Xóa đã chọn'" aria-label="Xóa đã chọn"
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
            <article v-for="item in sellerGroup.lines" :key="item.id" class="cart25-row" :data-selected="item.checked">
              <div class="cart25-product">
                <label class="purchase-check cart25-item-check"
                  ><input
                    type="checkbox"
                    :checked="item.checked"
                    :aria-label="'Chọn ' + item.product.name" :aria-description="!v2 ? item.unitName : undefined"
                    :disabled="busy"
                    @change="actions.toggleCartItemCheck(item.id)"
                /></label>
                <RouterLink
                  :to="!v2 ? homeUnitDetailLink(item.productId || item.id, item.product.units?.find(u => u.id === item.unitId)) : { name: 'pdp', query: { id: item.productId || item.id } }"
                  class="cart25-image"
                  :data-stage-category="v2 && !v3 ? item.product.category : undefined"
                  :data-v2-tone="v3 ? 'pack' : undefined" :style="v3 && item.product.category !== 'combo' ? stageTone(item.product) : undefined"
                  :aria-label="'Xem ' + item.product.name"
                  ><CatalogProductArtwork :product="item.product"
                /></RouterLink>
                <div class="cart25-product-copy">
                  <CartProductName
                    :to="!v2 ? homeUnitDetailLink(item.productId || item.id, item.product.units?.find(u => u.id === item.unitId)) : { name: 'pdp', query: { id: item.productId || item.id } }"
                    :name="item.product.name"
                  />
                  <span v-if="item.unitName || (!v2 && item.product.unit)" class="cart25-item-unit-badge">{{ item.unitName || item.product.unit }}</span>
                  <small v-if="v2 && !item.checked" class="v2-cart-unselected">Không tính vào đơn</small>
                  <small class="cart25-stock" :class="{ 'cart25-stock--review': !v2 && quantityNeedsReview(item.id, item.stock) }"
                    v-if="item.product.inventory && (!v2 || quantityNeedsReview(item.id, item.stock)) && !cartPositiveReason"
                    ><template v-if="!v2 && quantityNeedsReview(item.id, item.stock)">Đã chọn {{ rawQty(item.id) }} · </template>Còn {{ item.stock }} {{ item.unitName || 'sản phẩm' }}</small
                  ><span v-if="!v2" class="cart25-mobile-price">
                    <template v-if="quantityNeedsReview(item.id, item.stock)">
                      {{ formatMoney(item.unitPrice ?? item.product.price) }}<span class="cart25-unit-suffix"> / {{ item.unitName || 'sản phẩm' }}</span>
                    </template>
                    <template v-else>
                      <small v-if="item.qty > 1">{{ formatMoney(item.unitPrice ?? item.product.price) }} × {{ item.qty }} =</small>
                      <strong>{{ formatMoney(item.lineTotal) }}</strong>
                    </template>
                  </span>
                </div>
              </div>
              <div v-if="!v2" class="cart25-unit-price">
                <strong>{{ formatMoney(item.unitPrice ?? item.product.price) }}</strong
                ><del
                  v-if="
                    itemOldPrice(item) &&
                    itemOldPrice(item)! > (item.unitPrice ?? item.product.price)
                  "
                  >{{ formatMoney(itemOldPrice(item)!) }}</del
                >
              </div>
              <div class="cart25-quantity">
                <QuantitySelector
                  :model-value="rawQty(item.id)"
                  :max="quantityLimit(item)"
                  :increase-disabled="!v2 && !!cartPositiveReason" :increase-title="!v2 ? cartPositiveReason || undefined : undefined"
                  :disabled="busy"
                  :tabindex="v2 ? undefined : -1"
                  :label="'Số lượng ' + item.product.name"
                  @update:model-value="
                    changeQty(item.id, rawQty(item.id), $event)
                  "
                /><button
                  v-if="quantityNeedsReview(item.id, item.stock)"
                  type="button"
                  class="purchase-text-link cart25-stock-review"
                  :disabled="busy"
                  @click="
                    changeQty(
                      item.id,
                      rawQty(item.id),
                      Math.min(99, item.stock),
                    )
                  "
                >
                  {{ v2 ? "Cập nhật số lượng" : "Giảm còn " + item.stock }}
                </button>
                <small v-else-if="!v2 && quantityLimit(item) < item.stock && rawQty(item.id) >= quantityLimit(item)"
                  class="cart25-shared-stock-note">Dùng chung tồn kho với quy cách trong giỏ.</small>
              </div>
              <strong class="cart25-line-total">
                <template v-if="!v2 && quantityNeedsReview(item.id, item.stock)">
                  <span aria-hidden="true">—</span><span class="sr-only">Chưa tính thành tiền</span>
                </template>
                <template v-else>{{ formatMoney(item.lineTotal) }}</template>
                <del v-if="v2 && (itemOldPrice(item) ?? 0) * item.qty > item.lineTotal">
                  {{ formatMoney((itemOldPrice(item) ?? 0) * item.qty) }}
                </del>
              </strong>
              <DopAsyncButton v-if="!v2" icon="trash" icon-only variant="ghost" class="cart25-trash"
                :label="(removing?.id===item.id ? 'Đang xóa ' : 'Xóa ') + item.product.name" :phase="removing?.id===item.id ? 'pending' : 'idle'"
                :disabled="busy" @click="remove(item.id)" />
              <button v-else
                class="cart25-trash"
                type="button"
                :aria-label="'Xóa ' + item.product.name"
                :disabled="busy"
                @click="remove(item.id)"
              >
                <Trash2 :size="19" aria-hidden="true" />
              </button>
            </article>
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
              <button v-if="!v2" type="button" class="purchase-text-link" :disabled="busy || cartOffline || offerReadPending || catalogLoading" @click="customer.connected.value ? retryPersonalCart() : refreshGuestCatalog()">Kiểm tra lại tồn kho</button>
            </div>
            <div
              v-for="item in unavailable"
              :key="item.id"
              class="cart25-unavailable"
            >
              <label v-if="!v2" class="purchase-check cart-unavailable-check">
                <input type="checkbox" :checked="item.checked !== false" :disabled="busy"
                  :aria-label="'Chọn ' + (item.product?.name || products.find(p=>p.id===(item.productId || item.id))?.name || 'món không khả dụng')"
                  @change="actions.toggleCartItemCheck(item.id)" />
                <span>{{ item.product?.name || products.find(p=>p.id===(item.productId || item.id))?.name || "Sản phẩm không khả dụng" }} · × {{ item.qty }}</span>
              </label>
              <span v-else>{{
                item.product?.name ||
                products.find((p) => p.id === item.id)?.name ||
                "Sản phẩm không khả dụng"
              }}</span
              >
              <DopAsyncButton v-if="!v2" variant="ghost" icon="none" class="purchase-text-link cart25-remove-unavailable"
                :label="removing?.id===item.id ? 'Đang xóa…' : 'Xóa'" :phase="removing?.id===item.id ? 'pending' : 'idle'"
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
          <CartGroupEntry v-if="!v2" />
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
          <div v-if="savings > 0 && (v2 || !checkoutBlocked)" class="cart210-savings">
            <Ticket :size="18" aria-hidden="true" /><span
              >Tiết kiệm so với giá gốc</span
            ><strong>{{ v2 ? "−" : "" }}{{ formatMoney(savings) }}</strong>
          </div>
          <div v-if="customer.remote && !v2 && !checkoutBlocked" class="purchase-estimate">
            <span>Tạm tính</span
            ><strong>{{ formatMoney(totals.subtotal) }}</strong>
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
            <div
              v-if="voucherProgress"
              class="cart-voucher-progress"
              :class="{ 'is-unlocked': voucherProgress.unlocked }"
              role="status"
            >
              <div class="cart-voucher-progress-head">
                <span>{{ voucherProgress.label }}</span>
                <button
                  v-if="voucherProgress.unlocked && checkoutDraft.voucher !== voucherProgress.code"
                  type="button"
                  class="purchase-text-link cart-voucher-quick-pick"
                  :disabled="busy"
                  @click="chooseCheckoutVoucher(voucherProgress.code)"
                >
                  Chọn mã
                </button>
              </div>
              <div class="cart-voucher-track" aria-hidden="true">
                <span
                  class="cart-voucher-fill"
                  :style="{ width: voucherProgress.pct + '%' }"
                ></span>
              </div>
            </div>
            <div v-if="savedCodes.length" class="cart215-code-list">
              <button
                v-for="code in savedCodes"
                :key="code"
                type="button"
                :aria-pressed="checkoutDraft.voucher === code"
                :disabled="busy"
                @click="
                  chooseCheckoutVoucher(checkoutDraft.voucher === code ? null : code)
                "
              >
                {{ code }}
              </button>
            </div>
            <div
              v-if="
                acceptsDopVoucher && checkoutDraft.voucher &&
                checkoutDraft.voucher !== checkoutState.coupon?.code
              "
              class="cart215-voucher-note"
              role="status"
            >
              <span
                >Đã chọn {{ checkoutDraft.voucher }}. Kiểm tra mã tại thanh
                toán.</span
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
              ><strong>{{ !v2 && checkoutBlocked ? "Chờ cập nhật" : formatMoney(totalAmount) }}</strong>
            </div>
            <button
              class="purchase-btn purchase-btn-primary"
              type="button"
              :disabled="!selected.length || busy || checkoutBlocked"
              :aria-describedby="!v2 ? [cartPositiveReason ? 'cart-offer-freshness' : '', reviewRequired && !cartPositiveReason ? 'cart-payment-review' : ''].filter(Boolean).join(' ') || undefined : undefined"
              @click="!checkoutBlocked && actions.proceedToCheckout()"
            >
              Thanh toán<template v-if="selectedCount && (v2 || !checkoutBlocked)">{{ v2 ? ` · ${selected.length} dòng` : ` (${selectedCount})` }}</template> <ArrowRight :size="18" aria-hidden="true" />
            </button>
          </div>
          <p v-if="!v2" class="purchase-summary-foot">
            <LockKeyhole :size="16" aria-hidden="true" /> Kiểm tra đơn hàng
            trước khi xác nhận.
          </p>
        </aside>
      </div>
      <section
        v-if="personalCartStatus === 'ready' && enriched.length && cartSuggestions.length"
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
              label="Ngân sách mỗi món"
              :show-label="false"
              :active="budget > 0"
              :disabled="busy"
              @change="budget = Number($event)"
            />
          </div>
        </header>
        <HorizontalCarousel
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
        v-if="personalCartStatus === 'ready' && enriched.length && comboOffers.length"
        :items="comboOffers"
        title="Combo đang ưu đãi"
        description="So sánh với giá gốc niêm yết của từng combo. Không tự thay thế sản phẩm trong giỏ."
      />
      <DiscoveryShelf
        v-if="personalCartStatus === 'ready' && !enriched.length"
        :items="cartSuggestions"
        :title="
          enriched.length ? 'Mua kèm cho giờ nghỉ' : 'Món ngon dành cho bạn'
        "
        :description="
          enriched.length
            ? 'Gợi ý dựa trên các món trong giỏ hàng của bạn.'
            : 'Khám phá những món nổi bật và gợi ý phù hợp tại DOP Mart.'
        "
      />
      <CartGroupEntry v-if="v2" />
    </div>
  </main>
</template>

<style scoped>
.cart25-item-unit-badge {
  display: inline-block;
  width: fit-content;
  justify-self: start;
  align-self: flex-start;
  font-size: 12px;
  font-weight: 600;
  padding: 0;
  color: var(--commerce-muted);
  margin-top: 0;
}
.cart-voucher-progress {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  margin-bottom: 10px;
  border-radius: 10px;
  background: var(--commerce-neutral);
  border: 1px solid var(--commerce-line);
}
.cart-voucher-progress.is-unlocked {
  background: var(--commerce-success-bg);
  border-color: color-mix(in srgb, var(--commerce-success) 24%, var(--commerce-line));
}
.cart-voucher-progress-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.4;
  font-weight: 600;
  color: var(--commerce-ink);
  font-variant-numeric: tabular-nums;
}
.cart-voucher-progress.is-unlocked .cart-voucher-progress-head {
  color: var(--commerce-success);
}
.cart-voucher-quick-pick {
  flex-shrink: 0;
  font-size: 12px;
}
.cart-voucher-track {
  width: 100%;
  height: 6px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--commerce-ink) 10%, transparent);
  overflow: hidden;
}
.cart-voucher-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--commerce-action);
  transition: width 220ms var(--ease-out);
}
#cart-view:not(.v2-cart) .cart-voucher-fill { transition:width 180ms var(--ease-out); }
.cart-voucher-progress.is-unlocked .cart-voucher-fill {
  background: var(--commerce-success);
}
@media (prefers-reduced-motion: reduce) {
  .cart-voucher-fill,
  #cart-view:not(.v2-cart) .cart-voucher-fill {
    transition: none;
  }
}
</style>
