<script setup lang="ts">
import DopCheckoutPanelBody from "../components/common/DopCheckoutPanelBody";
import DopCheckoutDisclosure from "../components/common/DopCheckoutDisclosure.vue";
import DopCheckoutCard from "../components/common/DopCheckoutCard";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopFormField from "../components/common/DopFormField.vue";
import { readPrepaidQuote } from "../../../prepaid-commerce";
import { displayedSellerGroups, hasMatchingSellerBreakdown, productSeller, selectedSellerVoucherCodes } from "../utils/v1SellerDisplay";
import { stageTone } from '@storefront-pack-tone';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import DopSelect from "../components/common/DopSelect.vue";
import { computed, ref, watch, reactive, nextTick, onMounted, onUnmounted } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Gift,
  Check,
  Clock3,
  MapPin,
  ShoppingBag,
  ChevronRight,
  Ticket,
  LockKeyhole,
  AlertCircle,
  CheckCircle2,
  CircleAlert,
} from "@lucide/vue";
import * as customer from "../services/customer";
import {
  actions,
  checkoutDefaults,
  reloadRemoteCart,
  personalCartStatus,
  retryPersonalCart,
  usePersonalCartRefresh,
} from "../runtime/storefront";
import { pendingCheckout, markCheckout, finishCheckout } from "../utils/pendingCheckout";
import { findServerOrder, rememberServerOrder } from "../stores/orders";
import PartnerVoucherChooser from "../components/deals/PartnerVoucherChooser.vue";
import { usableSavedCodes, voucherIssue, loadSavedVouchers, voucherWalletChanged } from "../stores/deals";
import { normalizeVoucher } from "../utils/savedVouchers";
import { commerce, checkoutState } from "../stores/commerce";
import {
  checkoutDraft,
  saveDeliveryDraft,
  clearCheckoutDraft,
} from "../stores/checkoutDraft";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { formatMoney } from "../utils/formatMoney";
import { createId } from "../utils/createId";
import { needsCartQuantityReview } from "../utils/cartTotals";
import { useCartTotals } from "../composables/useCartTotals";
import {
  checkoutFingerprint,
  canRetryCheckout,
} from "../utils/checkoutAttempt";
import {
  validateDelivery,
  normalizeCheckoutPhone,
  deliveryMatchesAddress,
  firstInvalidDeliveryField,
  type DeliveryErrors,
  type DeliveryFields,
  preventCheckoutRadioSubmit,
} from "../utils/checkoutValidation";
import CartReadNotice from "../components/common/CartReadNotice.vue";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import { useCheckoutConnectivity } from "../composables/useCheckoutConnectivity";
import { isCheckoutQuote, isCheckoutReceipt } from "../utils/checkoutResponse";

const router = useRouter();
const v2 = __STOREFRONT_DESIGN__ !== "v1";
const reserveRecoveryLabels = ['Đang kiểm tra…', 'Kiểm tra lại', 'Kiểm tra đơn hàng'];
const reserveAddressReloadLabels = ['Đang tải địa chỉ…', 'Tải lại địa chỉ đã lưu'];
const reserveVoucherApplyLabels = ['Đang kiểm tra…', 'Áp dụng'];
const reserveSellerVoucherLabels = ['Đang kiểm tra voucher gian hàng…', 'Kiểm tra voucher gian hàng'];
const reserveTotalCheckLabels = ['Đang kiểm tra…', 'Kiểm tra tổng tiền'];
const reserveCheckoutSubmitLabels = ['Đang đặt hàng…', 'Bổ sung thông tin', 'Xác nhận đặt hàng'];
usePersonalCartRefresh();
const online = useCheckoutConnectivity(!v2);
const reconnecting = ref(false);
const v3 = __STOREFRONT_DESIGN__ === "v3";
const deliveryPanelOpen=ref(true), paymentPanelOpen=ref(false), voucherPanelOpen=ref(false), productsPanelOpen=ref(true);
const summaryHeading = ref<HTMLElement|null>(null);
// Keep the desktop/tablet amount as display-only, and make the one mobile
// amount surface a second, non-submitting way to review the actual order.
const compactQuery = !v2 ? window.matchMedia('(max-width: 767px)') : null;
const compactRail = ref(compactQuery?.matches ?? false);
const syncCompactRail = () => { compactRail.value = compactQuery?.matches ?? false; };
onMounted(() => compactQuery?.addEventListener('change', syncCompactRail));
onUnmounted(() => compactQuery?.removeEventListener('change', syncCompactRail));
async function reviewOrderSummary() {
  if (!compactRail.value) return;
  productsPanelOpen.value=true;
  await nextTick();
  const target=document.getElementById('checkout-products-panel-toggle');
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start',behavior:'instant'});
}
const summaryBody = ref<HTMLElement|null>(null);
const summaryScrollable = ref(false);
watch(summaryBody, (element, _, cleanup) => {
  if (v2 || !element) { summaryScrollable.value = false; return; }
  const measure = () => {
    summaryScrollable.value = getComputedStyle(element).overflowY === 'auto' && element.scrollHeight > element.clientHeight + 1;
  };
  const resize = new ResizeObserver(measure);
  const observeChildren = () => {
    resize.disconnect(); resize.observe(element);
    for (const child of Array.from(element.children)) resize.observe(child);
    measure();
  };
  const mutations = new MutationObserver(observeChildren);
  mutations.observe(element,{childList:true,subtree:true,characterData:true});
  observeChildren();
  cleanup(() => { resize.disconnect(); mutations.disconnect(); summaryScrollable.value = false; });
}, {flush:'post'});
const sellerCommerce = !v2 || v3;
const supportsPrepaid = __STOREFRONT_DESIGN__ !== "v2";
const usePrepaid = ref(supportsPrepaid && checkoutDraft.usePrepaid === true);
let defaultGiftConsidered=false;
const prepaidOffer = ref<customer.PrepaidQuote>();
const showGiftChoice = computed(() => supportsPrepaid &&
  (usePrepaid.value || Boolean(prepaidOffer.value && prepaidOffer.value.balance > 0 && (serverQuote.value?.giftPossible ?? prepaidOffer.value.eligible > 0))));

const reviewSnapshot = ref<{ fingerprint: string; quote: customer.Quote } | null>(null);
const reviewTitle = ref<HTMLElement>();
const reviewButton = ref<{focus:()=>void}>();
const totals = useCartTotals();
const selected = computed(() => totals.value.selectedItems);
const sellerGroups = computed(() => displayedSellerGroups(selected.value, row => row.product, sellerCommerce));
const partnerSellers = computed(() => sellerGroups.value.filter(group => !!group.storeId));
const hasPartner = computed(() => partnerSellers.value.length > 0);
const hasSelfFulfilled = computed(() => partnerSellers.value.some(seller => seller.selfFulfilled));
const acceptsDopVoucher = computed(() => !hasPartner.value || sellerGroups.value.some(group => group.storeId === null));
const voucherSellers = computed(() => partnerSellers.value.filter(seller => seller.voucherEligible !== false));
const selectedSellerIds = computed(() => voucherSellers.value.map(seller => seller.storeId));
const reviewVouchers = computed(() => reviewSnapshot.value?.quote.sellerOrders?.filter(
  part => part.voucherCode && part.discount > 0,
) ?? []);
const sellerVoucherError=ref<{storeId:string;message:string}|null>(null);
const sellerVoucherInput = ref<Record<string,string>>(Object.assign(Object.create(null), checkoutDraft.sellerVouchers));
const typedSellerVouchers = computed(() => selectedSellerVoucherCodes(selectedSellerIds.value, sellerVoucherInput.value));
const appliedSellerVouchers = computed(() => selectedSellerVoucherCodes(selectedSellerIds.value, checkoutDraft.sellerVouchers ?? {}));
const sellerVoucherDirty = computed(() => JSON.stringify(typedSellerVouchers.value) !== JSON.stringify(appliedSellerVouchers.value));

const stockConflict = computed(() => !v2 && totals.value.sharedStockConflict);
const cartQtyById = computed(() => new Map(commerce.cart.map((row) => [row.id, row.qty])));
const selectedIds = computed(() => new Set(selected.value.map((item) => item.id)));
const selectedUnavailable = computed(() => !v2 ? commerce.cart.filter(
  row => row.checked !== false && !selectedIds.value.has(row.id)) : []);
const reviewRequired = computed(() =>
  !!stockConflict.value || selectedUnavailable.value.length > 0 ||
  selected.value.some((i) =>
    needsCartQuantityReview(
      cartQtyById.value.get(i.id) ?? 0,
      i.stock,
    ),
  ),
);
const selectedCount = computed(() =>
  selected.value.reduce((sum, i) => sum + i.qty, 0),
);
const form = reactive({
  ...checkoutDefaults(),
  ...checkoutDraft.delivery,
  city: "",
  ward: "",
  save: false,
});
const deliveryStatus = computed(() => validateDelivery(form,!v2));
const deliveryProgress = computed(
  () => 3 - Object.keys(deliveryStatus.value).length,
);
// V1 checks delivery in one step. Use the same validator as submit(),
// so invalid but non-empty fields are also surfaced before confirmation.
const deliveryNeedsAttention = computed(() => !v2 && deliveryProgress.value < 3);
const deliveryLabels: Record<keyof DeliveryFields, string> = {
  name: "họ tên người nhận",
  phone: "số điện thoại",
  street: "địa chỉ nhận hàng",
};
const missingDelivery = computed(() =>
  (["name", "phone", "street"] as const)
    .filter((field) => !!deliveryStatus.value[field])
    .map((field) => deliveryLabels[field])
    .join(", "),
);
watch(
  () => [form.name, form.phone, form.street],
  () => {
    if (customer.connected.value) saveDeliveryDraft(form);
  },
  { flush: "sync" },
);
const fieldErrors = ref<DeliveryErrors>({});
const voucher = ref(usePrepaid.value ? "" : checkoutDraft.voucher ?? checkoutState.coupon?.code ?? "");
const voucherMode = ref(usePrepaid.value ? "none" : checkoutDraft.voucherMode ?? (voucher.value ? "manual" : "auto"));
if (usePrepaid.value) {
  checkoutDraft.voucherMode = "none";
  checkoutDraft.voucher = null;
  delete checkoutDraft.sellerVouchers;
  sellerVoucherInput.value = Object.create(null);
}
if (voucherMode.value !== "manual") voucher.value = "";
const appliedCode = ref(normalizeVoucher(voucher.value));
let reflectingQuote = false;
function setVoucherMode(mode: "auto"|"manual"|"none", code = "") {
  voucherMode.value = mode;
  checkoutDraft.voucherMode = mode;
  checkoutDraft.voucher = mode === "manual" ? code : null;
}
const voucherDirty = computed(
  () => (acceptsDopVoucher.value && normalizeVoucher(voucher.value) !== appliedCode.value) || sellerVoucherDirty.value,
);
const savedCodes = computed(() =>
  usableSavedCodes.value.filter((code) => code !== appliedCode.value),
);
const serverQuote = ref<customer.Quote | null>(null);
const lastConfirmedQuote = ref<{ signature: string; quote: customer.Quote } | null>(null);
const displayedQuote = computed(() =>
  serverQuote.value ??
  ((!v2 || v3) && !usePrepaid.value && lastConfirmedQuote.value?.signature === signature.value &&
    (sellerVoucherError.value || (!quoteFailure.value && (voucherDirty.value || quoteBusy.value)))
    ? lastConfirmedQuote.value.quote
    : null),
);
const voucherRejected = ref(false);
const linePricesUnverified = computed(() =>
  !v2 && !!serverQuote.value && serverQuote.value.subtotal !== totals.value.subtotal,
);
const giftRefreshPending = ref(false);
const quoteBusy = ref(false),
  quoteFailure = ref(""),
  failure = ref(""),
  addressFailure = ref(""),
  submitting = ref(false);
// The quote is shared by all checkout controls, but only the initiating action
// should show progress. An automatic refresh must not impersonate a voucher click.
type QuoteIntent =
  | { kind: "refresh" | "total" | "dop" | "remove-dop" | "auto" | "seller-check" | "prepaid" }
  | { kind: "saved-dop" | "recommended-dop"; code: string }
  | { kind: "seller-select"; storeId: string; code: string };
