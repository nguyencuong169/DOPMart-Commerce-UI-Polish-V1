<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed, watchEffect } from "vue";
import { useRouter } from "vue-router";
import { adminRequest } from "../auth";
import { canVisit } from "../router";
import { useAdmin } from "../store";
import { money } from "../domain";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import { dashboardRevenueDays } from "../utils/dashboardRevenue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminEvents } from "../composables/useAdminEvents";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { dashboardStockAlerts } from "../utils/dashboardStock";
import { orderDateTime } from "../utils/orderDisplay";
import { matchesAdminSearch } from "../utils/adminSearch";
import { latestRequest, vietnamPeriod, type PeriodKey } from "../composables/periodFilter";
import type { DashboardStats } from "../types/financialReport";
const catalog = useAdmin();
const searchQuery = useAdminHeaderSearch();
const router = useRouter();

const stats = ref<DashboardStats | null>(null);
const statsError = ref("");
const loading = ref(false);
const catalogLoaded = ref(false);
const stockError = ref(false);
const stockLoading = ref(false);
const statsLoading = ref(false);
const maySeeReports = computed(() => canVisit("/reports"));
const maySeeOrders = computed(() => canVisit("/orders"));
const maySeeCatalog = computed(() => canVisit("/categories"));
const maySeeInventory = computed(() => canVisit("/inventory"));
const hasDashboardAccess = computed(() =>
  maySeeReports.value || maySeeOrders.value || maySeeCatalog.value || maySeeInventory.value
);

type QueueOrder = { id: string; status: string; total: number; recipient: string; createdAt: string };
const queue = ref<{ rows: QueueOrder[]; total: number } | null>(null);
const queueLoading = ref(false);
const queueError = ref(false);
const nextQueueRequest = latestRequest();
let queueTimer: ReturnType<typeof setTimeout> | undefined;

const queueStatuses = {
  pending: { label: "Chờ duyệt", tone: "amber" },
  confirmed: { label: "Đã xác nhận", tone: "sky" },
  shipping: { label: "Đang giao", tone: "sky" },
} as const;

function queueStatus(status: string) {
  return queueStatuses[status as keyof typeof queueStatuses] ?? { label: "Chưa xác định", tone: "sky" as const };
}
function openOrderDetail(id?: string) {
  if (!maySeeOrders.value) return;
  void router.push({ path: "/orders", query: { scope: "backlog", ...(id ? { order: id } : {}) } });
}

async function loadQueue() {
  if (!maySeeOrders.value) return;
  clearTimeout(queueTimer);
  const isLatest = nextQueueRequest();
  queueError.value = false;
  queueLoading.value = true;
  try {
    const params = new URLSearchParams({ scope: "backlog", sort: "priority", q: searchQuery.value.trim().slice(0, 200) });
    const response = await adminRequest<{ rows: QueueOrder[]; total: number }>(`/orders/worklist?${params}`);
    if (isLatest()) queue.value = { ...response, rows: response.rows.slice(0, 5) };
  } catch {
    if (isLatest()) { queue.value = null; queueError.value = true; }
  } finally {
    if (isLatest()) queueLoading.value = false;
  }
}
watch(() => searchQuery.value.trim().slice(0, 200), () => {
  if (!maySeeOrders.value) return;
  nextQueueRequest();
  queue.value = null;
  queueError.value = false;
  queueLoading.value = true;
  clearTimeout(queueTimer);
  queueTimer = setTimeout(() => { void loadQueue(); }, 220);
});
onBeforeUnmount(() => { clearTimeout(queueTimer); nextQueueRequest(); });

function openInventory(sku?: string) {
  if (!maySeeInventory.value) return;
  void router.push({ path: "/inventory", query: sku ? { sku } : {} });
}

const activePeriod = ref<PeriodKey>("today");

const periods: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Hôm nay" },
  { key: "week", label: "7 ngày" },
  { key: "month", label: "Tháng này" },
];
const chart = ref<{ keys: string[]; orders: DashboardStats["dailyCompletedOrders"] } | null>(null);
const selectedDay = ref("");
const beginStatsRequest = latestRequest();
onBeforeUnmount(() => { beginStatsRequest(); });

