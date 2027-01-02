<script setup lang="ts">
import { useVisibleRefresh } from "../composables/useVisibleRefresh";
import { stageSellerClosedLabel } from "../utils/stageSellerDiscovery";
import { productSeller } from "../utils/v1SellerDisplay";
import { useDetailProductFloor } from '../composables/useDetailProductFloor';
import { stageTones } from '@storefront-pack-tone';
import { packCardPaint, packCardMotif, packCardWord, packComboStagePaint } from '@storefront-pack-design';
import BreadcrumbTrail from "../components/common/BreadcrumbTrail.vue";
import EmptyState from "../components/common/EmptyState.vue";
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import SmartCartButton from "../components/common/SmartCartButton.vue";
import { useCartActionScope } from "../composables/useCartActionScope";
import { computed, defineAsyncComponent, ref, watch, nextTick, onBeforeUnmount, onMounted, provide } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { RadioGroupRoot, RadioGroupItem, RadioGroupIndicator } from "reka-ui";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Clock3,
  Heart,
  PackageCheck,
  ShoppingCart,
  Truck,
  Store,
  Plus,
  Check,
  ZoomIn,
  X,
  ChevronDown,
  Info,
  CheckCircle2,
  LoaderCircle,
} from "@lucide/vue";
import * as customer from "../services/customer";
import { actions, personalCartSession, personalCartStatus, refreshGuestCart, reloadRemoteCart } from "../runtime/storefront";
import { activeGroup, groupFresh, refreshGroup } from "../stores/groupShopping";
import { useBrowseBasket } from "../composables/useBrowseBasket";
import { commerce, wishlistPending } from "../stores/commerce";
import { useTransientConfirmation } from "../composables/useTransientConfirmation";
import { browseOrigin } from "../stores/shoppingJourney";
import {
  products,
  categories,
  loadProducts,
  refreshProducts,
  error as catalogError, loading as catalogLoading, catalogOffline, catalogBrowsePurchaseReason,
  loadCategories,
  comboComposition,
  homeComboPurchaseReason,
  comboCardArtwork,
  catalog,
  filtered,
  loadCombos,
} from "../stores/catalog";
import { catalogService } from "../services/catalog";
import { validCatalogProduct } from "../utils/catalogSnapshot";
import ComboArtwork from "../components/common/ComboArtwork.vue";
import ProductArtworkImage from "../components/common/ProductArtworkImage.vue";
import { getProductArtwork, imageForSaleUnit, NO_PRODUCT_ARTWORK } from "../utils/productArtwork";
import { smallestHomeUnit } from "../utils/homeSaleUnit";
import { purchasePlan, pairPlan, quantityLimitLabel } from "../utils/productPurchase";
import { stockLimit, readGuestCart } from "../utils/guestCart";
import { pdpPairPick, pdpPairKey, readPdpPair, writePdpPair, stillMatchesPdpPairPick, pdpPairQuantity, type PdpPairAttempt, type PdpPairPick } from "../utils/pdpPairRecovery";
import { discountPercent } from "../utils/discountPercent";
import { formatMoney } from "../utils/formatMoney";
import ProductCard from "../components/ProductCard.vue";
import { useHomeVisibleCardRows } from "../composables/useHomeVisibleCardRows";
import HorizontalCarousel from "../components/common/HorizontalCarousel.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import QuantitySelector from "../components/common/QuantitySelector.vue";
import { discovery, recordProductView, clearViewed } from "../stores/discovery";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import type { Product, ProductUnit } from "../types";
import { groupStageEntry } from "../utils/groupLifecycle";
import { resolveComboComposition } from "../utils/comboComponents";
import { comboCardPackshots } from "../../../combo-card-packshots";
import { adjacentComboIds } from "../utils/comboNavigation";

function handleRadioKeys(event: KeyboardEvent, index: number, ids: string[], select: (id: string) => void) {
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (!ids.length) return;
  const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
  const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? ids.length - 1 : (index + delta + ids.length) % ids.length;
  select(ids[nextIndex]);
  const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
  requestAnimationFrame(() => group?.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')[nextIndex]?.focus());
}
function onVariantKeydown(event: KeyboardEvent, index: number) {
  const ids = p.value?.variants?.map(v => v.id) ?? [];
  handleRadioKeys(event, index, ids, id => { if (p.value?.id !== id) switchVariant(id); });
}
function chooseDetailUnit(id:string){
  selectedUnitId.value=id;
  if(!v2)detailSelectionReview.value="";
}
function onUnitKeydown(event: KeyboardEvent, index: number) {
  const units = p.value?.units ?? [];
  const usable = units.filter(u => !unitShort(u));
  const at = usable.findIndex(u => u.id === units[index]?.id);
  if (at < 0) return;
  handleRadioKeys(event, at, usable.map(u => u.id), chooseDetailUnit);
}

const route = useRoute(), router = useRouter();
const v2 = __STOREFRONT_DESIGN__ !== 'v1';
const v3 = __STOREFRONT_DESIGN__ === 'v3';
const phoneMedia = !v2 && typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)') : null;
const v1Mobile = ref(phoneMedia?.matches ?? false);
const syncPhone = () => { v1Mobile.value = phoneMedia?.matches ?? false; };
const mobileInfoExpanded = ref(false);
const basketControl = ref<HTMLElement|null>(null);
const StageSellerIdentity = __STOREFRONT_DESIGN__ === 'v3'
  ? defineAsyncComponent(() => import('../design-v3/StageSellerIdentity.vue'))
  : null;
const NotFoundStage = __STOREFRONT_DESIGN__ !== 'v1'
  ? defineAsyncComponent(() => import('@storefront-stage/NotFoundStage.vue'))
  : null;
const currentProduct = ref<Product | null>(null);
const productId = computed(() => typeof route.query.id === "string" ? route.query.id : "");
const p = computed(() => v2 || currentProduct.value?.id === productId.value ? currentProduct.value : null);
const loading = ref(true),
  loadError = ref(false),
  qty = ref(1),
  pending = ref(false);
const detailReading=ref(false),detailUnverified=ref(false),detailSelectionReview=ref("");
const detailOffline=ref(!v2&&typeof navigator!=="undefined"&&!navigator.onLine);
const detailRecovering = ref(detailOffline.value);
if(!v2)catalogOffline.value=detailOffline.value;
const managedCombo = computed(()=>!v2 && p.value?.category==='combo' && p.value.id.startsWith('combo:'));
const comboActionEpoch = ref(0);
const comboReviewReason = computed(()=>{
  if(!managedCombo.value||!p.value)return '';
  if(catalogError.value)return 'Chưa cập nhật được sản phẩm trong combo';
  if(catalogLoading.value||detailRecovering.value)return 'Đang cập nhật thành phần combo';
  const current=p.value;
  const catalogProduct=products.find(row=>row.id===current.id);
  if(!current.comboPurchase?.signature || catalogProduct?.comboPurchase?.signature!==current.comboPurchase.signature || catalogProduct?.price!==current.price)
    return 'Chưa xác nhận được thành phần combo';
  return homeComboPurchaseReason(current);
});
const detailReason=computed(()=>v2?'':detailOffline.value?'Mất kết nối mạng':detailReading.value?'Đang cập nhật giá và tồn kho':detailUnverified.value?'Chưa xác nhận được giá và tồn kho':detailSelectionReview.value?'Quy cách đã thay đổi':comboReviewReason.value);
if(!v2)provide('catalog-browse-purchase-reason',computed(()=>detailReason.value||catalogBrowsePurchaseReason.value));
const missingStage = computed(() => v2 && !loading.value && !p.value && !loadError.value);
const unavailableTitle = computed(() => loadError.value ? "Chưa tải được sản phẩm" : v2 ? "Món này không có trên kệ." : "Không tìm thấy sản phẩm");
const pendingAction = ref<"add" | "buy" | "bundle" | null>(null);
const {
  confirmed: added,
  confirm,
  clear: clearAdded,
} = useTransientConfirmation();
const wishing = computed(() => wishlistPending.value === p.value?.id);
const cat = computed(() => categories.find((c) => c.id === p.value?.category));
// Editorial suggestions from the Snack artboard, not discount/stock claims.
const stageFits = computed(() => p.value?.category === 'snacks'
  ? ['Đói bụng', 'Trước giờ trưa', 'Chia cả team'] : []);