const quoteIntent = ref<QuoteIntent | null>(null);
const quoteAction = (kind: QuoteIntent["kind"]) => quoteBusy.value && quoteIntent.value?.kind === kind;
const savedQuoteAction = (code: string) => quoteBusy.value && quoteIntent.value?.kind === "saved-dop" && quoteIntent.value.code === code;
const sellerQuoteAction = (storeId: string) => quoteBusy.value && quoteIntent.value?.kind === "seller-select" && quoteIntent.value.storeId === storeId ? quoteIntent.value.code : undefined;
const quoteControlsLocked = computed(() => !online.value || reconnecting.value || quoteBusy.value || submitting.value || reviewRequired.value);
const visibleRecommendationQuote = computed(() => !v2 && quoteAction("recommended-dop") ? lastConfirmedQuote.value?.quote : serverQuote.value);
let quoteSequence = 0;
let activeQuoteKey = "";
const savedAddresses = ref<
  { id: string; recipient: string; phone: string; address: string }[]
>([]);
const addressId = ref("");
const addressLoading = ref(false);
const savedAddressOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const row of savedAddresses.value) {
    const key = row.address.trim();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return savedAddresses.value.map((address) => {
    const sharedAddress = (counts.get(address.address.trim()) ?? 0) > 1;
    const phoneSuffix = address.phone.replace(/\D/g, "").slice(-4);
    return {
      value: address.id,
      label: sharedAddress
        ? [address.address, address.recipient, phoneSuffix ? `•••• ${phoneSuffix}` : ""].filter(Boolean).join(" · ")
        : address.address,
    };
  });
});
const savedAddressSelectOptions = computed(() => [
  { value: "", label: "Nhập địa chỉ mới" },
  ...savedAddressOptions.value,
]);
const sellerOrderById = computed(() => {
  const map = new Map<string, NonNullable<customer.Quote["sellerOrders"]>[number]>();
  for (const part of serverQuote.value?.sellerOrders ?? []) {
    if (part.partnerStoreId) map.set(part.partnerStoreId, part);
  }
  return map;
});
const touched = new Set<keyof DeliveryFields>();
const signature = computed(() =>
  JSON.stringify(
    selected.value.map((i) => [
      i.id,
      i.qty,
      i.unitPrice ?? i.product.price,
      cartQtyById.value.get(i.id),
      i.stock,
      ...(sellerCommerce ? [productSeller(i.product).storeId] : []),
    ]),
  ),
);
const fingerprint = computed(() =>
  checkoutFingerprint(form, acceptsDopVoucher.value ? appliedCode.value : "", hasPartner.value
    ? JSON.stringify([signature.value, appliedSellerVouchers.value, supportsPrepaid ? usePrepaid.value : null])
    : supportsPrepaid ? JSON.stringify([signature.value, usePrepaid.value]) : signature.value),
);
const retryAllowed = computed(() =>
  canRetryCheckout(checkoutDraft.attempt, fingerprint.value, v2 ? undefined : serverQuote.value ?? undefined),
);
const checkExistingOrder = computed(() =>
  !v2 && !!checkoutDraft.attempt && !retryAllowed.value && !submitting.value,
);
const appliedPrepaid = computed(() => serverQuote.value?.prepaid?.applied ?? 0);
const prepaidFullyCovers = computed(() => appliedPrepaid.value > 0 && serverQuote.value?.amountDue === 0);
const totalAmount = computed(() => serverQuote.value?.amountDue ?? serverQuote.value?.total ?? totals.value.subtotal);
const displayedAmount = computed(() => displayedQuote.value?.amountDue ?? displayedQuote.value?.total ?? totals.value.subtotal);
const totalLabel = computed(() => serverQuote.value
  ? appliedPrepaid.value > 0 ? (prepaidFullyCovers.value ? "Không thu COD" : "COD khi nhận hàng") : "Tổng thanh toán"
  : displayedQuote.value ? "Báo giá gần nhất" : selectedUnavailable.value.length ? "Tạm tính phần còn hàng" : "Tạm tính");
const previousPayment = ref<{ due: number; prepaid: number } | null>(null);
const priceReviewNotice = ref<HTMLElement | null>(null);
const recovery = ref<"checking" | "failed" | "retry" | "ready">(v2 ? "ready" : "checking");
const recoveryKey = ref("");
// A committed-but-unacknowledged purchase may already have emptied the
// basket. Do not replace its recovery action with an ordinary empty state.
const emptyPendingRecovery = computed(() => !v2 && !selected.value.length &&
  (!!checkoutDraft.attempt || (recovery.value === "retry" && !!recoveryKey.value)));

let recoveryEpoch = 0;
let needsReconciliation = false;
let checkoutAlive = true;
onUnmounted(() => { recoveryEpoch++; checkoutAlive = false; });
async function reconcileCheckout(force = needsReconciliation || !!checkoutDraft.attempt) {
  if (force) needsReconciliation = true;
  if (!online.value) { recovery.value = "failed"; return; }
  const epoch = ++recoveryEpoch;
  recoveryKey.value = "";
  recovery.value = "checking";
  if (!customer.connected.value) return;
  if (!customer.checkoutOwner.value) await customer.refreshProfile();
  if (epoch !== recoveryEpoch || !customer.connected.value) return;
  const owner = customer.checkoutOwner.value;
  if (!owner) { recovery.value = "failed"; return; }
  const key = pendingCheckout(owner) ?? checkoutDraft.attempt?.key;
  if (!key) { needsReconciliation = false; recovery.value = "ready"; return; }
  const rows = await findServerOrder({checkoutKey:key});
  if (epoch !== recoveryEpoch || !customer.connected.value || owner !== customer.checkoutOwner.value) return;
  if (!rows) { recovery.value = "failed"; return; }
  const existing = rows.find(row => row.checkoutKey === key);
  if (existing && !v2 && !isCheckoutReceipt(existing, key)) { recovery.value = "failed"; return; }
  if (!existing) {
    if (force) {
      // No committed order is visible yet. Re-read the current basket before
      // allowing another explicit review; a late server commit is still
      // possible, so keep the same opaque key for every subsequent submit.
      try {
        await reloadRemoteCart();
      } catch {
        if (epoch === recoveryEpoch && owner === customer.checkoutOwner.value)
          recovery.value = "failed";
        return;
      }
      if (epoch !== recoveryEpoch || !customer.connected.value || owner !== customer.checkoutOwner.value) return;
      checkoutDraft.attempt = null;
      markCheckout(owner, key);
    }
    needsReconciliation = false;
    recoveryKey.value = key;
    recovery.value = "retry";
    if (force && !submitting.value && !voucherDirty.value) void preview();
    return;
  }
  try {
    await reloadRemoteCart();
    if (epoch !== recoveryEpoch || !customer.connected.value || owner !== customer.checkoutOwner.value) return;
    // Keep the opaque marker until the order route is committed. An immediate
    // reload during reconciliation must still be able to find the exact receipt.
    await router.replace({name: "orders", query: {order: existing.id, ...(existing.status === "cancelled" ? {recovered: "1"} : {created: "1"})}});
    if (owner !== customer.checkoutOwner.value || router.currentRoute.value.name !== "orders" ||
        router.currentRoute.value.query.order !== existing.id) return;
    needsReconciliation = false;
    finishCheckout(owner, key);
    if (!checkoutDraft.attempt || checkoutDraft.attempt.key === key) clearCheckoutDraft();
    checkoutState.coupon = null;
    voucherWalletChanged();
  } catch { if (epoch === recoveryEpoch && owner === customer.checkoutOwner.value) recovery.value = "failed"; }
}
if (!v2) watch(customer.connected, () => reconcileCheckout(), {immediate: true});
const canOrder = computed(
  () =>
    online.value && !reconnecting.value &&
    (recovery.value === "ready" || recovery.value === "retry") &&
    personalCartStatus.value === "ready" &&
    retryAllowed.value &&
    !voucherDirty.value &&
    !giftRefreshPending.value &&
    !quoteFailure.value &&
    selected.value.length > 0 &&
    !reviewRequired.value &&
    !submitting.value &&
    !customer.busy.value &&
    !!serverQuote.value && !quoteBusy.value && (!usePrepaid.value||appliedPrepaid.value>0),
);
const priceReady = computed(
  () =>
    !voucherDirty.value &&
    !quoteFailure.value &&
    !reviewRequired.value &&
    !!serverQuote.value,
);
function chooseAddress() {
  const a = savedAddresses.value.find((x) => x.id === addressId.value);
  if (a) {
    Object.assign(form, {
      name: a.recipient,
      phone: a.phone,
      street: a.address,
    });
    fieldErrors.value = {};
    touched.clear();
  }
}
async function selectSavedAddress(id: string) {
  addressId.value = id;
  if (id) {
    chooseAddress();
    return;
  }
  Object.assign(form, { name: "", phone: "", street: "" });
  fieldErrors.value = {};
  touched.clear();
  await nextTick();
  document.getElementById("chk-name")?.focus();
}
watch(
  savedAddresses,
  (rows) => {
    // A restored in-memory draft may already match a saved address. Never overwrite it.
    if (!addressId.value)
      addressId.value =
        rows.find((a) => deliveryMatchesAddress(form, a))?.id ?? "";
  },
  { immediate: true },
);
watch(
  () => [form.name, form.phone, form.street],
  () => {
    const a = savedAddresses.value.find((x) => x.id === addressId.value);
    if (a && !deliveryMatchesAddress(form, a)) addressId.value = "";
  },
);
async function loadSavedAddresses() {
  if (addressLoading.value) return;
  addressLoading.value = true;
  try {
    savedAddresses.value = await customer.request<typeof savedAddresses.value>("/commerce/addresses");
    addressFailure.value = "";
  } catch {
    addressFailure.value = "Chưa tải được địa chỉ đã lưu. Bạn vẫn có thể nhập địa chỉ mới.";
  } finally {
    addressLoading.value = false;
  }
}
async function retrySavedAddresses() {
  if (!online.value || reconnecting.value) return;
  const trigger = document.activeElement;
  await loadSavedAddresses();
  await nextTick();
  if (!addressFailure.value && (document.activeElement === trigger || document.activeElement === document.body)) {
    document.getElementById(savedAddresses.value.length ? "checkout-saved-address" : "chk-street")?.focus();
  }
}
void loadSavedAddresses();
let quoteAbort: AbortController | null = null;
let refreshingQuoteCart = false;
type PendingQuoteRead = { code: string; sellers: Record<string,string>; intent: QuoteIntent; signature: string; choice: string; owner: string | null };
const giftQuoteChoice = () => JSON.stringify([usePrepaid.value, voucherMode.value, normalizeVoucher(voucher.value),
  Object.entries(typedSellerVouchers.value).sort(([a],[b])=>a.localeCompare(b))]);
let activeQuoteRead: PendingQuoteRead | null = null;
let pendingGiftRead: PendingQuoteRead | null = null;
let giftRefreshTimer: ReturnType<typeof setTimeout> | undefined;
let giftRefreshOwner: string | null = null;
let giftReviewAnchor: { owner: string; signature: string; choice: string; due: number; prepaid: number } | null = null;

