<script setup lang="ts">
import DopSelect from "../components/common/DopSelect.vue";
import { activeGroup } from '../stores/groupShopping';
import EmptyState from "../components/common/EmptyState.vue";
import CommercePageHeading from "../components/common/CommercePageHeading.vue";
import { computed, ref, useId, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Truck,
  Ticket,
  UsersRound,
  LockKeyhole,
  AlertCircle,
  Plus,
  Check,
} from "@lucide/vue";
import { actions, reloadRemoteCart } from "../runtime/storefront";
import {
  products,
  loadProducts,
  loading as catalogLoading,
  error as catalogError,
} from "../stores/catalog";
import { discovery } from "../stores/discovery";
import { recommendations } from "../utils/recommendations";
import DiscoveryShelf from "../components/common/DiscoveryShelf.vue";
import { commerce, checkoutState } from "../stores/commerce";
import { checkoutDraft } from "../stores/checkoutDraft";
import { dealsState } from "../stores/deals";
import * as customer from "../services/customer";
import ProductArtworkImage from "../components/common/ProductArtworkImage.vue";
import PriceDisplay from "../components/common/PriceDisplay.vue";
import { stockLimit } from "../utils/guestCart";
import { shoppingReturn } from "../stores/shoppingJourney";
import { formatMoney } from "../utils/formatMoney";
import { needsCartQuantityReview } from "../utils/cartTotals";
import { useCartTotals } from "../composables/useCartTotals";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import PurchaseSteps from "../components/common/PurchaseSteps.vue";
import QuantitySelector from "../components/common/QuantitySelector.vue";

