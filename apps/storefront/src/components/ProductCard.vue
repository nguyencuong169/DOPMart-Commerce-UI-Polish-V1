<script setup lang="ts">
import { stageSellerClosedLabel } from "../utils/stageSellerDiscovery";
import { productSeller } from "../utils/v1SellerDisplay";
import { defineAsyncComponent, computed, ref, watch, nextTick, onMounted, onBeforeUnmount, inject, useSlots, type ComputedRef, type ComponentPublicInstance } from 'vue';
import { RouterLink } from 'vue-router';
import { Heart, Plus, Minus, ShoppingCart, Check, LoaderCircle, X, PackageX, Hourglass, Clock, ChevronDown } from '@lucide/vue';
import type { Product, ProductUnit, CartItem } from '../types';
import { productFloorStyle } from '../utils/productFloor';
import { commerce, wishlistPending } from '../stores/commerce';
import { useTransientConfirmation } from '../composables/useTransientConfirmation';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { sessionRevision } from '../services/customer';
import { personalCartSession, wishlistStatus } from '../runtime/storefront';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import { PRODUCT_CARD_SIZES, COMBO_CARD_SIZES } from '../../../product-artwork-variants';
import type { SearchCardTitle } from '../utils/searchCardTitle';
import PriceDisplay from './common/PriceDisplay.vue';
import { smallestHomeUnit, browseSaleUnit, homeUnitDisplay, homeUnitDetailLink } from '../utils/homeSaleUnit';
import { useCartActionScope } from '../composables/useCartActionScope';
import SmartCartButton from './common/SmartCartButton.vue';
import { belongsToProduct, canonicalCartUnit, cartUnitQuantity, quantityLimitLabel } from '../utils/productPurchase';
import { stockLimit } from '../utils/guestCart';
import { formatMoney } from '../utils/formatMoney';
import {
  resolveCardBadge,
  resolveCardPriceUnit,
  resolveCardSpec,
  resolveComboContents,
  withCardSpec,
  resolveStockDisplay,
  type ShelfBadgeContext,
} from '../utils/productCardDisplay';

import { comboComposition, comboComponents, comboCardArtwork, homeComboPurchaseReason, catalogStorePurchaseReason, catalogObservedSellerClosed, hasCatalogSnapshot } from '../stores/catalog';
import PackStageCard from '@storefront-pack-card';
import { arrangeComboCardPacks } from '@storefront-pack-design';
import ComboArtwork from './common/ComboArtwork.vue';
import { retailDescription } from '../../../combo-retail-comparison';
import { comboRetailByProduct, comboRetailLines } from '../utils/comboComponents';
const props = withDefaults(
  defineProps<{ product: Product; loading?: boolean; eager?: boolean; stageAdd?: boolean; smallestUnit?: boolean; detailUnit?: ProductUnit; shelfContext?: ShelfBadgeContext; searchTitle?: SearchCardTitle; allUnits?: boolean; previewOnly?: boolean; purchaseGuard?: { reason: string; quiet?: boolean; networkLocked?: boolean; pending: boolean; busy: boolean; quantity: number; availabilityUnconfirmed?: boolean; priceUnconfirmed?: boolean; add: () => Promise<boolean>; remove: () => Promise<void>; addUnit?: (unit: ProductUnit) => Promise<boolean>; removeUnit?: (unit: ProductUnit) => Promise<void>; unitReason?: (unit: ProductUnit) => string } }>(),
  { shelfContext: 'default' },
);
const emit = defineEmits<{ wish: [id: string] }>();
defineSlots<{ purchase?(): unknown; 'combo-status'?(): unknown }>();
const v2 = __STOREFRONT_DESIGN__ !== 'v1';
const v3 = __STOREFRONT_DESIGN__ === 'v3';
const StageSellerIdentity = __STOREFRONT_DESIGN__ === 'v3'
  ? defineAsyncComponent(() => import('../design-v3/StageSellerIdentity.vue'))
  : null;
const CardRoot = v3 ? PackStageCard : 'article';
const cardEl = ref<HTMLElement | null>(null);
function bindCardRoot(el: Element | ComponentPublicInstance | null) {
  const root = el && '$el' in el ? el.$el : el;
  cardEl.value = root instanceof HTMLElement ? root : null;
}
const copyEl = ref<HTMLElement | null>(null);
const bottomEl = ref<HTMLElement | null>(null);
const slots = useSlots();
const seller = computed(() => productSeller(props.product));
const stageClosed = computed(() => v3 ? stageSellerClosedLabel(props.product) : "");
const favorite = computed(() => commerce.wishlist.includes(props.product.id));
// Explicit offers (wishlist) bind presentation, detail and purchase to one unit.
// The smallest-unit catalog behavior remains V1-only.
const homeUnit = computed(() => props.detailUnit ?? (!v2 && props.smallestUnit ? smallestHomeUnit(props.product) : undefined));
// Keep the multi-unit quick picker in browse cards, but present the same
// sale unit (price, photo, spec) that the detail page initially opens.
const browseUnit = computed(() => v2 ? undefined : smallestHomeUnit(props.product) ?? browseSaleUnit(props.product));
const displayUnit = computed(() => homeUnit.value ?? browseUnit.value);
const displayed = computed(() => displayUnit.value ? homeUnitDisplay(props.product, displayUnit.value) : props.product);
const detailLink = computed(() => homeUnitDetailLink(props.product.id, homeUnit.value ?? (!v2 && displayUnit.value?.id !== browseSaleUnit(props.product)?.id ? displayUnit.value : undefined)));
const catalogObservedClosed=computed(()=>(catalogPurchaseReason||dealsPurchaseReason)?catalogObservedSellerClosed(props.product):undefined);
const soldOut = computed(() => !!catalogObservedClosed.value || stockLimit(props.product, displayUnit.value?.multiplier) === 0);
// V1 and V3: an unavailable card shows one notice in place of name, seller, size, price and cart, and cannot be opened.
// V2 keeps its ribbon over the media.
const unavailable = computed(() => soldOut.value && !props.loading && !slots.purchase && !props.purchaseGuard && !props.previewOnly && (!v2 || v3));
const legacyRibbon = computed(() => soldOut.value && !props.loading && !slots.purchase && v2 && !v3);
const homePurchaseReason = inject<ComputedRef<string> | undefined>('home-catalog-purchase-reason', undefined);
const catalogPurchaseReason = inject<ComputedRef<string> | undefined>('catalog-browse-purchase-reason', undefined);
const dealsPurchaseReason = inject<ComputedRef<string> | undefined>('deals-browse-purchase-reason', undefined);
const verifiedPurchaseReason = homePurchaseReason ?? catalogPurchaseReason ?? dealsPurchaseReason;
const catalogCard=!!catalogPurchaseReason;
const catalogWishlistUnknown=computed(()=>!!catalogPurchaseReason&&wishlistStatus.value!=='ready');
const catalogWishlistUnread=computed(()=>catalogWishlistUnknown.value&&wishlistStatus.value!=='stale');
const noticeClosed = computed(() => !!catalogObservedClosed.value || !!stageClosed.value || (!v2 && props.product.partnerStore?.isOpenNow === false));
const stockNotice = computed(() => (verifiedPurchaseReason?.value || ((catalogPurchaseReason||dealsPurchaseReason) && !noticeClosed.value && catalogStorePurchaseReason(props.product,!!catalogPurchaseReason)))
  ? { state:'closed', icon:Clock, title:'Chưa xác nhận', reason:verifiedPurchaseReason?.value || catalogStorePurchaseReason(props.product,!!catalogPurchaseReason) }
  : noticeClosed.value
  ? { state: 'closed', icon: Clock, title: catalogObservedClosed.value || stageClosed.value || 'Quầy tạm nghỉ', reason: 'Gian hàng chưa nhận đơn' }
  : displayedStock.value > 0
    ? { state: 'held', icon: Hourglass, title: 'Tạm hết hàng', reason: 'Số lượng đang được giữ cho các đơn khác' }
    : { state: 'out', icon: PackageX, title: 'Hết hàng', reason: seller.value.storeId ? 'Gian hàng sẽ cập nhật khi có hàng' : 'Nhắn DOP để yêu cầu nhập lại' });