async function loadDashboardStats() {
  if (!maySeeReports.value) return;
  const isLatest = beginStatsRequest();
  statsLoading.value = true;
  const { chartDays: requestedDays, ...range } = vietnamPeriod(activePeriod.value);
  statsError.value = "";
  try {
    const next = await adminRequest<DashboardStats>(
      `/dashboard?${new URLSearchParams(range)}`,
    );
    if (!isLatest()) return;
    if (next.completedOrderNetMerchandiseRevenue === undefined)
      throw new Error("Missing financial report");
    stats.value = next;
    chart.value = { keys: requestedDays, orders: next.dailyCompletedOrders };
  } catch {
    if (!isLatest()) return;
    stats.value = null;
    chart.value = null;
    statsError.value = "Không tải được thống kê theo kỳ đã chọn. Vui lòng thử lại.";
  } finally {
    if (isLatest()) statsLoading.value = false;
  }
}

function setPeriod(period: PeriodKey) {
  if (period === activePeriod.value) return;
  activePeriod.value = period;
  stats.value = null;
  void loadDashboardStats();
}

async function loadStock() {
  if (!maySeeInventory.value) return;
  stockError.value = false;
  stockLoading.value = true;
  try {
    await catalog.load();
    catalogLoaded.value = true;
  } catch {
    catalogLoaded.value = false;
    stockError.value = true;
  } finally {
    stockLoading.value = false;
  }
}
type DashboardArea = "orders" | "stock" | "finance";
const allAreas: DashboardArea[] = ["orders", "stock", "finance"];
const subscribeEvents = useAdminEvents();
const pendingAreas = new Set<DashboardArea>();
let refreshRunning = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let fallbackTimer: ReturnType<typeof setInterval> | undefined;
let stopEvents: (() => void) | undefined;
let stopped = false;
let lastRefresh = 0;

async function flushDashboard() {
  clearTimeout(refreshTimer);
  refreshTimer = undefined;
  if (stopped || refreshRunning || document.visibilityState === "hidden" || !pendingAreas.size) return;
  refreshRunning = true;
  try {
    const jobs = [...pendingAreas];
    pendingAreas.clear();
    await Promise.all(jobs.map(area => area === "orders" ? loadQueue()
      : area === "stock" ? loadStock() : loadDashboardStats()));
    lastRefresh = Date.now();
  } finally {
    refreshRunning = false;
    // A commit during a read may not be in its snapshot.
    if (pendingAreas.size) scheduleDashboard([]);
    else loading.value = false;
  }
}

function scheduleDashboard(areas: DashboardArea[]) {
  for (const area of areas) {
    if (area === "orders" && maySeeOrders.value || area === "stock" && maySeeInventory.value ||
      area === "finance" && maySeeReports.value) pendingAreas.add(area);
  }
  if (!refreshTimer && !refreshRunning && !stopped && pendingAreas.size &&
    document.visibilityState !== "hidden") refreshTimer = setTimeout(() => { void flushDashboard(); }, 180);
}
function refreshDashboard() {
  if (!maySeeOrders.value && !maySeeInventory.value && !maySeeReports.value) return;
  loading.value = true;
  scheduleDashboard(allAreas);
}
function catchUpDashboard() { scheduleDashboard(allAreas); }
function onDashboardFocus() {
  if (Date.now() - lastRefresh >= 3_000 || pendingAreas.size) catchUpDashboard();
}