const suggestionRail = ref<HTMLElement | null>(null);
const canScrollBack = ref(false);
const canScrollForward = ref(false);
function updateSuggestionNav() {
  const rail = suggestionRail.value;
  canScrollBack.value = !!rail && rail.scrollLeft > 2;
  canScrollForward.value = !!rail && rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2;
}
watch(suggestionRail, (rail, _, cleanup) => {
  updateSuggestionNav();
  if (!rail) return;
  const observer = new ResizeObserver(updateSuggestionNav);
  observer.observe(rail);
  const mutations = new MutationObserver(updateSuggestionNav);
  mutations.observe(rail, {childList:true});
  cleanup(() => { observer.disconnect(); mutations.disconnect(); });
}, {flush:"post"});
function scrollSuggestions(direction: number) {
  const rail = suggestionRail.value;
  if (!rail) return;
  const card = rail.querySelector<HTMLElement>(".cart-addon-card");
  const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
  const stride = card ? card.getBoundingClientRect().width + gap : rail.clientWidth;
  if (stride <= 0) return;
  const count = Math.max(1, Math.floor((rail.clientWidth + gap + 2) / stride));
  const target = (Math.round(rail.scrollLeft / stride) + direction * count) * stride;
  rail.scrollTo({left:Math.max(0,Math.min(target,rail.scrollWidth-rail.clientWidth)),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
function suggestionKey(event: KeyboardEvent) {
  if(event.target !== suggestionRail.value) return;
  if(event.key==="ArrowLeft" || event.key==="ArrowRight"){
    event.preventDefault();scrollSuggestions(event.key==="ArrowLeft"?-1:1);
  }
}
const router = useRouter();
const groupDuration = ref(30);
const groupBusy = ref(false);
const totals = useCartTotals();
const freeShipGap = computed(() => Math.max(0, 199000 - totals.value.subtotal));
const freeShipProgress = computed(() =>
  Math.min(100, Math.max(0, (totals.value.subtotal / 199000) * 100)),
);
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
async function createGroupOrder() {
  if (groupBusy.value || customer.busy.value) return;
  if (!customer.remote) {
    actions.showToast("Đặt nhóm cần kết nối API và tài khoản khách hàng.", "error");
    return;
  }
  if (!customer.connected.value) {
    void router.push({ name: "login", query: { redirect: "/cart" } });
    return;
  }
  groupBusy.value = true;
  customer.busy.value = true;
  try {
    await reloadRemoteCart();
    const invalid = commerce.cart.filter(i => i.qty > i.stock);
    if (invalid.length) {
      actions.showToast('Cần điều chỉnh tồn kho: ' + invalid.map(i => i.product?.name ?? i.id).join(', '), 'error');
      return;
    }
    const group = await customer.request<{ inviteCode: string }>(
      "/commerce/group-orders",
      "POST",
      { name: "Đơn nhóm DOP Mart", durationMinutes: groupDuration.value },
    );
    await router.push({ name: "group-order", params: { code: group.inviteCode } });
  } catch (error) {
    const status = error instanceof Error ? error.message : "";
    const message = status === "API 409" ? "Giỏ hàng hoặc tồn kho đã thay đổi. Hãy kiểm tra số lượng từng món và thử lại." : status === "API 401" ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." : status === "API 404" ? "API đặt nhóm chưa khả dụng. Kiểm tra phiên bản máy chủ." : status === "API 500" ? "Máy chủ gặp lỗi khi tạo nhóm (500). Kiểm tra log API và migration cơ sở dữ liệu." : "Chưa tạo được nhóm đặt hàng. Kiểm tra kết nối và thử lại.";
    if (status === "API 409" && customer.connected.value) await reloadRemoteCart().catch(() => {});
    actions.showToast(message, "error");
  } finally {
    customer.busy.value = false;
    groupBusy.value = false;
  }
}
function chooseShippingVoucher() {
  if (!customer.remote && !freeShipGap.value && !busy.value)
    checkoutDraft.voucher = "FREESHIP";
}

const enriched = computed(() => totals.value.enriched);
const selected = computed(() => totals.value.selectedItems);
const rawQty = (id: string) => commerce.cart.find((i) => i.id === id)?.qty ?? 0;
const quantityNeedsReview = (id: string, stock: number) =>
  needsCartQuantityReview(rawQty(id), stock);
const reviewRequired = computed(() =>
  selected.value.some((i) => quantityNeedsReview(i.id, i.stock)),
);
const budget = ref(0);
const budgetId = useId();
const cartSuggestions = computed(() =>
  recommendations(
    products.filter((p) => !budget.value || p.price <= budget.value),
    {
      mode: enriched.value.length ? "pair" : "personal",
      anchor: enriched.value.map((i) => i.product),
      cart: commerce.cart,
      viewed: discovery.viewed,
      wishlist: commerce.wishlist,
      limit: 8,
    },
  ),
);
const chosen = ref<string[]>([]);
const chosenProducts = computed(() =>
  cartSuggestions.value.filter((p) => chosen.value.includes(p.id)),
);
const extraTotal = computed(() =>
  chosenProducts.value.reduce((sum, p) => sum + p.price, 0),
);
function toggleSuggestion(id: string) {
  chosen.value = chosen.value.includes(id)
    ? chosen.value.filter((x) => x !== id)
    : [...chosen.value, id];
}
const suggestionNotice = ref("");
async function addSuggestions() {
  if (busy.value || !chosenProducts.value.length) return;
  const items = [...chosenProducts.value];
  pending.value = true;
  suggestionNotice.value = "";
  let count = 0;
  try {
    for (const p of items) {
      const current = products.find((x) => x.id === p.id);
      if (
        !current ||
        commerce.cart.some((i) => i.id === p.id) ||
        stockLimit(current) < 1 ||
        current.price !== p.price
      )
        continue;
      if (await actions.addToCart(p.id, 1, 'personal')) count++;
    }
  } catch {
    suggestionNotice.value = `Đã thêm ${count}/${items.length} món. Kiểm tra giỏ hàng và thử lại các món còn lại.`;
    return;
  } finally {
    pending.value = false;
    chosen.value = [];
  }
  suggestionNotice.value =
    count === items.length
      ? `Đã thêm ${count} món vào giỏ hàng.`
      : `Đã thêm ${count}/${items.length} món. Một số món đã thay đổi giá hoặc không còn khả dụng.`;
}
void loadProducts();
const savings = computed(() =>
  selected.value.reduce(
    (sum, i) =>
      sum +
      Math.max(0, (i.product.oldPrice ?? i.product.price) - i.product.price) *
        i.qty,
    0,
  ),
);
const selectedCount = computed(() =>
  selected.value.reduce((sum, i) => sum + i.qty, 0),
);
const unselectedCount = computed(
  () => enriched.value.filter((i) => !i.checked).length,
);
const savedCodes = computed(() =>
  dealsState.saved
    .filter((code) => code !== checkoutState.coupon?.code)
    .slice(0, 3),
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
const busy = computed(() => pending.value || customer.busy.value);
const totalLabel = computed(() => (customer.remote ? "Tạm tính" : "Tổng cộng"));
const totalAmount = computed(() =>
  customer.remote ? totals.value.subtotal : totals.value.grandTotal,
);
function toggleAll() {
  const next = !allChecked.value;
  for (const item of enriched.value)
    if (item.checked !== next) actions.toggleCartItemCheck(item.id);
}
async function changeQty(id: string, old: number, next: number) {
  if (busy.value || next === old) return;
  pending.value = true;
  try {
    await actions.changeCart(id, next - old);
  } finally {
    pending.value = false;
  }
}
async function remove(id: string) {
  if (busy.value) return;
  pending.value = true;
  try {
    await actions.removeCartItem(id);
  } finally {
    pending.value = false;
  }
}
async function removeSelected() {
  if (busy.value) return;
  pending.value = true;
  try {
    for (const item of [...selected.value])
      await actions.removeCartItem(item.id);
  } finally {
    pending.value = false;
  }
}
</script>
<template>
  <main
    id="cart-view"
    class="commerce-view active purchase-page cart25"
    :class="{ 'has-purchase-rail': enriched.length }"
  >
    <div class="container">
      <section class="purchase-panel cart-main-heading">
      <RouterLink v-if="activeGroup" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}" class="purchase-text-link">Xem giỏ nhóm · {{activeGroup.name}}</RouterLink>

      <PurchaseSteps current="cart" />
      <CommercePageHeading
        kicker="DOP MART · MUA SẮM"
        title="Giỏ hàng cá nhân"
        :description="
          enriched.length
            ? enriched.length + ' loại sản phẩm trong giỏ'
            : 'Chọn món ngon cho giờ nghỉ của bạn.'
        "
      >
        <template #action
          ><RouterLink :to="shoppingReturn" class="purchase-text-link"
            ><ArrowLeft :size="17" aria-hidden="true" /> Tiếp tục mua
            sắm</RouterLink
          ></template
        >
      </CommercePageHeading>
      </section>
      <EmptyState
        v-if="!commerce.cart.length"
        class="purchase-panel purchase-empty"
        icon="cart"
        heading-level="h2"
        title="Giỏ hàng đang trống"
        message="Khám phá snack, mì ly, đồ uống và combo tại DOP Mart."
      >
        <template #actions
          ><RouterLink to="/products" class="purchase-btn purchase-btn-primary"
            >Khám phá cửa hàng
            <ArrowRight :size="18" aria-hidden="true" /></RouterLink
        ></template>
      </EmptyState>
      <div v-else class="purchase-layout">
        <div class="purchase-column">
          <section
            v-if="enriched.length"
            class="purchase-panel cart25-items"
            aria-label="Sản phẩm trong giỏ hàng"
          >
            <div class="cart25-toolbar">
              <label class="purchase-check"
                ><input
                  type="checkbox"
                  :checked="allChecked"
                  :indeterminate="partlyChecked"
                  :disabled="busy"
                  @change="toggleAll"
                />
                <span>Chọn tất cả ({{ enriched.length }})</span></label
              >
              <button
                type="button"
                class="purchase-text-link cart25-remove-selected"
                :disabled="!selected.length || busy"
                @click="removeSelected"
              >
                <Trash2 :size="16" aria-hidden="true" /> Xóa đã chọn
              </button>
            </div>
            <div class="cart25-table-head" aria-hidden="true">
              <span>Sản phẩm</span><span>Đơn giá</span><span>Số lượng</span
              ><span>Thành tiền</span><span></span>
            </div>
            <article v-for="item in enriched" :key="item.id" class="cart25-row">
              <div class="cart25-product">
                <label class="purchase-check cart25-item-check"
                  ><input
                    type="checkbox"
                    :checked="item.checked"
                    :aria-label="'Chọn ' + item.product.name"
                    :disabled="busy"
                    @change="actions.toggleCartItemCheck(item.id)"
                /></label>
                <RouterLink
                  :to="{ name: 'pdp', query: { id: item.id } }"
                  class="cart25-image"
                  :aria-label="'Xem ' + item.product.name"
                  ><ProductArtworkImage :product="item.product"
                /></RouterLink>
                <div class="cart25-product-copy">
                  <RouterLink
                    :to="{ name: 'pdp', query: { id: item.id } }"
                    class="cart25-product-name"
                    >{{ item.product.name }}</RouterLink
                  ><small class="cart25-stock" v-if="item.product.inventory"
                    >Còn {{ item.stock }} sản phẩm</small
                  ><span class="cart25-mobile-price"
                    >{{ formatMoney(item.product.price) }} / sản phẩm</span
                  >
                </div>
              </div>
              <div class="cart25-unit-price">
                <strong>{{ formatMoney(item.product.price) }}</strong
                ><del
                  v-if="
                    item.product.oldPrice &&
                    item.product.oldPrice > item.product.price
                  "
                  >{{ formatMoney(item.product.oldPrice) }}</del
                >
              </div>
              <div class="cart25-quantity">
                <QuantitySelector
                  :model-value="rawQty(item.id)"
                  :max="Math.min(99, item.stock)"
                  :disabled="busy"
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
                  Cập nhật số lượng
                </button>
              </div>
              <strong class="cart25-line-total">{{
                formatMoney(item.lineTotal)
              }}</strong>
              <button
                class="cart25-trash"
                type="button"
                :aria-label="'Xóa ' + item.product.name"
                :disabled="busy"
                @click="remove(item.id)"
              >
                <Trash2 :size="19" aria-hidden="true" />
              </button>
            </article>
            <div class="cart25-selection" aria-live="polite">
              Đã chọn <strong>{{ selectedCount }}</strong> sản phẩm
              <span v-if="!selectedCount">· Chọn sản phẩm để thanh toán</span
              ><span v-else-if="unselectedCount"
                >· {{ unselectedCount }} loại chưa chọn, vẫn được giữ trong
                giỏ</span
              >
            </div>
          </section>
          <section
            v-if="catalogLoading && unavailable.length"
            class="purchase-panel"
            role="status"
          >
            Đang kiểm tra thông tin sản phẩm…
          </section>
          <section
            v-else-if="catalogError && unavailable.length"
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
            class="purchase-panel"
            aria-label="Sản phẩm không khả dụng"
          >
            <div class="purchase-panel-heading">
              <h2>
                <AlertCircle :size="20" aria-hidden="true" /> Sản phẩm không khả
                dụng
              </h2>
              <p>Không tính vào đơn hàng. Bạn có thể xóa khỏi giỏ.</p>
            </div>
            <div
              v-for="item in unavailable"
              :key="item.id"
              class="cart25-unavailable"
            >
              <span>{{
                item.product?.name ||
                products.find((p) => p.id === item.id)?.name ||
                "Sản phẩm không khả dụng"
              }}</span
              ><button
                type="button"
                class="purchase-text-link"
                :disabled="busy"
                @click="remove(item.id)"
              >
                Xóa
              </button>
            </div>
          </section>
          <section class="purchase-panel cart25-team">
            <div class="cart25-team-icon">
              <UsersRound :size="27" aria-hidden="true" />
            </div>
            <div class="cart-team-copy">
              <h2>Gom đơn cùng đồng nghiệp</h2>
              <p>Rủ đồng nghiệp chọn món từ giỏ hiện tại. Giỏ cá nhân vẫn được giữ nguyên khi tạo nhóm; chủ nhóm đặt và thanh toán chung.</p>
            </div>
            <div class="cart25-team-controls">
              <DopSelect class="cart-team-duration" label="Thời gian mở nhóm" :model-value="groupDuration" :options="[{value:15,label:'15 phút'},{value:30,label:'30 phút'},{value:60,label:'60 phút'}]" :disabled="groupBusy" @change="groupDuration=Number($event)"/>
              <button
                type="button"
                class="purchase-btn purchase-btn-primary cart-group-cta"
                :disabled="groupBusy"
                :aria-busy="groupBusy"
                @click="createGroupOrder"
              >
                <UsersRound :size="18" aria-hidden="true"/> {{ groupBusy ? "Đang tạo nhóm…" : "Đặt nhóm" }} <ArrowRight :size="17" aria-hidden="true"/>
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
            <p>{{ selectedCount }} sản phẩm được chọn</p>
          </div>
          <div v-if="savings > 0" class="cart210-savings">
            <Ticket :size="18" aria-hidden="true" /><span
              >Tiết kiệm so với giá gốc</span
            ><strong>{{ formatMoney(savings) }}</strong>
          </div>
          <div v-if="customer.remote" class="purchase-estimate">
            <span>Tạm tính</span
            ><strong>{{ formatMoney(totals.subtotal) }}</strong>
          </div>
          <CheckoutSummary
            v-else
            :subtotal="totals.subtotal"
            :shipping-fee="totals.shippingFee"
            :shipping-discount="totals.shippingDiscount"
            :coupon-discount="totals.couponDiscount"
            :coupon-code="checkoutState.coupon?.code"
            :grand-total="totals.grandTotal"
          />
          <p v-if="customer.remote" class="purchase-note">
            <Truck :size="18" aria-hidden="true" /> Phí giao hàng và ưu đãi sẽ
            được xác nhận tại bước thanh toán.
          </p>
          <div v-else class="cart25-voucher">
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
          <section
            v-if="!customer.remote && selectedCount"
            class="cart215-vouchers"
            aria-label="Điều kiện miễn phí giao hàng"
          >
            <div class="cart215-voucher-heading">
              <strong
                ><Truck :size="17" aria-hidden="true" /> Ưu đãi giao
                hàng</strong
              >
            </div>
            <progress
              class="commerce224-progress"
              :value="freeShipProgress"
              max="100"
              aria-label="Tiến độ đạt điều kiện miễn phí giao hàng"
            ></progress>
            <p class="purchase-note">
              {{
                freeShipGap
                  ? "Còn " +
                    formatMoney(freeShipGap) +
                    " để đạt điều kiện FREESHIP (đơn từ 199.000đ)."
                  : "Đã đạt mức đơn tối thiểu cho FREESHIP."
              }}
            </p>
            <button
              v-if="
                !freeShipGap &&
                checkoutState.coupon?.code !== 'FREESHIP' &&
                checkoutDraft.voucher !== 'FREESHIP'
              "
              type="button"
              class="purchase-text-link"
              :disabled="busy"
              @click="chooseShippingVoucher"
            >
              Chọn FREESHIP để kiểm tra khi thanh toán
            </button>
          </section>
          <section class="cart215-vouchers" aria-label="Ưu đãi của bạn">
            <div class="cart215-voucher-heading">
              <strong
                ><Ticket :size="17" aria-hidden="true" /> Ưu đãi của bạn</strong
              ><RouterLink to="/deals" class="purchase-text-link"
                >Xem ưu đãi</RouterLink
              >
            </div>
            <div v-if="savedCodes.length" class="cart215-code-list">
              <button
                v-for="code in savedCodes"
                :key="code"
                type="button"
                :aria-pressed="checkoutDraft.voucher === code"
                :disabled="busy"
                @click="
                  checkoutDraft.voucher =
                    checkoutDraft.voucher === code ? null : code
                "
              >
                {{ code }}
              </button>
            </div>
            <div
              v-if="
                checkoutDraft.voucher &&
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
                @click="checkoutDraft.voucher = null"
              >
                Bỏ chọn
              </button>
            </div>
            <p v-else class="purchase-note">
              {{
                savedCodes.length
                  ? "Chọn mã đã lưu để kiểm tra tại thanh toán."
                  : "Khám phá và lưu mã ưu đãi cho lần mua này."
              }}
            </p>
          </section>
          <p
            v-if="customer.remote && !customer.connected.value"
            class="purchase-note checkout210-guest"
          >
            <LockKeyhole :size="17" aria-hidden="true" /> Đăng nhập ở bước tiếp
            theo. Giỏ hàng của bạn vẫn được giữ lại.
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
          <p v-if="reviewRequired" class="checkout25-error" role="alert">
            Vui lòng cập nhật số lượng sản phẩm theo tồn kho trước khi thanh
            toán.
          </p>
          <div
            v-if="enriched.length"
            class="purchase-action-bar purchase-mobile-rail"
          >
            <div class="purchase-rail-amount">
              <small>{{ totalLabel }}</small
              ><strong>{{ formatMoney(totalAmount) }}</strong>
            </div>
            <button
              class="purchase-btn purchase-btn-primary"
              type="button"
              :disabled="!selected.length || busy || reviewRequired"
              @click="actions.proceedToCheckout()"
            >
              Thanh toán <ArrowRight :size="18" aria-hidden="true" />
            </button>
          </div>
          <p class="purchase-summary-foot">
            <LockKeyhole :size="16" aria-hidden="true" /> Kiểm tra đơn hàng
            trước khi xác nhận.
          </p>
        </aside>
      </div>
      <section
        v-if="enriched.length"
        class="purchase-panel commerce224-cross-sell"
        aria-label="Chọn món mua kèm"
      >
        <header class="commerce224-head">
          <div class="purchase-panel-heading">
            <h2>Chọn món mua kèm</h2>
            <p>Gợi ý theo món trong giỏ.</p>
          </div>
          <div class="commerce224-tools">
          <div class="commerce224-budget">
            <label :for="budgetId">Ngân sách mỗi món</label>
            <select
              :id="budgetId"
              v-model.number="budget"
              :disabled="busy"
              @change="chosen = []"
            >
              <option :value="0">Mọi mức giá</option>
              <option :value="15000">Đến 15.000đ</option>
              <option :value="30000">Đến 30.000đ</option>
              <option :value="50000">Đến 50.000đ</option>
            </select>
          </div>
        <div v-if="canScrollBack || canScrollForward" class="commerce224-nav">
          <button type="button" aria-label="Xem món trước" :disabled="!canScrollBack" @click="scrollSuggestions(-1)"><ChevronLeft :size="18" aria-hidden="true"/></button>
          <button type="button" aria-label="Xem món tiếp theo" :disabled="!canScrollForward" @click="scrollSuggestions(1)"><ChevronRight :size="18" aria-hidden="true"/></button>
        </div>
          </div>
        </header>
        <div v-if="cartSuggestions.length" ref="suggestionRail" @scroll.passive="updateSuggestionNav" @keydown="suggestionKey" class="commerce224-grid" tabindex="0" role="region" aria-label="Danh sách món mua kèm, cuộn ngang để xem thêm">
          <article
            v-for="p in cartSuggestions"
            :key="p.id"
            class="product-card commerce-product-card cart-addon-card"
            :data-selected="chosen.includes(p.id)"
          >
            <div class="commerce-card-visual"><RouterLink :to="{name:'pdp',query:{id:p.id}}" class="product-media" :aria-label="'Xem '+p.name"><ProductArtworkImage class="product-img" :product="p"/></RouterLink></div>
            <div class="commerce-card-copy"><RouterLink :to="{name:'pdp',query:{id:p.id}}" class="product-title">{{p.name}}</RouterLink></div>
            <div class="product-bottom"><PriceDisplay :price="p.price" :old-price="p.oldPrice"/><button type="button" class="cart-add-btn" :class="{added:chosen.includes(p.id)}" :aria-pressed="chosen.includes(p.id)" :aria-label="'Chọn '+p.name" :disabled="busy" @click="toggleSuggestion(p.id)"><Check v-if="chosen.includes(p.id)" :size="19" aria-hidden="true"/><Plus v-else :size="19" aria-hidden="true"/><span class="add-caption">{{chosen.includes(p.id)?'Đã chọn':'Chọn'}}</span></button></div>
          </article>
        </div>
        <p v-else class="commerce224-empty">
          Chưa có món phù hợp với ngân sách này.
        </p>
        <div class="commerce224-selection">
          <div aria-live="polite">
            <span>Đã chọn {{ chosenProducts.length }} món</span
            ><strong>{{ formatMoney(extraTotal) }}</strong>
          </div>
          <button
            type="button"
            class="purchase-btn purchase-btn-primary"
            :disabled="busy || !chosenProducts.length"
            @click="addSuggestions"
          >
            {{ pending ? "Đang cập nhật…" : "Thêm món đã chọn" }}
            <ArrowRight :size="17" aria-hidden="true" />
          </button>
        </div>
        <p v-if="suggestionNotice" class="commerce224-feedback" role="status">
          {{ suggestionNotice }}
        </p>
      </section>
      <DiscoveryShelf
        v-if="enriched.length && comboOffers.length"
        :items="comboOffers"
        title="Combo đang ưu đãi"
        description="So sánh với giá gốc niêm yết của từng combo. Không tự thay thế sản phẩm trong giỏ."
      />
      <DiscoveryShelf
        v-if="!enriched.length"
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
    </div>
  </main>
</template>

<style scoped>
.cart25-team-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cart25-team-controls select{min-height:40px;padding:0 12px;border:1px solid var(--line,var(--commerce-line));border-radius:10px;background:var(--surface,var(--commerce-paper));color:var(--ink,var(--commerce-ink))}
@media(max-width:640px){.cart25-team-controls{width:100%}.cart25-team-controls select,.cart25-team-controls button{flex:1;min-width:0}}
.cart25-team{background:var(--commerce-neutral);color:var(--commerce-ink);border:1px solid var(--commerce-line);border-radius:18px;padding:20px;gap:16px}
.cart25-team h2{color:var(--commerce-ink);font-weight:800}.cart25-team p{color:var(--commerce-muted);line-height:1.55}.cart25-team-icon{color:var(--commerce-action);background:var(--commerce-action-soft);border-radius:14px}
.cart25-team-controls select{background:var(--commerce-paper);color:var(--commerce-ink);min-height:46px;border-color:var(--commerce-field-line)}
.cart25-team-controls .cart-group-cta{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 20px;border:1px solid var(--commerce-action);border-radius:999px;background:var(--commerce-action);color:var(--commerce-paper);font-weight:800;white-space:nowrap}
.cart25-team-controls .cart-group-cta:hover:not(:disabled){background:var(--commerce-action-hover);color:var(--commerce-paper)}
@media(max-width:640px){.cart25-team{padding:16px}.cart25-team-controls{display:grid;grid-template-columns:1fr 1.5fr}.cart25-team-controls .cart-group-cta{padding:0 12px}}

/* Single-row cross-sell shelf, independent of the number of suggestions. */
#cart-view .commerce224-grid {
  display:grid;grid-template-columns:none;grid-auto-flow:column;
  grid-auto-columns:calc((100% - 48px)/5);gap:12px;
  overflow-x:auto;overflow-y:hidden;scroll-snap-type:x proximity;
  overscroll-behavior-inline:contain;padding:4px 2px 12px;
  scrollbar-width:thin;min-width:0;
}
#cart-view .commerce224-grid:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
#cart-view .commerce224-item {
  grid-template-columns:minmax(0,1fr) 44px;grid-template-rows:auto 1fr;
  align-items:center;gap:12px;padding:12px;scroll-snap-align:start;
  background:var(--commerce-paper);
}
#cart-view .commerce224-photo {
  grid-column:1/-1;width:100%;height:clamp(110px,11vw,160px);
  box-sizing:border-box;padding:10px;
}
#cart-view .commerce224-copy{align-self:stretch;align-content:space-between}
#cart-view .commerce224-name{font-size:15px;line-height:1.4}
#cart-view .commerce224-copy .price-now{font-size:17px}
#cart-view .commerce224-select{align-self:end}
@media(max-width:1099px){#cart-view .commerce224-grid{grid-auto-columns:calc((100% - 24px)/3)}}
@media(max-width:767px){#cart-view .commerce224-grid{grid-auto-columns:calc((100% - 12px)/2)}}
@media(max-width:380px){#cart-view .commerce224-grid{grid-auto-columns:72%}}

#cart-view .commerce224-cross-sell{min-width:0;max-width:100%;box-sizing:border-box}
#cart-view .commerce224-grid{display:flex;flex-wrap:nowrap;width:100%;max-width:100%;box-sizing:border-box;touch-action:pan-x pan-y}
#cart-view .commerce224-item{flex:0 0 calc((100% - 48px)/5);box-sizing:border-box;min-width:0;overflow:hidden;grid-template-rows:160px minmax(76px,auto)}
#cart-view .commerce224-photo{position:relative;display:block;overflow:hidden;min-width:0;min-height:0;height:100%;max-height:160px;padding:10px}
#cart-view .commerce224-photo :deep(img){position:static;display:block;width:100%;height:100%;max-width:100%;max-height:100%;min-width:0;min-height:0;object-fit:contain;transform:none;aspect-ratio:auto}
#cart-view .commerce224-nav{display:flex;justify-content:flex-end;gap:8px;margin-bottom:8px}
#cart-view .commerce224-nav button{display:grid;place-items:center;width:44px;height:44px;border:1px solid var(--commerce-line);border-radius:10px;background:var(--commerce-paper);color:var(--commerce-action);cursor:pointer}
#cart-view .commerce224-nav button:hover{background:var(--commerce-action);color:var(--commerce-paper)}
@media(max-width:1099px){#cart-view .commerce224-item{flex-basis:calc((100% - 24px)/3)}}
@media(max-width:767px){#cart-view .commerce224-item{flex-basis:calc((100% - 12px)/2);grid-template-rows:120px minmax(76px,auto)}}
@media(max-width:380px){#cart-view .commerce224-item{flex-basis:72%}}

/* Keep filter and navigation on the same compact header rail. */
#cart-view .commerce224-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
#cart-view .commerce224-head .purchase-panel-heading{margin:0;min-width:0;flex:1 1 240px}
#cart-view .commerce224-tools{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;min-width:0}
#cart-view .commerce224-budget{display:flex;align-items:center;gap:8px;margin:0}
#cart-view .commerce224-budget label{white-space:nowrap;margin:0}
#cart-view .commerce224-budget select{height:40px;min-height:40px}
#cart-view .commerce224-nav{margin:0;gap:6px;flex:none}
#cart-view .commerce224-nav button{width:40px;height:40px}
#cart-view .commerce224-nav button:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(max-width:767px){#cart-view .commerce224-tools{width:100%;justify-content:space-between;gap:8px}#cart-view .commerce224-budget{flex:1;flex-wrap:wrap}#cart-view .commerce224-budget label{font-size:12px}#cart-view .commerce224-budget select{max-width:100%}}

#cart-view .purchase-column,#cart-view .purchase-summary,#cart-view .cart25-product-copy{min-width:0}
#cart-view .cart25-product-name,#cart-view .commerce224-name{overflow-wrap:anywhere}
#cart-view .commerce224-copy{min-width:0}
#cart-view .commerce224-item{grid-template-columns:minmax(0,1fr) 44px}
#cart-view .commerce224-nav button{width:44px;height:44px}
@media(max-width:767px){#cart-view .commerce224-selection{flex-wrap:wrap;gap:12px}#cart-view .commerce224-selection .purchase-btn{flex:1 1 180px}#cart-view .cart25-team-controls select{min-height:44px}}

#cart-view .cart-main-heading{background:var(--commerce-paper);padding:20px 24px;margin-bottom:16px;min-width:0}
#cart-view .cart-main-heading :deep(.purchase-heading){margin:0;padding:0}
#cart-view .cart25-row{align-items:center;min-width:0;padding-block:12px}
#cart-view .cart25-image{flex-shrink:0;overflow:hidden;border-radius:12px;background:var(--commerce-neutral)}
#cart-view .cart25-image :deep(img){width:100%;height:100%;object-fit:contain}
#cart-view .cart25-product-name{font-weight:700;line-height:1.4}
#cart-view .cart25-team{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:start;gap:12px;background:var(--commerce-paper);padding:16px}
#cart-view .cart25-team-icon{width:44px;height:44px;display:grid;place-items:center}
#cart-view .cart-team-copy{min-width:0}
#cart-view .cart-team-copy h2,#cart-view .cart-team-copy p{margin:0}
#cart-view .cart-team-copy p{margin-top:4px;font-size:13px}
#cart-view .cart25-team-controls{grid-column:2;display:grid;grid-template-columns:minmax(100px,1fr) minmax(0,1.4fr);align-items:end;gap:10px;width:100%;min-width:0}
#cart-view .cart-team-duration{display:grid;gap:4px;min-width:0;font-size:12px;color:var(--commerce-muted)}
#cart-view .cart-team-duration select,#cart-view .cart25-team-controls .cart-group-cta{width:100%;height:46px;min-height:46px;box-sizing:border-box;margin:0}
#cart-view .cart25-team-controls .cart-group-cta{padding-inline:10px;border-radius:10px}
#cart-view .commerce224-item{display:grid;grid-template-columns:minmax(0,1fr) 44px;grid-template-rows:clamp(100px,10vw,150px) minmax(80px,auto);gap:10px;border:1px solid var(--commerce-line);border-radius:14px;padding:10px;align-items:stretch}
#cart-view .commerce224-item[data-selected=true]{border-color:var(--commerce-action);background:var(--commerce-action-soft)}
#cart-view .commerce224-photo{background:var(--commerce-neutral);border-radius:10px;max-height:none}
#cart-view .commerce224-copy{display:flex;flex-direction:column;justify-content:space-between;gap:6px}
#cart-view .commerce224-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;min-height:2.8em}
#cart-view .commerce224-select{width:44px;height:44px;align-self:end;border-radius:10px}
#cart-view .commerce224-budget select{min-height:44px}
@media(max-width:640px){#cart-view .cart-main-heading{padding:14px}#cart-view .cart25-team-controls{grid-column:1/-1}#cart-view .commerce224-item{grid-template-rows:112px minmax(80px,auto)}}
@media(max-width:380px){#cart-view .cart25-team-controls{grid-template-columns:1fr}#cart-view .commerce224-item{flex-basis:72%}}
/* Shared product-card structure; only the horizontal rail controls sizing. */
#cart-view .commerce224-grid{gap:var(--commerce-grid-gap,12px);align-items:stretch;padding:4px 0 12px}
#cart-view .commerce224-grid>.cart-addon-card{flex:0 0 calc((100% - 4 * var(--commerce-grid-gap,12px))/5);min-width:0;box-sizing:border-box;scroll-snap-align:start}
#cart-view .cart-addon-card[data-selected=true]{outline:2px solid var(--primary);outline-offset:-2px}
#cart-view .cart25-team-controls{display:grid;grid-template-columns:minmax(120px,1fr) minmax(140px,1fr);align-items:end;gap:12px;width:100%;max-width:420px}
#cart-view .cart-team-duration{width:100%;min-width:0}
#cart-view .cart-team-duration :deep(.dop-select-trigger),#cart-view .cart25-team-controls .cart-group-cta{height:44px;min-height:44px;border-radius:10px}
#cart-view .cart25-team-controls .cart-group-cta{background:var(--primary);border-color:var(--primary);font-size:13px}
@media(max-width:1099px){#cart-view .commerce224-grid>.cart-addon-card{flex-basis:calc((100% - 2 * var(--commerce-grid-gap,12px))/3)}}
@media(max-width:767px){#cart-view .commerce224-grid>.cart-addon-card{flex-basis:calc((100% - var(--commerce-grid-gap,12px))/2)}}
@media(max-width:380px){#cart-view .cart25-team-controls{grid-template-columns:1fr}}
#cart-view .commerce224-grid{scrollbar-width:none;-ms-overflow-style:none;scroll-snap-type:x mandatory}
#cart-view .commerce224-grid::-webkit-scrollbar{display:none}
#cart-view .commerce224-nav button{transition:background .16s ease,color .16s ease,border-color .16s ease}
#cart-view .commerce224-nav button:hover:not(:disabled){background:var(--primary);border-color:var(--primary);color:var(--commerce-paper)}
#cart-view .commerce224-nav button:disabled,#cart-view .commerce224-nav button:disabled:hover{opacity:.4;cursor:default;background:var(--commerce-paper);color:var(--commerce-muted);border-color:var(--commerce-line)}
@media(prefers-reduced-motion:reduce){#cart-view .commerce224-nav button{transition:none}}
</style>