const detailParents = computed(() => [
  { label: 'Sản phẩm', to: '/products' },
  ...(cat.value ? [{ label: cat.value.name, to: { name: 'catalog', query: { category: cat.value.id } } }] : []),
]);
const favorite = computed(
  () => !!p.value && commerce.wishlist.includes(p.value.id),
);
// Home cards send an explicit initial choice; ordinary detail links retain their defaults.
const homeUnitId = computed(() => typeof route.query.homeUnit === "string" ? route.query.homeUnit : "");
const selectedUnitId = ref<string>("");
// V1 and V3: a pack the stock cannot fill is not offered while another unit still can be.
const shortUnitIds = computed(() => {
  const item = p.value;
  if ((v2 && !v3) || !item?.inventory || (item.units?.length ?? 0) < 2) return new Set<string>();
  const hasInStock = item.units!.some((x) => stockLimit(item, x.multiplier) > 0);
  if (!hasInStock) return new Set<string>();
  const ids = new Set<string>();
  for (const u of item.units!) {
    if (stockLimit(item, u.multiplier) === 0) ids.add(u.id);
  }
  return ids;
});
function unitShort(u: ProductUnit) {
  return shortUnitIds.value.has(u.id);
}
const sellerInfo = computed(() => (p.value ? productSeller(p.value) : null));
const selectedUnit = computed(() => {
  if (!p.value?.units?.length) return null;
  const pick = (
    p.value.units.find((u) => u.id === selectedUnitId.value) ||
    (homeUnitId.value ? smallestHomeUnit(p.value) : undefined) ||
    p.value.units.find((u) => u.isDefault) ||
    p.value.units[0]
  );
  return unitShort(pick) ? p.value.units.find((u) => !unitShort(u)) ?? pick : pick;
});
const packagingName = computed(() => selectedUnit.value?.name || p.value?.unit);
const currentUnitPrice = computed(
  () => selectedUnit.value?.price ?? p.value?.price ?? 0,
);
// Each unit owns its old price: the product-level one belongs to the default unit and must not leak onto another unit.
const currentUnitOldPrice = computed(
  () => selectedUnit.value ? selectedUnit.value.oldPrice ?? null : p.value?.oldPrice ?? null,
);
const { lines: basketLines, blocked: groupBlocked, route: basketRoute, add, step, forGroup, target, groupPlan } = useBrowseBasket({
  reviewed:()=>managedCombo.value,
  available:()=>!managedCombo.value||!detailReason.value,
  epoch:()=>comboActionEpoch.value,
});
const plan = computed(() =>
  (managedCombo.value || (!v2 && forGroup.value)) && p.value ? groupPlan(p.value, qty.value, selectedUnit.value) : purchasePlan(p.value, basketLines.value, qty.value, selectedUnit.value),
);
// Show the quantity used by the subtotal even if a cached product loads with the same stock.
const visibleQuantity = computed({
  get: () => plan.value.addQuantity,
  set: (value: number) => { qty.value = value; },
});
const inCart = computed(() => plan.value.inCart);
const maxQty = computed(() => plan.value.maxAdd);
// V1 has one live basket control on every viewport, never a second staged quantity.
const selectedBasketLine = computed(() => {
  const id = p.value?.id, unitId = selectedUnit.value?.id || "";
  return basketLines.value.find(line => line.id === (unitId ? id + ":" + unitId : id)
    || (line.productId === id && (line.unitId || "") === unitId));
});
const sellerClosed = computed(() => p.value?.partnerStore?.isOpenNow === false);
const liveCanAdd = computed(() => plan.value.canAdd && !sellerClosed.value && !detailReason.value);
const liveLimitHint = computed(() => !v2 && !liveCanAdd.value && inCart.value && !sellerClosed.value && !detailReason.value
  ? (soldOut.value ? 'Hết hàng' : inCart.value > plan.value.limit ? 'Kiểm tra giỏ hàng' : quantityLimitLabel(inCart.value, forGroup.value))
  : '');
const liveCount = computed(() => inCart.value || (liveCanAdd.value ? 1 : 0));
const liveCanBuy = computed(() => !forGroup.value && liveCount.value > 0
  && liveCount.value <= plan.value.limit && !sellerClosed.value && !detailReason.value);
const liveTotal = computed(() => currentUnitPrice.value * liveCount.value);
const cartActions = useCartActionScope();
const mobileLineKey = computed(() => {
  const id = p.value?.id || "";
  const unitId = selectedUnit.value?.id || "";
  const key = unitId ? `${id}:${unitId}` : id;
  return target.value ? `group:${target.value}:${key}` : key;
});
const focusBasketControl = async () => {
  await nextTick();
  const control = basketControl.value;
  // After replacing add with a stepper (or removing the last unit), keep
  // a focused keyboard control in the same purchase area.
  if (control && document.activeElement === document.body)
    (control.querySelector<HTMLButtonElement>('.purchase-quantity button:last-child:enabled') ?? control.querySelector<HTMLButtonElement>('button:enabled'))?.focus();
};

const soldOut = computed(() => plan.value.limit === 0);
const busy = computed(() => pending.value || customer.busy.value || groupBlocked.value);
const discount = computed(() =>
  p.value
    ? discountPercent(currentUnitPrice.value, currentUnitOldPrice.value)
    : 0,
);
const displayProduct = computed(() => {
  if (!p.value) return null;
  return { ...p.value, imagePath: imageForSaleUnit(p.value, selectedUnit.value) };
});
// Keep pair recommendations stable as the customer adds them; only availability changes.
function defaultUnit(item:Product|null|undefined) {
  return item?.units?.find(u=>u.isDefault) ?? item?.units?.[0];
}
function pairUnit(item: Product) {
  return !v2 && item.id === p.value?.id ? selectedUnit.value : defaultUnit(item);
}
function canPair(item:Product) {
  return purchasePlan(item,basketLines.value,1,pairUnit(item)).canAdd;
}
function pairPrice(item:Product) {
  return pairUnit(item)?.price ?? item.price;
}
function pairArtwork(item:Product) {
  return {...item, imagePath:imageForSaleUnit(item, pairUnit(item))};
}
const pairChoices = computed(() => {
  const item=p.value;
  if (!item || (!v2 && item.category === "combo")) return [];
  const suggestions=recommendations(products,{mode:"pair",anchor:[item],limit:3});
  if (!v2 || item.category!=='snacks') return suggestions;
  const drink=products.find(x=>x.id==='sku-07617' && stockLimit(x)>0);
  return drink ? [drink,...suggestions.filter(x=>x.id!==drink.id)].slice(0,3) : suggestions;
});
const selectedPairId = ref("");
watch(pairChoices, (choices) => {
  if (!choices.some((item) => item.id === selectedPairId.value))
    selectedPairId.value =
      (
        choices.find(canPair) ??
        choices[0]
      )?.id ?? "";
});
const companion = computed(
  () =>
    pairChoices.value.find((item) => item.id === selectedPairId.value) ??
    pairChoices.value.find(canPair) ??
    pairChoices.value[0],
);
const primaryPairArtwork = computed(() => (p.value ? pairArtwork(p.value) : null));
const pairOptionViews = computed(() =>
  pairChoices.value.map((option) => ({
    option,
    unit: pairUnit(option),
    price: pairPrice(option),
    artwork: pairArtwork(option),
    canAdd: canPair(option),
  })),
);
const pairItems = computed(() => p.value && companion.value ? [p.value, companion.value].map(pairArtwork) : []);
const pairTones = computed(() => stageTones(pairItems.value));
const bundle = computed(() => {
  const first=p.value, second=companion.value;
  if (!first || !second) return pairPlan(first,second,basketLines.value);
  return {canAdd:first.id!==second.id && canPair(first) && canPair(second), subtotal:pairPrice(first)+pairPrice(second)};
});
// A pair is two independent cart writes, not an orderable combo. Acknowledged
// and uncertain legs must survive reload; neither is automatically replayed.
const pairAttempt = ref<PdpPairAttempt | null>(null);
const pairNotice = ref("");
const pairStorageKey = computed(() => {
  if (v2 || !customer.sessionReady.value || !productId.value) return "";
  const owner = customer.connected.value ? customer.checkoutOwner.value : "guest";
  return owner ? pdpPairKey(customer.connected.value ? "customer:" + owner : owner, productId.value) : "";
});
watch(pairStorageKey, key => {
  pairNotice.value = "";
  try { pairAttempt.value = key ? readPdpPair(sessionStorage, key, productId.value) : null; }
  catch { pairAttempt.value = null; }
}, { immediate: true, flush: "sync" });
const pairConfirmed = computed(() => pairAttempt.value?.items.filter(item => item.state === "confirmed").length ?? 0);
const pairPending = computed(() => pendingAction.value === "bundle");
const pairComplete = computed(() => pairConfirmed.value === 2);
const pairTotal = computed(() => pairAttempt.value?.items.reduce((sum, item) => sum + item.price, 0) ?? bundle.value.subtotal);
const pairBasketLabel = computed(() => (pairAttempt.value ? !!pairAttempt.value.destination : forGroup.value) ? "giỏ nhóm" : "giỏ cá nhân");
const pairStatus = computed(() => {
  if (pairPending.value || !pairAttempt.value) return pairNotice.value;
  const [first, second] = pairAttempt.value.items;
  const describe = (item: typeof first) => item.name + " (" + item.unitName + ")";
  if (pairComplete.value) return "Đã thêm đủ 2 món vào " + pairBasketLabel.value + ": " + describe(first) + " + " + describe(second) + ".";
  const summary = pairConfirmed.value ? "Đã xác nhận thêm 1 món. Món còn lại chưa được xác nhận." : "Chưa xác nhận được thay đổi.";
  return summary + " Kiểm tra " + pairBasketLabel.value + " trước khi tiếp tục: " + describe(first) + " + " + describe(second) + ".";
});
const pairLabel = computed(() => pairPending.value ? "Đang thêm " + Math.min(2, pairConfirmed.value + 1) + "/2…"
  : pairComplete.value ? "Mở giỏ" : pairAttempt.value ? "Kiểm tra giỏ" : forGroup.value ? "Thêm cả hai vào giỏ nhóm" : "Thêm cả hai");
const canStartPair = computed(() => !!pairStorageKey.value && !busy.value && !detailReason.value && bundle.value.canAdd &&
  (forGroup.value || personalCartStatus.value === "ready"));
