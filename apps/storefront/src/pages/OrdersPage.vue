<script setup lang="ts">
import DopSelect from "../components/common/DopSelect.vue";
import EmptyState from "../components/common/EmptyState.vue";
import CommercePageHeading from "../components/common/CommercePageHeading.vue";
import { shoppingReturn } from "../stores/shoppingJourney";
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  ArrowRight,
  Check,
  Truck,
  CheckCircle2,
  RefreshCw,
  X,
  Copy,
} from "@lucide/vue";
import {
  orderState,
  loadOrders,
  ordersLoading,
  ordersError,
  type Order,
} from "../stores/orders";
import {
  products,
  loading as catalogLoading,
  loadProducts,
  error as catalogError,
  normalizeSearch,
} from "../stores/catalog";
import { checkoutDraft, clearCheckoutDraft } from "../stores/checkoutDraft";
import { commerce, checkoutState } from "../stores/commerce";
import CatalogProductArtwork from "../components/common/CatalogProductArtwork.vue";
import { actions, reloadRemoteCart } from "../runtime/storefront";
import { formatMoney } from "../utils/formatMoney";
import {
  orderStatuses,
  matchesOrderStatus,
  planRebuy,
  summarizeRebuy,
  orderStatusMessage,
  isActiveOrder,
} from "../utils/customerOrders";
import { busy, remote, connected } from "../services/customer";
import CustomerNav from "../components/common/CustomerNav.vue";
import OrderTracking from "../components/common/OrderTracking.vue";
const tabs = [["all", "Tất cả"], ...orderStatuses];
const route = useRoute(),
  router = useRouter();
const recoveryNotice = ref("");
async function refreshOrders() {
  const rows = await loadOrders();
  const attempt = checkoutDraft.attempt;
  if (!rows || !attempt || !connected.value || busy.value) return;
  const match = rows.find((order) => order.checkoutKey === attempt.key);
  if (!match) return;
  busy.value = true;
  try {
    await reloadRemoteCart();
    if (!connected.value || checkoutDraft.attempt?.key !== attempt.key) return;
    clearCheckoutDraft();
    checkoutState.coupon = null;
    recoveryNotice.value = "";
    await router.replace({
      name: "orders",
      query: { order: match.id, created: "1" },
    });
  } catch {
    recoveryNotice.value =
      "Đã tìm thấy đơn hàng trước đó nhưng chưa đồng bộ được giỏ hàng. Vui lòng làm mới.";
  } finally {
    busy.value = false;
  }
}
const initialStatus = () =>
  typeof route.query.status === "string" &&
  tabs.some(([key]) => key === route.query.status)
    ? route.query.status
    : "all";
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
const rebuyId = ref(
  route.query.rebuy === "1" && typeof route.query.order === "string"
    ? route.query.order
    : "",
);
const excluded = ref<string[]>([]);
const rebuyOrder = computed(() =>
  orderState.orders.find((o) => o.id === rebuyId.value),
);
function rebuyItems(o:Order){
  if(!o.combos?.length)return o.items;
  const offers=o.combos.map(c=>({id:'combo:'+c.comboId,qty:c.quantity}));
  // Transitional snapshots without provenance cannot distinguish standalone lines safely.
  return [...offers,...(o.items.some(i=>i.sourceComboId)?o.items.filter(i=>!i.sourceComboId):[])];
}
const rebuyPlan = computed(() =>
  rebuyOrder.value
    ? planRebuy(rebuyItems(rebuyOrder.value), products, commerce.cart)
    : [],
);
const rebuySummary = computed(() =>
  summarizeRebuy(rebuyPlan.value, excluded.value),
);
function toggleRebuyItem(id: string, checked: boolean) {
  excluded.value = checked
    ? excluded.value.filter((x) => x !== id)
    : [...new Set([...excluded.value, id])];
}
function closeRebuy() {
  if (rebuying.value) return;
  rebuyId.value = "";
  excluded.value = [];
  rebuyMessage.value = "";
}
async function openRebuy(o: Order) {
  if (rebuying.value) return;
  rebuyId.value = o.id;
  excluded.value = [];
  rebuyMessage.value = "";
  await nextTick();
  document.getElementById("rebuy-heading")?.focus();
}
async function copyOrder(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    actions.showToast("Đã sao chép mã đơn", "success");
  } catch {
    actions.showToast(
      "Chưa sao chép được mã đơn. Bạn có thể chọn mã để sao chép.",
      "error",
    );
  }
}