// The notice covers exactly the area the hidden info keeps, so rows stay the same height.
const noticeBox = ref<Record<string, string> | undefined>();
let noticeObserver: ResizeObserver | undefined;
function measureNotice() {
  const card = cardEl.value;
  const copy = copyEl.value;
  const bottom = bottomEl.value;
  if (!card || !copy || !bottom) return;
  const top = copy.offsetTop;
  // Some breakpoints make the price row display:contents (no box of its own): then the card's inner bottom edge is the end.
  const end = bottom.offsetHeight > 0
    ? bottom.offsetTop + bottom.offsetHeight
    : card.clientHeight - parseFloat(getComputedStyle(card).paddingBottom || '0');
  noticeBox.value = { insetBlockStart: top + 'px', blockSize: Math.max(0, end - top) + 'px' };
}
function watchNotice() {
  noticeObserver?.disconnect();
  noticeObserver = undefined;
  if (!unavailable.value || typeof ResizeObserver === 'undefined') { noticeBox.value = undefined; return; }
  measureNotice();
  noticeObserver = new ResizeObserver(measureNotice);
  for (const el of [cardEl.value, copyEl.value, bottomEl.value]) if (el) noticeObserver.observe(el);
}
watch(unavailable, () => { void nextTick(watchNotice); });
onMounted(watchNotice);
const badge = computed(() => resolveCardBadge(displayed.value, props.shelfContext));
const priceUnitLabel = computed(() => homeUnit.value ? null : browseUnit.value && (props.product.units?.length ?? 0) > 1 ? browseUnit.value.name : resolveCardPriceUnit(props.product));
const { lines: basketLines, groupPlan, groupConflict, blocked: groupBlocked, blockedReason: basketBlockedReason, writing, forGroup, add, step, target, route: basketRoute } = useBrowseBasket();
const groupTermsUnconfirmed = computed(()=>!!verifiedPurchaseReason && !!groupConflict(props.product));
const guardReason = computed(() => (verifiedPurchaseReason && !writing.value ? basketBlockedReason.value : '') || (props.purchaseGuard ? props.purchaseGuard.reason :
  verifiedPurchaseReason ? verifiedPurchaseReason.value || ((catalogPurchaseReason||dealsPurchaseReason) ? catalogStorePurchaseReason(props.product,!!catalogPurchaseReason) : '') || homeComboPurchaseReason(props.product) || (groupTermsUnconfirmed.value?'Thông tin món chưa xác nhận':'') || (forGroup.value?groupPlan(props.product,1,displayUnit.value).reason:'') : ''));
const guardPending = computed(() => !!props.purchaseGuard?.pending);
// The market supplies a fresh-offer adapter, but the actual buttons, exact-unit
// quantity and focus restoration belong to this common card.
const addDisplayed = (id: string, unitId?: string) => props.purchaseGuard
  ? props.purchaseGuard.add() : add(id, 1, unitId);