const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions(maySeeReports.value || maySeeOrders.value || maySeeInventory.value ? [{
  type: "button",
  label: loading.value ? "Đang tải…" : "↻ Làm mới",
  variant: "filter",
  disabled: loading.value,
  onClick: refreshDashboard,
}] : []));
onMounted(() => {
  stopEvents = subscribeEvents(event => {
    if (event === "dashboard-resync") catchUpDashboard();
    else if (event === "dashboard-orders") scheduleDashboard(["orders"]);
    else if (event === "dashboard-stock") scheduleDashboard(["stock"]);
    else if (event === "dashboard-finance") scheduleDashboard(["finance"]);
  });
  refreshDashboard();
  if (!maySeeOrders.value && !maySeeInventory.value && !maySeeReports.value) return;
  fallbackTimer = setInterval(catchUpDashboard, 30_000);
  document.addEventListener("visibilitychange", onDashboardFocus);
  window.addEventListener("focus", onDashboardFocus);
  window.addEventListener("online", catchUpDashboard);
});
onBeforeUnmount(() => {
  stopped = true;
  stopEvents?.();
  clearTimeout(refreshTimer);
  clearInterval(fallbackTimer);
  document.removeEventListener("visibilitychange", onDashboardFocus);
  window.removeEventListener("focus", onDashboardFocus);
  window.removeEventListener("online", catchUpDashboard);
});

const chartDays = computed(() => chart.value ? dashboardRevenueDays(chart.value.keys, chart.value.orders) : []);
const chartMax = computed(() => Math.max(1, ...chartDays.value.map(day => day.total ?? 0)));
const focusedDay = computed(() => chartDays.value.find(day => day.key === selectedDay.value) ?? chartDays.value.at(-1));
function dateOnly(day: string) {
  const [, month, date] = day.split("-");
  return `${date}/${month}`;
}
const chartRange = computed(() => chartDays.value.length
  ? `${dateOnly(chartDays.value[0].key)} – ${dateOnly(chartDays.value.at(-1)!.key)} · giờ Việt Nam`
  : "Theo ngày giao xong · giờ Việt Nam");
const reportRoute = computed(() => ({ path: "/reports", query: { period: activePeriod.value } }));
const hasOperations = computed(() => maySeeOrders.value || maySeeInventory.value);
const revenue = computed(() => stats.value?.completedOrderNetMerchandiseRevenue ?? null);
const grossProfit = computed(() => stats.value?.completedOrderNetProfit ?? null);
function formatVnd(amount: number | null) { return amount === null ? "—" : money(amount); }

const categoryById = computed(() => new Map(catalog.categories.map(category => [category.id, category])));
const stockRows = computed(() => catalogLoaded.value
  ? dashboardStockAlerts(catalog.products).filter(({ product, unit }) =>
      matchesAdminSearch(searchQuery.value, product.id, product.name, product.category, categoryById.value.get(product.category)?.name, unit))
  : []);
</script>

