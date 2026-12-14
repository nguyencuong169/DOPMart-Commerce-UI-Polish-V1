<script setup lang="ts">
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import { computed, ref, onMounted } from "vue";
import { RouterLink, useRouter } from "vue-router";
import {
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
  ChevronRight,
} from "@lucide/vue";
import { actions } from "../runtime/storefront";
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
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import PriceDisplay from "../components/common/PriceDisplay.vue";
import { stockLimit } from "../utils/guestCart";
import { shoppingReturn } from "../stores/shoppingJourney";
import { formatMoney } from "../utils/formatMoney";
import { needsCartQuantityReview } from "../utils/cartTotals";
import { useCartTotals } from "../composables/useCartTotals";
import CheckoutSummary from "../components/common/CheckoutSummary.vue";
import QuantitySelector from "../components/common/QuantitySelector.vue";
import DopSelect from "../components/common/DopSelect.vue";
import ProductCard from "../components/ProductCard.vue";
import HorizontalCarousel from "../components/common/HorizontalCarousel.vue";

const router = useRouter();
const groupDuration = ref(30);
const groupDurationOptions = [
  { value: 15, label: "15 phút" },
  { value: 30, label: "30 phút" },
  { value: 60, label: "60 phút" },
];
const budgetOptions = [
  { value: 0, label: "Mọi mức giá" },
  { value: 15000, label: "Đến 15.000đ" },
  { value: 30000, label: "Đến 30.000đ" },
  { value: 50000, label: "Đến 50.000đ" },
];
const groupBusy = ref(false);
const totals = useCartTotals();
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
  if (groupBusy.value) return;
  if (!customer.remote) {
    actions.showToast("Đặt nhóm cần kết nối API và tài khoản khách hàng.", "error");
    return;
  }
  if (!customer.connected.value) {
    void router.push({ name: "login", query: { redirect: "/cart" } });
    return;
  }
  groupBusy.value = true;
  try {
    const group = await customer.request<{ inviteCode: string }>(
      "/commerce/group-orders",
      "POST",
      { name: "Đơn nhóm DOP Mart", durationMinutes: groupDuration.value },
    );
    await router.push({ name: "group-order", params: { code: group.inviteCode } });
  } catch {
    actions.showToast("Chưa tạo được nhóm đặt hàng. Vui lòng thử lại.", "error");
  } finally {
    groupBusy.value = false;
  }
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
void loadProducts();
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
type PromoThreshold = { code: string; kind: string; value: number; minimum: number };
const availablePromos = ref<PromoThreshold[]>([]);
onMounted(async () => {
  try {
    const rows = await customer.request<PromoThreshold[]>("/promotions");
    availablePromos.value = [...rows]
      .filter((p) => p.minimum > 0)
      .sort((a, b) => a.minimum - b.minimum);
  } catch {
    availablePromos.value = [];
  }
});
function promoBenefitText(p: PromoThreshold): string {
  if (p.kind === "percent") return `giảm ${p.value}%`;
  if (p.kind === "shipping") return `ưu đãi giao hàng ${formatMoney(p.value)}`;
  return `giảm ${formatMoney(p.value)}`;
}
const voucherProgress = computed(() => {
  if (!availablePromos.value.length || !selected.value.length) return null;
  const sub = totals.value.subtotal;
  const nextPromo = availablePromos.value.find((p) => sub < p.minimum);
  if (nextPromo) {
    const missing = Math.max(0, nextPromo.minimum - sub);
    const pct = Math.min(96, Math.max(8, Math.round((sub / nextPromo.minimum) * 100)));
    return {
      unlocked: false,
      pct,
      code: nextPromo.code,
      label: `Mua thêm ${formatMoney(missing)} để mở khóa mã ${nextPromo.code} (${promoBenefitText(nextPromo)})`,
    };
  }
  const bestUnlocked = [...availablePromos.value].reverse().find((p) => sub >= p.minimum);
  if (!bestUnlocked) return null;
  return {
    unlocked: true,
    pct: 100,
    code: bestUnlocked.code,
    label: `Đơn đủ điều kiện dùng mã ${bestUnlocked.code} (${promoBenefitText(bestUnlocked)})`,
  };
});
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
      <nav class="purchase-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink
        ><ChevronRight :size="14" aria-hidden="true" /><span aria-current="page"
          >Giỏ hàng</span
        >
      </nav>
      <PurchasePageHeader
        step="cart"
        kicker="DOP MART · MUA SẮM"
        title="Giỏ hàng"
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
      </PurchasePageHeader>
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
          <section id="cart-group-order" class="purchase-panel cart25-team">
            <div class="cart25-team-icon">
              <UsersRound :size="24" aria-hidden="true" />
            </div>
            <div class="cart25-team-content">
              <div class="cart25-team-info">
                <h2>Gom đơn cùng đồng nghiệp</h2>
                <p>Tạo nhóm riêng để cùng chọn món, giao chung 1 đơn tận văn phòng.</p>
              </div>
              <div class="cart25-team-controls">
                <div class="cart25-team-duration">
                  <DopSelect
                    :model-value="groupDuration"
                    :options="groupDurationOptions"
                    label="Thời gian mở nhóm"
                    :show-label="false"
                    size="lg"
                    :disabled="groupBusy"
                    @change="groupDuration = Number($event)"
                  />
                </div>
                <button
                  type="button"
                  class="purchase-btn purchase-btn-primary cart-group-cta"
                  :disabled="groupBusy"
                  @click="createGroupOrder"
                >
                  <UsersRound :size="18" aria-hidden="true"/> {{ groupBusy ? "Đang tạo nhóm…" : "Đặt nhóm" }} <ArrowRight :size="17" aria-hidden="true"/>
                </button>
              </div>
            </div>
          </section>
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
                <Trash2 :size="16" aria-hidden="true" /><span>Xóa<span class="cart25-remove-suffix"> đã chọn</span></span>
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
                  :to="{ name: 'pdp', query: { id: item.productId || item.id } }"
                  class="cart25-image"
                  :aria-label="'Xem ' + item.product.name"
                  ><CatalogProductArtwork :product="item.product"
                /></RouterLink>
                <div class="cart25-product-copy">
                  <RouterLink
                    :to="{ name: 'pdp', query: { id: item.productId || item.id } }"
                    class="cart25-product-name"
                    >{{ item.product.name }}</RouterLink
                  >
                  <span v-if="item.unitName" class="cart25-item-unit-badge">{{ item.unitName }}</span>
                  <small class="cart25-stock" v-if="item.product.inventory"
                    >Còn {{ item.stock }} {{ item.unitName || 'sản phẩm' }}</small
                  ><span class="cart25-mobile-price"
                    >{{ formatMoney(item.unitPrice ?? item.product.price) }}<span class="cart25-unit-suffix"> / {{ item.unitName || 'sản phẩm' }}</span></span
                  >
                </div>
              </div>
              <div class="cart25-unit-price">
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
            <Truck :size="18" aria-hidden="true" /> Miễn phí giao hàng nội bộ văn phòng. Ưu đãi được xác nhận tại bước thanh toán.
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
          <section class="cart215-vouchers" aria-label="Ưu đãi của bạn">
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
                  @click="checkoutDraft.voucher = voucherProgress.code"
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
              Thanh toán<template v-if="selectedCount"> ({{ selectedCount }})</template> <ArrowRight :size="18" aria-hidden="true" />
            </button>
          </div>
          <p class="purchase-summary-foot">
            <LockKeyhole :size="16" aria-hidden="true" /> Kiểm tra đơn hàng
            trước khi xác nhận.
          </p>
        </aside>
      </div>
      <section
        v-if="enriched.length && cartSuggestions.length"
        class="purchase-panel commerce224-cross-sell"
        aria-label="Chọn món mua kèm"
      >
        <header class="commerce224-head">
          <div class="purchase-panel-heading">
            <h2>Chọn món mua kèm</h2>
            <p>Thêm chút ngon cho giờ nghỉ, theo các món trong giỏ.</p>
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
.cart25-team {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  border: 1px solid var(--commerce-line);
  border-radius: var(--commerce-panel-radius);
  padding: 16px 20px;
  margin-bottom: 14px;
  box-shadow: var(--commerce-panel-shadow);
}
.cart25-team-icon {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: var(--commerce-action);
  background: var(--commerce-action-soft);
  border-radius: 12px;
  flex-shrink: 0;
}
.cart25-team-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  min-width: 0;
}
.cart25-team-info {
  min-width: 0;
  flex: 1 1 auto;
}
.cart25-team-info h2 {
  font-size: 15.5px;
  font-weight: 750;
  color: var(--commerce-ink);
  margin: 0;
  line-height: 1.3;
}
.cart25-team-info p {
  font-size: 12.5px;
  color: var(--commerce-muted);
  margin: 3px 0 0;
  line-height: 1.45;
}
.cart25-team-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.cart25-team-duration {
  min-width: 116px;
}
.cart25-team-duration :deep(.dop-select-trigger) {
  min-height: 40px;
  height: 40px;
}
.cart25-team-controls .cart-group-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 40px;
  height: 40px;
  padding: 0 16px;
  border: 1px solid var(--commerce-action);
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-action);
  color: var(--commerce-paper);
  font-weight: 700;
  font-size: 13.5px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease;
}
.cart25-team-controls .cart-group-cta:hover:not(:disabled) {
  background: var(--commerce-action-hover);
  border-color: var(--commerce-action-hover);
}
@media (max-width: 767px) {
  .cart25-team {
    padding: 12px 14px;
    gap: 12px;
    margin-bottom: 12px;
  }
  .cart25-team-icon {
    width: 38px;
    height: 38px;
    border-radius: 10px;
  }
  .cart25-team-content {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .cart25-team-info h2 {
    font-size: 14.5px;
  }
  .cart25-team-info p {
    font-size: 12px;
  }
  .cart25-team-controls {
    display: grid;
    grid-template-columns: 110px minmax(0, 1fr);
    width: 100%;
    gap: 8px;
  }
  .cart25-team-duration {
    min-width: 0;
    width: 100%;
  }
  .cart25-team-duration :deep(.dop-select-trigger) {
    min-height: 40px;
    height: 40px;
    padding: 0 10px;
    font-size: 12.5px;
  }
  .cart25-team-controls .cart-group-cta {
    width: 100%;
    min-height: 40px;
    height: 40px;
    padding: 0 12px;
    font-size: 13px;
  }
}
.cart25-item-unit-badge {
  display: inline-block;
  width: fit-content;
  justify-self: start;
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--commerce-action) 12%, transparent);
  color: var(--commerce-action);
  margin-top: 1px;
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
.cart-voucher-progress.is-unlocked .cart-voucher-fill {
  background: var(--commerce-success);
}
@media (prefers-reduced-motion: reduce) {
  .cart-voucher-fill {
    transition: none;
  }
}
</style>