const addLabel = computed(() => forGroup.value ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ');
const cartLines = computed(() =>
  basketLines.value.filter(i => !v2 ? belongsToProduct(i, props.product) : i.id === props.product.id || i.productId === props.product.id)
);
const homeBasketReview = computed(() => !v2 && !!verifiedPurchaseReason && cartLines.value.some(line=>line.qty>0));
const exactUnit = (line: CartItem) => canonicalCartUnit(line, props.product);
const primaryCartLine = computed(() => !v2 && displayUnit.value
  ? cartLines.value.find(i => exactUnit(i) === displayUnit.value?.id)
  : homeUnit.value ? cartLines.value.find(i => i.unitId === homeUnit.value?.id || i.id === `${props.product.id}:${homeUnit.value?.id}`) : cartLines.value[0]);
const unitPlan = computed(() => displayUnit.value ? groupPlan(props.product, 1, displayUnit.value) : null);
const inCart = computed(() => props.purchaseGuard?.quantity ?? (!v2 && displayUnit.value ? cartUnitQuantity(props.product, cartLines.value, displayUnit.value.id) : unitPlan.value?.inCart ?? cartLines.value.reduce((sum, i) => sum + i.qty, 0)));
const atLimit = computed(() => {
  if (unitPlan.value) return !unitPlan.value.canAdd;
  if (hasUnits.value) {
    const baseStock = stockLimit(props.product);
    const usedBase = cartLines.value.reduce((sum, i) => sum + i.qty * (i.unitMultiplier || 1), 0);
    const minMult = Math.min(...units.value.map(u => u.multiplier || 1));
    return baseStock - usedBase < minMult;
  }
  return !v2 ? !groupPlan(props.product,1).canAdd : inCart.value >= stockLimit(props.product);
});
const physicalStock = computed(() => props.product.inventory?.quantity ?? 0);
const displayedStock = computed(() => Math.floor(physicalStock.value / (displayUnit.value?.multiplier ?? 1)));
// A low-stock caption is a purchase promise: report available, not reserved stock.
const stockInfo = computed(() => resolveStockDisplay(verifiedPurchaseReason && forGroup.value
  ? groupPlan(props.product,1,displayUnit.value).maxAdd : v2
  ? displayedStock.value : stockLimit(props.product, displayUnit.value?.multiplier)));
const adding = ref(false);
const stepping = ref(false);
const { confirmed: showAdded, confirm, clear } = useTransientConfirmation();
const wishing = computed(() => wishlistPending.value === props.product.id);
const smartMulti = computed(() => !v2 && !props.previewOnly && !slots.purchase && (props.product.units?.length ?? 0) > 1 && (!props.detailUnit || !!props.purchaseGuard?.addUnit));
const hasUnits = computed(() => smartMulti.value || (v2 && !homeUnit.value && (props.product.units?.length ?? 0) > 1));
const chosenLines = computed(() => cartLines.value.filter(i => i.qty > 0).map(line => ({
  line, unit: props.product.units?.find(u => u.id === exactUnit(line)),
})).sort((a,b) => (a.unit?.multiplier ?? Infinity)-(b.unit?.multiplier ?? Infinity)));
const smartSummary = computed(() => smartMulti.value && chosenLines.value.some(({unit}) => unit?.id !== displayUnit.value?.id));
const smartInline = computed(() => smartMulti.value && !smartSummary.value && inCart.value > 0);
const compactUnitName = (name:string) => name.replace(/\s+\d+(?:[.,]\d+)?\s*(?:ml|kg|g|l)\b/gi, '').replace(/^(lốc|vỉ|thùng)\s+(\d+)\s+(?:hộp|lon|gói|chai)$/i,'$1 $2').trim() || name;
const summaryLabels = computed(() => chosenLines.value.map(({line,unit}) => {
  const name = unit?.name ?? line.unitName ?? 'Quy cách cũ';
  const short = compactUnitName(name);
  const ambiguous = (props.product.units ?? []).filter(u => compactUnitName(u.name) === short).length > 1;
  return { full: `${line.qty} ${name}`, short: `${line.qty} ${ambiguous ? name : short.toLocaleLowerCase('vi')}` };
}));
const summaryText = computed(() => summaryLabels.value.slice(0,2).map(x=>x.short).join(' · ') +(summaryLabels.value.length>2 ? ` · +${summaryLabels.value.length-2}` : ''));
const summaryFull = computed(() => summaryLabels.value.map(x=>x.full).join(' · '));
const cartMode = computed(() => smartSummary.value ? 'summary' : (!hasUnits.value || smartInline.value) && inCart.value > 0 ? 'stepper' : 'add');
const cartActions = useCartActionScope();
function actionKey(unitId?: string) {
  const key = unitId ? `${props.product.id}:${unitId}` : props.product.id;
  return target.value ? `group:${target.value}:${key}` : key;
}
const lineKey = computed(() => actionKey(displayUnit.value?.id));
const cartAction = computed(() => cartActions.getLineState(lineKey.value));
const smartCartMode = computed(() => cartAction.value.busy && cartAction.value.side === 'add' ? 'add' :
  cartAction.value.busy && (cartAction.value.side === 'inc' || cartAction.value.side === 'dec') && cartMode.value !== 'summary'
    ? 'stepper' : cartMode.value);
const limitHint = computed(() => {
  if (v2 || smartCartMode.value !== 'stepper' || !atLimit.value || soldOut.value ||
      props.loading || props.previewOnly || slots.purchase || props.purchaseGuard?.availabilityUnconfirmed ||
      verifiedPurchaseReason?.value) return '';
  const reason = (unitPlan.value ?? groupPlan(props.product, 1)).reason;
  return quantityLimitLabel(inCart.value, forGroup.value, reason);
});
const cardAddName = computed(() => withCardSpec(hasUnits.value ? 'Chọn quy cách cho '+props.product.name :
  'Thêm '+buyName.value+(forGroup.value?' vào giỏ nhóm':' vào giỏ'),displayed.value));
const cardAddTitle = computed(() => guardReason.value || (soldOut.value ? 'Hết hàng' : atLimit.value ? 'Đã đạt giới hạn' : hasUnits.value ? 'Chọn quy cách' : addLabel.value));
const cardDisabled = computed(() => !!(groupBlocked.value || (guardPending.value && !cartAction.value.busy) || props.loading ||
  (!cartAction.value.busy && (adding.value || stepping.value)) ||
  (smartCartMode.value==='add' && !smartMulti.value && (guardReason.value || soldOut.value || (!hasUnits.value && atLimit.value)))));
const morphCart = ref(false);
watch(smartCartMode, () => {
  // Initial cart hydration, tab sync and updates to another SKU stay still.
  morphCart.value = !v2 && (adding.value || stepping.value);
});
// A healthy snapshot being rechecked still owns a stable card presentation.
// Keep the actual guard (including exact unit/stock) for disabled state and handlers.
const quietRefreshGuard = computed(() => !v2 && !soldOut.value && !atLimit.value &&
  !groupTermsUnconfirmed.value && (
    (props.purchaseGuard?.quiet === true && !!guardReason.value && !props.purchaseGuard.priceUnconfirmed) ||
    (!props.purchaseGuard && hasCatalogSnapshot.value &&
      ['Đang cập nhật sản phẩm','Đang cập nhật giá và tồn kho'].includes(guardReason.value) &&
      !catalogStorePurchaseReason(props.product,!dealsPurchaseReason) && !homeComboPurchaseReason(props.product))
  ));
const waitingForBasket = computed(() => !cartAction.value.busy && !props.purchaseGuard?.busy &&
  (writing.value || guardPending.value || quietRefreshGuard.value) &&
  (!guardReason.value || quietRefreshGuard.value) && !props.loading && !soldOut.value);
const units = computed(() => props.product.units ?? []);
const isCombo = computed(() => props.product.category === 'combo');
const buyName = computed(() => v2 && isCombo.value && !/^combo\b/i.test(props.product.name)
  ? 'combo ' + props.product.name
  : props.product.name
);
const floorShadowStyle = computed(() =>
  isCombo.value || props.loading ? undefined : productFloorStyle(displayed.value.imagePath),
);
// V1 and V3 let the packshots show the combo. V2 retains its original contents line.
// Listings show only the default (smallest) unit; search results (`allUnits`) also list the other units.
const specLine = computed(() =>
  isCombo.value
    ? (__STOREFRONT_DESIGN__ === 'v2' ? resolveComboContents(comboComposition.value.get(props.product.id) ?? []) : '')
    : homeUnit.value?.name ?? (browseUnit.value
      ? v2 && props.allUnits && (props.product.units?.length ?? 0) > 1
        ? props.product.units!.filter(unit => unit.id !== browseUnit.value?.id).map(unit => unit.name.trim()).filter(Boolean).join(' · ')
        : browseUnit.value.name
      : props.allUnits ? resolveCardSpec(props.product) : props.product.unit?.trim() ?? ''),
);
// Accessible names carry the spec, so same-name products stay distinguishable.
const titleLabel = computed(() => {
  if (props.searchTitle) {
    const visible = `${props.searchTitle.main} ${props.searchTitle.variant}`;
    const label = withCardSpec(visible, displayed.value);
    return visible === props.product.name ? label : `${label}. Tên đầy đủ: ${props.product.name}`;
  }
  const label = withCardSpec(props.product.name, displayed.value);
  return label === props.product.name ? undefined : label;
});
const showUnitPicker = ref(false);
const pickerMorphUnit = ref<string>();
function pickerAction(u: ProductUnit) { return cartActions.getLineState(actionKey(u.id)); }
function pickerMode(u: ProductUnit) {
  const action = pickerAction(u);
  return action.busy ? action.side === 'add' ? 'add' : 'stepper' : unitInCartQty(u.id)>0 ? 'stepper' : 'add';
}
function pickerQuietLock(u: ProductUnit) {
  // A real stock/offer error remains visible. A routine read or a write
  // for another exact unit must not repaint this row as unavailable.
  return !pickerAction(u).busy && groupPlan(props.product,1,u).canAdd &&
    !props.purchaseGuard?.unitReason?.(u) &&
    (waitingForBasket.value || (stepping.value && (!guardReason.value || quietRefreshGuard.value)));
}
function pickerBlocked(u: ProductUnit) {
  return !pickerAction(u).busy && (groupBlocked.value || guardPending.value || adding.value || stepping.value || props.loading);
}
const unitTriggerEl = ref<HTMLButtonElement | null>(null);
const unitDialogEl = ref<HTMLElement | null>(null);
const specTriggerEl = ref<HTMLButtonElement | null>(null);
let pickerOpener: HTMLElement | null = null;
let pickerSession = -1;
let pickerBasketSession: ReturnType<typeof personalCartSession> | undefined;
let alive = true;
// V1 uses the browser top layer so a six-column card never constrains the
// exact-unit editor or clips it inside a horizontal shelf.
const pickerPosition = ref<Record<string, string>>({});
const nativePicker = !v2 && typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
function positionPicker() {
  if (!nativePicker || !showUnitPicker.value || !cardEl.value) return;
  if (window.innerWidth < 768) {
    pickerPosition.value = {};
    return;
  }
  const anchor = cardEl.value.getBoundingClientRect();
  const width = Math.min(Math.max(anchor.width, 304), 320, window.innerWidth - 24);
  const height = Math.min(320, window.innerHeight - 24);
  pickerPosition.value = {
    width: width + 'px',
    left: Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12)) + 'px',
    bottom: Math.max(12, Math.min(window.innerHeight - anchor.bottom, window.innerHeight - height - 12)) + 'px',
    maxHeight: height + 'px',
  };
}