<template>
  <PosAlertBar v-if="!hasDashboardAccess" tone="sky">
    Tài khoản này chưa được cấp quyền xem các mục tổng quan.
  </PosAlertBar>
  <div v-else-if="!hasOperations && !maySeeReports && maySeeCatalog" class="receipt-ticket dashboard-card">
    <PosPanelHead title="Quản lý danh mục" />
    <RouterLink class="pos-btn pos-btn--ghost" to="/categories">Mở danh mục ›</RouterLink>
  </div>

  <section v-if="maySeeOrders || maySeeInventory" class="dashboard-operations"
    :class="{ 'dashboard-bento-single': !maySeeOrders || !maySeeInventory }" aria-label="Việc cần theo dõi">
    <div v-if="maySeeOrders" class="receipt-ticket dashboard-card" id="ordersSection" :aria-busy="queueLoading">
      <PosPanelHead title="Đơn cần xử lý" subtitle="Mọi ngày · ưu tiên đơn chờ duyệt"
        :tag-label="queue ? `${queue.total} đơn` : ''" :tag-tone="queue?.total ? 'amber' : 'sky'" />
      <PosError v-if="queueError" message="Không tải được đơn cần xử lý." />
      <PosSkeleton v-if="queueLoading && !queue" :lines="3" />
      <p v-else-if="queue && !queue.total" class="dashboard-state">
        {{ searchQuery.trim() ? 'Không có đơn cần xử lý khớp từ khóa.' : 'Không có đơn nào cần xử lý.' }}
      </p>
      <ul v-else-if="queue" class="dashboard-rows" aria-label="Đơn cần xử lý">
        <li v-for="order in queue.rows" :key="order.id" class="dashboard-order-row" :data-order-id="order.id">
          <div class="dashboard-row-label">
            <b>{{ order.recipient || order.id }}</b>
            <span class="dashboard-muted dashboard-order-meta">
              <span class="mono" :title="order.id">#{{ order.id.length > 16 ? "…" + order.id.slice(-8) : order.id }}</span>
              <time :datetime="order.createdAt">{{ orderDateTime(order.createdAt) }}</time>
            </span>
          </div>
          <PosStatusTag :label="queueStatus(order.status).label" :tone="queueStatus(order.status).tone" />
          <strong class="dashboard-amount mono">{{ formatVnd(order.total) }}</strong>
          <button type="button" class="act-btn dashboard-row-action" :aria-label="`Xem đơn ${order.id}`"
            @click="openOrderDetail(order.id)">Xem ›</button>
        </li>
      </ul>
      <div class="dashboard-card-footer">
        <PosButton v-if="queueError" @click="loadQueue">Thử lại</PosButton>
        <PosButton @click="openOrderDetail()">Mở danh sách xử lý ›</PosButton>
      </div>
    </div>

    <div v-if="maySeeInventory" class="receipt-ticket receipt-ticket--amber dashboard-card" id="stockSection" :aria-busy="stockLoading && !catalogLoaded">
      <PosPanelHead title="Kho cần chú ý" subtitle="Khả dụng để bán · định mức theo tồn vật lý"
        :tag-label="catalogLoaded ? `${stockRows.length} SKU` : ''" :tag-tone="stockRows.length ? 'amber' : 'sky'" />
      <PosError v-if="stockError" message="Không tải được số liệu tồn kho." />
      <PosSkeleton v-else-if="stockLoading && !catalogLoaded" :lines="2" />
      <p v-else-if="catalogLoaded && !stockRows.length" class="dashboard-state">
        {{ searchQuery.trim() ? 'Không có SKU cần chú ý khớp từ khóa.' : 'Không có SKU nào cần chú ý.' }}
      </p>
      <ul v-else-if="catalogLoaded" class="dashboard-rows" aria-label="SKU cần chú ý">
        <li v-for="{ product, available, shortage, unit } in stockRows.slice(0, 3)" :key="product.id"
          class="dashboard-stock-row" :data-stock-sku="product.id">
          <div class="dashboard-row-label">
            <b>{{ product.name }}</b>
            <small class="dashboard-muted mono">{{ product.sku || product.id }}</small>
            <span class="dashboard-muted">
              Khả dụng: <b>{{ available }} {{ unit }}</b>
              <template v-if="shortage"> · Thiếu <b>{{ shortage }} {{ unit }}</b> so với định mức</template>
            </span>
          </div>
          <div class="dashboard-stock-end">
            <PosStatusTag :label="available === 0 ? 'Hết khả dụng' : 'Dưới định mức'" :tone="available === 0 ? 'coral' : 'amber'" size="sm" />
            <button type="button" class="act-btn dashboard-row-action" :aria-label="`Xem tồn kho ${product.name}`"
              @click="openInventory(product.id)">Xem ›</button>
          </div>
        </li>
      </ul>
      <div class="dashboard-card-footer">
        <PosButton v-if="stockError" :disabled="loading" @click="refreshDashboard">Thử lại</PosButton>
        <PosButton @click="openInventory()">Mở tồn kho ›</PosButton>
      </div>
    </div>
  </section>

  <section v-if="maySeeReports" class="receipt-ticket dashboard-card dashboard-finance" aria-labelledby="dashboard-finance-title">
    <div class="finance-head">
      <div>
        <h2 id="dashboard-finance-title">Kết quả bán hàng</h2>
        <p class="dashboard-muted">Theo ngày giao xong · giờ Việt Nam</p>
      </div>
      <div class="pos-period-group" role="group" aria-label="Kỳ kết quả bán hàng">
        <button v-for="period in periods" :key="period.key" type="button" class="pos-period-btn"
          :class="{ active: activePeriod === period.key }" :aria-pressed="activePeriod === period.key"
          @click="setPeriod(period.key)">{{ period.label }}</button>
      </div>
    </div>

    <div class="finance-summary" :aria-busy="statsLoading">
      <PosSkeleton v-if="statsLoading && !stats" :lines="2" />
      <template v-else-if="statsError">
        <PosError :message="statsError" />
        <PosButton @click="loadDashboardStats">Thử lại</PosButton>
      </template>
      <template v-else-if="stats">
        <dl class="finance-metrics">
          <div><dt>Doanh thu thuần tiền hàng</dt><dd class="mono">{{ formatVnd(revenue) }}</dd></div>
          <div><dt>Lãi gộp sau giảm giá</dt><dd class="mono" :class="{ 'finance-loss': (grossProfit ?? 0) < 0 }">{{ formatVnd(grossProfit) }}</dd></div>
        </dl>
        <p class="dashboard-muted" role="status">
          {{ stats.completedOrders }} đơn đã giao trong kỳ
          <template v-if="stats.completedOrderUnreconciledCount">
            · {{ stats.completedOrderUnreconciledCount }} đơn cần đối chiếu tiền hàng và phí giao
          </template>
          <template v-if="!stats.completedOrderCostComplete"> · Chưa đủ dữ liệu giá vốn</template>
        </p>
      </template>
    </div>

    <div v-if="chartDays.length" class="finance-trend">
      <h3>Doanh thu thuần 7 ngày gần nhất</h3>
      <p class="dashboard-muted">{{ chartRange }} · không đổi theo kỳ trên</p>
      <div class="finance-plot" role="group" aria-label="Chọn ngày xem doanh thu thuần">
        <button v-for="day in chartDays" :key="day.key" type="button" class="finance-day"
          :aria-pressed="day.key === focusedDay?.key"
          :aria-label="`${dateOnly(day.key)}: ${day.total === null ? 'Cần đối chiếu' : formatVnd(day.total)}, ${day.count} đơn đã giao`"
          @click="selectedDay = day.key" @focus="selectedDay = day.key">
          <span class="finance-column" aria-hidden="true">
            <span v-if="day.total === null" class="finance-no-value">—</span>
            <span v-else class="finance-bar" :class="{ 'finance-zero': day.total === 0 }" :style="{ blockSize: `${day.total / chartMax * 100}%` }"></span>
          </span>
          <span class="mono">{{ dateOnly(day.key) }}</span>
        </button>
      </div>
      <p v-if="focusedDay" class="finance-readout" aria-live="polite">
        <b>{{ dateOnly(focusedDay.key) }}</b>
        <strong class="mono">{{ focusedDay.total === null ? 'Cần đối chiếu' : formatVnd(focusedDay.total) }}</strong>
        <span class="dashboard-muted">{{ focusedDay.count }} đơn đã giao</span>
      </p>
    </div>
    <div class="dashboard-card-footer">
      <RouterLink class="pos-btn pos-btn--ghost" :to="reportRoute">Mở báo cáo ›</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.dashboard-operations { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); align-items: start; gap: 16px; }