function invalidateQuote() {
  quoteSequence++;
  quoteAbort?.abort();
  quoteAbort = null;
  activeQuoteKey = "";
  activeQuoteRead = null;
  serverQuote.value = null;
  quoteBusy.value = false;
  quoteIntent.value = null;
  quoteFailure.value = "";
  voucherRejected.value = false;
}
async function refreshChangedCart(message: string) {
  const owner = customer.checkoutOwner.value;
  lastConfirmedQuote.value = null;
  refreshingQuoteCart = true;
  try { await reloadRemoteCart(); } catch { /* CartReadNotice owns the retry. */ }
  finally { refreshingQuoteCart = false; }
  if (checkoutAlive && customer.connected.value && owner === customer.checkoutOwner.value)
    quoteFailure.value = message;
}
async function preview(requestedCode = appliedCode.value, sellerVoucherCodes = appliedSellerVouchers.value, intent: QuoteIntent = { kind: "refresh" }) {
  const usingCard = supportsPrepaid && usePrepaid.value;
  const automatic = !usingCard && acceptsDopVoucher.value && voucherMode.value === "auto";
  const code = !usingCard && acceptsDopVoucher.value && !automatic ? requestedCode : "";
  if (usingCard) sellerVoucherCodes = {};
  if (
    !online.value || reconnecting.value || personalCartStatus.value !== "ready" ||
    refreshingQuoteCart ||
    !selected.value.length ||
    reviewRequired.value ||
    submitting.value ||
    (!v2 && giftRefreshPending.value && (checkoutDraft.attempt || needsReconciliation ||
      recovery.value === "checking" || recovery.value === "failed"))
  )
    return;
  const prepaid = supportsPrepaid ? usePrepaid.value : undefined;
  const key = JSON.stringify([signature.value, code, automatic, sellerVoucherCodes, prepaid]);
  if (quoteBusy.value && activeQuoteKey === key) return;
  quoteAbort?.abort();
  const controller = new AbortController();
  quoteAbort = controller;
  activeQuoteKey = key;
  activeQuoteRead = { code: requestedCode, sellers: { ...sellerVoucherCodes }, intent, signature: signature.value, choice: giftQuoteChoice(), owner: customer.checkoutOwner.value };
  if (!v2 && giftRefreshPending.value && giftRefreshOwner === customer.checkoutOwner.value) {
    giftRefreshPending.value = false;
    pendingGiftRead = null;
  }
  const seq = ++quoteSequence;
  const ids = selected.value.map((i) => i.id);
  serverQuote.value = null;
  quoteFailure.value = "";
  voucherRejected.value = false;
  sellerVoucherError.value=null;
  quoteIntent.value = intent;
  quoteBusy.value = true;
  try {
    const result = await customer.request<customer.Quote>(
      "/commerce/quote",
      "POST",
      { productIds: ids, code: code || undefined, autoVoucher: automatic, includeVoucherRecommendation: __STOREFRONT_DESIGN__ === "v1" && automatic,
        ...(Object.keys(sellerVoucherCodes).length ? {sellerVoucherCodes} : {}),
        ...(prepaid === undefined ? {} : {usePrepaid: prepaid}) },
      controller.signal,
    );
    if (seq === quoteSequence) {
      if (!v2 && !isCheckoutQuote(result)) {
        quoteFailure.value = "Chưa nhận được báo giá đầy đủ. Hãy kiểm tra lại tổng tiền.";
        return;
      }
      // Matching totals alone do not prove the selected quantities and unit prices match.
      const quoteCartLineById = Array.isArray(result.cartLines)
        ? new Map(result.cartLines.filter((item) => item?.id).map((item) => [item.id, item]))
        : null;
      if (!v2 && result.cartLines !== undefined &&
        (!quoteCartLineById || result.cartLines.length !== selected.value.length ||
          selected.value.some(row => {
            const line = quoteCartLineById.get(row.id);
            return !line || line.quantity !== row.qty || line.unitPrice !== row.unitPrice ||
              (line.unitName !== undefined && line.unitName !== (row.unitName ?? "")) ||
              (line.unitMultiplier !== undefined && line.unitMultiplier !== row.unitMultiplier);
          }))) {
        await refreshChangedCart("Giỏ hàng vừa thay đổi. Kiểm tra lại sản phẩm và tổng tiền.");
        return;
      }
      if (hasPartner.value && !hasMatchingSellerBreakdown(result, sellerGroups.value.map(group => group.storeId))) {
        quoteFailure.value = "Chưa xác nhận được tổng tiền theo từng bên bán. Chưa thể đặt đơn có gian hàng liên kết.";
        return;
      }
      // Do not show a tender a mixed-basket quote could not independently reconcile.
      const reviewedPrepaid = readPrepaidQuote(result);
      if ((result.prepaid !== undefined || result.amountDue !== undefined) && !reviewedPrepaid) {
        quoteFailure.value = "Chưa xác nhận được số tiền thanh toán bằng thẻ. Hãy kiểm tra lại.";
        return;
      }
      serverQuote.value = result;
      lastConfirmedQuote.value = { signature: signature.value, quote: result };
      prepaidOffer.value = reviewedPrepaid ?? undefined;
      if (!v2 && giftReviewAnchor) {
        const anchor = giftReviewAnchor;
        giftReviewAnchor = null;
        if (anchor.owner === customer.checkoutOwner.value && anchor.signature === signature.value &&
            anchor.choice === giftQuoteChoice() &&
            (anchor.due !== (result.amountDue ?? result.total) || anchor.prepaid !== (reviewedPrepaid?.applied ?? 0))) {
          previousPayment.value ??= { due: anchor.due, prepaid: anchor.prepaid };
        }
      }
      if (acceptsDopVoucher.value) {
        appliedCode.value = result.appliedVoucherCode ?? code;
        reflectingQuote = true;
        voucher.value = appliedCode.value;
        reflectingQuote = false;
      }
      if (Object.keys(sellerVoucherCodes).length) checkoutDraft.sellerVouchers = sellerVoucherCodes;
      else delete checkoutDraft.sellerVouchers;
    }
  } catch (e) {
    if (seq !== quoteSequence) return;
    const error = e as {status?: number; reason?: string; customerMessage?: string;sellerStoreId?:string};
    voucherRejected.value = Boolean(code && !error.sellerStoreId && error.reason?.startsWith("VOUCHER_"));
    if(error.sellerStoreId&&error.reason?.startsWith("VOUCHER_"))sellerVoucherError.value={storeId:error.sellerStoreId,message:error.customerMessage||"Mã này không còn áp dụng được."};
    if(error.reason?.startsWith("VOUCHER_")) void loadSavedVouchers();
    // Server stock/selection conflicts can invalidate the visible basket.
    // Refresh once and wait for explicit review, rather than repeatedly
    // quoting the same stale selection or silently removing checked rows.
    if (!v2 && error.status === 409 && (!error.reason ||
      ["INSUFFICIENT_STOCK", "PRODUCT_UNAVAILABLE", "STORE_CLOSED"].includes(error.reason))) {
      await refreshChangedCart(error.customerMessage || "Giỏ hàng vừa thay đổi. Kiểm tra lại sản phẩm và tổng tiền.");
      return;
    }
    if (!v2 && (!error.status || error.status >= 500)) {
      quoteFailure.value = "Chưa kết nối được để kiểm tra tổng tiền. Vui lòng thử lại.";
    } else if (error.customerMessage) {
      quoteFailure.value = error.customerMessage;
    } else if (code && error.status === 400 && voucherIssue(code)) {
      quoteFailure.value = `Mã ${code} · ${voucherIssue(code)}. Hãy xóa mã hoặc chọn mã khác.`;
    } else {
      quoteFailure.value = error.customerMessage || (code || Object.keys(sellerVoucherCodes).length
        ? "Chưa áp dụng được mã ưu đãi. Kiểm tra mã hoặc xóa mã và thử lại."
         : "Chưa tính được tổng tiền. Vui lòng thử lại.");
    }
  } finally {
    if (quoteAbort === controller) quoteAbort = null;
    if (seq === quoteSequence) {
      quoteBusy.value = false;
      quoteIntent.value = null;
      activeQuoteKey = "";
      activeQuoteRead = null;
      if(!v2&&!defaultGiftConsidered&&serverQuote.value&&prepaidOffer.value&&customer.checkoutOwner.value){
        // Only a fresh authoritative quote may choose the initial tender.
        defaultGiftConsidered=true;
        if(checkoutDraft.usePrepaid===undefined&&voucherMode.value==='auto'&&!voucherDirty.value&&
          !Object.keys(sellerVoucherInput.value).length&&!Object.keys(appliedSellerVouchers.value).length&&
          !checkoutDraft.attempt&&!reviewSnapshot.value&&!quoteFailure.value&&
          prepaidOffer.value.balance>0&&(serverQuote.value.giftPossible??prepaidOffer.value.eligible>0))
          selectPrepaid(true);
      }
    }
  }
}
// Account-scoped Gift invalidation. It is a read-only signal, never an
// authorization to submit/retry a purchase. Reuse the existing quote sequence,
// cancel an older read and reconcile an uncertain checkout before quoting again.
function queueGiftRefresh() {
  const owner = customer.checkoutOwner.value;
  if (v2 || !supportsPrepaid || !checkoutAlive || !owner || !customer.connected.value) return;
  if (giftRefreshOwner !== owner) {
    giftReviewAnchor = null;
    pendingGiftRead = null;
  }
  giftRefreshOwner = owner;
  const stableRead = !activeQuoteRead || ["refresh", "total"].includes(activeQuoteRead.intent.kind);
  const before = serverQuote.value ??
    (stableRead && lastConfirmedQuote.value?.signature === signature.value ? lastConfirmedQuote.value.quote : null);
  if (!giftReviewAnchor && before) {
    giftReviewAnchor = { owner, signature: signature.value, choice: giftQuoteChoice(),
      due: before.amountDue ?? before.total, prepaid: before.prepaid?.applied ?? 0 };
  }
  if (activeQuoteRead) pendingGiftRead = activeQuoteRead;
  giftRefreshPending.value = true;
  prepaidOffer.value = undefined;
  lastConfirmedQuote.value = null;
  invalidateQuote();
  scheduleGiftRefresh();
}
function scheduleGiftRefresh() {
  if (v2 || !giftRefreshPending.value || giftRefreshTimer || !checkoutAlive) return;
  giftRefreshTimer = setTimeout(() => {
    giftRefreshTimer = undefined;
    void drainGiftRefresh();
  }, 0);
}
async function drainGiftRefresh() {
  const owner = customer.checkoutOwner.value;
  if (!giftRefreshPending.value || !checkoutAlive || !owner || giftRefreshOwner !== owner ||
      !customer.connected.value || !online.value || reconnecting.value || submitting.value ||
      customer.busy.value || recovery.value === "checking" || recovery.value === "failed" ||
      personalCartStatus.value !== "ready" || reviewRequired.value || !selected.value.length) return;
  // An event must not race the existing order recovery (including a user
  // reloading immediately after loss of the write response). The existing
  // reconnect/explicit recovery owns that key; its successful read or a
  // definitive rejection releases the pending Gift refresh.
  if (checkoutDraft.attempt || needsReconciliation) return;
  const saved = pendingGiftRead;
  // A voucher form deliberately left unsubmitted is not applied by an event.
  // If the event interrupted a user-started read, repeat only that read.
  if (saved && saved.owner === owner && saved.signature === signature.value && saved.choice === giftQuoteChoice()) {
    await preview(saved.code, saved.sellers, saved.intent);
  } else if (!voucherDirty.value) {
    await preview();
  }
}