const filtered = computed(() =>
  orderState.orders
    .filter(
      (o) =>
        matchesOrderStatus(o.statusKey, status.value) &&
        normalizeSearch(
          [o.id, o.groupOrder?.name||'', ...(o.combos??[]).map(c=>c.name), ...o.items.map((i) => product(i.id)?.name ?? i.id)].join(" "),
        ).includes(normalizeSearch(search.value.trim())),
    )
    .sort((a, b) =>
      sort.value === "old"
        ? a.isoDate.localeCompare(b.isoDate)
        : b.isoDate.localeCompare(a.isoDate),
    ),
);
const justCreated = computed(() =>
  route.query.created === "1" && typeof route.query.order === "string"
    ? orderState.orders.find((o) => o.id === route.query.order)
    : undefined,
);
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 5)));
const items = computed(() =>
  filtered.value.slice((page.value - 1) * 5, page.value * 5),
);
watch([status, search, sort], () => {
  page.value = 1;
  expanded.value = "";
  closeRebuy();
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
    excluded.value = [];
  },
);
watch(pages, (n) => (page.value = Math.min(page.value, n)));
watch(page, () => closeRebuy());
const count = (key: string) =>
  orderState.orders.filter((o) => matchesOrderStatus(o.statusKey, key)).length;
const quantity = (o: Order) => o.items.reduce((sum, i) => sum + i.qty, 0);
const delivery = (o: Order) =>
  [o.delivery?.name, o.delivery?.phone, o.delivery?.street]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" · ");