.dashboard-bento-single { grid-template-columns: minmax(0, 1fr); }
.dashboard-card { min-width: 0; transition: none; }
.dashboard-card:hover { transform: none; }
.dashboard-rows { list-style: none; padding: 0; margin: 0; }
.dashboard-row-label { min-width: 0; display: grid; gap: 2px; overflow-wrap: anywhere; }
.dashboard-row-label b { color: var(--text-ink); font-size: var(--fs-sm); }
.dashboard-muted, .dashboard-row-label time, .dashboard-state { color: var(--text-dim); font-size: var(--fs-xs); }
.dashboard-muted { margin: 0; }
.dashboard-muted b { font-size: inherit; }
.dashboard-order-meta { display: flex; flex-wrap: wrap; gap: 0 8px; }
.dashboard-order-row :deep(.tag-pos) { justify-self: start; }
.dashboard-card a.pos-btn { text-decoration: none; }
.dashboard-order-row, .dashboard-stock-row { display: grid; align-items: center; min-height: 56px; padding: 8px 0; border-bottom: 1px dashed var(--line-crisp); gap: 8px; }
.dashboard-order-row { grid-template-columns: minmax(0,1fr) auto auto auto; }
.dashboard-stock-row { grid-template-columns: minmax(0,1fr) auto; }
.dashboard-stock-end { display: grid; align-items: center; justify-items: end; gap: 5px; }
.dashboard-amount { color: var(--text-ink); white-space: nowrap; text-align: right; }
.dashboard-card-footer { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.finance-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 16px; padding-bottom: 12px; border-bottom: 1px dashed var(--line-crisp); }
.finance-head h2, .finance-trend h3 { margin: 0 0 2px; font-family: var(--font-mono); font-size: var(--fs-lg); color: var(--text-ink); }
.finance-summary { padding: 12px 0; }
.finance-metrics { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); margin: 0 0 6px; gap: 12px; }
.finance-metrics dt { color: var(--text-sub); font-size: var(--fs-xs); }
.finance-metrics dd { margin: 1px 0 0; color: var(--text-ink); font-size: var(--fs-2xl); font-weight: 800; overflow-wrap: anywhere; }
.finance-metrics dd.finance-loss { color: var(--coral); }
.finance-trend { padding-top: 12px; border-top: 1px dashed var(--line-crisp); }
.finance-trend h3 { font-size: var(--fs-sm); }
.finance-plot { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); margin: 10px 0 4px; }
.finance-day { display: grid; grid-template-rows: 98px minmax(24px,auto); justify-items: center; align-items: center; gap: 3px; padding: 0; width: 100%; min-width: 0; cursor: pointer; color: var(--text-sub); background: transparent; border: 0; border-radius: 4px; font-size: var(--fs-2xs); }
.finance-day:hover, .finance-day[aria-pressed="true"] { background: var(--neon-soft); color: var(--text-ink); }
.finance-day:focus-visible { outline: 2px solid var(--neon); outline-offset: -2px; }
.finance-column { display: flex; justify-content: center; align-items: flex-end; align-self: stretch; width: 100%; border-bottom: 1px solid var(--line-crisp); }
.finance-bar { width: 50%; max-width: 56px; min-height: 2px; background: var(--neon); border-radius: 4px 4px 0 0; opacity: .62; }
.finance-day[aria-pressed="true"] .finance-bar, .finance-day:hover .finance-bar { opacity: 1; }
.finance-bar.finance-zero { background: var(--line-bright); }
.finance-no-value { color: var(--text-dim); }
.finance-readout { margin: 0; display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; padding: 6px 0 0; font-size: var(--fs-sm); }
@media (max-width: 860px) {
  .dashboard-operations { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .dashboard-card { padding: 12px; }
  .dashboard-order-row:nth-child(n + 4) { display: none; }
  .dashboard-row-action, .dashboard-card-footer :deep(.pos-btn), .dashboard-card-footer .pos-btn, .finance-head .pos-period-btn { min-height: 44px; }
  .finance-head .pos-period-group { max-width: 100%; }
  .finance-day { grid-template-rows: 72px minmax(24px,auto); }
}
@media (max-width: 500px) {
  .dashboard-order-row { gap: 2px 8px; grid-template-columns: minmax(0, 1fr) auto auto; }
  .dashboard-order-row .dashboard-row-label { grid-column: 1 / 3; }
  .dashboard-order-row .dashboard-row-action { grid-column: 3; grid-row: 1 / 3; }
  .dashboard-order-row .dashboard-amount { grid-column: 2; grid-row: 2; }
  .finance-metrics dd { font-size: var(--fs-xl); }
}
</style>