function pickerLimitHint(u: ProductUnit) {
  const qty = unitInCartQty(u.id);
  return props.purchaseGuard?.unitReason?.(u) || verifiedPurchaseReason?.value ||
    (qty ? 'Tối đa ' + qty : 'Chưa đủ tồn');
}
function unitCanAdd(u: ProductUnit) {
  return !(!props.purchaseGuard && verifiedPurchaseReason?.value) && !props.purchaseGuard?.unitReason?.(u) && groupPlan(props.product, 1, u).canAdd;
}

function openUnitPicker(event?: MouseEvent) {
  if (event?.currentTarget instanceof HTMLElement) pickerOpener = event.currentTarget;
  pickerSession = sessionRevision();
  pickerBasketSession = personalCartSession();
  showUnitPicker.value = true;
}
function closeUnitPicker(restoreFocus = false) {
  const wasOpen = showUnitPicker.value;
  showUnitPicker.value = false;
  if (wasOpen && restoreFocus) {
    void nextTick(() => (pickerOpener?.isConnected && !pickerOpener.hasAttribute('disabled') ? pickerOpener : unitTriggerEl.value ?? bottomEl.value?.querySelector<HTMLElement>('.card-unit-summary:enabled, .cart-add-btn:enabled, .card-qty-btn:enabled') ?? specTriggerEl.value)?.focus({ preventScroll: true }));
  }
}

function isNativeBackdropPress(event: MouseEvent) {
  if (!nativePicker || !unitDialogEl.value) return false;
  const dialog = unitDialogEl.value;
  const rect = dialog.getBoundingClientRect();
  const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  return !dialog.contains(event.target as Node | null) || ((event.type === 'pointerdown' || event.detail > 0) && outside);
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!showUnitPicker.value) return;
  if (isNativeBackdropPress(event)) {
    // Keep the top layer in place through pointerup/click so an outside
    // press cannot activate the underlying card after dismissing.
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const target = event.target as Node | null;
  if (target && cardEl.value && !cardEl.value.contains(target) && !unitDialogEl.value?.contains(target)) {
    closeUnitPicker(false);
  }
}