let connectivityEpoch = 0;
let connectionRecoveryPending = false;
async function restoreConnection() {
  const epoch = ++connectivityEpoch;
  if (!online.value) {
    if (!v2) queueGiftRefresh();
    invalidateQuote();
    reconnecting.value = false;
    return;
  }
  invalidateQuote();
  if (submitting.value) { connectionRecoveryPending = true; return; }
  connectionRecoveryPending = false;
  reconnecting.value = true;
  try {
    if (checkoutDraft.attempt || needsReconciliation || recovery.value === "failed") {
      await reconcileCheckout(true);
    } else {
      await reloadRemoteCart();
    }
  } catch {
    if (epoch === connectivityEpoch) quoteFailure.value = "Chưa đồng bộ được giỏ hàng. Hãy kiểm tra lại.";
    return;
  } finally {
    if (epoch === connectivityEpoch) reconnecting.value = false;
  }
  if (epoch !== connectivityEpoch || !checkoutAlive || !online.value ||
      (recovery.value !== "ready" && recovery.value !== "retry")) return;
  if (!voucherDirty.value) await preview();
}
if (!v2) watch(online, () => { void restoreConnection(); }, {flush:"sync"});
if (!v2) {
  const stopGiftEvents = customer.subscribeCustomerCommerce(kind => {
    if (kind === "customer-prepaid" ||
        (kind === "customer-resync" && (serverQuote.value || quoteBusy.value || prepaidOffer.value || giftRefreshPending.value)))
      queueGiftRefresh();
  });
  watch([online, reconnecting, personalCartStatus, reviewRequired, submitting, customer.busy, recovery, voucherDirty,
    giftRefreshPending], scheduleGiftRefresh);
  watch(customer.checkoutOwner, (owner, previous) => {
    if (owner === previous) return;
    clearTimeout(giftRefreshTimer);
    giftRefreshTimer = undefined;
    giftRefreshOwner = null;
    giftRefreshPending.value = false;
    pendingGiftRead = null;
    giftReviewAnchor = null;
    if (previous) {
      prepaidOffer.value = undefined;
      lastConfirmedQuote.value = null;
      previousPayment.value = null;
      invalidateQuote();
    }
  }, { flush: "sync" });
  onUnmounted(() => {
    stopGiftEvents();
    clearTimeout(giftRefreshTimer);
    giftRefreshPending.value = false;
    pendingGiftRead = null;
    giftReviewAnchor = null;
  });
}
function selectPrepaid(enabled: boolean) {
  if (!online.value || reconnecting.value || !supportsPrepaid || submitting.value || quoteBusy.value || checkoutDraft.attempt || enabled === usePrepaid.value) return;
  giftReviewAnchor = null;
  usePrepaid.value = enabled;
  checkoutDraft.usePrepaid = enabled;
  // Selecting Gift replaces voucher selection, rather than adding a second discount.
  setVoucherMode(enabled ? "none" : "auto");
  reflectingQuote = true;
  voucher.value = "";
  appliedCode.value = "";
  sellerVoucherInput.value = Object.create(null);
  reflectingQuote = false;
  delete checkoutDraft.sellerVouchers;
  checkoutState.coupon = null;
  lastConfirmedQuote.value = null;
  invalidateQuote();
  void preview(appliedCode.value, appliedSellerVouchers.value, { kind: "prepaid" });
}
function changePrepaid(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  selectPrepaid(input.checked);
  input.checked = usePrepaid.value;
}
// In a cold offline reload the owner may only become known after the
// checkout component mounted. Restore the per-tab voucher choices after
// profile reconciliation, then obtain a fresh quote; never restore totals.
if(!v2)watch(customer.checkoutOwner,(owner,previous)=>{
  if(!owner||previous)return;
  defaultGiftConsidered=false;
  usePrepaid.value=checkoutDraft.usePrepaid===true;
  reflectingQuote=true;
  voucherMode.value=usePrepaid.value?'none':checkoutDraft.voucherMode??'auto';
  voucher.value=voucherMode.value==='manual'?checkoutDraft.voucher??'':'';
  appliedCode.value=normalizeVoucher(voucher.value);
  sellerVoucherInput.value=Object.assign(Object.create(null),checkoutDraft.sellerVouchers);
  reflectingQuote=false;
  invalidateQuote();
  void reconcileCheckout();
  if(selected.value.length&&!voucherDirty.value)void preview();
});
watch(
  [signature, personalCartStatus, reviewRequired],
  ([nextSignature], previous) => {
    if (previous && previous[0] !== nextSignature) prepaidOffer.value = undefined;
    invalidateQuote();
    if (selected.value.length && !voucherDirty.value)
      void preview();
  },
  { immediate: true },
);
watch(
  () => normalizeVoucher(voucher.value),
  (code) => {
    if (reflectingQuote || usePrepaid.value) return;
    setVoucherMode(code ? "manual" : "none", code);
    invalidateQuote();
    if (!voucherDirty.value) void preview(code);
  },
  { flush: "sync" },
);
watch(() => JSON.stringify(v2 ? typedSellerVouchers.value
  : selectedSellerVoucherCodes(Object.keys(sellerVoucherInput.value), sellerVoucherInput.value)), () => {
  if (!v2 && reflectingQuote) return;
  invalidateQuote();
  if (!voucherDirty.value) void preview();
}, { flush: v2 ? "pre" : "sync" });
async function selectSellerVoucher(storeId:string,code:string){
  if(!online.value||reconnecting.value||usePrepaid.value||submitting.value||quoteBusy.value||reviewRequired.value)return;
  if (!v2) reflectingQuote = true;
  sellerVoucherInput.value[storeId]=code;
  if (!v2) reflectingQuote = false;
  sellerVoucherError.value=null;
  // V1 enters the pending state synchronously, before another click/Enter
  // can trigger a second request. Don't let the input watcher start a quote.
  if (v2) await nextTick();
  await preview(appliedCode.value,typedSellerVouchers.value,{kind:"seller-select",storeId,code});
}
function applySellerVouchers(event?: KeyboardEvent) {
  if (event?.isComposing) return;
  event?.preventDefault();
  if (!online.value || reconnecting.value || usePrepaid.value || submitting.value || quoteBusy.value || reviewRequired.value || (!v2 && !sellerVoucherDirty.value)) return;
  void preview(appliedCode.value, typedSellerVouchers.value, { kind: "seller-check" });
}
onUnmounted(() => {
  quoteSequence++;
  quoteAbort?.abort();
  quoteAbort = null;
});
watch([quoteFailure,sellerVoucherError,serverQuote],([error,seller,quote])=>{
  if(error||seller||quote?.voucherRecommendation?.requiresConfirmation)voucherPanelOpen.value=true;
});
async function applyVoucher(savedCode?: string, recommendation = false) {
  if (usePrepaid.value || quoteControlsLocked.value) return;
  const trigger = document.activeElement;
  const code = normalizeVoucher(savedCode ?? voucher.value);
  if (!v2) reflectingQuote = true;
  voucher.value = code;
  setVoucherMode(code ? "manual" : "none", code);
  if (!v2) reflectingQuote = false;
  if (v2) await nextTick();
  await preview(code, appliedSellerVouchers.value, savedCode === undefined ? { kind: "dop" } : { kind: recommendation ? "recommended-dop" : "saved-dop", code });
  if (!v2 && quoteFailure.value && (document.activeElement === trigger || document.activeElement === document.body)) {
    await nextTick();
    document.getElementById("checkout-quote-error")?.scrollIntoView({ block: "center", behavior: "instant" });
    document.getElementById("checkout-voucher")?.focus({ preventScroll: true });
  }
}
async function useSaved(code: string, recommendation = false) {
  if (usePrepaid.value || (!v2 && quoteControlsLocked.value)) return;
  if (!v2) { await applyVoucher(code,recommendation); return; }
  voucher.value = code;
  await nextTick();
  void applyVoucher();
}
async function removeVoucher() {
  if (!v2 && (!online.value || reconnecting.value || quoteBusy.value || submitting.value)) return;
  setVoucherMode("none");
  reflectingQuote = true;
  voucher.value = "";
  appliedCode.value = "";
  reflectingQuote = false;
  invalidateQuote();
  await preview("", appliedSellerVouchers.value, { kind: "remove-dop" });
}
async function restoreAutomaticVoucher() {
  if (usePrepaid.value || (!v2 && quoteControlsLocked.value)) return;
  setVoucherMode("auto");
  reflectingQuote = true;
  voucher.value = "";
  appliedCode.value = "";
  reflectingQuote = false;
  invalidateQuote();
  await preview("", appliedSellerVouchers.value, { kind: "auto" });
}
function retryQuote() {
  if (quoteControlsLocked.value || voucherDirty.value) return;
  void preview(appliedCode.value, appliedSellerVouchers.value, { kind: "total" });
}
function validateField(field: keyof DeliveryFields) {
  touched.add(field);
  const error = validateDelivery(form,!v2)[field];
  if (error) fieldErrors.value[field] = error;
  else delete fieldErrors.value[field];
}
function updateField(field: keyof DeliveryFields) {
  if (touched.has(field)) validateField(field);
}
function focusNext(event: KeyboardEvent, field: keyof DeliveryFields) {
  if (event.isComposing) return;
  event.preventDefault();
  document.getElementById("chk-" + field)?.focus();
}
function applyVoucherFromKeyboard(event: KeyboardEvent) {
  if (event.isComposing) return;
  event.preventDefault();
  void applyVoucher();
}
async function focusDeliveryField(field = firstInvalidDeliveryField(form,!v2)) {
  if (!field) return;
  deliveryPanelOpen.value=true;
  validateField(field);
  await nextTick();
  document.getElementById("chk-" + field)?.focus();
}
async function editCheckout() {
  reviewSnapshot.value = null;
  await nextTick();
  reviewButton.value?.focus();
}
async function acknowledgePriceChange() {
  if (!canOrder.value) return;
  previousPayment.value = null;
  await nextTick();
  reviewButton.value?.focus();
}
watch([fingerprint, serverQuote, submitting], ([nextFingerprint, quote, busy]) => {
  if (busy || !reviewSnapshot.value) return;
  if (reviewSnapshot.value.fingerprint !== nextFingerprint || reviewSnapshot.value.quote !== quote) {
    reviewSnapshot.value = null;
    if (!failure.value) failure.value = "Đơn hàng vừa thay đổi. Kiểm tra lại trước khi xác nhận.";
  }
});
async function submit() {
  if (!canOrder.value || !serverQuote.value || previousPayment.value !== null) return;
  fieldErrors.value = validateDelivery(form,!v2);
  failure.value = "";
  const first = firstInvalidDeliveryField(form,!v2);
  if (first) {
    for (const field of Object.keys(
      fieldErrors.value,
    ) as (keyof DeliveryFields)[])
      touched.add(field);
    await focusDeliveryField(first);
    return;
  }
  if (v2) {
    const reviewed = reviewSnapshot.value;
    if (!reviewed || reviewed.fingerprint !== fingerprint.value || reviewed.quote !== serverQuote.value) {
      reviewSnapshot.value = { fingerprint: fingerprint.value, quote: serverQuote.value };
      await nextTick();
      reviewTitle.value?.focus();
      return;
    }
  }
  submitting.value = true;
  customer.busy.value = true;
  const previousAttempt = checkoutDraft.attempt;
  const recoveredKey = recoveryKey.value;
  const attempt = previousAttempt ?? {
    key: recoveredKey || createId(),
    fingerprint: fingerprint.value,
    expectedTotal: serverQuote.value.total,
    reviewToken: serverQuote.value.reviewToken,
    ...(supportsPrepaid && serverQuote.value.prepaid && serverQuote.value.amountDue !== undefined ? {
      prepaid: {
        usePrepaid: usePrepaid.value,
        expectedPrepaidAmount: serverQuote.value.prepaid.applied,
        expectedAmountDue: serverQuote.value.amountDue,
      },
    } : {}),
  };
  const owner = customer.checkoutOwner.value;
  const submittedPayment = { due: totalAmount.value, prepaid: appliedPrepaid.value };
  async function refreshRejectedQuote(error: unknown) {
    if (!voucherDirty.value) await preview();
    // A serialization conflict may return a plain 409 even when only the voucher or Gift debit changed.
    if (!v2 && ((error as {reason?:string})?.reason === "CHECKOUT_REVIEW_REQUIRED" ||
      (serverQuote.value && !canRetryCheckout(attempt, fingerprint.value, serverQuote.value))))
      previousPayment.value = submittedPayment;
  }
  if (!v2) markCheckout(owner, attempt.key);
  recovery.value = "ready";
  recoveryKey.value = "";
  checkoutDraft.attempt = attempt;
  try {
    const order = await customer.request<customer.ServerOrder>(
      "/commerce/checkout",
      "POST",
      {
        key: attempt.key,
        recipient: form.name.trim(),
        phone: !v2 ? normalizeCheckoutPhone(form.phone)! : form.phone.trim(),
        address: form.street.trim(),
        payment: "cod",
        productIds: selected.value.map((i) => i.id),
        code: acceptsDopVoucher.value ? (appliedCode.value || undefined) : undefined,
        ...(Object.keys(appliedSellerVouchers.value).length ? {sellerVoucherCodes: appliedSellerVouchers.value} : {}),
        expectedTotal: attempt.expectedTotal ?? serverQuote.value.total,
        reviewToken: attempt.reviewToken ?? serverQuote.value.reviewToken,
        ...(attempt.prepaid ?? {}),
      },
    );
    if (owner !== customer.checkoutOwner.value && !v2) return;
    if (!v2 && !isCheckoutReceipt(order, attempt.key)) throw Error("Invalid checkout receipt");
    rememberServerOrder(order);
    if (!v2) finishCheckout(owner, attempt.key);
    serverQuote.value = null;
    checkoutState.coupon = null;
    clearCheckoutDraft();
    voucherWalletChanged();
    const fulfilmentCount = sellerCommerce ? order.sellerOrders?.length ?? 0 : 0;
    const cancelled = order.status === "cancelled";
    if (cancelled) actions.showToast("Đơn hàng đã hủy. Không cần thanh toán.", "info");
    else actions.showToast(fulfilmentCount > 1 ? `Đã tạo đơn · ${fulfilmentCount} bên giao` : "Đã đặt hàng thành công");
    // The order is already committed; a cart refresh failure must not offer a duplicate order.
    try {
      await reloadRemoteCart();
    } catch {
      actions.showToast(cancelled ? "Đơn hàng đã hủy. Vui lòng tải lại giỏ hàng." : "Đơn hàng đã được tạo. Vui lòng tải lại giỏ hàng.");
    }
    if (!v2 && owner !== customer.checkoutOwner.value) return;
    void router.push({
      name: "orders",
      query: { order: order.id, ...(cancelled ? {recovered: "1"} : {created: "1"}) },
    });
  } catch (e) {
    // A validation/stock rejection rolls back the server transaction. Network or
    // unexpected errors may have committed it, so retain the original attempt.
    const rejected = e instanceof Error && /^API (400|409)$/.test(e.message);
    if((e as {reason?:string})?.reason?.startsWith("VOUCHER_"))void loadSavedVouchers();
    if (!v2 && owner !== customer.checkoutOwner.value) return;
    if (!v2 && rejected && (previousAttempt || recoveredKey)) {
      // This rejection says nothing about an earlier request with the same
      // key that lost its response. Only order history can identify a commit.
      invalidateQuote();
      await reconcileCheckout(true);
      if (!checkoutAlive || owner !== customer.checkoutOwner.value) return;
      submitting.value = false;
      if (recoveryKey.value === attempt.key) {
        await refreshRejectedQuote(e);
        failure.value = (e as {customerMessage?:string})?.customerMessage ||
          "Chưa tìm thấy đơn trước. Kiểm tra lại giỏ và tổng tiền trước khi thử lại.";
      }
    } else if (rejected && !previousAttempt) {
      // A recovered key may still have an earlier request in flight. Never discard it on rejection.
      if (!v2 && !recoveredKey) finishCheckout(owner, attempt.key);
      if (recoveredKey) { recoveryKey.value = recoveredKey; recovery.value = "retry"; }
      checkoutDraft.attempt = null;
      invalidateQuote();
      await reloadRemoteCart().catch(() => {});
      submitting.value = false;
      await refreshRejectedQuote(e);
      failure.value = (e as {customerMessage?:string})?.customerMessage ||
        "Đơn chưa được tạo. Kiểm tra lại giá và ưu đãi, rồi xác nhận lại.";
    } else
      failure.value =
        "Chưa xác nhận được đơn hàng. Hãy kiểm tra đơn hàng của bạn hoặc thử lại với đúng thông tin ban đầu.";
  } finally {
    submitting.value = false;
    customer.busy.value = false;
    if (!v2 && connectionRecoveryPending && checkoutDraft.attempt && checkoutAlive && online.value) void restoreConnection();
    if (previousPayment.value !== null) {
      await nextTick();
      priceReviewNotice.value?.scrollIntoView({ block: "nearest", behavior: "instant" });
      priceReviewNotice.value?.focus({ preventScroll: true });
    }
  }
}
</script>
<template>
  <main
    id="checkout-view"
    class="commerce-view active purchase-page checkout25"
    :class="{ 'has-purchase-rail': selected.length, 'v2-checkout': v2, 'checkout-v1': !v2 }"
  >
    <div class="container">
      <BreadcrumbTrail v-if="!v2" :parents="[{ label: 'Giỏ hàng', to: '/cart' }]" current="Thanh toán" />
      <PurchasePageHeader
        :step="reviewSnapshot ? 'review' : 'checkout'"
        :review-flow="v2"
        :visible-title="v2"
        kicker="DOP MART · ĐẶT HÀNG"
        title="Thanh toán"
        description="Chốt món yêu thích, nhận hàng tại văn phòng."
      >
        <template #action
          ><RouterLink to="/cart" class="purchase-text-link"
            ><ArrowLeft :size="17" aria-hidden="true" /> Quay lại giỏ
            hàng</RouterLink
          ></template
        >
      </PurchasePageHeader>
      <p v-if="!v2 && !online" class="purchase-note checkout-v1-retry-note" role="status">Mất kết nối mạng. Thông tin đã nhập được giữ lại; giá sẽ được kiểm tra lại khi kết nối trở lại.</p>
      <p v-if="recovery === 'retry'" class="purchase-note checkout-v1-retry-note" role="status">
        <CircleAlert :size="18" aria-hidden="true" />
        <span><strong>Chưa tìm thấy đơn trước.</strong> Hãy kiểm tra thông tin và tổng tiền trước khi xác nhận lại.</span>
      </p>
      <section v-if="recovery === 'checking' || recovery === 'failed' || emptyPendingRecovery" class="purchase-panel checkout-v1-recovery">
        <div role="status">
          <strong>{{ recovery === 'checking' || (emptyPendingRecovery && submitting) ? 'Đang kiểm tra giao dịch trước…' : 'Chưa kiểm tra được giao dịch trước' }}</strong>
          <p v-if="recovery === 'failed'">Hãy kiểm tra lại để tránh đặt trùng.</p>
        </div>
        <DopAsyncButton v-if="!v2" class="purchase-btn purchase-btn-outline" variant="outline"
          :label="recovery==='checking'||submitting?'Đang kiểm tra…':emptyPendingRecovery&&recovery!=='failed'?'Kiểm tra đơn hàng':'Kiểm tra lại'" :reserve-labels="reserveRecoveryLabels" :phase="recovery==='checking'||submitting?'checking':'recovery'" :disabled="!online || reconnecting || submitting" @click="reconcileCheckout(true)"/>
        <button v-else-if="recovery === 'failed'" type="button" class="purchase-btn purchase-btn-outline" @click="reconcileCheckout()">Kiểm tra lại</button>
      </section>
      <CartReadNotice v-else-if="personalCartStatus !== 'ready'"
        :phase="personalCartStatus" :disabled="!online || reconnecting || customer.busy.value" @retry="retryPersonalCart" />
      <EmptyState
        v-else-if="!selected.length"
        class="purchase-panel purchase-empty"
        icon="checkout"
        heading-level="h2"
        :title="selectedUnavailable.length ? 'Món đã chọn không còn khả dụng' : 'Chưa có sản phẩm để thanh toán'"
        :message="selectedUnavailable.length ? 'Quay lại giỏ hàng để cập nhật số lượng hoặc bỏ chọn món đã hết hàng.' : 'Quay lại giỏ hàng để chọn những món bạn muốn đặt.'"
      >
        <template #actions
          ><RouterLink to="/cart" class="purchase-btn purchase-btn-primary"
            >Về giỏ hàng
            <ArrowRight :size="17" aria-hidden="true" /></RouterLink
        ></template>
      </EmptyState>
      <div v-else class="purchase-layout">
        <form
          id="checkout-order-form"
          class="purchase-column"
          :class="{'purchase-panel checkout-v1-workspace': !v2}"
          novalidate
          @keydown.enter="!v2 && preventCheckoutRadioSubmit($event)"
          @submit.prevent="submit"
        >
          <section v-if="reviewSnapshot" class="purchase-panel v2-checkout-review" aria-labelledby="v2-checkout-review-heading">
            <p class="purchase-kicker">BƯỚC 3 · KIỂM TRA ĐƠN</p>
            <h2 id="v2-checkout-review-heading" ref="reviewTitle" tabindex="-1">Kiểm tra đơn hàng</h2>
            <p>Soát lại nơi giao, món đã chọn và tổng tiền. Đơn chỉ được gửi khi bạn xác nhận.</p>
            <dl>
              <div><dt>Người nhận</dt><dd>{{ form.name.trim() }}</dd></div>
              <div><dt>Số điện thoại</dt><dd>{{ form.phone.trim() }}</dd></div>
              <div><dt>Địa chỉ giao</dt><dd>{{ form.street.trim() }}</dd></div>
              <div><dt>Thanh toán</dt><dd>{{ prepaidFullyCovers ? 'Thẻ trả trước · Không thu COD' : appliedPrepaid > 0 ? 'Thẻ trả trước + COD' : 'Khi nhận hàng (COD)' }}</dd></div>
              <template v-if="v3 && reviewVouchers.length">
                <div v-for="part in reviewVouchers" :key="part.partnerStoreId ?? 'dop'">
                  <dt>Voucher {{ part.sellerName }}</dt>
                  <dd>{{ part.voucherCode }} · giảm {{ formatMoney(part.discount) }}</dd>
                </div>
              </template>
              <div v-else-if="appliedCode && acceptsDopVoucher"><dt>{{ hasPartner ? 'Voucher DOP Mart' : 'Mã ưu đãi' }}</dt><dd>{{ appliedCode }}</dd></div>
            </dl>
            <button type="button" class="purchase-btn purchase-btn-outline" :disabled="submitting" @click="editCheckout">
              <ArrowLeft :size="16" aria-hidden="true" /> Chỉnh sửa thông tin
            </button>
          </section>
          <section v-show="!reviewSnapshot" :class="v2 ? 'purchase-panel' : 'checkout-v1-delivery dop-checkout-card'">
            <DopCheckoutDisclosure v-if="!v2" title="Thông tin giao hàng" :summary="deliveryProgress===3?'Đầy đủ':deliveryProgress+'/3 mục · Cần bổ sung'" :invalid="deliveryProgress!==3" :icon="MapPin" controls="checkout-delivery-panel" :expanded="deliveryPanelOpen" @toggle="deliveryPanelOpen=!deliveryPanelOpen"/>
            <div class="purchase-panel-heading checkout25-heading" :class="{'dop-checkout-desktop-heading':!v2}">
              <MapPin :size="23" aria-hidden="true" />
              <div>
                <h2>Thông tin giao hàng</h2>
                <p>{{ v2 ? (savedAddresses.length ? 'Chọn địa chỉ đã lưu hoặc nhập mới.' : 'Nhập địa chỉ văn phòng hoặc nơi bạn muốn nhận hàng.') : 'Chọn hoặc nhập nơi nhận hàng.' }}</p>
              </div>
              <span
                class="checkout215-progress"
                :class="{ 'sr-only': v2 }"
                :data-complete="deliveryProgress === 3"
                ><Check
                  v-if="deliveryProgress === 3"
                  :size="15"
                  aria-hidden="true"
                /><template v-if="deliveryProgress === 3">Đầy đủ</template
                ><template v-else>{{ deliveryProgress }}/3 mục</template></span
              >
            </div>
            <DopCheckoutPanelBody id="checkout-delivery-panel" :enabled="!v2" :expanded="deliveryPanelOpen">
            <div v-if="savedAddresses.length" class="checkout25-field">
              <span v-if="v2" id="v2-saved-addresses-label" class="checkout25-field-label sr-only">Địa chỉ đã lưu</span>
              <div v-if="v2" class="v2-checkout-addresses" role="group" aria-labelledby="v2-saved-addresses-label">
                <button v-for="address in savedAddresses" :key="address.id" type="button"
                  :aria-pressed="addressId === address.id" :disabled="submitting"
                  @click="addressId = address.id; chooseAddress()">
                  <strong>{{ address.recipient }}</strong><span>{{ address.address }}</span>
                </button>
                <button type="button" :aria-pressed="!addressId" :disabled="submitting"
                  @click="addressId = ''; focusDeliveryField('name')">
                  <strong>+ Địa chỉ mới</strong><span>Nhập tay</span>
                </button>
              </div>
              <DopSelect v-else
                :model-value="addressId"
                :options="savedAddressSelectOptions"
                label="Địa chỉ đã lưu"
                trigger-id="checkout-saved-address"
                class="dop-form-select"
                size="lg"
                :disabled="submitting"
                @change="selectSavedAddress(String($event))"
              />
            </div>
            <div v-if="addressFailure">
              <p class="purchase-note" :role="v2 ? undefined : 'status'">{{ addressFailure }}</p>
              <DopAsyncButton v-if="!v2" class="purchase-text-link" variant="outline" icon="none"
                :reserve-labels="reserveAddressReloadLabels" :phase="addressLoading?'checking':'idle'" :disabled="!online || reconnecting || submitting"
                :label="addressLoading?'Đang tải địa chỉ…':'Tải lại địa chỉ đã lưu'" @click="retrySavedAddresses"/>
            </div>
            <div v-if="!v2" class="checkout25-fields">
              <DopFormField id="chk-name" label="Họ và tên" required class="checkout25-field"
                :error="fieldErrors.name" :state="submitting?'disabled':'idle'" v-slot="{attrs}">
                <input v-bind="attrs" type="text" class="checkout-input" autocomplete="name" placeholder="Tên người nhận"
                  maxlength="200" required v-model="form.name" :disabled="submitting" enterkeyhint="next"
                  @input="updateField('name')" @blur="validateField('name')" @keydown.enter="focusNext($event,'phone')"/>
              </DopFormField>
              <DopFormField id="chk-phone" label="Số điện thoại" required class="checkout25-field"
                :error="fieldErrors.phone" :state="submitting?'disabled':'idle'" v-slot="{attrs}">
                <input v-bind="attrs" type="tel" inputmode="tel" class="checkout-input" autocomplete="tel" placeholder="Số điện thoại liên hệ"
                  maxlength="30" required v-model="form.phone" :disabled="submitting" enterkeyhint="next"
                  @input="updateField('phone')" @blur="validateField('phone')" @keydown.enter="focusNext($event,'street')"/>
              </DopFormField>
              <DopFormField id="chk-street" label="Địa chỉ nhận hàng" required class="checkout25-field full"
                :error="fieldErrors.street" :state="submitting?'disabled':'idle'" v-slot="{attrs}">
                <textarea v-bind="attrs" :rows="2" class="checkout-input" autocomplete="street-address" maxlength="500" required
                  v-model="form.street" placeholder="Tầng, bàn, phòng hoặc địa chỉ"
                  :disabled="submitting" @input="updateField('street')" @blur="validateField('street')"/>
              </DopFormField>
            </div>
            <div v-else class="checkout25-fields">
              <div class="checkout25-field">
                <label for="chk-name">Họ và tên <span>*</span></label>
                <input
                  id="chk-name"
                  class="checkout-input"
                  type="text"
                  autocomplete="name"
                  placeholder="Tên người nhận"
                  maxlength="200"
                  required
                  v-model="form.name"
                  :aria-invalid="!!fieldErrors.name"
                  :aria-describedby="
                    fieldErrors.name ? 'chk-name-error' : undefined
                  "
                  :disabled="submitting"
                  enterkeyhint="next"
                  @input="updateField('name')"
                  @blur="validateField('name')"
                  @keydown.enter="focusNext($event, 'phone')"
                />
                <small
                  v-if="fieldErrors.name"
                  id="chk-name-error"
                  class="checkout25-error"
                  >{{ fieldErrors.name }}</small
                >
              </div>
              <div class="checkout25-field">
                <label for="chk-phone">Số điện thoại <span>*</span></label>
                <input
                  id="chk-phone"
                  class="checkout-input"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel"
                  placeholder="Số điện thoại liên hệ"
                  maxlength="30"
                  required
                  v-model="form.phone"
                  :aria-invalid="!!fieldErrors.phone"
                  :aria-describedby="
                    fieldErrors.phone ? 'chk-phone-error' : undefined
                  "
                  :disabled="submitting"
                  enterkeyhint="next"
                  @input="updateField('phone')"
                  @blur="validateField('phone')"
                  @keydown.enter="focusNext($event, 'street')"
                />
                <small
                  v-if="fieldErrors.phone"
                  id="chk-phone-error"
                  class="checkout25-error"
                  >{{ fieldErrors.phone }}</small
                >
              </div>
              <div class="checkout25-field full">
                <label for="chk-street">Địa chỉ nhận hàng <span>*</span></label>
                <textarea
                  id="chk-street"
                  :rows="2"
                  class="checkout-input"
                  autocomplete="street-address"
                  maxlength="500"
                  required
                  v-model="form.street"
                  placeholder="Số nhà, đường, phường, tỉnh/thành, tòa nhà hoặc phòng ban..."
                  :aria-invalid="!!fieldErrors.street"
                  :aria-describedby="
                    fieldErrors.street ? 'chk-street-error' : undefined
                  "
                  :disabled="submitting"
                  @input="updateField('street')"
                  @blur="validateField('street')"
                />
                <small
                  v-if="fieldErrors.street"
                  id="chk-street-error"
                  class="checkout25-error"
                  >{{ fieldErrors.street }}</small
                >
              </div>
            </div>
            <p v-if="v2" class="v2-checkout-delivery-note">{{ hasSelfFulfilled
              ? 'Ghi rõ tầng, bàn hoặc phòng. Quầy tự vận hành giao phần của mình.'
              : 'Ghi rõ tầng, bàn hoặc phòng để DOP giao tận nơi.' }}</p>
            <p v-else class="purchase-note">
              <Clock3 :size="18" aria-hidden="true" />
              {{ hasSelfFulfilled ? 'Quầy tự vận hành giao phần của mình theo giờ của gian hàng.' : 'Giờ phục vụ: 8:30 – 17:30.' }}
            </p>
            </DopCheckoutPanelBody>
          </section>
          <section v-show="!reviewSnapshot" :class="v2 ? 'purchase-panel' : 'checkout-v1-payment dop-checkout-card'">
            <DopCheckoutDisclosure v-if="!v2" title="Phương thức thanh toán" :summary="usePrepaid?'Thẻ Gift':'COD · Khi nhận hàng'" :icon="Banknote" controls="checkout-payment-panel" :expanded="paymentPanelOpen" @toggle="paymentPanelOpen=!paymentPanelOpen"/>
            <div class="purchase-panel-heading checkout25-heading" :class="{'dop-checkout-desktop-heading':!v2}">
              <Banknote :size="23" aria-hidden="true" />
              <div>
                <h2>Phương thức thanh toán</h2>
                <p v-if="!v2 && showGiftChoice">Chỉ dùng Gift hoặc voucher, không cộng dồn.</p>
              </div>
            </div>
            <DopCheckoutPanelBody id="checkout-payment-panel" :enabled="!v2" :expanded="paymentPanelOpen">
            <p v-if="!v2&&showGiftChoice" class="purchase-note dop-checkout-mobile-note">Chỉ dùng Gift hoặc voucher, không cộng dồn.</p>
            <p v-if="!v2&&usePrepaid" class="purchase-note">Gift chỉ dùng cho món DOP Mart đủ điều kiện. Thẻ mua ưu đãi chỉ dùng món lẻ nguyên giá; phần thiếu trả COD.</p>
            <div v-if="!v2" class="checkout-v1-tenders" :data-choice="showGiftChoice" :role="showGiftChoice?'radiogroup':undefined" :aria-label="showGiftChoice?'Chọn cách thanh toán':undefined">
              <template v-if="showGiftChoice">
                <label class="checkout-v1-tender" :data-selected="!usePrepaid">
                  <input type="radio" name="checkout-tender" value="voucher" :checked="!usePrepaid"
                    aria-label="COD và voucher" :disabled="!online || reconnecting || submitting || quoteBusy || !!checkoutDraft.attempt"
                    @change="selectPrepaid(false)" />
                  <Banknote :size="24" aria-hidden="true" />
                  <span><strong>COD &amp; voucher</strong><small>Trả tiền khi nhận hàng</small></span>
                </label>
                <label class="checkout-v1-tender" :data-selected="usePrepaid">
                  <input type="radio" name="checkout-tender" value="gift" :checked="usePrepaid"
                    aria-label="Dùng số dư Thẻ DOP Mart" :disabled="!online || reconnecting || submitting || quoteBusy || !!checkoutDraft.attempt"
                    @change="selectPrepaid(true)" />
                  <Gift :size="24" aria-hidden="true" />
                  <span><strong>Thẻ Gift</strong><small v-if="prepaidOffer">Số dư <b>{{ formatMoney(prepaidOffer.balance) }}</b></small><small v-else>Đang kiểm tra số dư</small></span>
                </label>
              </template>
              <div v-else class="checkout-v1-tender checkout-v1-tender-static" data-selected="true">
                <Banknote :size="24" aria-hidden="true" />
                <span><strong>Thanh toán khi nhận hàng (COD)</strong><small>Có thể áp dụng voucher</small></span><CheckCircle2 :size="20" aria-hidden="true"/>
              </div>
            </div>
            <label v-else class="checkout25-payment"
              ><input
                type="radio"
                name="payment-method"
                value="cod"
                checked /><Banknote :size="27" aria-hidden="true" /><span
                ><strong>{{ prepaidFullyCovers ? "Thanh toán bằng thẻ trả trước" : appliedPrepaid > 0 ? "Thẻ trả trước và COD" : "Thanh toán khi nhận hàng (COD)" }}</strong
                ><small>{{ prepaidFullyCovers ? "Không cần trả thêm khi nhận hàng." : appliedPrepaid > 0 ? "Chỉ trả phần còn lại khi nhận hàng." : v2 ? 'Trả tiền khi nhận món tại bàn.' : 'Thanh toán cho đơn hàng khi nhận sản phẩm.' }}</small></span
              ><Check
                :size="20"
                class="checkout25-payment-check"
                aria-hidden="true"
            /></label>
            <p v-if="v2 && !appliedPrepaid" class="v2-checkout-delivery-note">Thanh toán phần còn lại khi nhận hàng.</p>
            </DopCheckoutPanelBody>
          </section>
          <Teleport :disabled="!v2" defer :to="v2 ? '#v2-checkout-voucher-slot' : 'body'">
          <section v-show="!reviewSnapshot" :class="v2 ? 'v2-checkout-vouchers' : 'checkout-v1-vouchers dop-checkout-card'">
            <div v-if="v2" class="purchase-panel-heading checkout25-heading">
              <Ticket :size="23" aria-hidden="true" />
              <div>
                <h2>Mã ưu đãi</h2>
                <p v-if="!usePrepaid">{{ hasPartner ? 'Mỗi mã chỉ áp dụng cho món của bên phát hành.' : 'Nếu có mã giảm giá, nhập mã để kiểm tra đơn hàng.' }}</p>
              </div>
            </div>
            <DopCheckoutDisclosure v-if="!v2" title="Voucher" :summary="usePrepaid?'Không dùng cùng Gift':quoteFailure||sellerVoucherError?'Cần kiểm tra mã':quoteBusy?'Đang kiểm tra':voucherDirty?'Chưa áp dụng':appliedCode && serverQuote ? appliedCode+' · Đã áp dụng' : Object.keys(appliedSellerVouchers).length?'Đã chọn ưu đãi gian hàng':'Xem mã ưu đãi'" :invalid="!!(quoteFailure||sellerVoucherError||voucherDirty)" :icon="Ticket" controls="checkout-voucher-panel" :expanded="voucherPanelOpen" @toggle="voucherPanelOpen=!voucherPanelOpen"/>
            <h2 v-if="!v2 && !usePrepaid" class="checkout-v1-voucher-title dop-checkout-desktop-heading"><Ticket :size="18" aria-hidden="true"/> Voucher</h2>
            <DopCheckoutPanelBody id="checkout-voucher-panel" :enabled="!v2" :expanded="voucherPanelOpen">
            <p v-if="!showGiftChoice && prepaidOffer && prepaidOffer.balance>0 && !prepaidOffer.eligible" class="purchase-note">Số dư Gift còn nhưng giỏ chưa có món đủ điều kiện sử dụng.</p>
            <p v-if="usePrepaid && serverQuote && !appliedPrepaid" class="checkout25-error" role="alert">Không có số dư Gift phù hợp. Chọn COD &amp; voucher để tiếp tục.</p>
            <p v-else-if="usePrepaid" class="purchase-note" role="status">{{ v2 ? 'Đang dùng thẻ Gift. Bỏ chọn thẻ để dùng voucher.' : 'Đang dùng thẻ Gift. Chọn COD & voucher để dùng mã. Chỉ áp dụng cho món DOP Mart đủ điều kiện; thẻ mua ưu đãi không dùng cho combo/món đang giảm. Phần thiếu trả COD.' }}</p>
            <template v-else>
            <p v-if="acceptsDopVoucher" class="purchase-note">Mỗi bên bán dùng tối đa một mã riêng. Voucher DOP chỉ tính món lẻ nguyên giá DOP Mart. <template v-if="serverQuote?.voucherEligibleSubtotal !== undefined">Giá trị hợp lệ: {{ formatMoney(serverQuote.voucherEligibleSubtotal) }}.</template></p>
            <p v-if="v3 && hasPartner" class="purchase-note market-voucher-help">Mỗi voucher chỉ áp dụng cho món của bên phát hành.</p>
            <div v-if="acceptsDopVoucher && savedCodes.length" class="checkout210-saved">
              <p>Mã bạn đã lưu</p>
              <div>
                <button
                  v-for="code in savedCodes"
                  :key="code"
                  type="button"
                  class="checkout210-code"
                  :disabled="v2 ? submitting || quoteBusy : quoteControlsLocked"
                  :aria-busy="!v2 && savedQuoteAction(code) || undefined"
                  @click="useSaved(code)"
                >
                  <Ticket :size="15" aria-hidden="true" />{{ code }}
                  <span>{{ !v2 && savedQuoteAction(code) ? "Đang kiểm tra…" : "Áp dụng" }}</span>
                </button>
              </div>
            </div>
            <label v-if="v2 && hasPartner && acceptsDopVoucher" class="market-seller-voucher-label" for="checkout-voucher">Voucher DOP Mart</label>
            <div v-if="acceptsDopVoucher" class="checkout25-voucher">
              <DopFormField v-if="!v2" id="checkout-voucher" :label="hasPartner ? 'Voucher DOP Mart' : 'Mã ưu đãi'"
                :data-voucher-issuer="hasPartner ? 'dop' : undefined"
                :label-class="hasPartner ? 'market-seller-voucher-label' : 'dop-field-sr-only'"
                :described-by="quoteFailure && !sellerVoucherError ? 'checkout-quote-error' : undefined"
                :state="submitting || quoteBusy ? 'disabled' : 'idle'" v-slot="{ attrs }">
                <input
                  v-bind="attrs"
                  class="checkout-input"
                  v-model="voucher"
                  :aria-invalid="voucherRejected ? true : undefined"
                  placeholder="Mã ưu đãi"
                  maxlength="50"
                  enterkeyhint="done"
                  :disabled="submitting || quoteBusy"
                  @keydown.enter="applyVoucherFromKeyboard"
                />
              </DopFormField>
              <input
                v-else
                id="checkout-voucher"
                :aria-label="hasPartner ? 'Voucher DOP Mart' : 'Mã ưu đãi'"
                class="checkout-input"
                v-model="voucher"
                placeholder="Nhập mã ưu đãi"
                maxlength="50"
                enterkeyhint="done"
                :disabled="submitting || quoteBusy"
                @keydown.enter="applyVoucherFromKeyboard"
              /><DopAsyncButton v-if="!v2" class="purchase-btn purchase-btn-outline" variant="outline"
                :label="quoteAction('dop')?'Đang kiểm tra…':'Áp dụng'" :reserve-labels="reserveVoucherApplyLabels" :phase="quoteAction('dop')?'checking':'idle'" icon="none"
                :disabled="quoteControlsLocked" @click="applyVoucher()"/>
              <button v-else
                type="button"
                class="purchase-btn purchase-btn-outline"
                :disabled="quoteBusy || submitting || reviewRequired"
                @click="applyVoucher()"
              >
                {{ quoteBusy ? "Đang kiểm tra…" : "Áp dụng" }}
              </button>
            </div>
            <div
              v-if="acceptsDopVoucher && (voucher || checkoutState.coupon || (!v2 && quoteAction('remove-dop')))"
              class="checkout25-voucher-status"
            >
              <span
                v-if="
                  normalizeVoucher(voucher) === appliedCode &&
                  appliedCode &&
                  serverQuote
                "
                >{{ voucherMode === "auto" ? "Tự động áp dụng" : "Đã áp dụng" }} {{ appliedCode }}<template v-if="!v2"> · giảm {{formatMoney(serverQuote.sellerOrders?.find(p=>!p.partnerStoreId)?.discount??serverQuote.discount)}}</template></span>
              <span
                v-if="voucherDirty && !quoteFailure && !(appliedCode&&serverQuote)"
                class="checkout210-pending"
                >Áp dụng hoặc xóa mã để tiếp tục.</span
              ><button
                class="purchase-text-link"
                type="button"
                :disabled="!online || reconnecting || submitting || (!v2 && quoteBusy)"
                :aria-busy="!v2 && quoteAction('remove-dop') || undefined"
                @click="removeVoucher"
              >
                {{ !v2 && quoteAction('remove-dop') ? "Đang gỡ mã…" : "Xóa mã" }}
              </button>
            </div>
            <p v-if="acceptsDopVoucher && voucherMode === 'auto' && serverQuote && !appliedCode" class="checkout25-voucher-status">{{ serverQuote.voucherRecommendation ? "Có mã giới hạn lượt, hãy chọn nếu muốn dùng." : "Chưa có mã phù hợp cho đơn này." }}</p>
            <div v-if="!usePrepaid && (voucherMode==='auto' || (!v2 && quoteAction('recommended-dop'))) && visibleRecommendationQuote?.voucherRecommendation?.requiresConfirmation && visibleRecommendationQuote.voucherRecommendation.code!==appliedCode && visibleRecommendationQuote.voucherRecommendation.total<visibleRecommendationQuote.total"
              class="checkout25-voucher-status">
              <span>{{ visibleRecommendationQuote.voucherRecommendation.code }} · giảm {{ formatMoney(visibleRecommendationQuote.voucherRecommendation.discount) }} · giới hạn lượt</span>
              <button type="button" class="purchase-text-link" :disabled="!online || reconnecting || quoteBusy||submitting" :aria-busy="!v2 && quoteAction('recommended-dop') || undefined"
                @click="useSaved(visibleRecommendationQuote!.voucherRecommendation!.code,true)">{{ !v2 && quoteAction('recommended-dop') ? "Đang kiểm tra…" : "Dùng mã này" }}</button>
            </div>
            <button v-if="acceptsDopVoucher && (voucherMode !== 'auto' || (!v2 && quoteAction('auto')))" class="purchase-text-link" type="button"
              :disabled="quoteControlsLocked" :aria-busy="!v2 && quoteAction('auto') || undefined" @click="restoreAutomaticVoucher">{{ !v2 && quoteAction('auto') ? "Đang tìm mã tốt nhất…" : "Tự động chọn mã tốt nhất" }}</button>
            <div v-for="seller in voucherSellers" :key="seller.storeId!" class="market-seller-voucher-slot">
              <label v-if="v2" class="market-seller-voucher-label" :for="'v1-voucher-' + seller.storeId">Voucher · {{ seller.name }}</label>
              <div class="checkout25-voucher">
                <DopFormField v-if="!v2" :id="'v1-voucher-' + seller.storeId" :label="'Voucher · ' + seller.name"
                  data-voucher-issuer="partner"
                  label-class="market-seller-voucher-label"
                  :described-by="sellerVoucherError?.storeId===seller.storeId ? 'v1-voucher-error-'+seller.storeId : undefined"
                  :state="quoteBusy || submitting ? 'disabled' : 'idle'" v-slot="{ attrs }">
                  <input
                    v-bind="attrs" v-model="sellerVoucherInput[seller.storeId!]"
                    class="checkout-input" type="text" placeholder="Nhập mã của gian hàng" maxlength="50"
                    autocapitalize="characters" :disabled="quoteBusy || submitting"
                    :aria-invalid="sellerVoucherError?.storeId===seller.storeId || undefined"
                    @keydown.enter="applySellerVouchers"
                  />
                </DopFormField>
                <input
                  v-else
                  :id="'v1-voucher-' + seller.storeId" v-model="sellerVoucherInput[seller.storeId!]"
                  class="checkout-input" type="text" placeholder="Nhập mã của gian hàng" maxlength="50"
                  autocapitalize="characters" :disabled="quoteBusy || submitting"
                  @keydown.enter="applySellerVouchers"
                />
              </div>
              <small v-if="!v2 && !v3 && sellerOrderById.get(seller.storeId!)?.voucherEligibleSubtotal !== undefined" class="purchase-note">
                Món lẻ nguyên giá tại quầy: {{formatMoney(sellerOrderById.get(seller.storeId!)!.voucherEligibleSubtotal!)}}.
              </small>
              <PartnerVoucherChooser v-if="!v2 || v3" :store-id="seller.storeId!" :code="sellerVoucherInput[seller.storeId!]"
                :disabled="quoteControlsLocked" :error="sellerVoucherError?.storeId===seller.storeId?sellerVoucherError?.message:undefined"
                :checking-code="!v2 ? sellerQuoteAction(seller.storeId!) : undefined"
                :error-id="!v2 ? 'v1-voucher-error-'+seller.storeId : undefined"
                @pick="selectSellerVoucher(seller.storeId!,$event)" @clear="selectSellerVoucher(seller.storeId!,'')" />
              <small v-if="sellerOrderById.get(seller.storeId!)?.voucherCode && (sellerOrderById.get(seller.storeId!)?.discount ?? 0) > 0"
                class="checkout25-voucher-status" role="status">Đã áp dụng {{sellerOrderById.get(seller.storeId!)!.voucherCode}} · giảm {{formatMoney(sellerOrderById.get(seller.storeId!)!.discount)}}</small>
            </div>
            <DopAsyncButton v-if="!v2 && voucherSellers.length && (sellerVoucherDirty || quoteAction('seller-check'))"
              class="purchase-btn purchase-btn-outline market-seller-voucher-slot" variant="outline" icon="none"
              :label="quoteAction('seller-check') ? 'Đang kiểm tra voucher gian hàng…' : 'Kiểm tra voucher gian hàng'"
              :reserve-labels="reserveSellerVoucherLabels" :phase="quoteAction('seller-check')?'checking':'idle'"
              :disabled="quoteControlsLocked || !sellerVoucherDirty" @click="applySellerVouchers()"/>
            <button v-else-if="v2 && voucherSellers.length" class="purchase-btn purchase-btn-outline market-seller-voucher-slot" type="button"
              :disabled="quoteBusy || submitting || reviewRequired || !sellerVoucherDirty" @click="applySellerVouchers()"
            >Kiểm tra voucher gian hàng</button>
            </template>
            <p v-if="quoteFailure && !sellerVoucherError" id="checkout-quote-error" class="checkout25-error" role="alert">
              {{ quoteFailure }}
            </p>
            </DopCheckoutPanelBody>
          </section>
          </Teleport>
        </form>
        <aside
          class="purchase-panel purchase-summary"
          :class="{'checkout-v1-summary': !v2}"
          aria-label="Đơn hàng của bạn"
        >
          <div class="purchase-panel-heading checkout25-heading" :class="{'dop-checkout-desktop-heading':!v2}">
            <ShoppingBag :size="23" aria-hidden="true" />
            <div>
              <h2 :id="!v2 ? 'checkout-order-heading' : undefined" ref="summaryHeading" :tabindex="!v2 ? -1 : undefined">Đơn hàng của bạn</h2>
              <p :class="{ 'sr-only': v2 }">{{ selectedCount }} sản phẩm</p>
            </div>
          </div>
          <div ref="summaryBody" class="checkout-v1-summary-body" :style="v2 ? { display: 'contents' } : undefined"
            :tabindex="summaryScrollable ? 0 : undefined" :role="summaryScrollable ? 'region' : undefined"
            :aria-label="summaryScrollable ? 'Chi tiết đơn hàng và ưu đãi' : undefined">
          <DopCheckoutCard :enabled="!v2">
          <DopCheckoutDisclosure v-if="!v2" title="Đơn hàng của bạn" :summary="selectedCount+' sản phẩm'" :icon="ShoppingBag" controls="checkout-products-panel" :expanded="productsPanelOpen" @toggle="productsPanelOpen=!productsPanelOpen"/>
          <div :id="!v2?'checkout-products-panel':undefined" class="checkout25-order-list" :class="{'dop-checkout-collapsible-items':!v2}" :data-expanded="!v2?productsPanelOpen:undefined">
            <template v-for="sellerGroup in sellerGroups" :key="sellerGroup.storeId ? 'seller:' + sellerGroup.storeId : 'dop'">
              <h3 v-if="sellerGroup.name" class="market-seller-group" :data-store-id="sellerGroup.storeId ?? ''">
                {{ sellerGroup.name }} <small>{{ sellerGroup.selfFulfilled ? 'Gian hàng tự giao' : 'DOP Mart giao' }}</small>
              </h3>
            <div
              v-for="item in sellerGroup.lines"
              :key="item.id"
              class="checkout25-order-item"
            >
              <div class="checkout25-order-image" :data-stage-category="v2 && !v3 ? item.product.category : undefined" :data-v2-tone="v3 ? 'pack' : undefined" :style="v3 && item.product.category !== 'combo' ? stageTone(item.product) : undefined">
                <CatalogProductArtwork :product="item.product" /><span v-if="v2">{{
                  item.qty
                }}</span>
              </div>
              <div class="checkout25-order-copy">
                <strong>{{ item.product.name }}</strong><small
                  v-if="v2"><template v-if="item.unitName">{{ item.unitName }} · </template>× {{ item.qty }}</small>
                <template v-else>
                  <small v-if="item.unitName">{{ item.unitName }}</small>
                  <small class="checkout-v1-compact-qty checkout-line-calculation">{{ linePricesUnverified ? '× ' + item.qty : formatMoney(item.unitPrice) + ' × ' + item.qty + ' =' }}</small>
                </template>
              </div>
              <span v-if="!v2" class="checkout-v1-line-calc checkout-line-calculation">
                {{ linePricesUnverified ? '× ' + item.qty : formatMoney(item.unitPrice) + ' × ' + item.qty + ' =' }}
              </span>
              <strong class="checkout25-order-price">
                <template v-if="linePricesUnverified"><span aria-hidden="true">—</span><span class="sr-only">Giá theo tổng mới</span></template>
                <template v-else>{{ formatMoney(item.lineTotal) }}</template>
              </strong>
            </div>
            </template>
          </div>
          </DopCheckoutCard>
          <div v-if="v2" id="v2-checkout-voucher-slot"></div>
          <p
            v-if="
              customer.remote &&
              serverQuote &&
              serverQuote.subtotal !== totals.subtotal
            "
            class="purchase-note"
            role="status"
          >
            {{ v2 ? "Giá sản phẩm vừa được cập nhật. Tổng thanh toán bên dưới được tính theo hệ thống."
              : "Giá sản phẩm vừa thay đổi. Xem tạm tính và tổng thanh toán theo báo giá mới bên dưới." }}
          </p>
          <div v-if="v2 && showGiftChoice && !reviewSnapshot" class="checkout-prepaid-choice">
            <label>
              <input type="checkbox" :checked="usePrepaid" :disabled="!online || reconnecting || submitting || quoteBusy || !!checkoutDraft.attempt" aria-describedby="checkout-prepaid-help" @change="changePrepaid" />
              <span>Dùng số dư Thẻ DOP Mart</span>
            </label>
            <p id="checkout-prepaid-help">Chỉ dùng cho món DOP Mart. Không dùng đồng thời voucher; phần thiếu vẫn thanh toán COD.</p>
          </div>
          <div
            class="checkout-v1-costs"
            :class="{
              'checkout-v1-costs-ready': !v2 && !!displayedQuote,
              'checkout-v1-costs-pending': !v2 && !serverQuote && !!displayedQuote,
            }"
            :data-quote-pending="!v2 && !serverQuote && !!displayedQuote ? 'true' : undefined"
            :style="v2 ? { display: 'contents' } : undefined"
          >
          <CheckoutSummary
            v-if="customer.remote && displayedQuote"
            :subtotal="displayedQuote.subtotal"
            :shipping-fee="displayedQuote.shippingFee"
            :shipping-discount="displayedQuote.shippingDiscount"
            :coupon-discount="displayedQuote.merchandiseDiscount"
            :coupon-code="displayedQuote.merchandiseDiscount > 0 && !hasPartner ? (appliedCode || 'ưu đãi') : undefined"
            :coupon-label="hasPartner ? 'Tổng ưu đãi' : undefined"
            :grand-total="displayedAmount"
            :prepaid-amount="serverQuote ? appliedPrepaid : (displayedQuote.prepaid?.applied ?? 0)"
            :prepaid-balance="v2 ? displayedQuote.prepaid?.balance : undefined"
            :prepaid-remaining="displayedQuote.prepaid?.remaining"
            :total-label="totalLabel"
          />
          <template v-else-if="customer.remote">
            <div class="purchase-estimate">
              <span>Tạm tính</span
              ><strong>{{ formatMoney(totals.subtotal) }}</strong>
            </div>
            <p class="purchase-note" aria-live="polite">
              {{
                quoteBusy
                  ? "Đang xác nhận ưu đãi và tổng tiền…"
                  : "Xác nhận tổng tiền để tiếp tục đặt hàng."
              }}
            </p>
            <button v-if="v2"
              type="button"
              class="purchase-btn purchase-btn-outline checkout25-quote-retry"
              :disabled="
                quoteBusy || submitting || reviewRequired || voucherDirty
              "
              @click="preview()"
            >
              {{ quoteBusy ? "Đang kiểm tra…" : "Kiểm tra tổng tiền" }}
            </button>
          </template>
          <DopAsyncButton v-if="!v2 && customer.remote && (!displayedQuote || quoteAction('total'))"
            class="purchase-btn purchase-btn-outline checkout25-quote-retry" variant="outline"
            :label="quoteAction('total')?'Đang kiểm tra…':'Kiểm tra tổng tiền'" :reserve-labels="reserveTotalCheckLabels" :phase="quoteAction('total')?'checking':'idle'" icon="search"
            :disabled="quoteControlsLocked||voucherDirty" @click="retryQuote()"/>
          </div>
          <p
            v-if="voucherDirty"
            class="purchase-note checkout210-pending"
            aria-live="polite"
          >
            Áp dụng hoặc xóa mã ưu đãi trước khi đặt hàng.
          </p>
          <p v-if="reviewRequired" class="checkout25-error" role="alert">
            <template v-if="stockConflict">Tổng số lượng {{ stockConflict }} vượt tồn kho.</template>
            <template v-else-if="selectedUnavailable.length">Món đã chọn không còn khả dụng:
              {{ selectedUnavailable.map(item=> (item.product?.name || item.productId || item.id) + ' × ' + item.qty).join(', ') }}.
              Bỏ chọn hoặc xóa tại giỏ hàng.</template>
            <template v-else>Số lượng vượt tồn kho.</template>
            <RouterLink to="/cart" class="purchase-text-link"
              >Cập nhật giỏ hàng</RouterLink
            >
          </p>
          <p
            v-if="failure && !checkExistingOrder"
            class="checkout25-error checkout25-submit-error"
            role="alert"
          >
            <AlertCircle :size="17" aria-hidden="true" />{{ failure }}
          </p>
          <RouterLink v-if="failure && !checkExistingOrder" to="/orders" class="purchase-text-link"
            >Kiểm tra đơn hàng của tôi <ArrowRight :size="16" aria-hidden="true"
          /></RouterLink>
          <div
            v-if="(!v2 && (deliveryNeedsAttention || !priceReady)) || (v2 && reviewSnapshot)"
            class="commerce226-ready"
            aria-label="Kiểm tra trước khi đặt hàng"
          >
            <div v-if="v2 || deliveryNeedsAttention" :data-ready="deliveryProgress === 3">
              <component
                :is="deliveryProgress === 3 ? CheckCircle2 : CircleAlert"
                :size="18"
                aria-hidden="true"
              /><span>Thông tin giao hàng</span
              ><strong v-if="deliveryProgress === 3">Đầy đủ</strong
              ><button
                v-else
                class="commerce234-ready-action purchase-text-link"
                type="button"
                :disabled="submitting"
                @click="focusDeliveryField()"
              >
                Bổ sung · {{ deliveryProgress }}/3
              </button>
            </div>
            <p v-if="deliveryNeedsAttention" id="checkout-delivery-reminder" class="checkout-delivery-reminder">
              Cần bổ sung hoặc kiểm tra: {{ missingDelivery }}.
            </p>
            <div v-if="v2 || !priceReady" :data-ready="priceReady">
              <component
                :is="priceReady ? CheckCircle2 : CircleAlert"
                :size="18"
                aria-hidden="true"
              /><span>Giá và ưu đãi</span
              ><strong>{{
                priceReady
                  ? "Đã kiểm tra"
                  : quoteBusy
                    ? "Đang kiểm tra"
                    : "Cần kiểm tra"
              }}</strong>
            </div>
            <div v-if="v2 && !appliedPrepaid" data-ready="true">
              <CheckCircle2 :size="18" aria-hidden="true" /><span
                >Thanh toán</span
              ><strong>Khi nhận hàng</strong>
            </div>
          </div>
          <p
            v-if="checkoutDraft.attempt && !retryAllowed"
            class="checkout25-error"
            role="alert"
          >
            <template v-if="v2">Thông tin đã thay đổi sau lần đặt hàng chưa xác nhận. Kiểm tra đơn cũ trước khi đặt mới hoặc khôi phục thông tin ban đầu.</template>
            <template v-else>Thông tin hoặc giá đã thay đổi. Hãy kiểm tra đơn trước để tránh đặt trùng.</template>
          </p>
          <RouterLink
            v-if="v2 && checkoutDraft.attempt && !retryAllowed && !failure"
            to="/orders"
            class="purchase-text-link"
            >Kiểm tra đơn hàng <ArrowRight :size="16" aria-hidden="true"
          /></RouterLink>
          </div>
          <div class="purchase-action-bar purchase-mobile-rail">
            <p v-if="previousPayment && !checkExistingOrder" ref="priceReviewNotice"
              id="checkout-price-review" class="checkout25-error checkout-v1-price-review" role="alert" tabindex="-1">
              Đơn chưa được tạo.
              <template v-if="serverQuote && totalAmount !== previousPayment.due">
                Số tiền cần trả đổi từ {{ formatMoney(previousPayment.due) }} thành {{ formatMoney(totalAmount) }}.
              </template>
              <template v-else-if="serverQuote && appliedPrepaid !== previousPayment.prepaid">
                Tiền trừ thẻ đổi từ {{ formatMoney(previousPayment.prepaid) }} thành {{ formatMoney(appliedPrepaid) }}.
              </template>
              <template v-else>Kiểm tra lại giá và ưu đãi trước khi xác nhận.</template>
            </p>
            <component :is="compactRail ? 'button' : 'div'" class="purchase-rail-amount"
              :class="{ 'checkout-v1-rail-review': compactRail }"
              :type="compactRail ? 'button' : undefined"
              :aria-controls="compactRail ? 'checkout-products-panel' : undefined"
              :aria-label="compactRail ? `Xem đơn • ${selectedCount} sản phẩm, ${totalLabel}: ${formatMoney(displayedAmount)}` : undefined"
              @click="reviewOrderSummary">
              <small>{{ totalLabel }}</small><strong>{{ formatMoney(displayedAmount) }}</strong>
              <span v-if="compactRail" class="checkout-v1-rail-count" aria-hidden="true">{{ selectedCount }} món <ChevronRight :size="14" /></span>
            </component>
            <DopAsyncButton v-if="checkExistingOrder&&!v2" class="purchase-btn purchase-btn-primary" phase="recovery" label="Kiểm tra đơn hàng"
              :disabled="!online||reconnecting||submitting||customer.busy.value" @click="reconcileCheckout(true)"/>
            <button v-else-if="checkExistingOrder" type="button" :disabled="submitting || customer.busy.value"
              @click="reconcileCheckout(true)" class="purchase-btn purchase-btn-primary">Kiểm tra đơn hàng</button>
            <RouterLink v-else-if="stockConflict || selectedUnavailable.length" to="/cart" class="purchase-btn purchase-btn-primary">Sửa giỏ hàng</RouterLink>
            <button v-else-if="previousPayment" type="button"
              class="purchase-btn purchase-btn-primary" aria-describedby="checkout-price-review"
              :disabled="!canOrder" @click="acknowledgePriceChange">Đã xem lại tổng tiền</button>
            <DopAsyncButton v-else-if="!v2" class="purchase-btn purchase-btn-primary" ref="reviewButton"
              :type="deliveryNeedsAttention?'button':'submit'" form="checkout-order-form"
              :label="submitting?'Đang đặt hàng…':deliveryNeedsAttention?'Bổ sung thông tin':'Xác nhận đặt hàng'"
              :reserve-labels="reserveCheckoutSubmitLabels" :phase="submitting?'pending':'idle'" :disabled="deliveryNeedsAttention?submitting:!canOrder"
              :described-by="deliveryNeedsAttention?'checkout-delivery-reminder':undefined"
              @click="deliveryNeedsAttention && focusDeliveryField()"/>
            <button v-else
              class="purchase-btn purchase-btn-primary"
              :type="deliveryNeedsAttention ? 'button' : 'submit'"
              form="checkout-order-form"
              ref="reviewButton"
              :aria-describedby="deliveryNeedsAttention ? 'checkout-delivery-reminder' : undefined"
              :disabled="deliveryNeedsAttention ? submitting : !canOrder"
              @click="deliveryNeedsAttention && focusDeliveryField()"
            >
              {{ submitting ? "Đang đặt hàng…" : deliveryNeedsAttention ? "Bổ sung thông tin" : v2 && !reviewSnapshot ? "Kiểm tra đơn hàng" : "Xác nhận đặt hàng" }}
              <ArrowRight v-if="!submitting" :size="18" aria-hidden="true" />
            </button>
          </div>
          <p v-if="!checkExistingOrder" class="purchase-summary-foot">
            <LockKeyhole v-if="!v2 || reviewSnapshot" :size="16" aria-hidden="true" />
            {{ v2 && !reviewSnapshot ? 'Bạn xem lại đơn trước khi đặt.' : 'Chỉ xác nhận khi thông tin đã chính xác.' }}
          </p>
        </aside>
      </div>
    </div>
  </main>
</template>