const attemptedArtworks = computed(() => {
  const attempt = pairAttempt.value;
  if (!attempt) return [];
  const byId = new Map(products.map((row) => [row.id, row]));
  return attempt.items.map((pick) => {
    const item = byId.get(pick.productId);
    if (!item) return null;
    const unit = item.units?.find((row) => row.id === pick.unitId);
    if (pick.unitId && !unit) return null;
    return { ...item, imagePath: imageForSaleUnit(item, unit) };
  });
});
function attemptedState(pick: PdpPairPick) {
  return pick.state === "confirmed" ? "Đã xác nhận" : pick.state === "uncertain" ? "Chưa xác nhận" : "Chưa thêm";
}
function rememberPair(key: string, value: PdpPairAttempt) {
  writePdpPair(sessionStorage, key, value);
  if (pairStorageKey.value === key) pairAttempt.value = JSON.parse(JSON.stringify(value));
}
async function reviewPairBasket() {
  const journal = pairStorageKey.value, attempt = pairAttempt.value;
  if (!journal || !attempt || pending.value || customer.busy.value) return;
  const destination = !attempt.destination ? "/cart"
    : groupFresh.value && activeGroup.value?.inviteCode === attempt.destination && activeGroup.value.isMember
      ? { name: "group-order", params: { code: attempt.destination } } : { name: "group-orders" };
  // This action is navigation/read review only. The next explicit purchase
  // after visiting the original basket may start a new pair.
  const session = customer.sessionRevision();
  const navigation = await router.push(destination);
  const expectedRoute = typeof destination === "string" ? "cart" : destination.name;
  if (!navigation && session === customer.sessionRevision() && router.currentRoute.value.name === expectedRoute) {
    try { sessionStorage.removeItem(journal); } catch { /* leave the conservative marker */ }
    if (pairStorageKey.value === journal) pairAttempt.value = null;
  }
}
// V1 lists as many recent products as the home shelves (one full row, up to six).
const RELATED_LIMIT = 6;
const recentlyViewed = computed(() =>
  resolveRecent(products, discovery.viewed, p.value?.id, v2 ? 5 : RELATED_LIMIT),
);
const related = computed(() =>
  p.value
    ? recommendations(products, {
        mode: "related",
        anchor: [p.value],
        exclude: [
          ...pairChoices.value.map((item) => item.id),
          ...(!v2 ? recentlyViewed.value.map((item) => item.id) : []),
        ],
        limit: 10,
      })
    : [],
);
const sameShelf = computed(() => {
  const item=p.value;
  if (!v2 || !item) return [];
  const nearby=[...new Map([...related.value,...products]
    .filter(x=>x.id!==item.id && x.category===item.category && stockLimit(x)>0)
    .map(x=>[x.id,x])).values()];
  const snackEdit = item.id === 'sku-12880' ? ['sku-26122','sku-12255','sku-23352','sku-29031'] : [];
  const featured = snackEdit.flatMap(id=>nearby.filter(x=>x.id===id));
  const shelf = [...featured,...nearby.filter(x=>!snackEdit.includes(x.id))];
  return shelf.slice(0,4);
});
const comboLines = computed(() => {
  if(!p.value)return [];
  if(!managedCombo.value||!comboReviewReason.value)return comboComposition.value.get(p.value.id)??[];
  // Do not let a stale independent /combos definition replace the exact
  // component identities from the detail response. Keep read-only preview.
  return resolveComboComposition([...products.filter(row=>row.id!==p.value!.id),p.value],[]).get(p.value.id)??[];
});
const comboTotalQty = computed(() =>
  comboLines.value.reduce((sum, line) => sum + line.quantity, 0),
);
// Keep V1 detail and zoom on the same physical-pack artwork contract as its cards.
const detailComboArtwork = computed(() => (!v2 || v3) && p.value ? (managedCombo.value && comboReviewReason.value ? comboCardPackshots(comboLines.value) : comboCardArtwork.value.get(p.value.id)) : undefined);
const comboArt = computed(() => detailComboArtwork.value?.items ?? comboLines.value.map((line) => line.product));
const comboNavigation = computed(() => {
  if(p.value?.category!=='combo') return { previous: undefined, next: undefined };
  const source = browseOrigin.value?.kind==='catalog' && catalog.category==='combo'
    ? filtered.value
    : products.slice().sort((a,b)=>Number(b.isFeatured)-Number(a.isFeatured));
  return adjacentComboIds(source,p.value.id);
});
// V3: derive the same stage as the catalog from the currently selected packshot.
const detailPaint = computed(() => !v3 ? undefined : p.value?.category === 'combo'
  ? packComboStagePaint(comboArt.value) : packCardPaint(displayProduct.value));
const detailMotif = computed(() => v3 ? packCardMotif(displayProduct.value) : undefined);
const detailSurface = computed(() => !v3 ? undefined : p.value?.category === 'combo' ? 'combo'
  : detailPaint.value?.['--v3-tone-base'] ? 'color' : 'neutral');
const detailWord = computed(() => detailSurface.value === 'color' && !soldOut.value
  ? packCardWord(displayProduct.value) : undefined);
const detailStage = ref<HTMLElement | null>(null);
const detailPage = ref<HTMLElement | null>(null);
if (!v2) useHomeVisibleCardRows(detailPage, ".pdp211-related-carousel");
const detailFloor = useDetailProductFloor(detailStage,
  computed(() => v3 || comboArt.value.length ? undefined : displayProduct.value?.imagePath));

const comboContentsLoading = ref(false);
async function refreshComboContents(){
  if(comboContentsLoading.value)return;
  comboContentsLoading.value=true;
  try{await Promise.all([loadProducts(),loadCombos()]);}
  finally{comboContentsLoading.value=false;}
}
const hasArtwork = computed(
  () =>
    comboArt.value.some((product) => getProductArtwork(product) !== NO_PRODUCT_ARTWORK) ||
    getProductArtwork(displayProduct.value) !== NO_PRODUCT_ARTWORK,
);
const zoomDialog = ref<HTMLDialogElement | null>(null);
const zoomOpen = ref(false);
function showZoom() {
  if (hasArtwork.value && zoomDialog.value && !zoomDialog.value.open) {
    zoomOpen.value = true;
    zoomDialog.value.showModal();
  }
}
function closeZoom() {
  zoomOpen.value = false;
  if (zoomDialog.value?.open) zoomDialog.value.close();
}
const details = computed(() =>
  p.value
    ? [
        ["Thương hiệu", p.value.brand],
        ["Quy cách", packagingName.value],
        ["Xuất xứ", p.value.origin],
        ["Hạn sử dụng", p.value.shelfLife],
      ].filter(([, value]) => value?.trim())
    : [],
);
const nutrition = computed(() =>
  p.value
    ? [
        ["Năng lượng", p.value.calories],
        ["Đường", p.value.sugar],
        ["Natri", p.value.sodium],
        ["Protein", p.value.protein],
      ].filter(([, value]) => value?.trim())
    : [],
);
let requestId = 0;
let confirmedDetailRequest = 0;
// The last verified SKU stays in place during normal focus/readback. Offline,
// an unverified SKU or changed packaging retains the full visible warning.
const quietDetailRefresh = computed(() => !v2 && detailReading.value && !!p.value &&
  confirmedDetailRequest === requestId && !detailOffline.value && !detailRecovering.value &&
  !detailUnverified.value && !detailSelectionReview.value);

