<script setup lang="ts">
import EmptyState from "../components/common/EmptyState.vue";
import PurchasePageHeader from "../components/common/PurchasePageHeader.vue";
import { computed, ref, useId } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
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

const router = useRouter();
const route = useRoute();
const groupDuration = ref(30);
const groupName = ref("");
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
    void router.push({ name: "login", query: { redirect: "/cart#cart-group-order" } });
    return;
  }
  groupBusy.value = true;
  try {
    const group = await customer.request<{ inviteCode: string }>(
      "/commerce/group-orders",
      "POST",
      { name: groupName.value.trim() || "Đơn nhóm DOP Mart", durationMinutes: groupDuration.value },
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
      if (await actions.addToCart(p.id, 1)) count++;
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
    class="commerce-view active purchase-page studio-flow-page studio-ink-surface cart25"
    :class="{ 'has-purchase-rail': enriched.length }"
  >
    <div class="studio-flow-frame">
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
      <div class="studio-flow-scroll" role="region" tabindex="0" aria-label="Nội dung giỏ hàng">
        <div class="studio-flow-body">
          <EmptyState
            v-if="!commerce.cart.length"
            class="studio-flow-section purchase-empty"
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
          <div v-if="commerce.cart.length || route.hash === '#cart-group-order'" class="purchase-layout studio-flow-grid">
            <div class="purchase-column">
              <section
                v-if="enriched.length"
                class="studio-flow-section cart25-items"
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
                      :to="{ name: 'pdp', query: { id: item.id } }"
                      class="cart25-image"
                      :aria-label="'Xem ' + item.product.name"
                      ><CatalogProductArtwork framed eager :product="item.product"
                    /></RouterLink>
                    <div class="cart25-product-copy">
                      <RouterLink
                        :to="{ name: 'pdp', query: { id: item.id } }"
                        class="cart25-product-name"
                        >{{ item.product.name }}</RouterLink
                      ><small class="cart25-stock" v-if="item.product.inventory"
                        >Còn {{ item.stock }} sản phẩm</small
                      ><span class="cart25-mobile-price studio-cart-price"
                        >{{ formatMoney(item.product.price) }}<span class="cart25-unit-suffix"> / sản phẩm</span>
                        <del v-if="item.product.oldPrice && item.product.oldPrice > item.product.price" class="studio-wide-copy">{{ formatMoney(item.product.oldPrice) }}</del></span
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
                class="studio-flow-section"
                role="status"
              >
                Đang kiểm tra thông tin sản phẩm…
              </section>
              <section
                v-else-if="catalogError && unavailable.length"
                class="studio-flow-section"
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
                class="studio-flow-section"
                aria-label="Sản phẩm không khả dụng"
              >
                <div class="studio-flow-section-heading">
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
              <section id="cart-group-order" class="studio-flow-section cart25-team">
                <div class="cart25-team-icon">
                  <UsersRound :size="27" aria-hidden="true" />
                </div>
                <div>
                  <h2>Gom đơn cùng đồng nghiệp</h2>
                  <p>Tạo nhóm riêng để cùng chọn món. Các sản phẩm khả dụng trong giỏ được sao chép làm phần chọn ban đầu; giỏ cá nhân vẫn được giữ nguyên. Chủ nhóm chốt và thanh toán toàn bộ đơn.</p>
                  <label v-if="customer.connected.value" class="group-name-field">
                    Tên nhóm (tùy chọn)
                    <input v-model="groupName" class="checkout-input" maxlength="100" autocomplete="off" placeholder="Ví dụ: Team Thiết kế" :disabled="groupBusy" />
                  </label>
                </div>
                <div class="cart25-team-controls">
                  <select v-model.number="groupDuration" aria-label="Thời gian mở nhóm" :disabled="groupBusy">
                    <option :value="15">15 phút</option>
                    <option :value="30">30 phút</option>
                    <option :value="60">60 phút</option>
                  </select>
                  <button
                    type="button"
                    class="purchase-btn purchase-btn-primary cart-group-cta"
                    :disabled="groupBusy"
                    @click="createGroupOrder"
                  >
                    <UsersRound :size="18" aria-hidden="true"/> {{ groupBusy ? "Đang tạo nhóm…" : "Đặt nhóm" }} <ArrowRight :size="17" aria-hidden="true"/>
                  </button>
                </div>
              </section>
            </div>
            <aside
              v-if="commerce.cart.length" class="studio-flow-section purchase-summary"
              aria-label="Tóm tắt đơn hàng"
            >
              <div class="studio-flow-section-heading">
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
              <p class="purchase-summary-foot">
                <LockKeyhole :size="16" aria-hidden="true" /> Kiểm tra đơn hàng
                trước khi xác nhận.
              </p>
            </aside>
          </div>
          <section
            v-if="enriched.length"
            class="studio-flow-section commerce224-cross-sell"
            aria-label="Chọn món mua kèm"
          >
            <header class="commerce224-head">
              <div class="studio-flow-section-heading">
                <h2>Chọn món mua kèm</h2>
                <p>Thêm chút ngon cho giờ nghỉ, theo các món trong giỏ.</p>
              </div>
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
            </header>
            <div v-if="cartSuggestions.length" class="commerce224-grid">
              <article
                v-for="p in cartSuggestions"
                :key="p.id"
                class="commerce224-item"
                :data-selected="chosen.includes(p.id)"
              >
                <RouterLink
                  :to="{ name: 'pdp', query: { id: p.id } }"
                  class="commerce224-photo"
                  :aria-label="'Xem ' + p.name"
                  ><CatalogProductArtwork framed eager :product="p"
                /></RouterLink>
                <div class="commerce224-copy">
                  <RouterLink
                    :to="{ name: 'pdp', query: { id: p.id } }"
                    class="commerce224-name"
                    >{{ p.name }}</RouterLink
                  >
                  <PriceDisplay :price="p.price" :old-price="p.oldPrice" />
                </div>
                <button
                  type="button"
                  class="commerce224-select"
                  :aria-pressed="chosen.includes(p.id)"
                  :aria-label="'Chọn ' + p.name"
                  :disabled="busy"
                  @click="toggleSuggestion(p.id)"
                >
                  <Check
                    v-if="chosen.includes(p.id)"
                    :size="19"
                    aria-hidden="true"
                  /><Plus v-else :size="19" aria-hidden="true" />
                </button>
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
      </div>
      <div
        v-if="enriched.length"
        class="studio-flow-dock purchase-action-bar purchase-mobile-rail"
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
    </div>
  </main>
</template>