function onDocumentPickerClick(event: MouseEvent) {
  if (showUnitPicker.value && isNativeBackdropPress(event)) {
    event.preventDefault();
    event.stopPropagation();
    closeUnitPicker(true);
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (!showUnitPicker.value) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeUnitPicker(true);
    return;
  }
  if (event.key === 'Tab' && unitDialogEl.value) {
    const focusable = Array.from(
      unitDialogEl.value.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]'),
    ).filter(el => el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0]!, last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

watch(showUnitPicker, async (open) => {
  if (open) {
    document.addEventListener('pointerdown', onDocumentPointerDown, nativePicker);
    if (nativePicker) document.addEventListener('click', onDocumentPickerClick, true);
    document.addEventListener('keydown', onDocumentKeyDown);
    await nextTick();
    if (showUnitPicker.value && unitDialogEl.value) {
      if (nativePicker) {
        positionPicker();
        unitDialogEl.value.showPopover();
        window.addEventListener('resize', positionPicker);
        window.addEventListener('scroll', positionPicker, true);
      }
      const firstChoice = unitDialogEl.value.querySelector<HTMLElement>(
        '.card-unit-list button:not([disabled]), .card-unit-close',
      );
      firstChoice?.focus({ preventScroll: true });
    }
  } else {
    document.removeEventListener('pointerdown', onDocumentPointerDown, nativePicker);
    document.removeEventListener('click', onDocumentPickerClick, true);
    document.removeEventListener('keydown', onDocumentKeyDown);
    window.removeEventListener('resize', positionPicker);
    window.removeEventListener('scroll', positionPicker, true);
  }
});

watch([() => props.product.id, () => homeUnit.value?.id, target], () => {
  clear();
  closeUnitPicker();
});

const retailLines = computed(()=>comboRetailLines(comboComposition.value.get(props.product.id)??[]));
const retail = computed(()=>comboRetailByProduct(comboComposition.value.get(props.product.id)??[]));
const retailAria = computed(()=>isCombo.value && (!v2||v3) ? retailDescription(retailLines.value) : '');
const cardArtwork = computed(() => __STOREFRONT_DESIGN__ === 'v2' ? undefined : comboCardArtwork.value.get(props.product.id));
const components = computed(() => {
  const items = cardArtwork.value?.items ?? comboComponents.value.get(props.product.id) ?? [];
  return v3 ? arrangeComboCardPacks(items) : items;
});
// V3 shares a single paint/backdrop shell with the homepage. Other designs retain the article.
function unitInCartQty(unitId: string) {
  return !v2 ? cartUnitQuantity(props.product,cartLines.value,unitId) : cartLines.value.find(i => i.unitId === unitId)?.qty ?? 0;
}
// Vue replaces the add button with a stepper, and disables it during updates.
async function restoreCartFocus(event: MouseEvent, id: string, delta: number) {
  if (v2 || event.detail !== 0 || !cardEl.value) return;
  await nextTick();
  if (!alive || props.product.id !== id) return;
  if (document.activeElement !== document.body && document.activeElement !== event.target) return;
  const plus = delta > 0 && bottomEl.value?.querySelector<HTMLButtonElement>('.card-qty-btn--plus:enabled');
  const target = plus || bottomEl.value?.querySelector<HTMLButtonElement>('.card-qty-btn:enabled, .cart-add-btn:enabled, .card-unit-summary:enabled');
  target?.focus({ preventScroll: true });
}
async function addOne(event: MouseEvent) {
  if (groupBlocked.value || guardPending.value || adding.value || stepping.value || props.loading) return;
  if (hasUnits.value && (!guardReason.value || smartMulti.value)) {
    openUnitPicker(event);
    return;
  }
  if (guardReason.value || soldOut.value) return;
  if (atLimit.value) return;
  const id = props.product.id;
  clear();
  adding.value = true;
  try {
    const unitId = displayUnit.value?.id;
    const destination = target.value;
    const ok = v2 ? await addDisplayed(id, unitId) : await cartActions.runLineMutation(lineKey.value, {
      side: 'add', confirmedQty: inCart.value, nextQty: inCart.value + 1,
      work: async () => (await addDisplayed(id, unitId)) && target.value === destination,
    });
    if (ok && alive && props.product.id === id && displayUnit.value?.id === unitId && target.value === destination) confirm();
  } finally {
    adding.value = false;
    await restoreCartFocus(event, id, 1);
  }
}
async function addWithUnit(u: ProductUnit) {
  if (groupBlocked.value || guardPending.value || adding.value || stepping.value || props.loading || !unitCanAdd(u)) return;
  adding.value = true;
  try {
    if (await (props.purchaseGuard?.addUnit ? props.purchaseGuard.addUnit(u) : add(props.product.id, 1, u.id)) && alive) {
      if (!smartMulti.value) closeUnitPicker(true);
      confirm();
    }
  } finally {
    adding.value = false;
  }
}
async function stepUnit(u: ProductUnit, delta: number) {
  if (pickerSession !== sessionRevision() || pickerBasketSession !== personalCartSession()) { closeUnitPicker(true); return; }
  if (groupBlocked.value || guardPending.value || adding.value || stepping.value || props.loading) return;
  if (delta > 0 && !unitCanAdd(u)) return;
  const line = cartLines.value.find(i => exactUnit(i) === u.id);
  if (delta < 0 && !line) return;
  stepping.value = true;
  pickerMorphUnit.value = u.id;
  const confirmedQty = unitInCartQty(u.id), destination = target.value, productId = props.product.id;
  try {
    await cartActions.runLineMutation(actionKey(u.id), {
      side: confirmedQty === 0 ? 'add' : delta > 0 ? 'inc' : 'dec',
      confirmedQty, nextQty: Math.max(0,confirmedQty+delta),
      work: async () => {
        let result: boolean | void;
        if (delta > 0) result = await (props.purchaseGuard?.addUnit ? props.purchaseGuard.addUnit(u) : add(productId,1,u.id));
        else if (props.purchaseGuard?.removeUnit) result = await props.purchaseGuard.removeUnit(u);
        else if (line) result = await step(line,-1);
        else return false;
        await nextTick();
        return result !== false && target.value === destination && props.product.id === productId &&
          unitInCartQty(u.id) === Math.max(0,confirmedQty+delta);
      },
    });
  } finally {
    stepping.value = false;
    await nextTick();
    if (pickerMorphUnit.value === u.id) pickerMorphUnit.value = undefined;
    // SmartCartButton restores the exact originating control for keyboard
    // users. Do not override it by focusing the first button in this row.
  }
}
async function stepQuantity(delta: number, event: MouseEvent) {
  if (groupBlocked.value || guardPending.value || stepping.value || adding.value || props.loading) return;
  if (delta > 0 && (soldOut.value || atLimit.value || guardReason.value)) return;
  const id = props.product.id;
  stepping.value = true;
  try {
    const confirmedQty = inCart.value, destination = target.value;
    const work = async () => {
      let result: boolean | void;
      if (delta > 0 && (props.purchaseGuard || confirmedQty === 0)) {
        result = await addDisplayed(id, displayUnit.value?.id);
      } else if (delta < 0 && props.purchaseGuard) {
        result = await props.purchaseGuard.remove();
      } else if (primaryCartLine.value) {
        result = await step(primaryCartLine.value, delta);
      } else return false;
      await nextTick();
      if (v2) return result;
      // Legacy personal step returns void even on rejection. Use confirmed readback,
      // not the optimistic preview, and never accept a different basket or SKU.
      return result !== false && target.value === destination && props.product.id === id && inCart.value === Math.max(0, confirmedQty + delta);
    };
    if (v2) await work();
    else await cartActions.runLineMutation(lineKey.value, {
      side: delta > 0 ? 'inc' : 'dec', confirmedQty, nextQty: Math.max(0, confirmedQty + delta), work,
    });
  } finally {
    stepping.value = false;
    await restoreCartFocus(event, id, delta);
  }
}
onBeforeUnmount(() => {
  alive = false;
  noticeObserver?.disconnect();
  document.removeEventListener('pointerdown', onDocumentPointerDown, nativePicker);
  document.removeEventListener('click', onDocumentPickerClick, true);
  document.removeEventListener('keydown', onDocumentKeyDown);
  window.removeEventListener('resize', positionPicker);
  window.removeEventListener('scroll', positionPicker, true);
});
</script>

<template>
  <component
    :is="CardRoot"
    :ref="bindCardRoot"
    v-bind="v3 ? { product: displayed, items: isCombo ? components : [], loading, unavailable } : {}"
    class="product-card commerce-product-card"
    :data-v2-shelf-sku="v2 ? product.id : undefined"
    :data-partner-card="!v2 && seller.storeId ? 'true' : undefined"
    :class="{ loading, 'commerce-combo-card': product.category === 'combo', 'commerce-sold-out': soldOut && !loading && !$slots.purchase && !purchaseGuard && !previewOnly, 'card-preview-only': previewOnly, 'has-unit-picker-open': showUnitPicker, 'smart-cart-multi': smartMulti }"
    :aria-busy="(v2 ? loading || adding || stepping || wishing : loading) || undefined"
  >
    <div class="commerce-card-visual">
      <div class="product-top">
        <span v-if="badge && !purchaseGuard?.priceUnconfirmed && !groupTermsUnconfirmed" class="badge" :class="'badge-' + badge.kind">{{ badge.label }}</span>
        <span v-else class="badge-spacer" aria-hidden="true"></span>
        <button
          type="button"
          class="wish-btn"
          v-if="!previewOnly"
          :class="{ active: favorite, 'btn-ghost': !v2 }"
          :aria-pressed="catalogWishlistUnread ? undefined : favorite"
          :aria-label="withCardSpec('Yêu thích ' + product.name, displayed) + (catalogWishlistUnknown ? ' — chưa xác nhận' : '')"
          :title="catalogWishlistUnknown ? 'Kiểm tra trạng thái yêu thích' : undefined"
          :disabled="loading || wishlistPending !== null || purchaseGuard?.networkLocked"
          :aria-busy="wishing || (catalogWishlistUnknown && wishlistStatus==='loading') || undefined"
          @click="emit('wish', product.id)"
        >
          <LoaderCircle v-if="wishing || (catalogWishlistUnread && wishlistStatus==='loading')" class="commerce214-spinner" :size="17" aria-hidden="true" />
          <Clock v-else-if="catalogWishlistUnread" :size="17" aria-hidden="true" />
          <Heart v-else :size="17" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true" />
        </button>
      </div>
      <!-- Same destination as the title link: kept clickable for pointer users but
           out of the Tab order and accessibility tree so each card has one link. -->
      <div v-if="unavailable" class="product-media" :class="{ 'has-product-floor': floorShadowStyle }" :style="floorShadowStyle">
        <ComboArtwork v-if="components.length" :items="components" :remaining="cardArtwork?.remaining" :eager="eager" :responsive-sizes="COMBO_CARD_SIZES" floor />
        <ProductArtworkImage v-else-if="!isCombo" class="product-img" :product="displayed" :eager="eager" :responsive-sizes="PRODUCT_CARD_SIZES" />
      </div>
      <RouterLink
        v-else
        class="product-media"
        :title="!v2 ? product.name : undefined"
        :class="{ 'has-product-floor': floorShadowStyle }"
        :style="floorShadowStyle"
        :to="detailLink"
        tabindex="-1"
        aria-hidden="true"
        :aria-disabled="loading || undefined"
        @click="loading && $event.preventDefault()"
      >
        <span v-if="loading" class="skeleton-row" aria-hidden="true"></span>
        <ComboArtwork v-if="components.length" :items="components" :remaining="cardArtwork?.remaining" :eager="eager" :responsive-sizes="COMBO_CARD_SIZES" :retail="(!v2 || v3) && !loading ? retail : undefined" floor />
        <ProductArtworkImage v-else-if="!isCombo" class="product-img" :product="displayed" :eager="eager" :responsive-sizes="PRODUCT_CARD_SIZES" />
      </RouterLink>
      <span v-if="limitHint" class="commerce-stock-quantity card-stock-on-stage card-limit" data-low="true">{{ limitHint }}</span>
      <span v-else-if="!v2 && stockInfo.isLow && !soldOut && !loading && !purchaseGuard?.availabilityUnconfirmed && !homePurchaseReason && !catalogPurchaseReason" class="commerce-stock-quantity card-stock-on-stage" data-low="true">{{ stockInfo.caption }}</span>
      <div v-if="legacyRibbon" class="commerce-stock-ribbon" :data-state="stageClosed || (!v2 && product.partnerStore?.isOpenNow === false) ? 'closed' : displayedStock > 0 ? 'held' : 'out'">
        <component :is="stageClosed || (!v2 && product.partnerStore?.isOpenNow === false) ? Clock : displayedStock > 0 ? Hourglass : PackageX" v-if="!v2" class="commerce-stock-icon" :size="26" :stroke-width="1.6" aria-hidden="true" />
        <strong>{{ stageClosed || (!v2 && product.partnerStore?.isOpenNow === false ? 'Quầy tạm nghỉ' : displayedStock > 0 ? 'Tạm hết hàng' : 'Hết hàng') }}</strong>
        <span>{{ stageClosed || (!v2 && product.partnerStore?.isOpenNow === false) ? 'Gian hàng chưa nhận đơn' : displayedStock > 0 ? 'Số lượng đang được giữ cho các đơn khác' : (!v2 || v3) && seller.storeId ? 'Gian hàng sẽ cập nhật khi có hàng' : 'Nhắn DOP để yêu cầu nhập lại' }}</span>
      </div>
    </div>
    <div ref="copyEl" class="commerce-card-copy">
      <StageSellerIdentity v-if="v3 && !loading && !isCombo" :product="product" compact-card />
      <RouterLink
        class="product-title"
        :class="{ 'product-title--search-variant': searchTitle }"
        :aria-label="retailAria ? (titleLabel || product.name)+'. Giá lẻ: '+retailAria : titleLabel"
        :to="detailLink"
        :title="product.name"
        :aria-description="!v2 ? 'Gian hàng: ' + seller.name : undefined"
        :aria-disabled="loading || undefined"
        @click="loading && $event.preventDefault()"
      >
        <template v-if="searchTitle">
          <span class="product-title__search-main">{{ searchTitle.main }}</span>
          <span class="product-title__search-variant">{{ searchTitle.variant }}</span>
        </template>
        <template v-else>{{ product.name }}</template>
      </RouterLink>
      <div v-if="specLine || (v2 && stockInfo.isLow && !soldOut)" class="commerce-card-subinfo">
        <button v-if="specLine && smartMulti" ref="specTriggerEl" class="btn-ghost commerce-units-tag card-unit-trigger" type="button" :aria-label="'Đổi quy cách cho '+product.name" :aria-expanded="showUnitPicker" @click.stop="openUnitPicker($event)" :title="specLine"><span>{{ specLine }}</span><ChevronDown :size="12" aria-hidden="true" /></button>
        <span v-else-if="specLine" class="commerce-units-tag" :class="{ 'commerce-units-tag--contents': isCombo }" :title="specLine">{{ specLine }}</span>
        <!-- In-stock is the default, so only low stock is announced; sold-out has its own ribbon. -->
        <span v-if="v2 && stockInfo.isLow && !soldOut" class="commerce-stock-quantity card-stock-in-copy" data-low="true">{{ stockInfo.caption }}</span>
      </div>
      <slot v-if="isCombo" name="combo-status" />
    </div>
    <div ref="bottomEl" class="product-bottom" :class="{ 'card-wide-price': !v2 && (inCart >= 100 || [displayed.price, displayed.oldPrice].some(amount => amount != null && formatMoney(amount).length > 7)) }">
      <div v-if="purchaseGuard?.priceUnconfirmed || groupTermsUnconfirmed" class="price-col"><span class="price-unit" role="status">Giá chưa xác nhận</span></div>
      <PriceDisplay v-else :price="displayed.price" :old-price="displayed.oldPrice" :unit-label="priceUnitLabel" :class="{ 'price-unit-repeated': !v2 && priceUnitLabel && priceUnitLabel === specLine }" />

      <slot v-if="$slots.purchase" name="purchase" />
      <template v-else-if="!previewOnly">
      <SmartCartButton v-if="!v2" :mode="smartCartMode" :product-name="product.name" :quantity="inCart"
        :basket-lock="waitingForBasket" :quiet-guard="quietRefreshGuard" :optimistic-qty="cartAction.optimisticQty" :rollback-error="cartAction.error" :animate-morph="morphCart" morphable :pending-side="cartAction.side" :busy="cartAction.busy || !!purchaseGuard?.busy"
        :disabled="cardDisabled" :increase-disabled="!!guardReason || soldOut || atLimit" :confirmed="showAdded && smartCartMode !== 'add'"
        :disabled-reason="guardReason || limitHint" :add-label="cardAddName" :add-title="cardAddTitle" :add-caption="addLabel"
        :summary-text="summaryText" :summary-full="summaryFull" :has-units="hasUnits" :smart-multi="smartMulti"
        :unit-badge-count="!smartMulti && hasUnits && inCart > 0 ? inCart : undefined"
        :for-group="forGroup" :market-pick="!!purchaseGuard" :expanded="showUnitPicker"
        :aria-description="seller.storeId ? 'Gian hàng: '+seller.name : undefined"
        @add="addOne" @open-units="smartSummary ? openUnitPicker($event) : addOne($event)" @step="stepQuantity" />
      <div v-else-if="!hasUnits && inCart > 0 && (!soldOut || purchaseGuard)" class="card-qty-stepper" role="group" :aria-label="'Số lượng ' + product.name + ' trong giỏ'">
        <button
          type="button"
          class="card-qty-btn"
          :aria-label="inCart === 1 ? 'Xóa ' + product.name + ' khỏi giỏ' : 'Giảm số lượng ' + product.name"
          :disabled="groupBlocked || guardPending || loading || stepping || adding"
          @click="stepQuantity(-1, $event)"
        >
          <Minus :size="14" aria-hidden="true" />
        </button>
        <span class="card-qty-value" aria-live="polite">{{ inCart }}</span>
        <button
          type="button"
          class="card-qty-btn card-qty-btn--plus"
          :aria-label="'Tăng số lượng ' + product.name + (guardReason ? ' — ' + guardReason : '')"
          :title="guardReason || undefined"
          :data-market-pick="purchaseGuard ? true : undefined"
          :disabled="groupBlocked || guardPending || !!guardReason || soldOut || atLimit || loading || stepping || adding"
          @click="stepQuantity(1, $event)"
        >
          <Plus :size="14" aria-hidden="true" />
        </button>
      </div>
      <button
        v-else
        ref="unitTriggerEl"
        type="button"
        class="cart-add-btn"
        :class="{ added: showAdded, 'has-units': hasUnits, 'has-unit-cart': !smartMulti && hasUnits && inCart > 0, 'market-card-add': purchaseGuard }"
        :data-market-pick="purchaseGuard ? true : undefined"
        :aria-label="guardReason ? guardReason + ': ' + product.name : withCardSpec(hasUnits ? 'Chọn quy cách cho ' + product.name : 'Thêm ' + buyName + (forGroup ? ' vào giỏ nhóm' : ' vào giỏ'), displayed)"
        :aria-expanded="hasUnits ? showUnitPicker : undefined"
        :title="guardReason || (soldOut ? 'Hết hàng' : atLimit ? 'Đã đạt giới hạn' : hasUnits ? 'Chọn quy cách' : addLabel)"
        :disabled="groupBlocked || guardPending || (!smartMulti && (!!guardReason || soldOut || (!hasUnits && atLimit))) || loading || adding"
        :aria-busy="adding || undefined"
        @click="addOne"
      >
        <LoaderCircle v-if="adding || purchaseGuard?.busy" class="commerce214-spinner" :size="17" aria-hidden="true" />
        <span v-else-if="purchaseGuard && guardReason" class="market-card-state card-action-state">{{ guardReason }}</span>
        <Check v-else-if="showAdded" :size="17" aria-hidden="true" />
        <Plus v-else-if="stageAdd && !isCombo" class="cart-add-cart-icon" :size="22" aria-hidden="true" />
        <ShoppingCart v-else class="cart-add-cart-icon" :size="18" aria-hidden="true" />
        <span v-if="isCombo" class="v2-combo-add-caption" aria-hidden="true">
          <Plus v-if="!adding && !showAdded && !soldOut && !groupBlocked && !atLimit" :size="16" />
          {{ adding ? 'Đang thêm…' : showAdded ? 'Đã thêm' : soldOut ? 'Hết hàng' : atLimit ? 'Đã đủ' : groupBlocked ? 'Chưa thể thêm' : hasUnits ? 'Chọn quy cách' : 'Thêm combo' }}
        </span>
        <span v-if="!smartMulti && hasUnits && inCart > 0 && !adding && !showAdded" class="cart-unit-badge-count" aria-hidden="true">{{ inCart }}</span>
        <span class="add-caption sr-only" aria-live="polite">{{ adding ? 'Đang thêm' : showAdded ? 'Đã thêm' : catalogCard && noticeClosed ? 'Gian hàng chưa nhận đơn' : soldOut ? 'Hết hàng' : atLimit ? 'Đã đủ' : !smartMulti && hasUnits && inCart > 0 ? `Chọn quy cách (${inCart})` : addLabel }}</span>
      </button>
      </template>
    </div>

    <div v-if="unavailable" class="commerce-stock-notice" :data-state="stockNotice.state" :style="noticeBox">
      <component :is="stockNotice.icon" class="commerce-stock-icon" :size="22" :stroke-width="1.7" aria-hidden="true" />
      <span class="commerce-stock-notice__text">
        <span class="sr-only">{{ product.name }}: </span>
        <strong>{{ stockNotice.title }}</strong>
        <RouterLink v-if="homeBasketReview" :to="basketRoute" :aria-label="'Kiểm tra giỏ: '+product.name">Kiểm tra giỏ</RouterLink>
        <span v-else>{{ stockNotice.reason }}</span>
      </span>
    </div>

    <!-- Mobile Backdrop for Bottom-Sheet Unit Picker -->
    <div
      v-if="showUnitPicker && !nativePicker"
      class="card-unit-backdrop"
      aria-hidden="true"
      @click.stop="closeUnitPicker(false)"
    />

    <!-- Anchored Unit Picker Popover (Card-anchored on Desktop, Bottom Sheet on Mobile) -->
    <div
      v-if="showUnitPicker"
      ref="unitDialogEl"
      class="card-unit-popover" tabindex="-1"
      :popover="nativePicker ? 'manual' : undefined" :style="nativePicker ? pickerPosition : undefined"
      role="dialog"
      aria-modal="true"
      :aria-description="!v2 && seller.storeId ? 'Gian hàng: ' + seller.name : undefined"
      :aria-label="'Chọn quy cách cho ' + product.name + ' · ' + addLabel"
      @click.stop
    >
      <div class="card-unit-header">
        <div class="card-unit-heading">
          <span class="card-unit-title">Chọn quy cách</span>
          <span class="card-unit-product">{{ product.name }} · {{ addLabel }}</span>
        </div>
        <button type="button" class="card-unit-close" :class="{ 'btn-ghost': !v2 }" @click="closeUnitPicker(true)" aria-label="Đóng chọn quy cách">
          <X :size="16" aria-hidden="true" />
        </button>
      </div>
      <div class="card-unit-list">
        <template v-if="smartMulti">
          <div v-for="u in units" :key="u.id" class="card-unit-option smart-unit-option">
            <span class="card-unit-art" aria-hidden="true"><ProductArtworkImage :product="homeUnitDisplay(product,u)" alt="" eager/><small v-if="u.multiplier>1" class="card-unit-multiplier">×{{u.multiplier}}</small></span>
            <span class="card-unit-info"><span class="card-unit-name">{{u.name}}</span><strong class="card-unit-price">{{groupTermsUnconfirmed ? "Chưa xác nhận" : formatMoney(u.price)}}</strong><small v-if="!unitCanAdd(u) && !pickerQuietLock(u) && !pickerAction(u).busy" class="card-unit-in-cart">{{pickerLimitHint(u)}}</small></span>
            <SmartCartButton :mode="pickerMode(u)" :product-name="u.name" :quantity="unitInCartQty(u.id)"
              :quantity-label="'Số lượng '+u.name+' trong giỏ'" :min="0"
              :add-label="'Thêm '+u.name+' — '+formatMoney(u.price)"
              :busy="pickerAction(u).busy" :pending-side="pickerAction(u).side" :optimistic-qty="pickerAction(u).optimisticQty" :rollback-error="pickerAction(u).error" :animate-morph="pickerMorphUnit===u.id" morphable
              :disabled="pickerBlocked(u) || (pickerMode(u)==='add' && !unitCanAdd(u) && !pickerAction(u).busy)"
              :disabled-reason="pickerMode(u)==='stepper' && !unitCanAdd(u) && !pickerQuietLock(u) ? pickerLimitHint(u) : ''"
              :increase-disabled="!unitCanAdd(u)" :basket-lock="pickerQuietLock(u)" :quiet-guard="pickerQuietLock(u)"
              @add="()=>stepUnit(u,1)" @step="delta=>stepUnit(u,delta)" />
          </div>
          <RouterLink v-if="chosenLines.some(x=>!x.unit)" :to="forGroup ? {name:'group-order',params:{code:target}} : '/cart'" class="purchase-text-link">Kiểm tra quy cách cũ trong giỏ</RouterLink>
        </template>
        <button v-else
          v-for="u in units"
          :key="u.id"
          type="button"
          class="card-unit-option"
          :disabled="groupBlocked || loading || adding || !unitCanAdd(u)"
          @click="addWithUnit(u)"
        >
          <span v-if="!v2" class="card-unit-art" aria-hidden="true">
            <ProductArtworkImage :product="homeUnitDisplay(product, u)" alt="" eager />
            <small v-if="u.multiplier > 1" class="card-unit-multiplier">×{{ u.multiplier }}</small>
          </span>
          <span class="card-unit-info">
            <span class="card-unit-name">{{ u.name }}</span>
            <span v-if="!unitCanAdd(u)" class="card-unit-in-cart">Chưa đủ tồn</span>
            <span v-else-if="unitInCartQty(u.id) > 0" class="card-unit-in-cart">Đang có {{ unitInCartQty(u.id) }}</span>
          </span>
          <strong class="card-unit-price">{{ formatMoney(u.price) }}</strong>
          <Plus v-if="!v2" class="card-unit-add-icon" :size="16" aria-hidden="true" />
        </button>
      </div>
    </div>
  </component>
</template>
<style scoped>
.product-title {
  display: block;
  width: 100%;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: var(--commerce-card-leading, var(--leading-snug));
  height: auto;
  min-height: 0;
  max-height: none;
}
.commerce-card-subinfo {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 2px;
  /* One spec line; low stock adds a second. Keeps rows aligned across cards. */
  min-height: var(--space-4);
  justify-content: flex-start;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.commerce-units-tag {
  display: block;
  width: 100%;
  min-width: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-snug);
  color: var(--text-muted);
  font-weight: var(--font-medium);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.commerce-units-tag--contents {
  /* A combo lists several items, so it may wrap to two lines before it truncates. */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  white-space: normal;
}
.commerce-stock-quantity {
  display: block;
  width: 100%;
  min-width: 0;
  font-size: var(--text-xs);
  line-height: var(--leading-snug);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.commerce-stock-quantity[data-low="true"] {
  color: var(--status-warning-text);
  font-weight: var(--font-semibold);
}
.badge-spacer {
  flex: 1;
}
.product-bottom {
  position: relative;
}
.has-unit-picker-open {
  z-index: var(--z-tooltip);
  transform: none !important;
}
.card-unit-backdrop {
  display: none;
}
.card-unit-popover {
  position: absolute;
  left: var(--space-2);
  right: var(--space-2);
  bottom: var(--space-2);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-2);
  box-shadow: var(--shadow-float);
  z-index: var(--z-drawer);
}
@media (prefers-reduced-motion: no-preference) {
  .card-unit-popover {
    animation: card-unit-pop-in var(--motion-base) var(--ease-out) both;
  }
}
@keyframes card-unit-pop-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.card-unit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  padding: 0 2px;
}
.card-unit-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.card-unit-title {
  font-size: var(--text-xs);
  font-weight: var(--font-bold);
  letter-spacing: 0.01em;
  color: var(--text-primary);
}
.card-unit-product {
  display: none;
  font-size: var(--text-xs);
  font-weight: var(--font-medium);
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.card-unit-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--btn-height-sm);
  height: var(--btn-height-sm);
  min-width: var(--btn-height-sm);
  min-height: var(--btn-height-sm);
  margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-1)) calc(-1 * var(--space-1)) 0;
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  background: var(--bg-subtle);
  color: var(--text-primary);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--motion-base) var(--ease-out), color var(--motion-base) var(--ease-out), transform var(--motion-fast) var(--ease-out);
}
.card-unit-close:hover {
  background: var(--cta-secondary-hover);
  color: var(--cta-primary-bg);
}
.card-unit-close:active {
  transform: scale(0.95);
}
.card-unit-close:focus-visible {
  outline: var(--focus-outline);
  outline-offset: 2px;
}
.card-unit-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.card-unit-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--space-10);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--bg-subtle);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--motion-base) var(--ease-out), background-color var(--motion-base) var(--ease-out), transform var(--motion-fast) var(--ease-out);
}
.card-unit-option:hover {
  border-color: var(--cta-primary-bg);
  background: var(--cta-secondary-hover);
}
.card-unit-option:active {
  transform: scale(0.98);
}
.card-unit-option:focus-visible {
  outline: var(--focus-outline);
  outline-offset: 1px;
}
@media (pointer: coarse) {
  .card-unit-close {
    width: var(--btn-height-md);
    height: var(--btn-height-md);
    min-width: var(--btn-height-md);
    min-height: var(--btn-height-md);
  }
  .card-unit-option {
    min-height: var(--btn-height-md);
  }
}
.card-unit-info {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  min-width: 0;
  flex: 1;
}
.card-unit-name {
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
/* Narrow cards (4-up tablet rows, 2-up phone grids): stack name over price so the unit name is never cut. */
@container commerce-card (max-width: 190px) {
  .card-unit-option {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }
  .card-unit-info {
    width: 100%;
    flex: none;
  }
  .card-unit-name {
    white-space: normal;
    overflow: visible;
  }
}
.card-unit-in-cart {
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--cta-primary-bg);
  white-space: nowrap;
  flex-shrink: 0;
}
.card-unit-price {
  font-size: var(--text-xs);
  font-weight: var(--font-bold);
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
  white-space: nowrap;
  flex-shrink: 0;
}
.cart-unit-badge-count {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 18px;
  height: 18px;
  padding: 0 var(--space-1);
  border-radius: var(--radius-pill);
  background: var(--bg-inverse);
  color: var(--text-on-brand);
  border: 1.5px solid var(--bg-surface);
  font-size: var(--text-xs);
  font-weight: var(--font-bold);
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 767px) {
  .card-unit-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: color-mix(in srgb, var(--text-primary) 42%, transparent);
    z-index: calc(var(--z-tooltip) + 10);
  }
  .card-unit-popover {
    position: fixed;
    left: var(--space-3);
    right: var(--space-3);
    bottom: calc(max(var(--commerce-nav-space,64px), var(--commerce-rail-space,0px)) + var(--space-2));
    max-height: min(70dvh, 520px);
    overflow-y: auto;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    z-index: calc(var(--z-tooltip) + 20);
    box-shadow: var(--shadow-float);
  }
  .card-unit-header {
    margin-bottom: var(--space-2);
    padding: 0;
  }
  .card-unit-title {
    font-size: var(--text-sm);
  }
  .card-unit-product {
    display: block;
  }
  .card-unit-close {
    width: var(--btn-height-md);
    height: var(--btn-height-md);
    min-width: var(--btn-height-md);
    min-height: var(--btn-height-md);
    margin: -6px calc(-1 * var(--space-1)) -6px 0;
  }
  .card-unit-list {
    gap: var(--space-2);
  }
  .card-unit-option {
    min-height: var(--btn-height-md);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
  }
  .card-unit-name,
  .card-unit-price {
    font-size: var(--text-sm);
  }
  .card-unit-in-cart {
    font-size: var(--text-xs);
  }
  .commerce-card-subinfo {
    min-height: var(--space-4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .card-unit-popover,
  .card-unit-close,
  .card-unit-option {
    animation: none;
    transition: none;
  }
  .card-unit-close:active,
  .card-unit-option:active {
    transform: none;
  }
}
</style>