let refreshRequest = 0;
let lastRefreshAt = 0;
function isUsableDetail(product: Product | null | undefined, id: string) {
  return product===null || validCatalogProduct(product) && product.id===id;
}
let detailMounted=false,detailRefreshQueued=false,detailRefreshScheduled=false;
function drainDetailRefresh(){
  if(!detailMounted||v2||document.hidden||detailOffline.value||detailReading.value||pending.value||!detailRefreshQueued||detailRefreshScheduled)return;
  detailRefreshScheduled=true;
  queueMicrotask(()=>{
    detailRefreshScheduled=false;
    if(!detailMounted||document.hidden||detailOffline.value||detailReading.value||pending.value||!detailRefreshQueued||route.name!=='pdp')return;
    detailRefreshQueued=false;
    if(p.value)void refreshVerifiedDetail();
    else if(loadError.value)void loadProduct();
  });
}
function refreshVisibleDetail(event?:Event){
  if(v2){void refreshLinkedProduct();return;}
  if(!detailMounted||document.hidden||route.name!=='pdp')return;
  detailOffline.value=!navigator.onLine;catalogOffline.value=detailOffline.value;
  if(detailOffline.value)return;
  // Initial page focus must not duplicate its load. An actual reconnect
  // while a read is pending still gets a trailing fresh observation.
  if(!p.value&&!loadError.value&&event?.type!=='online')return;
  if(detailReading.value&&confirmedDetailRequest!==requestId&&event?.type!=='online')return;
  detailRefreshQueued=true;drainDetailRefresh();
}
function markDetailOffline(){comboActionEpoch.value++;detailOffline.value=true;detailRecovering.value=true;catalogOffline.value=true;}
if(!v2)watch(pending,busy=>{if(!busy)drainDetailRefresh();});
async function refreshVerifiedDetail(){
  const id=productId.value,seq=requestId;
  if(!id||route.name!=='pdp'||detailReading.value||detailOffline.value)return;
  detailReading.value=true;
  try{
    const listing=refreshProducts();
    const next=await catalogService.detail(id);
    await listing;
    if(seq!==requestId||route.name!=='pdp'||productId.value!==id)return;
    if(!isUsableDetail(next,id)){detailUnverified.value=true;return;}
    const previousUnit=selectedUnit.value;
    currentProduct.value=next;confirmedDetailRequest=seq;detailUnverified.value=false;detailRecovering.value=false;loadError.value=false;
    if(next&&previousUnit&&selectedUnit.value?.id!==previousUnit.id)detailSelectionReview.value=previousUnit.name;
    if(next){
      const index=products.findIndex(item=>item.id===next.id);
      if(index<0)products.push(next);else products.splice(index,1,next);
    }else{
      const index=products.findIndex(item=>item.id===id);
      if(index>=0)products.splice(index,1);
    }
    if(next?.category==='combo')await loadCombos(true);
  }catch{
    if(seq===requestId&&!v2){detailUnverified.value=true;if(!p.value)loadError.value=true;}
  }finally{
    if(seq===requestId){detailReading.value=false;drainDetailRefresh();}
  }
}
async function retryDetail(){
  if(detailReading.value||detailOffline.value)return;
  if(detailSelectionReview.value&&!detailUnverified.value){
    chooseDetailUnit(selectedUnit.value?.id||"");return;
  }
  if(p.value)await refreshVerifiedDetail();else await loadProduct();
}
async function refreshLinkedProduct() {
  const id = typeof route.query.id === "string" ? route.query.id : "";
  const seq = requestId;
  if (document.hidden || route.name !== "pdp" || !id || currentProduct.value?.id !== id
    || !(currentProduct.value.partnerStoreId || currentProduct.value.partnerStore?.id)
    || confirmedDetailRequest !== seq || refreshRequest === seq || Date.now() - lastRefreshAt < 250) return;
  refreshRequest = seq;
  lastRefreshAt = Date.now();
  try {
    const next = await catalogService.detail(id);
    if (seq === requestId && route.name === "pdp" && route.query.id === id
      && (v2 || isUsableDetail(next, id))) currentProduct.value = next;
  } catch {
    // Retain the last confirmed view during a temporary connection failure.
  } finally {
    if (refreshRequest === seq) refreshRequest = 0;
  }
}
function switchVariant(targetId: string) {
  if (targetId === p.value?.id) return;
  const currentUnitName = selectedUnit.value?.name;
  const cached = products.find((item) => item.id === targetId);
  if (cached) {
    currentProduct.value = cached;
    const match = cached.units?.find((u) => u.name === currentUnitName);
    selectedUnitId.value = match ? match.id : (cached.units?.find((u) => u.isDefault) || cached.units?.[0])?.id || "";
  }
  void actions.openDetail(targetId);
}
async function loadProduct() {
  const seq = ++requestId;
  comboActionEpoch.value++;
  const id = productId.value;
  if(!v2){detailReading.value=!!id;detailUnverified.value=false;detailSelectionReview.value="";detailRefreshQueued=false;}

  if (!id) {
    loading.value = false;
    currentProduct.value = null;
    loadError.value = false;
    return;
  }
  const requestedUnit = homeUnitId.value;
  const cached = products.find((item) => item.id === id);
  // Never leave a previous SKU purchasable under a new, uncached URL.
  if (!cached && currentProduct.value?.id !== id) {
    currentProduct.value = null;
    if (!v2) selectedUnitId.value = "";
  }
  if (cached && currentProduct.value?.id !== id) {
    const currentUnitName = selectedUnit.value?.name;
    currentProduct.value = cached;
    const match = cached.units?.find((u) => u.name === currentUnitName);
    selectedUnitId.value = match ? match.id : (cached.units?.find((u) => u.isDefault) || cached.units?.[0])?.id || "";
  }
  if (requestedUnit) selectedUnitId.value = requestedUnit;
  if (!currentProduct.value) {
    loading.value = true;
  }
  loadError.value = false;
  closeZoom();
  qty.value = 0;
  clearAdded();
  selectedPairId.value = "";
  try {
    const snapshot = loadProducts();
    const result = await catalogService.detail(id);
    if (seq !== requestId) return;
    if (!v2 && !isUsableDetail(result, id)) {
      currentProduct.value = null;
      loadError.value = true;
      return;
    }
    const pendingUnitId = selectedUnitId.value;
    currentProduct.value = result;
    confirmedDetailRequest = seq;
    if (result) {
      const currentUnitName = selectedUnit.value?.name;
      const match = requestedUnit
        ? result.units?.find((u) => u.id === pendingUnitId) ?? smallestHomeUnit(result)
        : result.units?.find((u) => u.name === currentUnitName);
      selectedUnitId.value = match ? match.id : (result.units?.find((u) => u.isDefault) || result.units?.[0])?.id || "";
      const upsert = () => {
        const index = products.findIndex((item) => item.id === result.id);
        if (index < 0) products.push(result);
        else products.splice(index, 1, result);
      };
      upsert();
      recordProductView(result.id);
      if(!v2 && result.category==='combo'){await snapshot;if(seq!==requestId)return;upsert();await loadCombos(true);}
      // Detail is authoritative for this product even when the catalog list was still loading.
      void snapshot.then(() => {
        if (seq === requestId) upsert();
      });
    }
  } catch {
    if (seq === requestId) {
      if (!currentProduct.value) loadError.value = true;
      else if(!v2)detailUnverified.value=true;
    }
  } finally {
    if (seq === requestId) {
      loading.value = false;
      if(!v2){detailReading.value=false;drainDetailRefresh();}
    }
  }
}
watch([() => route.query.id, homeUnitId], ([id, unit], [previousId, previousUnit]) => {
  if (id === previousId && previousUnit && !unit) selectedUnitId.value = "";
  mobileInfoExpanded.value = false;
  void loadProduct();
}, { immediate: true });
useVisibleRefresh(refreshVisibleDetail, { online: !v2 });
onMounted(() => {
  detailMounted=true;
  phoneMedia?.addEventListener("change", syncPhone);
  window.addEventListener("pageshow", refreshVisibleDetail);
  if(!v2){
    window.addEventListener("offline",markDetailOffline);
  }
});
onBeforeUnmount(() => {
  detailMounted=false;detailRefreshQueued=false;
  phoneMedia?.removeEventListener("change", syncPhone);
  requestId++;
  window.removeEventListener("pageshow", refreshVisibleDetail);
  if(!v2){
    window.removeEventListener("offline",markDetailOffline);
  }
  closeZoom();
});
watch(maxQty, (max) => {
  if (!max && p.value?.partnerStore?.isOpenNow === false) return;
  qty.value = max ? Math.max(1, Math.min(qty.value, max)) : 0;
});
watch([qty, target], () => {
  clearAdded();
});
async function addProduct(buy = false) {
  const product = p.value,
    intent = plan.value,
    unitId = selectedUnit.value?.id || "",
    seq = requestId, destination = target.value;
  if (!product || busy.value || detailReason.value || (buy ? !!destination || !intent.canBuy : !intent.canAdd)) return;
  pending.value = true;
  pendingAction.value = buy ? "buy" : "add";
  clearAdded();
  try {
    if (
      intent.addQuantity > 0 &&
      !(await add(
        product.id,
        intent.addQuantity,
        unitId,
        destination,
      ))
    )
      return;
    if (seq !== requestId || target.value !== destination) return; // Do not redirect a customer who navigated to another item.
    if (buy) {
      // With an explicit unit, buy only that line, not every pack of the SKU.
      if(!(await actions.selectOnlyCartItem(unitId ? `${product.id}:${unitId}` : product.id)))return;
      actions.proceedToCheckout();
    } else confirm();
  } finally {
    pending.value = false;
    pendingAction.value = null;
  }
}
async function livePurchase(buy = false) {
  const product = p.value, unitId = selectedUnit.value?.id || "", seq = requestId, destination = target.value;
  if (!product || busy.value || (buy ? !liveCanBuy.value : !!inCart.value || !liveCanAdd.value)) return;
  const restoreFocus = basketControl.value?.contains(document.activeElement) ?? false;
  pending.value = true;
  pendingAction.value = buy ? "buy" : "add";
  clearAdded();
  try {
    // An empty selected-unit line adds exactly one; an existing line is paid
    // as-is. Never silently add an extra unit when the user taps Buy now.
    if (!inCart.value) {
      const ok=buy ? await add(product.id,1,unitId,destination) : await cartActions.runLineMutation(mobileLineKey.value,{
        side:'add',confirmedQty:0,nextQty:1,work:()=>add(product.id,1,unitId,destination),
      });
      if(!ok)return;
    }
    if (seq !== requestId || target.value !== destination
      || p.value?.id !== product.id || (selectedUnit.value?.id || "") !== unitId) return;
    if (buy) {
      if(!(await actions.selectOnlyCartItem(unitId ? `${product.id}:${unitId}` : product.id)))return;
      actions.proceedToCheckout();
    } else confirm();
  } finally {
    pending.value = false;
    pendingAction.value = null;
    if (!buy && restoreFocus && seq === requestId) void focusBasketControl();
  }
}
async function stepLiveBasket(quantity: number) {
  const line = selectedBasketLine.value;
  if (!line || busy.value || !Number.isSafeInteger(quantity)) return;
  const delta = quantity - line.qty;
  if (Math.abs(delta) !== 1 || quantity < 0 || (delta > 0 && !liveCanAdd.value)) return;
  const restoreFocus = basketControl.value?.contains(document.activeElement) ?? false;
  const seq = requestId;
  pending.value = true;
  try {
    const destination=target.value;
    await cartActions.runLineMutation(mobileLineKey.value,{
      side:delta>0?'inc':'dec',confirmedQty:line.qty,nextQty:quantity,
      work:async()=>{const result=await step(line,delta);await nextTick();return result!==false && seq===requestId && destination===target.value && inCart.value===quantity;},
    });
  } finally {
    pending.value = false;
    if (restoreFocus && seq === requestId) void focusBasketControl();
  }
}
async function addBundle() {
  const product = p.value, other = companion.value, destination = target.value;
  if (v2) {
    // Keep the existing stage-version interaction unchanged.
    if (!product || !other || busy.value || !bundle.value.canAdd) return;
    pending.value = true;
    pendingAction.value = "bundle";
    try {
      if (await add(product.id, 1, pairUnit(product)?.id, destination)) {
        if (await add(other.id, 1, pairUnit(other)?.id, destination))
          actions.showToast("Đã thêm cả hai sản phẩm vào giỏ", "success");
        else actions.showToast("Đã thêm " + product.name + "; sản phẩm mua cùng chưa được thêm. Vui lòng kiểm tra giỏ hàng.", "info");
      }
    } finally {
      pending.value = false;
      pendingAction.value = null;
    }
    return;
  }
  if (pairAttempt.value) { await reviewPairBasket(); return; }
  if (!product || !other || !canStartPair.value) return;
  const journal = pairStorageKey.value, seq = requestId;
  const connected = customer.connected.value, session = customer.sessionRevision(), cartSession = personalCartSession();
  const owner = customer.checkoutOwner.value;
  const attempt: PdpPairAttempt = {
    destination, items: [pdpPairPick(product, pairUnit(product)), pdpPairPick(other, pairUnit(other))],
  };
  const sameContext = () => route.name === "pdp" && seq === requestId && journal === pairStorageKey.value &&
    destination === target.value && connected === customer.connected.value && session === customer.sessionRevision() &&
    cartSession === personalCartSession() && (!connected || (owner && owner === customer.checkoutOwner.value));
  const basketVerified = () => sameContext() && (destination
    ? groupFresh.value && activeGroup.value?.inviteCode === destination && activeGroup.value.isMember
    : personalCartStatus.value === "ready");
  const refreshBasket = async () => {
    if (!sameContext()) return false;
    try {
      if (destination) await refreshGroup(destination);
      else if (connected) await reloadRemoteCart();
      else refreshGuestCart();
      return basketVerified();
    } catch { return false; }
  };
  pending.value = true;
  pendingAction.value = "bundle";
  pairNotice.value = "";
  try {
    for (const [index, pick] of attempt.items.entries()) {
      // Revalidate the exact remaining items before every leg. A price, stock,
      // membership or target change pauses the original pair; never substitute.
      if (!await refreshBasket()) break;
      await refreshProducts();
      if (!sameContext() || groupBlocked.value || customer.busy.value || detailReason.value || catalogError.value ||
          !attempt.items.slice(index).every(item => stillMatchesPdpPairPick(item, products, basketLines.value))) break;
      const previous = pdpPairQuantity(pick, basketLines.value);
      // Persist the ambiguous state BEFORE sending a write (including guest
      // storage). If journaling is unavailable, do not start this leg.
      pick.state = "uncertain";
      try { rememberPair(journal, attempt); } catch {
        pick.state = "remaining";
        if (pairStorageKey.value === journal) pairNotice.value = "Chưa lưu được trạng thái mua cùng. Không gửi lần thêm này.";
        break;
      }
      let acknowledged = false;
      try { acknowledged = await add(pick.productId, 1, pick.unitId || undefined, destination); }
      catch { /* the failure may have occurred after a write committed */ }
      if (!sameContext()) break;
      // False or a missing read-back is ambiguous; do a fresh read, but never
      // retry an absent/uncertain mutation. An exact expected quantity satisfies
      // this leg (even if another tab made that equivalent addition).
      if (!acknowledged || !basketVerified() || pdpPairQuantity(pick, basketLines.value) !== previous + 1) {
        if (!await refreshBasket()) break;
      }
      if (!basketVerified()) break;
      const actual = pdpPairQuantity(pick, !connected && !destination ? readGuestCart(localStorage) : basketLines.value);
      if (actual !== previous + 1) break;
      pick.state = "confirmed";
      try { rememberPair(journal, attempt); } catch { break; }
    }
  } catch { /* preserve the most recent conservative journal */ }
  finally {
    if (pairStorageKey.value === journal && !pairAttempt.value && !pairNotice.value) {
      pairNotice.value = "Giá, tồn kho hoặc giỏ hàng chưa sẵn sàng. Kiểm tra lại trước khi thêm.";
    }
    pending.value = false;
    pendingAction.value = null;
  }
}
async function clearDetailViewed() {
  clearViewed();
  await nextTick();
  if (document.activeElement === document.body) detailPage.value?.focus({ preventScroll: true });
}
const reserveAddLabels = ['Đang thêm…', 'Thêm vào giỏ nhóm', 'Thêm vào giỏ'];
const reserveBuyLabels = ['Đang xử lý…', 'Mua ngay'];
const reservePairLabels = ['Đang thêm 1/2…', 'Đang thêm 2/2…', 'Mở giỏ', 'Kiểm tra giỏ', 'Thêm cả hai vào giỏ nhóm', 'Thêm cả hai'];
void loadProducts();
void loadCategories();
void refreshComboContents();
</script>
<template>
  <main
    id="pdp-view"
    ref="detailPage"
    tabindex="-1"
    class="pdp-view active purchase-page pdp25"
    :class="{ 'has-purchase-rail': p, 'v2-pdp': v2 }"
    :data-v2-shelf="v2 && p ? p.category : undefined"
  >
    <div class="container">
      <BreadcrumbTrail v-if="!v3 && (!v2 || (!p && !missingStage))" :parents="detailParents"
        :current="p?.name || (loading ? 'Chi tiết sản phẩm' : unavailableTitle)" />
      <RouterLink
        v-if="(!v2 || (!p && !missingStage)) && browseOrigin && browseOrigin.path !== '/products'"
        :to="browseOrigin.path"
        class="commerce234-browse-return purchase-text-link"
        ><ArrowRight :size="16" aria-hidden="true" />{{
          browseOrigin.kind === "deals"
            ? "Quay lại ưu đãi"
            : "Quay lại kết quả sản phẩm"
        }}</RouterLink
      >
      <div
        v-if="loading"
        class="pdp25-hero"
        aria-busy="true"
        aria-label="Đang tải sản phẩm"
      >
        <div class="pdp25-stage commerce27-placeholder"></div>
        <div class="pdp25-info">
          <div
            v-for="n in 5"
            :key="n"
            class="purchase-skeleton-line commerce27-placeholder"
          ></div>
        </div>
      </div>
      <template v-else-if="p">
        <div class="pdp25-hero"
          :data-v3-pack-surface="detailSurface" :data-v3-pack-motif="detailMotif" :style="detailPaint">
          <span v-if="v2 && !v3 && p.category === 'snacks'" class="v2-pdp-word v2-motion-track" aria-hidden="true">
            <span v-for="copy in 4" :key="copy" class="v2-motion-track-lap">GIÒN RỤM</span>
          </span>
          <div class="pdp211-gallery">
            <div v-if="v2 && (!v3 || (browseOrigin && browseOrigin.path !== '/products'))"
              :class="v3 ? 'v3-pdp-return-row' : 'v2-pdp-crumbs'">
              <BreadcrumbTrail v-if="!v3" :parents="detailParents" :current="p.name" hide-home compact />
              <RouterLink v-if="browseOrigin && browseOrigin.path !== '/products'" :to="browseOrigin.path" class="v2-pdp-return">
                {{ browseOrigin.kind === 'deals' ? 'Quay lại ưu đãi' : 'Quay lại kết quả' }}
              </RouterLink>
            </div>

            <nav v-if="comboNavigation.previous || comboNavigation.next" class="pdp-combo-navigation" aria-label="Điều hướng combo">
              <RouterLink v-if="comboNavigation.previous" :to="{name:'pdp',query:{id:comboNavigation.previous}}" aria-label="Combo trước"><ChevronLeft :size="20" aria-hidden="true"/></RouterLink>
              <span v-else aria-hidden="true"></span>
              <RouterLink v-if="comboNavigation.next" :to="{name:'pdp',query:{id:comboNavigation.next}}" aria-label="Combo tiếp theo"><ChevronRight :size="20" aria-hidden="true"/></RouterLink>
            </nav>
            <div ref="detailStage" class="pdp25-stage"
              :class="{ 'pdp25-stage--combo': comboArt.length, 'has-product-floor': !v3 && detailFloor }"
              :style="v3 ? undefined : detailFloor">
              <span v-if="detailWord" class="v3-pdp-pack-word" aria-hidden="true">{{ detailWord }}</span>
              <span v-if="p.isNew" class="pdp25-new">Mới</span>
              <span v-if="v2 && discount > 0" class="v2-pdp-sale" :aria-label="'Giảm ' + discount + ' phần trăm'">−{{ discount }}%</span>
              <ComboArtwork
                v-if="comboArt.length"
                :items="comboArt" :remaining="detailComboArtwork?.remaining"
                eager :floor="!v3"
              /><ProductArtworkImage v-else :product="displayProduct" priority />
              <RouterLink
                v-if="v1Mobile && browseOrigin && browseOrigin.path !== '/products'"
                :to="browseOrigin.path"
                class="btn-ghost purchase-btn pdp25-stage-return"
                :aria-label="browseOrigin.kind === 'deals' ? 'Quay lại ưu đãi' : 'Quay lại kết quả sản phẩm'"
              >
                <ChevronLeft :size="20" aria-hidden="true" />
              </RouterLink>
              <button v-if="!v2" type="button" class="btn-ghost purchase-btn pdp25-favorite pdp25-stage-favorite"
                :aria-pressed="favorite" :aria-label="'Yêu thích ' + p.name"
                :disabled="busy || wishlistPending !== null" :aria-busy="wishing || undefined"
                @click="actions.toggleWish(p.id)">
                <LoaderCircle v-if="wishing" class="commerce214-spinner" :size="20" aria-hidden="true"/>
                <Heart v-else :size="20" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
              </button>
              <span v-if="v1Mobile && p.inventory" class="pdp25-stock pdp25-stage-stock"
                :class="{ out: !detailReason && (soldOut || sellerClosed), unverified: !!detailReason }" :data-tone="detailReading&&!detailOffline?'info':'warning'" aria-live="polite">
                <span class="pdp25-stock-dot" aria-hidden="true" />
                {{ detailReason ? (detailSelectionReview&&!detailReading&&!detailUnverified&&!detailOffline?'Quy cách thay đổi':'Chưa xác nhận') : sellerClosed ? 'Quầy chưa nhận đơn' : soldOut ? 'Hết hàng' : 'Còn hàng' }}
              </span>
              <button
                v-if="hasArtwork"
                type="button"
                class="pdp211-zoom"
                :class="{ 'btn-ghost': !v2 }"
                @click="showZoom"
                aria-label="Phóng to ảnh sản phẩm"
              >
                <ZoomIn :size="20" aria-hidden="true" />
              </button>
            </div>
            <div v-if="!v2 && !hasArtwork" class="pdp211-photo-caption">
              <span>Chưa có hình ảnh sản phẩm</span>
            </div>
            <dialog
              ref="zoomDialog"
              @close="zoomOpen = false"
              class="pdp211-dialog"
              aria-label="Ảnh sản phẩm phóng to"
              @click.self="closeZoom"
            >
              <div class="pdp211-dialog-inner">
                <button
                  type="button"
                  class="pdp211-dialog-close"
                  :class="{ 'btn-ghost': !v2 }"
                  aria-label="Đóng ảnh"
                  @click="closeZoom"
                  autofocus
                >
                  <X :size="22" aria-hidden="true" /></button
                ><ComboArtwork
                  v-if="zoomOpen && comboArt.length"
                  :items="comboArt" :remaining="detailComboArtwork?.remaining"
                  priority
                /><ProductArtworkImage
                  v-else-if="zoomOpen"
                  :product="displayProduct"
                  priority
                />
                <p>{{ p.name }}</p>
              </div>
            </dialog>
          </div>
          <div class="pdp25-info">
            <div class="pdp25-meta">
              <span v-if="p.brand" :class="{ 'pdp25-brand-repeated': !v2 && p.name.toLocaleLowerCase('vi-VN').includes(p.brand.toLocaleLowerCase('vi-VN')) }">{{ p.brand }}</span><span v-if="v2 && cat" class="v2-pdp-category">{{ cat.name }}</span><span
                v-if="p.inventory && !v1Mobile"
                class="pdp25-stock"
                :class="{ out: !detailReason && soldOut, unverified: !!detailReason }" :data-tone="detailReading&&!detailOffline?'info':'warning'"
                >{{ detailReason ? (detailSelectionReview&&!detailReading&&!detailUnverified&&!detailOffline?"Quy cách thay đổi":"Chưa xác nhận") : v3 && stageSellerClosedLabel(p) ? stageSellerClosedLabel(p) : !v2 && p.partnerStore?.isOpenNow === false ? "Quầy chưa nhận đơn" : soldOut ? "Hết hàng" : "Còn hàng" }}</span
              >
            </div>
            <h1 :class="v2 ? 'v2-pdp-title' : 'commerce-page-title'">{{ p.name }}</h1>
            <div v-if="!v2 && sellerInfo" class="v1-seller-byline">
              <RouterLink v-if="sellerInfo.storeId"
                :to="{ name: 'catalog', query: { store: sellerInfo.storeId } }" class="purchase-text-link v1-pdp-seller-name">
                <Store :size="18" aria-hidden="true" />{{ sellerInfo.name }}
              </RouterLink>
              <strong v-else class="v1-pdp-seller-name"><Store :size="18" aria-hidden="true" />DOP Mart</strong>
              <span>{{ sellerInfo.storeId && !sellerInfo.selfFulfilled ? 'DOP Mart giao' : sellerInfo.storeId ? 'Gian hàng tự giao' : 'Bán và giao trực tiếp' }}</span>
            </div>
            <StageSellerIdentity v-else-if="v3" :product="p" detail />
            <p v-if="!v2" id="pdp-quiet-status" class="sr-only" role="status">{{ quietDetailRefresh ? 'Đang cập nhật giá và tồn kho…' : '' }}</p>
            <div v-if="!v2 && detailReason && !quietDetailRefresh" class="commerce214-stale pdp-detail-freshness" role="status"
              :data-tone="detailReading&&!detailOffline?'info':'warning'">
              <span>{{ detailOffline?'Mất kết nối. Bạn đang xem dữ liệu gần nhất.':detailReading?'Đang cập nhật giá và tồn kho…':detailUnverified?'Chưa xác nhận được giá và tồn kho. Bạn đang xem dữ liệu gần nhất.':comboReviewReason?comboReviewReason+'. Vui lòng thử lại trước khi mua.':'Quy cách “'+detailSelectionReview+'” không còn khả dụng. Kiểm tra và xác nhận quy cách đang hiển thị trước khi mua.' }}</span>
              <button type="button" class="purchase-text-link" :disabled="detailReading||detailOffline" :aria-busy="detailReading||undefined" @click="retryDetail">{{ detailReading?'Đang tải…':detailSelectionReview&&!detailUnverified?'Xác nhận quy cách':'Thử lại' }}</button>
            </div>
            <div class="pdp211-price-panel">
              <span v-if="!v2" class="pdp211-price-label">Giá bán</span>
              <div class="pdp25-prices">
                <strong>{{ formatMoney(currentUnitPrice) }}</strong><del
                  v-if="currentUnitOldPrice && currentUnitOldPrice > currentUnitPrice"
                  >{{ formatMoney(currentUnitOldPrice) }}</del
                ><span v-if="!v2 && discount > 0" class="pdp211-discount"
                  >−{{ discount }}%</span
                >
              </div>
              <p v-if="discount > 0" class="pdp25-saving">
                Tiết kiệm {{ formatMoney(currentUnitOldPrice! - currentUnitPrice) }} / {{ selectedUnit?.name || 'sản phẩm' }}
              </p>
            </div>

            <div v-if="v2 && stageFits.length" class="v2-pdp-fits">
              <p>Hợp với</p>
              <ul><li v-for="fit in stageFits" :key="fit">{{ fit }}</li></ul>
            </div>

            <!-- Flavor / Variant Selector -->
            <div
              v-if="p.variants && p.variants.length > 1"
              class="pdp25-selector-section"
            >
              <div class="pdp25-selector-header">
                <span class="pdp25-selector-title">Hương vị / Loại</span>
                <span class="pdp25-selector-selected">{{ p.variantLabel || p.name }}</span>
              </div>
              <div class="pdp25-variant-chips" role="radiogroup" aria-label="Hương vị">
                <button
                  v-for="(v, variantIndex) in p.variants"
                  :key="v.id"
                  type="button"
                  role="radio"
                  :aria-checked="v.id === p.id"
                  :tabindex="v.id === p.id ? 0 : -1"
                  class="pdp25-variant-chip"
                  :class="{ active: v.id === p.id }"
                  @click="v.id !== p.id && switchVariant(v.id)"
                  @keydown="onVariantKeydown($event, variantIndex)"
                >
                  <span class="pdp25-variant-chip-label">{{ v.variantLabel || v.name }}</span>
                  <span v-if="v.stock === 0" class="pdp25-variant-chip-badge">Hết</span>
                </button>
              </div>
            </div>

            <!-- Multi-Unit / Packaging Selector -->
            <div
              v-if="p.units && p.units.length > 1"
              class="pdp25-selector-section"
            >
              <div class="pdp25-selector-header">
                <span class="pdp25-selector-title">Quy cách đóng gói</span>
                <span class="pdp25-selector-selected">{{ selectedUnit?.name || p.unit }}</span>
              </div>
              <div class="pdp25-units-grid" role="radiogroup" aria-label="Quy cách đóng gói">
                <button
                  v-for="(u, unitIndex) in p.units"
                  :key="u.id"
                  type="button"
                  role="radio"
                  :aria-checked="selectedUnit?.id === u.id"
                  :tabindex="selectedUnit?.id === u.id ? 0 : -1"
                  class="pdp25-unit-card"
                  :class="{ active: selectedUnit?.id === u.id, 'is-short': unitShort(u) }"
                  :disabled="unitShort(u)"
                  @click="chooseDetailUnit(u.id)"
                  @keydown="onUnitKeydown($event, unitIndex)"
                >
                  <div class="pdp25-unit-card-header">
                    <span class="pdp25-unit-card-name">{{ u.name }}</span>
                    <span v-if="u.multiplier > 1" class="pdp25-unit-card-tag">x{{ u.multiplier }}</span>
                  </div>
                  <div class="pdp25-unit-card-pricing">
                    <strong>{{ formatMoney(u.price) }}</strong>
                    <del v-if="u.oldPrice && u.oldPrice > u.price">{{ formatMoney(u.oldPrice) }}</del>
                  </div>
                  <span v-if="unitShort(u)" class="pdp25-unit-card-note">Chưa đủ tồn</span>
                  <span v-else-if="u.multiplier > 1 && p.price" class="pdp25-unit-card-per">
                    ~{{ formatMoney(Math.round(u.price / u.multiplier)) }} / <span class="pdp25-unit-card-base-unit">{{ p.baseUnit || 'hộp' }}</span>
                  </span>
                </button>
              </div>
            </div>
            <div v-if="v2 && inCart" class="pdp211-in-cart">
              <CheckCircle2 :size="18" aria-hidden="true" /><span
                >Đã có <strong>{{ inCart }} sản phẩm</strong> trong {{ forGroup ? "giỏ nhóm" : "giỏ" }}</span
              ><RouterLink :to="basketRoute">{{ forGroup ? "Xem giỏ nhóm" : "Xem giỏ" }} →</RouterLink>
            </div>
            <p v-if="!detailReason && (!maxQty || (!v2 && sellerClosed))" class="pdp25-unavailable">
              {{
                (!v2 || v3) && p.partnerStore?.isOpenNow === false
                  ? "Gian hàng chưa nhận đơn. Vui lòng quay lại trong giờ mở bán."
                  : soldOut
                  ? "Sản phẩm hiện đã hết hàng."
                  : inCart > plan.limit
                    ? "Số lượng trong giỏ vượt tồn kho. Vui lòng kiểm tra lại."
                    : "Bạn đã đạt số lượng có thể thêm vào giỏ."
              }}
              <RouterLink v-if="inCart" :to="basketRoute">{{ forGroup ? "Xem giỏ nhóm" : "Xem giỏ hàng" }}</RouterLink>
            </p>
            <p v-if="v2 && !forGroup && inCart && plan.canBuy" class="pdp211-buy-note">
              Mua ngay sẽ thanh toán {{ plan.checkoutQuantity }} sản phẩm này ·
              {{ formatMoney(plan.checkoutSubtotal) }} (miễn phí giao hàng văn phòng).
            </p>
            <div v-if="v2" class="v2-pdp-purchase-row purchase-mobile-rail">
              <div class="pdp25-quantity-row">
                <QuantitySelector v-model="visibleQuantity" :max="maxQty" :disabled="busy || !maxQty"/>
              </div>
              <div class="v2-pdp-add-rail">
                <button type="button" class="purchase-btn purchase-btn-primary v2-pdp-add"
                  :class="{ 'commerce233-confirmed': added }" :disabled="busy || !maxQty"
                  :aria-busy="pendingAction === 'add' || undefined"
                  :aria-label="forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ'" @click="addProduct()">
                  <LoaderCircle v-if="pendingAction === 'add'" :size="18" class="commerce214-spinner" aria-hidden="true"/>
                  <Check v-else-if="added" :size="18" aria-hidden="true"/>
                  <span>{{ pendingAction === 'add' ? 'Đang thêm' : added ? 'Đã thêm' : forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ' }}</span>
                  <strong v-if="plan.canAdd && !added && pendingAction !== 'add'">{{ formatMoney(plan.addSubtotal) }}</strong>
                </button>
              </div>
            </div>
            <div v-if="v2" class="v2-pdp-alternatives">
              <RouterLink class="v2-pdp-group-link" :to="forGroup ? basketRoute : groupStageEntry">
                {{ forGroup ? 'Xem giỏ nhóm' : 'Đặt hàng nhóm' }}
              </RouterLink>
              <div class="v2-pdp-tools">
                <button v-if="!forGroup" type="button" class="purchase-text-link"
                  :disabled="busy || !plan.canBuy" :aria-busy="pendingAction === 'buy' || undefined"
                  @click="addProduct(true)">{{ pendingAction === 'buy' ? 'Đang xử lý' : 'Mua ngay' }} <ArrowRight :size="16" aria-hidden="true"/></button>
                <button type="button" class="pdp25-favorite" :aria-pressed="favorite"
                  :aria-label="'Yêu thích ' + p.name" :disabled="busy || wishlistPending !== null" @click="actions.toggleWish(p.id)">
                  <LoaderCircle v-if="wishing" :size="20" class="commerce214-spinner" aria-hidden="true"/>
                  <Heart v-else :size="20" :fill="favorite ? 'currentColor' : 'none'" aria-hidden="true"/>
                </button>
              </div>
            </div>
            <div v-else class="pdp25-actions purchase-mobile-rail">
              <div class="pdp211-mobile-price" aria-live="polite">
                <span>{{ detailReason ? (detailSelectionReview&&!detailReading&&!detailUnverified&&!detailOffline?'Xác nhận quy cách':'Chưa xác nhận giá và tồn kho') : sellerClosed ? 'Gian hàng chưa nhận đơn' : liveLimitHint ? liveLimitHint : inCart > plan.limit ? 'Kiểm tra giỏ hàng' : inCart ? (forGroup ? 'Giỏ nhóm' : 'Trong giỏ') + ' · ' + inCart + ' món' : liveCount ? 'Tạm tính · 1 món' : 'Chưa thể thêm' }}</span>
                <RouterLink v-if="!v1Mobile && inCart && !forGroup" :to="basketRoute" class="purchase-text-link pdp25-basket-link">Xem giỏ</RouterLink>
                <strong>{{ liveCount && liveCount <= plan.limit && !sellerClosed && !detailReason ? formatMoney(liveTotal) : '—' }}</strong>
              </div>
              <div ref="basketControl" class="pdp25-mobile-basket">
                <SmartCartButton v-if="v1Mobile && inCart" variant="rail" mode="stepper"
                  :product-name="p.name" :quantity="inCart" :min="0" :disabled-reason="liveLimitHint"
                  :max="liveCanAdd ? plan.limit : inCart" :disabled="busy"
                  :pending-side="cartActions.getLineState(mobileLineKey).side"
                  :quantity-label="forGroup ? 'Số lượng trong giỏ nhóm' : 'Số lượng trong giỏ'"
                  @step="stepLiveBasket(inCart + $event)"/>
                <QuantitySelector v-else-if="inCart" :model-value="inCart" :min="0" :increase-title="liveLimitHint"
                  :max="liveCanAdd ? plan.limit : inCart" :disabled="busy"
                  :label="forGroup ? 'Số lượng trong giỏ nhóm' : 'Số lượng trong giỏ'"
                  @update:model-value="stepLiveBasket"/>
                <button v-else-if="v1Mobile" type="button" class="purchase-btn pdp25-mobile-add"
                  :class="forGroup ? 'btn-primary purchase-btn-primary' : 'btn-secondary purchase-btn-outline'"
                  :disabled="busy || !liveCanAdd" :aria-busy="pendingAction === 'add' || undefined"
                  :aria-label="forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ'" @click="livePurchase()">
                  <LoaderCircle v-if="pendingAction === 'add'" :size="20" class="commerce214-spinner" aria-hidden="true"/>
                  <ShoppingCart v-else :size="20" aria-hidden="true"/>
                </button>
                <DopAsyncButton v-else class="purchase-btn"
                  :class="forGroup ? 'btn-primary purchase-btn-primary' : 'btn-secondary purchase-btn-outline'"
                  :variant="forGroup ? 'primary' : 'outline'" icon="cart"
                  :label="pendingAction === 'add' ? 'Đang thêm…' : forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ'"
                  :reserve-labels="reserveAddLabels" :phase="pendingAction === 'add' ? 'pending' : 'idle'"
                  :disabled="busy || !liveCanAdd" @click="livePurchase()"/>
              </div>
              <RouterLink v-if="forGroup" :to="basketRoute" class="btn-secondary purchase-btn purchase-btn-outline">
                Xem giỏ nhóm <ArrowRight :size="18" aria-hidden="true" />
              </RouterLink>
              <DopAsyncButton v-else class="btn-primary purchase-btn purchase-btn-primary"
                :label="pendingAction === 'buy' ? 'Đang xử lý…' : 'Mua ngay'"
                :reserve-labels="reserveBuyLabels" :phase="pendingAction === 'buy' ? 'pending' : 'idle'"
                :disabled="busy || !liveCanBuy"
                @click="livePurchase(true)"/>
            </div>

            <details v-if="v2" :key="p.id" class="v2-pdp-facts">
              <summary>
                <span>Thông tin sản phẩm</span>
                <ChevronDown :size="19" aria-hidden="true" />
              </summary>
              <div class="v2-pdp-facts-body">
                <p>{{ p.desc || "Thông tin chi tiết đang được cập nhật." }}</p>
                <dl v-if="details.length" aria-label="Thông tin trên sản phẩm">
                  <div v-for="[label, value] in details" :key="label">
                    <dt>{{ label }}</dt><dd>{{ value }}</dd>
                  </div>
                </dl>
                <div v-if="nutrition.length">
                  <h2>Thông tin dinh dưỡng</h2>
                  <dl>
                    <div v-for="[label, value] in nutrition" :key="label">
                      <dt>{{ label }}</dt><dd>{{ value }}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </details>
        <section
          v-if="p.category === 'combo'"
          class="purchase-panel commerce225-combo commerce-combo-inline"
          aria-labelledby="combo-contents-heading"
        >
          <div class="purchase-panel-heading">
            <h2 id="combo-contents-heading">Trong combo có gì?</h2>
            <p v-if="comboLines.length">
              {{ comboLines.length }} loại sản phẩm ·
              {{ comboTotalQty }} món
              mỗi combo
            </p>
          </div>
          <p v-if="comboContentsLoading && !comboLines.length" role="status">Đang tải các món trong combo…</p>
          <p v-else-if="!comboLines.length" role="status">Chưa tải được thành phần combo. <button type="button" class="purchase-text-link" :disabled="managedCombo && (detailReading || detailOffline)" @click="managedCombo ? retryDetail() : refreshComboContents()">Thử lại</button></p>
          <div v-if="comboLines.length" class="commerce225-combo-grid">
            <RouterLink
              v-for="line in comboLines"
              :key="line.product.id"
              :to="{ name: 'pdp', query: { id: line.product.id } }"
              class="commerce225-combo-item"
            >
              <ProductArtworkImage :product="line.product" alt="" />
              <span
                ><strong>{{ line.product.name }}</strong
                ><small>{{ line.product.unit }} · ×{{ line.quantity }}</small></span
              ><ChevronRight :size="18" aria-hidden="true" />
            </RouterLink>
          </div>
        </section>

            <!-- A combo's contents panel above already says what is inside; its description only repeats that. -->
            <section
              v-if="!v2 && p.category !== 'combo'" id="pdp211-details"
              class="purchase-panel pdp25-details"
              aria-labelledby="details-heading"
            >
              <div class="purchase-panel-heading">
                <h2 id="details-heading">
                  <button v-if="v1Mobile" type="button" class="btn-ghost pdp25-mobile-info-toggle"
                    :aria-expanded="mobileInfoExpanded" aria-controls="pdp25-detail-content"
                    @click="mobileInfoExpanded = !mobileInfoExpanded">
                    <Info :size="18" aria-hidden="true"/> <span>Thông tin sản phẩm</span>
                    <ChevronDown :size="18" aria-hidden="true"/>
                  </button>
                  <template v-else>Thông tin sản phẩm</template>
                </h2>
              </div>
              <div id="pdp25-detail-content" v-show="!v1Mobile || mobileInfoExpanded" class="pdp25-detail-grid">
                <div>
                  <p>{{ p.desc || "Thông tin đang được cập nhật." }}</p>
                  <div v-if="nutrition.length" class="pdp211-nutrition">
                    <h3>Thông tin dinh dưỡng</h3>
                    <dl>
                      <div v-for="[label, value] in nutrition" :key="label">
                        <dt>{{ label }}</dt>
                        <dd>{{ value }}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div v-if="details.length">
                  <dl>
                    <div v-for="[label, value] in details" :key="label">
                      <dt>{{ label }}</dt>
                      <dd>{{ value }}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </section>
            <p v-if="v2" class="v2-pdp-delivery">
              <Truck :size="17" aria-hidden="true" />
              <span>Giao tận bàn trong giờ hành chính, 8:30–17:30. Miễn phí giao hàng nội bộ.</span>
            </p>
            <div v-else class="pdp25-benefits">
              <div>
                <Truck :size="22" aria-hidden="true" /><span
                  ><strong>Giao tận văn phòng</strong
                  ><small>Miễn phí giao hàng nội bộ</small></span
                >
              </div>
              <div>
                <PackageCheck :size="22" aria-hidden="true" /><span
                  ><strong>Quy cách rõ ràng</strong
                  ><small>Kiểm tra thông tin trước khi mua</small></span
                >
              </div>
              <div>
                <Clock3 :size="22" aria-hidden="true" /><span
                  ><strong>Giờ phục vụ</strong><small>8:30 – 17:30</small></span
                >
              </div>
            </div>
          </div>
        </div>

        <section v-if="v2 && companion" class="v2-pdp-pair" aria-labelledby="bundle-heading">
          <div class="v2-pdp-pair-story">
            <p class="v2-pdp-kicker">Ăn kèm cho đủ bộ</p>
            <h2 id="bundle-heading">{{ p.category === 'snacks' && companion.category === 'drinks' ? 'Giòn thì phải có lon lạnh.' : 'Gợi ý mua cùng' }}</h2>
            <p>Thêm mỗi món một phần vào {{ forGroup ? 'giỏ nhóm' : 'giỏ hàng' }} chỉ với một thao tác.</p>
            <details v-if="pairChoices.length > 1" class="v2-pdp-pair-options">
              <summary>Đổi món đi kèm <ChevronDown :size="16" aria-hidden="true"/></summary>
              <div role="group" aria-label="Chọn món mua cùng">
                <label v-for="option in pairChoices" :key="option.id">
                  <input type="radio" name="v2-pdp-pair" :value="option.id" :checked="companion.id === option.id"
                    :disabled="busy || !canPair(option)" @change="selectedPairId = option.id"/>
                  <span>{{ option.name }}</span><strong>{{ formatMoney(pairPrice(option)) }}</strong>
                </label>
              </div>
            </details>
          </div>
          <div class="v2-pdp-pair-card">
            <div v-if="!v3" class="v2-pdp-pair-preview" aria-hidden="true">
              <div><ProductArtworkImage :product="pairArtwork(p)" alt=""/></div>
              <Plus :size="21" />
              <div><ProductArtworkImage :product="pairArtwork(companion)" alt=""/></div>
            </div>
            <div v-else class="v2-pdp-pair-preview" aria-hidden="true" data-count="2">
              <div v-for="(item, i) in pairItems" :key="item.id" class="v2-card-slot" data-v2-tone="pack" :style="pairTones[i]">
                <ComboArtwork v-if="item.category === 'combo'" :items="comboArt"/>
                <ProductArtworkImage v-else :product="item" alt=""/>
              </div>
            </div>
            <div class="v2-pdp-pair-offer">
              <span><strong>{{ p.name }} + {{ companion.name }}</strong>
                <small>{{ formatMoney(pairPrice(p)) }} + {{ formatMoney(pairPrice(companion)) }}</small>
              </span>
              <strong class="v2-pdp-pair-total" aria-live="polite">{{ formatMoney(bundle.subtotal) }}</strong>
              <button type="button" class="purchase-btn purchase-btn-primary"
                :disabled="busy || !bundle.canAdd" :aria-busy="pendingAction === 'bundle' || undefined"
                @click="addBundle">
                <LoaderCircle v-if="pendingAction === 'bundle'" :size="16" class="commerce214-spinner" aria-hidden="true"/>
                <Plus v-else :size="16" aria-hidden="true"/>
                {{ pendingAction === 'bundle' ? 'Đang thêm' : forGroup ? 'Thêm cả hai vào giỏ nhóm' : 'Thêm cả hai' }}
              </button>
              <small v-if="!bundle.canAdd" role="status">Kiểm tra tồn hoặc chọn món khác.</small>
            </div>
          </div>
        </section>
        <section
          v-if="!v2 && (companion || pairAttempt)"
          class="purchase-panel pdp25-bundle"
          aria-labelledby="bundle-heading"
        >
          <div class="purchase-panel-heading">
            <h2 id="bundle-heading">Gợi ý mua cùng</h2>
            <p>
              Chọn một món đi kèm, thêm cả hai vào giỏ chỉ với một thao tác.
            </p>
          </div>
          <div class="pdp211-bundle-layout">
            <template v-if="pairAttempt">
              <div v-for="(pick, index) in pairAttempt.items" :key="pick.productId" :class="index === 0 ? 'pdp211-pair-primary' : 'pdp211-pair-choices'">
                <p class="pdp211-pair-label">{{ index === 0 ? 'Sản phẩm lần thêm trước' : 'Món đi kèm lần thêm trước' }}</p>
                <div class="pdp25-bundle-item">
                  <ProductArtworkImage v-if="attemptedArtworks[index]" :product="attemptedArtworks[index]!" />
                  <div><strong>{{ pick.name }}</strong><small class="pdp211-pair-unit">{{ pick.unitName }}</small>
                    <small>{{ formatMoney(pick.price) }}</small><small>{{ attemptedState(pick) }}</small></div>
                </div>
              </div>
            </template>
            <template v-else>
            <div class="pdp211-pair-primary">
              <p class="pdp211-pair-label">Sản phẩm đang xem</p>
              <div class="pdp25-bundle-item">
                <ProductArtworkImage v-if="primaryPairArtwork" :product="primaryPairArtwork" />
                <div>
                  <strong>{{ p.name }}</strong><small class="pdp211-pair-unit">{{ pairUnit(p)?.name ?? p.unit }}</small><small>{{
                    formatMoney(pairPrice(p))
                  }}</small>
                </div>
              </div>
            </div>
            <RadioGroupRoot
              class="pdp211-pair-choices" orientation="vertical"
              aria-label="Chọn món mua cùng" :model-value="companion?.id ?? ''"
              @update:model-value="value => selectedPairId = String(value)"
            >
              <p class="pdp211-pair-label">Chọn 1 món đi kèm</p>
              <div
                v-for="entry in pairOptionViews"
                :key="entry.option.id"
                class="pdp211-pair-option"
                :class="{
                  selected: companion?.id === entry.option.id,
                  unavailable: !entry.canAdd,
                }"
              >
                <RadioGroupItem class="pdp211-pair-choice"
                  :value="entry.option.id" :disabled="busy || !!pairAttempt || !entry.canAdd">
                  <span class="pdp211-pair-radio" aria-hidden="true">
                    <RadioGroupIndicator class="pdp211-pair-radio-dot" />
                  </span>
                  <ProductArtworkImage :product="entry.artwork" alt="" /><span
                    ><strong>{{ entry.option.name }}</strong
                    ><small class="pdp211-pair-unit">{{ entry.unit?.name ?? entry.option.unit }}</small
                    ><small>{{ formatMoney(entry.price) }}</small
                    ><small
                      v-if="!entry.canAdd"
                      >Không thể thêm</small
                    ></span
                  ></RadioGroupItem>
                <RouterLink
                  :to="{ name: 'pdp', query: { id: entry.option.id } }"
                  class="pdp211-pair-link"
                  :aria-label="'Xem ' + entry.option.name"
                  ><ChevronRight :size="18" aria-hidden="true"
                /></RouterLink>
              </div>
            </RadioGroupRoot>
            </template>
            <div class="pdp211-bundle-summary">
              <span>{{ pairAttempt ? 'Tổng lần thêm trước' : 'Tổng 2 sản phẩm' }}</span>
              <strong aria-live="polite" class="pdp211-bundle-total">{{ formatMoney(pairTotal) }}</strong>
              <p v-if="!pairAttempt">Giá bán hiện tại · theo quy cách trên</p>
              <p v-if="pairStatus" role="status" class="pdp211-pair-warning">{{ pairStatus }}</p>
              <p v-else-if="!pairAttempt && !bundle.canAdd" class="pdp211-pair-warning">
                Kiểm tra số lượng trong giỏ hoặc chọn món khác.
              </p>
              <DopAsyncButton class="btn-secondary purchase-btn purchase-btn-outline" variant="outline" :label="pairLabel" :icon="pairComplete?'arrow':'plus'"
                :reserve-labels="reservePairLabels" :phase="pairPending ? 'pending' : pairComplete ? 'next' : pairAttempt ? 'recovery' : 'idle'"
                :disabled="pairAttempt ? pending || customer.busy.value : !canStartPair" @click="addBundle"/>
              <RouterLink v-if="!pairAttempt" :to="basketRoute" class="purchase-text-link"
                >{{ forGroup ? "Xem giỏ nhóm" : "Xem giỏ hàng" }} <ArrowRight :size="15" aria-hidden="true"/>
              </RouterLink>
            </div>
          </div>
        </section>

        <section v-if="v2 && sameShelf.length" class="v2-pdp-shelf" aria-labelledby="v2-shelf-title">
          <header><h2 id="v2-shelf-title">{{ cat ? 'Cùng kệ ' + cat.name : 'Cùng danh mục' }}</h2>
            <RouterLink :to="{name:'catalog',query:{category:p.category}}">Xem cả kệ <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
          </header>
          <div class="v2-pdp-shelf-grid" :class="v3 && p.category === 'combo' ? 'v3-pdp-equal-combos commerce-adaptive-grid--combo' : undefined">
            <ProductCard v-for="item in sameShelf" :key="item.id" :product="item" stage-add @wish="actions.toggleWish"/>
          </div>
        </section>
        <section
          v-if="!v2 && related.length"
          class="purchase-panel pdp25-related"
          aria-label="Sản phẩm liên quan"
        >
          <SectionHeader
            title="Có thể bạn cũng thích"
            description="Những lựa chọn tương tự phù hợp với khẩu vị của bạn."
            actionLabel="Xem tất cả →"
            @action="actions.openCatalogCategory(p.category)"
          />
          <HorizontalCarousel
            label="Sản phẩm gợi ý tương tự"
            class="pdp-related-carousel"
            track-class="pdp211-related-carousel"
            item-variant="product"
          >
            <ProductCard
              v-for="item in related"
              :key="item.id"
              :product="item"
              @wish="actions.toggleWish"
            />
          </HorizontalCarousel>
        </section>
      </template>
      <component :is="NotFoundStage" v-else-if="missingStage" product />
      <EmptyState
        v-else
        class="purchase-empty purchase-panel"
        :variant="loadError ? 'error' : 'search'"
        heading-level="h1"
        :title="unavailableTitle"
        :message="
          loadError
            ? 'Kiểm tra kết nối và thử lại.'
            : 'Sản phẩm có thể không còn trong danh mục. Hãy khám phá các món khác.'
        "
      >
        <template #actions>
          <button
            v-if="loadError"
            type="button"
            class="purchase-btn purchase-btn-outline"
            :class="{ 'btn-secondary': !v2 }"
            @click="loadProduct"
          >
            Thử lại
          </button>
          <RouterLink to="/products" class="purchase-btn purchase-btn-primary" :class="{ 'btn-primary': !v2 }"
            >{{ v2 ? "Xem sản phẩm" : "Khám phá cửa hàng" }} <ArrowRight :size="17" aria-hidden="true"
          /></RouterLink>
        </template>
      </EmptyState>
      <DiscoveryShelf
        v-if="p"
        :items="recentlyViewed"
        title="Sản phẩm đã xem gần đây"
        description="Quay lại các món bạn vừa khám phá."
        kind="recent"
        :home-row="!v2"
        clearable
        @clear="clearDetailViewed"
      />
    </div>
  </main>
</template>
