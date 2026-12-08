<script setup lang="ts">
import { shoppingMode, myGroupMember, activeGroup, canAddGroup } from '../stores/groupShopping';
import EmptyState from "../components/common/EmptyState.vue";
import { computed, ref, watch, onBeforeUnmount } from "vue";
import { RouterLink, useRoute } from "vue-router";
import {
  ArrowRight,
  ChevronRight,
  Clock3,
  Heart,
  PackageCheck,
  ShoppingCart,
  Truck,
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
import { actions } from "../runtime/storefront";
import { commerce, wishlistPending } from "../stores/commerce";
import { useTransientConfirmation } from "../composables/useTransientConfirmation";
import { browseOrigin, catalogReturn } from "../stores/shoppingJourney";
import {
  products,
  categories,
  loadProducts,
  loadCategories,
  comboComposition,
  loadCombos,
} from "../stores/catalog";
import { catalogService } from "../services/catalog";
import ComboArtwork from "../components/common/ComboArtwork.vue";
import ProductArtworkImage from "../components/common/ProductArtworkImage.vue";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { getProductArtwork } from "../utils/productArtwork";
import { purchasePlan, pairPlan } from "../utils/productPurchase";
import { discountPercent } from "../utils/discountPercent";
import { formatMoney } from "../utils/formatMoney";
import ProductGrid from "../components/ProductGrid.vue";
import SectionHeader from "../components/common/SectionHeader.vue";
import QuantitySelector from "../components/common/QuantitySelector.vue";
import { discovery, recordProductView, clearViewed } from "../stores/discovery";
import { recommendations, resolveRecent } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import type { Product } from "../types";

const route = useRoute();
const currentProduct = ref<Product | null>(null);
const p = computed(() => currentProduct.value);
const loading = ref(true),
  loadError = ref(false),
  qty = ref(1),
  pending = ref(false);
const pendingAction = ref<"add" | "buy" | "bundle" | null>(null);
const {
  confirmed: added,
  confirm,
  clear: clearAdded,
} = useTransientConfirmation();
const wishing = computed(() => wishlistPending.value === p.value?.id);
const activeTab = ref<"details" | "reviews">("details");
const cat = computed(() => categories.find((c) => c.id === p.value?.category));
const favorite = computed(
  () => !!p.value && commerce.wishlist.includes(p.value.id),
);
const shoppingCart=computed(()=>shoppingMode.value==='group'?(myGroupMember.value?.items??[]).map(i=>({id:i.productId,qty:i.quantity,stock:99,checked:true})):commerce.cart);
const plan = computed(() => purchasePlan(p.value, shoppingCart.value, qty.value));
const inCart = computed(() => plan.value.inCart);
const maxQty = computed(() => plan.value.maxAdd);
const soldOut = computed(() => p.value?.inventory?.quantity === 0);
const busy = computed(() => pending.value || customer.busy.value);
const discount = computed(() =>
  p.value ? discountPercent(p.value.price, p.value.oldPrice) : 0,
);
// Keep pair recommendations stable as the customer adds them; only availability changes.
const pairChoices = computed(() =>
  p.value
    ? recommendations(products, { mode: "pair", anchor: [p.value], limit: 3 })
    : [],
);
const selectedPairId = ref("");
watch(pairChoices, (choices) => {
  if (!choices.some((item) => item.id === selectedPairId.value))
    selectedPairId.value =
      (
        choices.find((item) => purchasePlan(item, shoppingCart.value, 1).canAdd) ??
        choices[0]
      )?.id ?? "";
});
const companion = computed(
  () =>
    pairChoices.value.find((item) => item.id === selectedPairId.value) ??
    pairChoices.value.find(
      (item) => purchasePlan(item, shoppingCart.value, 1).canAdd,
    ) ??
    pairChoices.value[0],
);
const bundle = computed(() =>
  pairPlan(p.value, companion.value, shoppingCart.value),
);
const related = computed(() =>
  p.value
    ? recommendations(products, {
        mode: "related",
        anchor: [p.value],
        exclude: pairChoices.value.map((item) => item.id),
        limit: 4,
      })
    : [],
);
const comboLines = computed(() =>
  p.value ? (comboComposition.value.get(p.value.id) ?? []) : [],
);
const comboArt = computed(() => comboLines.value.map((line) => line.product));
const hasArtwork = computed(
  () =>
    comboArt.value.length > 0 ||
    (p.value?.category !== "combo" && !!getProductArtwork(p.value)),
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
function jumpDetails() {
  activeTab.value = "details";
  document.getElementById("pdp211-details")?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
    block: "start",
  });
}
const recentlyViewed = computed(() =>
  resolveRecent(products, discovery.viewed, p.value?.id, 4),
);
const details = computed(() =>
  p.value
    ? [
        ["Thương hiệu", p.value.brand],
        ["Quy cách", p.value.unit],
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
async function loadProduct() {
  const seq = ++requestId;
  loading.value = true;
  loadError.value = false;
  currentProduct.value = null;
  closeZoom();
  qty.value = 0;
  clearAdded();
  activeTab.value = "details";
  selectedPairId.value = "";
  const id = typeof route.query.id === "string" ? route.query.id : "";
  if (!id) {
    loading.value = false;
    return;
  }
  try {
    const snapshot = loadProducts();
    const result = await catalogService.detail(id);
    if (seq !== requestId) return;
    currentProduct.value = result;
    if (result) {
      const upsert = () => {
        const index = products.findIndex((item) => item.id === result.id);
        if (index < 0) products.push(result);
        else products.splice(index, 1, result);
      };
      upsert();
      recordProductView(result.id);
      // Detail is authoritative for this product even when the catalog list was still loading.
      void snapshot.then(() => {
        if (seq === requestId) upsert();
      });
    }
  } catch {
    if (seq === requestId) loadError.value = true;
  } finally {
    if (seq === requestId) loading.value = false;
  }
}
watch(() => route.query.id, loadProduct, { immediate: true });
onBeforeUnmount(() => {
  requestId++;
  closeZoom();
});
watch(maxQty, (max) => {
  qty.value = max ? Math.max(1, Math.min(qty.value, max)) : 0;
});
watch(qty, () => {
  clearAdded();
});
async function addProduct(buy = false) {
  if(buy&&shoppingMode.value==='group')return;
  const product = p.value,
    intent = plan.value,
    seq = requestId,
    destination = shoppingMode.value;
  if (!product || busy.value || (buy ? !intent.canBuy : !intent.canAdd)) return;
  pending.value = true;
  pendingAction.value = buy ? "buy" : "add";
  clearAdded();
  try {
    if (
      intent.addQuantity > 0 &&
      !(await actions.addToCart(product.id, intent.addQuantity,destination))
    )
      return;
    if (seq !== requestId) return; // Do not redirect a customer who navigated to another item.
    if (buy) {
      actions.selectOnlyCartItem(product.id);
      actions.proceedToCheckout();
    } else confirm();
  } finally {
    pending.value = false;
    pendingAction.value = null;
  }
}
async function addBundle() {
  const product = p.value,
    other = companion.value,
    destination = shoppingMode.value,
    groupId = activeGroup.value?.id;
  if (!product || !other || busy.value || !bundle.value.canAdd || (destination==='group'&&!canAddGroup())) return;
  pending.value = true;
  pendingAction.value = "bundle";
  try {
    if (await actions.addToCart(product.id, 1,destination)) {
      if (shoppingMode.value===destination && (destination==='personal'||activeGroup.value?.id===groupId) && await actions.addToCart(other.id, 1,destination))
        actions.showToast("Đã thêm cả hai sản phẩm", "success");
      else
        actions.showToast(
          "Đã thêm " +
            product.name +
            "; sản phẩm mua cùng chưa được thêm. Vui lòng kiểm tra giỏ hàng.",
          "info",
        );
    }
  } finally {
    pending.value = false;
    pendingAction.value = null;
  }
}
void loadProducts();
void loadCategories();
void loadCombos();
</script>
<template>
  <main
    id="pdp-view"
    class="pdp-view active purchase-page pdp25"
    :class="{ 'has-purchase-rail': p }"
  >
    <div class="container">
      <nav class="purchase-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink
        ><ChevronRight :size="14" aria-hidden="true" />
        <RouterLink :to="catalogReturn">Sản phẩm</RouterLink>
        <template v-if="cat"
          ><ChevronRight :size="14" aria-hidden="true" /><RouterLink
            :to="{ name: 'catalog', query: { category: cat.id } }"
            >{{ cat.name }}</RouterLink
          ></template
        >
      </nav>
      <RouterLink
        v-if="browseOrigin && browseOrigin.path !== '/products'"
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
        <div class="pdp25-hero">
          <div class="pdp211-gallery">
            <div class="pdp25-stage">
              <span v-if="p.isNew" class="pdp25-new">Mới</span>
              <ComboArtwork
                v-if="comboArt.length"
                :items="comboArt"
                eager
              /><ProductArtworkImage v-else-if="p.category !== 'combo'" :product="p" priority />
              <button
                v-if="hasArtwork"
                type="button"
                class="pdp211-zoom"
                @click="showZoom"
                aria-label="Phóng to ảnh sản phẩm"
              >
                <ZoomIn :size="20" />
              </button>
            </div>
            <div class="pdp211-photo-caption">
              <span>{{
                comboArt.length
                  ? "Hình ảnh các món trong combo"
                  : hasArtwork
                    ? "Hình ảnh sản phẩm"
                    : "Chưa có hình ảnh sản phẩm"
              }}</span><button
                v-if="hasArtwork"
                type="button"
                class="purchase-text-link"
                @click="showZoom"
              >
                Xem ảnh lớn <ZoomIn :size="15" />
              </button>
            </div>
            <div class="pdp211-quick-facts">
              <span v-if="p.unit"><PackageCheck :size="17" />{{ p.unit }}</span
              ><span v-if="p.origin"><Info :size="17" />{{ p.origin }}</span>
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
                  aria-label="Đóng ảnh"
                  @click="closeZoom"
                  autofocus
                >
                  <X :size="22" /></button
                ><ComboArtwork
                  v-if="zoomOpen && comboArt.length"
                  :items="comboArt"
                  priority
                /><ProductArtworkImage
                  v-else-if="zoomOpen && p.category !== 'combo'"
                  :product="p"
                  priority
                />
                <p>{{ p.name }}</p>
              </div>
            </dialog>
          </div>
          <div class="pdp25-info">
            <div class="pdp25-meta">
              <span v-if="p.brand">{{ p.brand }}</span><span
                v-if="p.inventory"
                class="pdp25-stock"
                :class="{ out: soldOut }"
                ><span class="pdp211-stock-dot"></span
                >{{ soldOut ? "Hết hàng" : "Còn hàng" }}</span
              >
            </div>
            <h1>{{ p.name }}</h1>
            <div class="pdp211-price-panel">
              <span class="pdp211-price-label">Giá bán</span>
              <div class="pdp25-prices">
                <strong>{{ formatMoney(p.price) }}</strong><del
                  v-if="p.oldPrice && p.oldPrice > p.price"
                  >{{ formatMoney(p.oldPrice) }}</del
                ><span v-if="discount > 0" class="pdp211-discount"
                  >−{{ discount }}%</span
                >
              </div>
              <p v-if="discount > 0" class="pdp25-saving">
                Tiết kiệm {{ formatMoney(p.oldPrice! - p.price) }} / sản phẩm
              </p>
            </div>
            <p v-if="p.desc" class="pdp25-desc pdp-phase3-preview">{{ p.desc }}</p>
            <button
              class="purchase-text-link pdp211-details-link"
              type="button"
              @click="jumpDetails"
            >
              Chi tiết sản phẩm <ChevronDown :size="15" />
            </button>
            <div class="pdp25-quantity-row">
              <span>Số lượng thêm</span
              ><QuantitySelector
                v-model="qty"
                :max="maxQty"
                :disabled="busy || !maxQty || (shoppingMode==='group'&&!canAddGroup())"
              />
              <small v-if="p.inventory && maxQty > 0"
                >{{ maxQty }} có thể thêm</small
              >
            </div>
            <div v-if="inCart" class="pdp211-in-cart">
              <CheckCircle2 :size="18" aria-hidden="true" /><span
                >Đã có <strong>{{ inCart }} sản phẩm</strong> trong giỏ</span
              ><RouterLink to="/cart">Xem giỏ →</RouterLink>
            </div>
            <p v-if="!maxQty" class="pdp25-unavailable">
              {{
                soldOut
                  ? "Sản phẩm hiện đã hết hàng."
                  : inCart > plan.limit
                    ? "Số lượng trong giỏ vượt tồn kho. Vui lòng kiểm tra lại."
                    : "Bạn đã đạt số lượng có thể thêm vào giỏ."
              }}
              <RouterLink v-if="activeGroup&&shoppingMode==='group'" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}">Xem giỏ nhóm</RouterLink><RouterLink v-if="inCart && shoppingMode==='personal'" to="/cart">Xem giỏ hàng</RouterLink>
            </p>
            <div v-if="plan.canAdd" class="pdp25-subtotal" aria-live="polite">
              <span>Tạm tính · {{ plan.addQuantity }} sản phẩm</span
              ><strong>{{ formatMoney(plan.addSubtotal) }}</strong>
            </div>
            <p v-if="inCart && plan.canBuy && shoppingMode==='personal'" class="pdp211-buy-note">
              Mua ngay sẽ thanh toán {{ plan.checkoutQuantity }} sản phẩm này ·
              {{ formatMoney(plan.checkoutSubtotal) }} (chưa gồm giao hàng).
            </p>
            <p v-if="shoppingMode==='group'" class="pdp211-buy-note">Đặt cùng nhóm {{activeGroup?.name}} · Chủ nhóm thanh toán.</p><div class="pdp25-actions purchase-mobile-rail" :data-group-mode="shoppingMode==='group'">
              <div class="pdp211-mobile-price">
                <span>{{
                  shoppingMode==='group' ? "Thêm vào nhóm · "+plan.addQuantity+" món" : !plan.canBuy
                    ? soldOut
                      ? "Hết hàng"
                      : "Kiểm tra giỏ hàng"
                    : inCart
                      ? "Mua ngay · " + plan.checkoutQuantity + " món"
                      : "Tạm tính · " + plan.addQuantity + " món"
                }}</span><strong>{{
                  shoppingMode==='group' ? formatMoney(plan.addSubtotal) : plan.canBuy ? formatMoney(plan.checkoutSubtotal) : "—"
                }}</strong>
              </div>
              <button
                type="button"
                class="purchase-btn"
                :class="{ 'commerce233-confirmed': added, 'purchase-btn-primary': shoppingMode==='group', 'purchase-btn-outline': shoppingMode==='personal' }"
                :disabled="busy || !maxQty || (shoppingMode==='group'&&!canAddGroup())"
                :aria-busy="pendingAction === 'add' || undefined"
                @click="addProduct()"
              >
                <LoaderCircle
                  v-if="pendingAction === 'add'"
                  class="commerce214-spinner"
                  :size="19"
                  aria-hidden="true"
                /><Check
                  v-else-if="added"
                  :size="19"
                  aria-hidden="true"
                /><ShoppingCart v-else :size="19" aria-hidden="true" />{{
                  pendingAction === "add"
                    ? "Đang thêm"
                    : added
                      ? "Đã thêm"
                      : (shoppingMode === 'group' ? "Thêm vào nhóm" : "Thêm vào giỏ")
                }}
              </button>
              <button
                type="button"
                class="purchase-btn purchase-btn-primary"
                v-if="shoppingMode==='personal'" :disabled="busy || !plan.canBuy"
                :aria-busy="pendingAction === 'buy' || undefined"
                @click="addProduct(true)"
              >
                {{ pendingAction === "buy" ? "Đang xử lý" : "Mua ngay" }}
                <LoaderCircle
                  v-if="pendingAction === 'buy'"
                  class="commerce214-spinner"
                  :size="18"
                  aria-hidden="true"
                /><ArrowRight v-else :size="18" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="purchase-btn pdp25-favorite"
                :aria-pressed="favorite"
                :aria-label="'Yêu thích ' + p.name"
                :disabled="busy || wishlistPending !== null"
                :aria-busy="wishing || undefined"
                @click="actions.toggleWish(p.id)"
              >
                <LoaderCircle
                  v-if="wishing"
                  class="commerce214-spinner"
                  :size="21"
                  aria-hidden="true"
                /><Heart
                  v-else
                  :size="21"
                  :fill="favorite ? 'currentColor' : 'none'"
                  aria-hidden="true"
                />
              </button>
            </div>
            <div class="pdp25-benefits">
              <div>
                <Truck :size="22" aria-hidden="true" /><span
                  ><strong>Giao tận văn phòng</strong
                  ><small>Phí giao hàng tại thanh toán</small></span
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

        <section
          v-if="comboLines.length"
          class="purchase-panel commerce225-combo"
          aria-labelledby="combo-contents-heading"
        >
          <div class="purchase-panel-heading">
            <p class="purchase-kicker">DOP MART · COMBO</p>
            <h2 id="combo-contents-heading">Trong combo có gì?</h2>
            <p>
              {{ comboLines.length }} loại sản phẩm ·
              {{ comboLines.reduce((sum, line) => sum + line.quantity, 0) }} món
              mỗi combo
            </p>
          </div>
          <div class="commerce225-combo-grid">
            <RouterLink
              v-for="line in comboLines"
              :key="line.product.id"
              :to="{ name: 'pdp', query: { id: line.product.id } }"
              class="commerce225-combo-item"
            >
              <ProductArtworkImage :product="line.product" alt="" />
              <span
                ><strong>{{ line.product.name }}</strong
                ><small>Số lượng: {{ line.quantity }}</small></span
              ><ChevronRight :size="18" aria-hidden="true" />
            </RouterLink>
          </div>
        </section>

        <section
          v-if="companion && !soldOut"
          class="purchase-panel pdp25-bundle"
          aria-labelledby="bundle-heading"
        >
          <div class="purchase-panel-heading">
            <p class="purchase-kicker">DOP MART · COMBINE & ENJOY</p>
            <h2 id="bundle-heading">Gợi ý mua cùng</h2>
            <p>
              Chọn một món đi kèm, thêm cả hai vào giỏ chỉ với một thao tác.
            </p>
          </div>
          <div class="pdp211-bundle-layout">
            <div class="pdp211-pair-primary">
              <p class="pdp211-pair-label">SẢN PHẨM ĐANG XEM</p>
              <div class="pdp25-bundle-item">
                <ProductArtworkImage v-if="p.category !== &quot;combo&quot;" :product="p" />
                <div>
                  <strong>{{ p.name }}</strong><small>{{
                    formatMoney(p.price)
                  }}</small>
                </div>
              </div>
            </div>
            <div
              class="pdp211-pair-choices"
              role="group"
              aria-label="Chọn món mua cùng"
            >
              <p class="pdp211-pair-label">CHỌN 1 MÓN ĐI KÈM</p>
              <div
                v-for="option in pairChoices"
                :key="option.id"
                class="pdp211-pair-option"
                :class="{
                  selected: companion?.id === option.id,
                  unavailable: !purchasePlan(option, shoppingCart, 1).canAdd,
                }"
              >
                <label>
                  <input
                    type="radio"
                    name="pdp-pair"
                    :aria-label="option.name"
                    :value="option.id"
                    :checked="companion?.id === option.id"
                    :disabled="
                      busy || !purchasePlan(option, shoppingCart, 1).canAdd
                    "
                    @change="selectedPairId = option.id"
                  />
                  <CatalogProductArtwork :product="option" alt="" /><span
                    ><strong>{{ option.name }}</strong
                    ><small>{{ formatMoney(option.price) }}</small
                    ><small
                      v-if="!purchasePlan(option, shoppingCart, 1).canAdd"
                      >Không thể thêm</small
                    ></span
                  > </label
                ><RouterLink
                  :to="{ name: 'pdp', query: { id: option.id } }"
                  class="pdp211-pair-link"
                  :aria-label="'Xem ' + option.name"
                  ><ChevronRight :size="18"
                /></RouterLink>
              </div>
            </div>
            <div class="pdp211-bundle-summary">
              <span>Tổng 2 sản phẩm</span
              ><strong>{{ formatMoney(bundle.subtotal) }}</strong>
              <p>Giá bán hiện tại · mỗi loại 1 sản phẩm</p>
              <p v-if="!bundle.canAdd" class="pdp211-pair-warning">
                Kiểm tra số lượng trong giỏ hoặc chọn món khác.
              </p>
              <button
                type="button"
                :disabled="busy || !bundle.canAdd"
                class="purchase-btn purchase-btn-primary"
                :aria-busy="pendingAction === 'bundle' || undefined"
                @click="addBundle"
              >
                {{ pendingAction === "bundle" ? "Đang thêm" : "Thêm cả hai" }}
                <LoaderCircle
                  v-if="pendingAction === 'bundle'"
                  class="commerce214-spinner"
                  :size="16"
                  aria-hidden="true"
                /><Plus v-else :size="16" aria-hidden="true" /></button
              ><RouterLink :to="shoppingMode==='group'&&activeGroup?{name:'group-order',params:{code:activeGroup.inviteCode}}:'/cart'" class="purchase-text-link"
                >{{shoppingMode==='group'?'Xem giỏ nhóm':'Xem giỏ hàng'}} <ArrowRight :size="15"
              /></RouterLink>
            </div>
          </div>
        </section>

        <section
          id="pdp211-details"
          class="purchase-panel pdp25-details"
          aria-labelledby="details-heading"
        >
          <div class="purchase-panel-heading">
            <h2 id="details-heading">Thông tin sản phẩm</h2>
          </div>
          <div class="pdp25-tabs" role="group" aria-label="Nội dung sản phẩm">
            <button
              type="button"
              :aria-pressed="activeTab === 'details'"
              @click="activeTab = 'details'"
            >
              Chi tiết sản phẩm
            </button>
            <button
              type="button"
              :aria-pressed="activeTab === 'reviews'"
              @click="activeTab = 'reviews'"
            >
              Đánh giá
            </button>
          </div>
          <div v-if="activeTab === 'details'" class="pdp25-detail-grid">
            <div>
              <h3>Mô tả sản phẩm</h3>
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
              <h3>Thông tin trên sản phẩm</h3>
              <dl>
                <div v-for="[label, value] in details" :key="label">
                  <dt>{{ label }}</dt>
                  <dd>{{ value }}</dd>
                </div>
              </dl>
            </div>
          </div>
          <p v-else class="purchase-muted">
            Chưa có đánh giá được xác thực cho sản phẩm này.
          </p>
        </section>
        <section
          v-if="related.length"
          class="pdp25-related"
          aria-label="Sản phẩm liên quan"
        >
          <SectionHeader
            title="Có thể bạn cũng thích"
            actionLabel="Xem tất cả →"
            @action="actions.openCatalogCategory(p.category)"
          />
          <div class="product-grid pdp211-related-grid">
            <ProductGrid :items="related" @wish="actions.toggleWish" />
          </div>
        </section>
      </template>
      <EmptyState
        v-else
        class="purchase-empty purchase-panel"
        :variant="loadError ? 'error' : 'search'"
        heading-level="h1"
        :title="
          loadError ? 'Chưa tải được sản phẩm' : 'Không tìm thấy sản phẩm'
        "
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
            @click="loadProduct"
          >
            Thử lại
          </button>
          <RouterLink to="/products" class="purchase-btn purchase-btn-primary"
            >Khám phá cửa hàng <ArrowRight :size="17" aria-hidden="true"
          /></RouterLink>
        </template>
      </EmptyState>
      <DiscoveryShelf
        v-if="p"
        :items="recentlyViewed"
        title="Sản phẩm đã xem gần đây"
        description="Quay lại các món bạn vừa khám phá."
        kind="recent"
        clearable
        @clear="clearViewed"
      />
    </div>
  </main>
</template>

<style scoped>
.pdp-phase3-preview{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.pdp25-info,.pdp211-gallery,.pdp25-detail-grid > div{min-width:0}
.pdp25-info h1,.pdp25-detail-grid dd,.pdp211-pair-option strong{overflow-wrap:anywhere}
.pdp25-prices{flex-wrap:wrap}
</style>