async function rebuy(o: Order) {
  if (
    rebuying.value ||
    busy.value ||
    rebuyId.value !== o.id ||
    !rebuySummary.value.quantity ||
    catalogLoading.value ||
    catalogError.value
  )
    return;
  rebuying.value = o.id;
  rebuyMessage.value = "";
  try {
    const plan = [...rebuySummary.value.selected];
    const requested = plan.reduce((sum, row) => sum + row.quantity, 0);
    let added = 0;
    for (const row of plan) {
      if (remote && !connected.value) break;
      if (!product(row.id)) continue;
      const current = commerce.cart.find((i) => i.id === row.id)?.qty ?? 0;
      const available =
        planRebuy(
          [{ id: row.id, qty: row.quantity }],
          products,
          commerce.cart,
        )[0]?.quantity ?? 0;
      if (available > 0 && (await actions.addToCart(row.id, available))) {
        added += Math.max(
          0,
          (commerce.cart.find((i) => i.id === row.id)?.qty ?? 0) - current,
        );
      }
    }
    if (remote && !connected.value) {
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
function refreshWhenVisible() {
  if (document.visibilityState === "visible") void refreshOrders();
}
onMounted(() => {
  void refreshOrders();
  if (!products.length && !catalogLoading.value) void loadProducts();
  if (remote) {
    orderRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && connected.value) {
        void loadOrders();
      }
    }, ORDER_REFRESH_INTERVAL);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
  }
});
onUnmounted(() => {
  if (orderRefreshTimer !== undefined) window.clearInterval(orderRefreshTimer);
  document.removeEventListener("visibilitychange", refreshWhenVisible);
  window.removeEventListener("focus", refreshWhenVisible);
});
</script>
<template>
  <main id="orders-view" class="account-view active customer26 purchase-page">
    <div class="container">
      <section class="page-header-surface">
      <nav class="customer26-breadcrumb" aria-label="Đường dẫn">
        <RouterLink to="/">Trang chủ</RouterLink
        ><ChevronRight :size="14" /><RouterLink to="/account"
          >Tài khoản</RouterLink
        ><ChevronRight :size="14" /><span>Đơn hàng</span>
      </nav>
      <CommercePageHeading
        kicker="DOP MART · ĐƠN HÀNG"
        title="Đơn hàng của tôi"
        description="Theo dõi đơn hàng và mua lại món quen."
      >
        <template #action
          ><RouterLink to="/products" class="purchase-btn purchase-btn-primary"
            >Mua sắm <ArrowRight :size="17" /></RouterLink
        ></template>
      </CommercePageHeading>
      </section>
      <section
        v-if="justCreated"
        class="purchase-panel order210-confirmation commerce226-confirmation"
        aria-label="Xác nhận đơn hàng"
        role="status"
      >
        <div class="commerce226-confirm-icon">
          <CheckCircle2 :size="32" aria-hidden="true" />
        </div>
        <div class="commerce226-confirm-copy">
          <p class="purchase-kicker">HOÀN TẤT ĐẶT HÀNG</p>
          <h2>Cảm ơn bạn đã mua sắm!</h2>
          <p>{{ orderStatusMessage(justCreated.statusKey) }}</p><p v-if="justCreated.groupOrder" class="customer26-group-order-tag">Đơn nhóm · {{ justCreated.groupOrder.name }}</p>
          <div class="commerce226-confirm-code">
            <strong>#{{ justCreated.id }}</strong
            ><button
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
          <span>{{ quantity(justCreated) }} sản phẩm · Tổng thanh toán</span
          ><strong>{{ formatMoney(justCreated.total) }}</strong
          ><RouterLink
            :to="shoppingReturn"
            class="purchase-btn purchase-btn-outline"
            >Tiếp tục mua sắm <ArrowRight :size="16"
          /></RouterLink>
        </div>
      </section>
      <p v-if="recoveryNotice" class="commerce214-stale" role="status">
        {{ recoveryNotice }}
        <button type="button" class="purchase-text-link" @click="refreshOrders">
          Làm mới đơn hàng
        </button>
      </p>
      <div class="customer26-layout">
        <CustomerNav current="orders" />
        <div class="customer26-content">
          <section class="purchase-panel customer26-orders-filter">
            <div class="customer26-filters" aria-label="Lọc trạng thái đơn">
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
            <div class="customer26-search-row">
              <label class="customer26-search"
                ><Search :size="18" /><input
                  v-model="search"
                  aria-label="Tìm theo mã đơn hoặc sản phẩm"
                  placeholder="Tìm mã đơn, tên sản phẩm..." /><button
                  v-if="search"
                  type="button"
                  class="customer216-clear"
                  aria-label="Xóa từ khóa tìm đơn"
                  @click="search = ''"
                >
                  <X :size="17" /></button></label
              ><DopSelect class="customer-sort-select" label="Sắp xếp đơn hàng" :show-label="false" :model-value="sort" :options="[{value:'new',label:'Mới nhất'},{value:'old',label:'Cũ nhất'}]" @change="sort=String($event)"/>
            </div>
            <div class="customer212-order-filter-bottom">
              <p class="customer26-muted" aria-live="polite">
                {{ filtered.length }} đơn hàng
              </p>
              <button
                v-if="remote"
                class="purchase-text-link"
                :disabled="ordersLoading"
                :aria-busy="ordersLoading"
                @click="refreshOrders"
              >
                <RefreshCw :size="16" /> Làm mới trạng thái
              </button>
            </div>
          </section>
          <p
            v-if="ordersLoading && orderState.orders.length"
            class="commerce214-stale"
            role="status"
          >
            Đang cập nhật trạng thái đơn hàng…
          </p>
          <p
            v-if="ordersError && orderState.orders.length"
            class="commerce214-stale"
            role="status"
          >
            Chưa cập nhật được trạng thái. Đang hiển thị dữ liệu gần nhất.
            <button
              type="button"
              class="purchase-text-link"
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
            v-else-if="ordersError && !orderState.orders.length"
            class="purchase-panel purchase-empty"
            variant="error"
            heading-level="h2"
            title="Chưa tải được đơn hàng"
            :message="ordersError"
            action-label="Thử lại"
            @action="refreshOrders"
          />
          <EmptyState
            v-else-if="!items.length"
            class="purchase-panel purchase-empty"
            heading-level="h2"
            :variant="orderState.orders.length ? 'search' : 'empty'"
            :title="
              orderState.orders.length
                ? 'Không tìm thấy đơn hàng'
                : 'Bạn chưa có đơn hàng'
            "
            :message="
              orderState.orders.length
                ? 'Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.'
                : 'Thêm món ngon vào giỏ để bắt đầu.'
            "
          >
            <template #actions
              ><button
                v-if="orderState.orders.length"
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
              <button class="purchase-text-link" @click="loadProducts">
                Tải lại sản phẩm
              </button>
            </p>
            <article
              v-for="o in items"
              :key="o.id"
              class="purchase-panel customer26-order"
            >
              <div class="customer26-order-head">
                <div>
                  <p class="customer26-muted">{{ o.dateLabel }}</p><span v-if="o.groupOrder" class="customer26-group-order-tag">Đơn nhóm · {{ o.groupOrder.name }}</span>
                  <div class="customer216-order-code">
                    <h2>#{{ o.id }}</h2>
                    <button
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
                v-if="isActiveOrder(o.statusKey) && expanded !== o.id"
                :status="o.statusKey"
                compact
                class="customer216-inline-tracking"
              />
              <p v-else class="customer212-order-status-note">
                {{ orderStatusMessage(o.statusKey) }}
              </p>
              <div v-if="o.combos?.length" class="purchase-note"><strong>Combo đã mua</strong><div v-for="c in o.combos" :key="c.comboId">{{ c.name }} × {{ c.quantity }} · {{ formatMoney(c.unitPrice*c.quantity) }}</div><small>Giá combo đã nằm trong tổng đơn; bên dưới là các sản phẩm thành phần và sản phẩm lẻ.</small></div>
              <div class="customer26-order-products">
                <component
                  v-for="(it,index) in o.items.slice(0, 3)"
                  :key="it.id+':'+index"
                  :is="product(it.id) ? RouterLink : 'div'"
                  :to="
                    product(it.id) ? { name: 'pdp', query: { id: it.id } } : {}
                  "
                  class="customer26-order-product"
                  :aria-label="product(it.id)?.name || 'Sản phẩm không còn bán'"
                  ><CatalogProductArtwork :product="product(it.id)" />
                  <div>
                    <strong>{{
                      product(it.id)?.name || "Sản phẩm không còn bán"
                    }}</strong><small>Số lượng: {{ it.qty }}</small>
                  </div></component
                >
                <span v-if="o.items.length > 3" class="customer26-muted"
                  >+{{ o.items.length - 3 }} loại sản phẩm khác</span
                >
              </div>
              <div class="customer26-order-footer">
                <div>
                  <small>{{ quantity(o) }} sản phẩm · Tổng thanh toán</small
                  ><strong>{{ formatMoney(o.total) }}</strong>
                </div>
                <div class="customer26-order-actions">
                  <button
                    type="button"
                    class="purchase-btn purchase-btn-outline"
                    :aria-expanded="expanded === o.id"
                    @click="expanded = expanded === o.id ? '' : o.id"
                  >
                    {{ expanded === o.id ? "Thu gọn" : "Chi tiết" }} <ChevronDown :size="16" :class="{'phase5-chevron-open':expanded===o.id}" /></button
                  ><button
                    class="purchase-btn purchase-btn-primary"
                    type="button"
                    :disabled="
                      !!rebuying || busy || catalogLoading || !!catalogError
                    "
                    :aria-expanded="rebuyId === o.id"
                    @click="rebuyId === o.id ? closeRebuy() : openRebuy(o)"
                  >
                    <ShoppingCart :size="17" />Mua lại
                  </button>
                </div>
              </div>
              <section
                v-if="rebuyId === o.id"
                class="customer216-rebuy"
                aria-labelledby="rebuy-heading"
              >
                <div class="customer216-rebuy-head">
                  <div>
                    <p class="purchase-kicker">MUA LẠI ĐƠN CŨ</p>
                    <h3 id="rebuy-heading" tabindex="-1">
                      Chọn món muốn mua lại
                    </h3>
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
                    <X :size="20" />
                  </button>
                </div>
                <p v-if="catalogLoading" class="purchase-note">
                  Đang kiểm tra sản phẩm…
                </p>
                <p v-else-if="catalogError" class="customer26-error">
                  Chưa xác nhận được tồn kho.
                  <button class="purchase-text-link" @click="loadProducts">
                    Thử lại
                  </button>
                </p>
                <template v-else>
                  <label
                    v-for="row in rebuyPlan"
                    :key="row.id"
                    class="customer216-rebuy-line"
                    :class="{ unavailable: row.quantity === 0 }"
                  >
                    <input
                      type="checkbox"
                      :aria-label="'Mua lại ' + row.name"
                      :checked="row.quantity > 0 && !excluded.includes(row.id)"
                      :disabled="row.quantity === 0 || !!rebuying"
                      @change="
                        toggleRebuyItem(
                          row.id,
                          ($event.target as HTMLInputElement).checked,
                        )
                      "
                    />
                    <CatalogProductArtwork :product="product(row.id)" alt="" />
                    <span
                      ><strong>{{ row.name }}</strong
                      ><small v-if="row.quantity === 0"
                        >Không thể thêm vào giỏ</small
                      ><small v-else-if="row.quantity < row.requested"
                        >Còn có thể thêm {{ row.quantity }} /
                        {{ row.requested }}</small
                      ><small v-else>Số lượng: {{ row.quantity }}</small></span
                    >
                    <strong v-if="row.quantity > 0">{{
                      formatMoney((row.unitPrice ?? 0) * row.quantity)
                    }}</strong>
                  </label>
                  <div class="customer216-rebuy-total">
                    <div>
                      <small
                        >{{ rebuySummary.quantity }} sản phẩm đã chọn · Tạm
                        tính</small
                      ><strong>{{ formatMoney(rebuySummary.subtotal) }}</strong
                      ><small>Chưa gồm phí giao hàng và ưu đãi.</small>
                    </div>
                    <button
                      type="button"
                      class="purchase-btn purchase-btn-primary"
                      :disabled="!rebuySummary.quantity || !!rebuying || busy"
                      @click="rebuy(o)"
                    >
                      {{
                        rebuying === o.id ? "Đang thêm…" : "Thêm món đã chọn"
                      }}
                      <ArrowRight :size="16" />
                    </button>
                  </div>
                </template>
                <p v-if="rebuyMessage" class="customer26-error" role="alert">
                  {{ rebuyMessage }}
                </p>
              </section>
              <div v-if="expanded === o.id" class="customer26-order-detail">
                <h3>Trạng thái đơn hàng</h3>
                <OrderTracking :status="o.statusKey" />
                <p v-if="o.statusNote" class="customer26-muted">
                  {{ o.statusNote }}
                </p>
                <h3>Danh sách sản phẩm</h3>
                <div
                  v-for="(it,index) in o.items"
                  :key="it.id+':'+index"
                  class="customer26-detail-line"
                >
                  <span
                    >{{ product(it.id)?.name || "Sản phẩm không còn bán" }} ×
                    {{ it.qty }}</span
                  ><strong v-if="it.unitPrice != null">{{
                    formatMoney(it.unitPrice * it.qty)
                  }}</strong>
                </div>
                <template v-if="o.subtotal != null"
                  ><h3>Chi phí đơn hàng</h3>
                  <div class="customer26-detail-line">
                    <span>Tạm tính</span
                    ><strong>{{ formatMoney(o.subtotal) }}</strong>
                  </div>
                  <div
                    v-if="o.shippingFee != null"
                    class="customer26-detail-line"
                  >
                    <span>Phí giao hàng</span
                    ><strong>{{ formatMoney(o.shippingFee) }}</strong>
                  </div>
                  <div v-if="o.discount" class="customer26-detail-line">
                    <span>Ưu đãi</span
                    ><strong>−{{ formatMoney(o.discount) }}</strong>
                  </div></template
                >
                <div class="customer26-detail-line customer212-total">
                  <span>Tổng thanh toán</span
                  ><strong>{{ formatMoney(o.total) }}</strong>
                </div>
                <div v-if="delivery(o)" class="purchase-note">
                  <Truck :size="18" /> {{ delivery(o) }}
                </div>
                <p v-if="o.payment" class="customer26-muted">
                  Thanh toán:
                  {{ o.payment === "cod" ? "Khi nhận hàng (COD)" : o.payment }}
                </p>
              </div>
            </article>
            <nav
              v-if="pages > 1"
              class="customer26-pagination"
              aria-label="Phân trang đơn hàng"
            >
              <button
                class="purchase-btn purchase-btn-outline"
                :disabled="page === 1"
                aria-label="Trang trước"
                @click="page--"
              >
                <ChevronLeft :size="18" /></button
              ><span>Trang {{ page }} / {{ pages }}</span
              ><button
                class="purchase-btn purchase-btn-outline"
                :disabled="page === pages"
                aria-label="Trang sau"
                @click="page++"
              >
                <ChevronRight :size="18" />
              </button>
            </nav>
          </template>
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.customer26-group-order-tag{display:inline-flex;align-items:center;width:max-content;max-width:100%;margin-top:5px;padding:4px 8px;border-radius:999px;background:var(--commerce-status-info-bg);color:var(--commerce-status-info);font-size:11px;font-weight:750;overflow-wrap:anywhere}

.customer26-content,.customer26-order-head>div,.customer26-order-product>div,.commerce226-confirm-copy,.customer26-search{min-width:0}
.customer216-order-code h2,.customer26-order-product strong,.customer26-detail-line span,.commerce226-confirm-code strong{overflow-wrap:anywhere}
.customer26-order-head,.customer26-order-footer,.customer26-order-actions,.customer26-search-row,.customer216-rebuy-total{flex-wrap:wrap}
.customer26-search-row .customer26-search{flex:1 1 180px}
.customer26-search input{min-width:0}
.phase5-chevron-open{transform:rotate(180deg)}
.customer216-copy:focus-visible,.customer26-filters button:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(max-width:767px){.customer26-filters button,.customer216-copy,.customer216-clear{min-height:44px;min-width:44px}.customer26-order-actions{width:100%}.customer26-order-actions .purchase-btn{flex:1 1 120px}.customer216-rebuy-total .purchase-btn{flex:1 1 180px}.commerce226-confirm-total{min-width:0}}
.customer-sort-select{width:auto;min-width:136px;max-width:100%}
</style>
