<script setup lang="ts">
import { watchEffect } from "vue";
import { ref, onMounted, computed } from "vue";
import { useRouter } from "vue-router";
import { adminRequest } from "../auth";
import { canVisit } from "../router";
import { useAdmin } from "../store";
import { money } from "../domain";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import type { ProductSkuItem } from "../types/admin";
import OrderItemThumb from "../components/common/OrderItemThumb.vue";
import { matchesAdminSearch } from "../utils/adminSearch";
import { isPeriodKey, latestRequest, vietnamDayKey, vietnamPeriod, type PeriodKey } from "../composables/periodFilter";
import type { DashboardStats } from "../types/financialReport";
const catalog = useAdmin();
const searchQuery = useAdminHeaderSearch();
const router = useRouter();


const stats = ref<DashboardStats | null>(null);
const statsError = ref("");
const error = ref("");
const loading = ref(false);
const catalogLoaded = ref(false);
const ordersLoaded = ref(false);
const statsLoading = ref(false);
const maySeeReports = computed(() => canVisit("/reports"));
const maySeeOrders = computed(() => canVisit("/orders"));
const maySeeCatalog = computed(() => canVisit("/products"));
const maySeeInventory = computed(() => canVisit("/inventory"));
const hasDashboardAccess = computed(() =>
  maySeeReports.value || maySeeOrders.value || maySeeCatalog.value || maySeeInventory.value
);

type RealOrder = {
  id: string;
  status: string;
  total: number;
  recipient: string;
  createdAt: string;
  items: {
    id: string;
    productId: string;
    productNameAtSale?: string | null;
    imagePath?: string | null;
    quantity: number;
  }[];
};
const realOrders = ref<RealOrder[]>([]);

const realStatusToDashboard: Record<string, OrderStatus> = {
  pending: "wait",
  confirmed: "go",
  shipping: "go",
  completed: "done",
  cancelled: "cancel",
};

const RECENT_ORDER_LIMIT = 10;

// Both entry points must use the same order drawer, saved amounts and print path.
function openOrderDetail(o: { id: string }) {
  if (!maySeeOrders.value) return;
  void router.push({ path: "/orders", query: { order: o.id, period: activePeriod.value } });
}

function openReport(kpi: string) {
  if (kpi === "Doanh thu") {
    router.push({ path: "/reports", query: { period: activePeriod.value } });
  } else if (kpi === "Đơn hàng") {
    void router.push({ path: "/orders", query: { period: activePeriod.value } });
  } else {
    openReorder();
  }
}

function openReorder(sku?: string) {
  if (!maySeeInventory.value) return;
  void router.push({ path: "/inventory", query: { focus: "reorder", ...(sku ? { sku } : {}) } });
}

const barHover = ref<{
  day: string;
  val: string;
  bills: string;
  note: string;
} | null>(null);
const activeCategory = ref<string | null>(null);

const kpiLowVal = computed(() =>
  catalogLoaded.value
    ? catalog.products.filter((p) => p.active && p.stock > 0 && p.stock < p.target).length
    : 0
);
const kpiOutVal = computed(() =>
  catalogLoaded.value
    ? catalog.products.filter((p) => p.active && p.stock === 0).length
    : 0
);
const urgentSkuCount = computed(() => kpiLowVal.value + kpiOutVal.value);


const activePeriod = ref<PeriodKey>("today");

const periodLabels = ref<Record<PeriodKey, string>>({
  today: "Hôm nay",
  week: "7 ngày",
  month: "Tháng này",
});

const periods: PeriodKey[] = ["today", "week", "month"];

const periodFlash = ref(false);
let periodFlashTimer: ReturnType<typeof setTimeout> | null = null;

const chartDays = ref(vietnamPeriod(activePeriod.value).chartDays);
const beginStatsRequest = latestRequest();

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
    chartDays.value = requestedDays;
  } catch {
    if (!isLatest()) return;
    stats.value = null;
    statsError.value = "Không tải được thống kê theo kỳ đã chọn. Vui lòng thử lại.";
  } finally {
    if (isLatest()) statsLoading.value = false;
  }
}

function setPeriod(period: string): void {
  if (!maySeeReports.value || !isPeriodKey(period) || period === activePeriod.value) return;
  activePeriod.value = period;
  stats.value = null;
  periodFlash.value = true;
  if (periodFlashTimer) clearTimeout(periodFlashTimer);
  periodFlashTimer = setTimeout(() => { periodFlash.value = false; }, 700);
  void loadDashboardStats();
}

async function refreshDashboard() {
  if (!hasDashboardAccess.value || loading.value) return;
  loading.value = true;
  error.value = "";
  const failures: string[] = [];
  function loadPart(task: Promise<unknown>, label: string) {
    return task.catch(() => { failures.push(label); });
  }
  try {
    await Promise.all([
      maySeeReports.value ? loadDashboardStats() : undefined,
      maySeeCatalog.value || maySeeInventory.value
        ? loadPart(catalog.load().then(() => { catalogLoaded.value = true; }), "danh mục sản phẩm và kho")
        : undefined,
      maySeeOrders.value
        ? loadPart(adminRequest<RealOrder[]>("/orders").then((orders) => {
            realOrders.value = orders;
            ordersLoaded.value = true;
          }), "đơn hàng gần đây")
        : undefined,
    ]);
    if (failures.length) error.value = `Không tải được ${failures.join(", ")}. Vui lòng thử lại.`;
  } finally {
    loading.value = false;
  }
}

const shellActions = provideHeaderActions();
watchEffect(() =>
  shellActions.setActions(hasDashboardAccess.value ? [
    ...(maySeeReports.value ? [{
      type: "period-group" as const,
      periods: periods.map((p) => ({ label: periodLabels.value[p], value: p })),
      activeValue: activePeriod.value,
      onChange: setPeriod,
    }] : []),
    {
      type: "button",
      label: loading.value ? "Đang tải…" : "↻ Làm mới",
      variant: "filter",
      disabled: loading.value,
      onClick: refreshDashboard,
    },
  ] : [])
);

onMounted(refreshDashboard);

const revenueToday = computed(() => stats.value?.completedOrderNetMerchandiseRevenue ?? null);
const ordersToday = computed(() => stats.value?.ordersCreatedInPeriod ?? null);

function formatVnd(amount: number): string {
  return money(amount);
}

function formatVndShort(amount: number): string {
  const s = new Intl.NumberFormat("vi-VN").format(amount);
  return `${s}đ`;
}

function weekdayLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  if (isNaN(d.getTime())) return iso;
  const wd = d.getUTCDay();
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[wd];
}

function setBarHover(day: string, val: string, bills: string, note: string) {
  barHover.value = { day, val, bills, note };
}

function clearBarHover() {
  barHover.value = null;
}

function setActiveCategory(cat: string) {
  activeCategory.value = cat;
}

function clearActiveCategory() {
  activeCategory.value = null;
}

const BAR_BASELINE_Y = 128;
const BAR_MAX_HEIGHT = 100;

// Bar chart data from real orders grouped by day (7 days, honest 0 baseline)
const barDays = computed(() => {
  const byDay = new Map<string, { total: number; count: number; incomplete: boolean }>();
  (stats.value?.dailyCompletedOrders ?? []).forEach((o) => {
    const key = vietnamDayKey(new Date(o.createdAt));
    const item = byDay.get(key) ?? { total: 0, count: 0, incomplete: false };
    if (o.netMerchandiseRevenue === null) item.incomplete = true;
    else item.total += o.netMerchandiseRevenue;
    item.count += 1;
    byDay.set(key, item);
  });
  const days = chartDays.value.map((key) => ({ key, ...(byDay.get(key) ?? { total: 0, count: 0, incomplete: false }) }));
  const peak = Math.max(0, ...days.filter(day => !day.incomplete).map(day => day.total));
  const maxTotal = Math.max(peak, 1);
  return days.map((day) => ({
    key: day.key,
    day: weekdayLabel(day.key),
    val: day.incomplete ? "—" : formatVndShort(day.total),
    incomplete: day.incomplete,
    valNum: day.total,
    bills: `${day.count} đơn hoàn thành`,
    note: day.incomplete ? "Chưa tách được tiền hàng và phí giao"
      : day.total > 0 && day.total === peak ? "Giá trị cao nhất" : "Giá trị trong ngày",
    height:
      !day.incomplete && day.total > 0
        ? Math.max(4, Math.round((day.total / maxTotal) * BAR_MAX_HEIGHT))
        : 0,
    isPeak: !day.incomplete && day.total > 0 && day.total === peak,
  }));
});

const barX = (i: number) => 34 + i * 54;
const barY = (h: number) => BAR_BASELINE_Y - h;

// Colors are visual accents only; category membership and labels come from the catalog.
const categoryColors: Readonly<Record<string, string>> = {
  drinks: "var(--cat-drink)",
  snacks: "var(--cat-snack)",
  noodles: "var(--cat-noodle)",
  candy: "var(--cat-sweet)",
  dry: "var(--cat-dry)",
  combo: "var(--cat-combo)",
};
const categoryById = computed(() => new Map(catalog.categories.map(c => [c.id, c])));
const activeCatalogProducts = computed(() =>
  catalogLoaded.value ? catalog.products.filter(p => p.active) : []
);
const totalActiveCatalogCount = computed(() => activeCatalogProducts.value.length);
const categoryBars = computed(() => {
  const total = totalActiveCatalogCount.value;
  if (!total) return [];
  const counts = new Map<string, number>();
  for (const product of activeCatalogProducts.value) {
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => {
    const category = categoryById.value.get(key);
    const pctNum = (count / total) * 100;
    return {
      key, count, pctNum,
      cat: category?.name || key || "Chưa phân loại",
      sortOrder: category?.sortOrder ?? Number.MAX_SAFE_INTEGER,
      pct: `${Math.round(pctNum)}%`,
      color: Object.hasOwn(categoryColors, key) ? categoryColors[key] : "var(--sky)",
    };
  }).sort((a, b) =>
    b.count - a.count || a.sortOrder - b.sortOrder || a.cat.localeCompare(b.cat, "vi")
  );
});

const allRealOrders = computed(() =>
  [...realOrders.value]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, RECENT_ORDER_LIMIT)
    .map((o) => {
      const status = realStatusToDashboard[o.status] || "wait";
      const prodNames = o.items
        .map((i) => {
          const p = catalog.products.find((pp) => pp.id === i.productId);
          return i.productNameAtSale || p?.name || i.productId;
        })
        .join(", ");
      return {
        id: o.id,
        customer: o.recipient || "Khách lẻ",
        products: prodNames || "Chưa có dòng hàng",
        lineCount: o.items.length,
        productImage: o.items[0]?.imagePath,
        total: o.total,
        status,
        statusLabel: dashboardOrderStatusLabel(o.status),
      };
    })
    .filter((o) => matchesAdminSearch(searchQuery.value, o.id, o.customer, o.products, o.statusLabel))
);

const lowStockProducts = computed(() =>
  catalogLoaded.value
    ? catalog.products
        .filter((p) => p.active && p.stock < p.target && matchesAdminSearch(searchQuery.value, p.id, p.name, p.category, categoryById.value.get(p.category)?.name, p.unit))
        .sort((a, b) => a.stock - b.stock)
    : []
);

type OrderStatus = "done" | "go" | "wait" | "cancel";
type StatusTone = Record<OrderStatus, "neon" | "amber" | "coral" | "sky">;

const statusTone = ref<StatusTone>({
  done: "neon",
  go: "sky",
  wait: "amber",
  cancel: "coral",
});

const dashboardOrderStatusLabels: Readonly<Record<string, string>> = {
  completed: "Đã giao",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao",
  pending: "Chờ duyệt",
  cancelled: "Đã hủy",
};
function dashboardOrderStatusLabel(status: string) {
  return Object.hasOwn(dashboardOrderStatusLabels, status) ? dashboardOrderStatusLabels[status] : "Chưa xác định";
}

</script>

<template>
  <PosSkeleton v-if="loading" :lines="3" :blocks="2" />
  <PosError v-if="error" :message="error" tone="coral" />

  <PosAlertBar v-if="!hasDashboardAccess" tone="sky">
    Tài khoản này chưa được cấp quyền xem các mục tổng quan.
  </PosAlertBar>

  <PosAlertBar
    v-if="maySeeInventory && urgentSkuCount > 0"
    :tone="kpiOutVal > 0 ? 'coral' : 'amber'"
  >
    <span>
      <b>{{ urgentSkuCount }} mã cần nhập</b>
      <template v-if="kpiOutVal"> · {{ kpiOutVal }} hết hàng</template>
      <template v-if="kpiLowVal"> · {{ kpiLowVal }} dưới định mức</template>
    </span>
    <template #actions>
      <PosButton tone="primary" @click="openReorder()">Xem mã cần nhập</PosButton>
    </template>
  </PosAlertBar>

  <PosError v-if="statsError" :message="statsError" tone="coral" />

  <section v-if="maySeeOrders || maySeeInventory" class="pos-bento-2 pos-bento-grow dashboard-operations"
    :class="{ 'dashboard-bento-single': !maySeeOrders || !maySeeInventory }" aria-label="Việc cần theo dõi">
    <div v-if="maySeeOrders" class="receipt-ticket" id="ordersSection">
      <PosPanelHead title="Đơn hàng gần đây" :subtitle="allRealOrders.length > 5 ? 'Cuộn danh sách để xem thêm.' : undefined" />
      <div
        class="pos-table-wrap dashboard-scroll"
        tabindex="0"
        role="region"
        aria-label="Đơn hàng gần đây"
      >
        <table class="pos-table" id="ordersTable">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Khách</th>
              <th>Sản phẩm</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody id="ordersBody">
            <tr v-if="ordersLoaded && !allRealOrders.length">
              <td colspan="6" class="recent-empty">{{ searchQuery.trim() ? 'Không có đơn gần đây phù hợp.' : 'Chưa có đơn hàng.' }}</td>
            </tr>
            <tr
              v-for="o in allRealOrders"
              :key="o.id"
              :data-status="o.status"
              class="mono"
              @click="openOrderDetail(o)"
            >
              <td style="font-weight: 800; color: var(--text-ink); white-space: nowrap">
                {{ o.id }}
              </td>
              <td class="dash-cust-cell">{{ o.customer }}</td>
              <td>
                <div class="prod-box">
                  <OrderItemThumb v-if="o.lineCount" :image-path="o.productImage" />
                  <div>
                    <div class="prod-title">{{ o.products }}</div>
                    <div class="prod-meta">
                      {{ o.lineCount }} dòng hàng
                    </div>
                  </div>
                </div>
              </td>
              <td
                class="mono"
                style="font-weight: 800; color: var(--text-ink); white-space: nowrap"
              >
                {{ formatVnd(o.total) }}
              </td>
              <td style="white-space: nowrap">
                <PosStatusTag
                  :label="o.statusLabel"
                  :tone="statusTone[o.status]"
                />
              </td>
              <td style="white-space: nowrap">
                <button type="button" class="act-btn" @click.stop="openOrderDetail(o)">
                  Xem ›
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mobile-orders-list" aria-label="Đơn hàng gần đây">
        <div v-if="ordersLoaded && !allRealOrders.length" class="recent-empty">{{ searchQuery.trim() ? 'Không có đơn gần đây phù hợp.' : 'Chưa có đơn hàng.' }}</div>
        <div
          v-for="o in allRealOrders"
          :key="`m-${o.id}`"
          class="m-dash-order-card"
          :class="`m-dash-order-card--${statusTone[o.status]}`"
          @click="openOrderDetail(o)"
        >
          <div class="m-dash-order-top">
            <div class="m-dash-order-id mono">{{ o.id }} • {{ o.customer }}</div>
            <PosStatusTag
              :label="o.statusLabel"
              :tone="statusTone[o.status]"
            />
          </div>
          <div class="m-dash-order-prod">
            <OrderItemThumb v-if="o.lineCount" :image-path="o.productImage" />
            <div class="m-dash-order-prod-meta">
              <div class="m-dash-order-title">{{ o.products }}</div>
              <div class="prod-meta">{{ o.lineCount }} dòng hàng</div>
            </div>
          </div>
          <div class="m-dash-order-foot">
            <span class="mono m-dash-order-total">{{ formatVnd(o.total) }}</span>
            <button type="button" class="act-btn" @click.stop="openOrderDetail(o)">
              Xem ›
            </button>
          </div>
        </div>
      </div>
      <div class="recent-orders-footer">
        <span v-if="ordersLoaded">{{ allRealOrders.length }} / {{ Math.min(realOrders.length, RECENT_ORDER_LIMIT) }} đơn gần nhất</span
        ><button type="button" class="act-btn" @click="openReport('Đơn hàng')">
          Xem tất cả đơn hàng ›
        </button>
      </div>
    </div>

    <div v-if="maySeeInventory" class="receipt-ticket" id="stockSection">
      <PosPanelHead
        title="Tồn kho cần nhập"
        :tagLabel="catalogLoaded ? (searchQuery.trim() ? `${lowStockProducts.length} / ${urgentSkuCount} mã` : `${urgentSkuCount} mã`) : ''"
        tagTone="amber"
      />

      <div
        v-if="lowStockProducts.length > 0"
        class="stock-list dashboard-scroll"
        tabindex="0"
        role="region"
        aria-label="Tồn kho cần nhập"
      >
        <button
          v-for="p in lowStockProducts"
          :key="p.id"
          type="button"
          class="stock-row"
          :aria-label="`Xem tồn kho ${p.name}: còn ${p.stock}, định mức ${p.target} ${p.unit ?? ''}`"
          @click="openReorder(p.id)"
        >
          <span class="stock-main">
            <span class="stock-top">
              <b>{{ p.name }}</b>
              <span class="stock-right">
                <span class="stock-qty">{{ p.stock }} / {{ p.target }} {{ p.unit }}</span>
                <span class="stock-sug">Thiếu {{ p.target - p.stock }} {{ p.unit }}</span>
              </span>
            </span>
            <span class="stock-meter" aria-hidden="true">
              <span
                class="stock-fill"
                :style="{
                  width: Math.min(100, Math.round((p.stock / p.target) * 100)) + '%',
                  background: p.stock < p.target / 2 ? 'var(--coral)' : 'var(--amber)',
                }"
              />
            </span>
          </span>
        </button>
      </div>
      <div v-else-if="catalogLoaded" class="empty-stock">
        <p style="color: var(--text-dim); font-size: var(--fs-xs)">
          {{ searchQuery.trim() ? 'Không có sản phẩm cần nhập kho phù hợp.' : 'Không có sản phẩm nào cần nhập kho.' }}
        </p>
      </div>
    </div>
  </section>

  <!-- Chỉ số và xu hướng nằm sau danh sách việc cần theo dõi. -->
  <section v-if="maySeeReports || maySeeInventory" class="pos-kpis"
    :class="{ 'dashboard-kpis-without-stock': maySeeReports && !maySeeInventory, 'dashboard-bento-single': !maySeeReports }"
    aria-label="Chỉ số vận hành">
    <KpiTicketCard v-if="maySeeReports"
      :item="{
        id: 'rev',
        code: 'Doanh thu',
        tag: 'Đã giao',
        label:
          activePeriod === 'today'
            ? 'Doanh thu thuần đơn hoàn thành hôm nay'
            : activePeriod === 'week'
            ? 'Doanh thu thuần đơn hoàn thành 7 ngày'
            : 'Doanh thu thuần đơn hoàn thành tháng này',
        value: revenueToday === null ? '—' : formatVnd(revenueToday),
        delta: stats?.completedOrderUnreconciledCount
          ? 'CẦN ĐỐI CHIẾU: ' + stats.completedOrderUnreconciledCount + ' đơn'
          : stats?.completedOrderNetProfit != null
            ? 'LÃI GỘP SAU GIẢM GIÁ: ' + formatVnd(stats.completedOrderNetProfit) +
                (revenueToday && revenueToday > 0
                  ? ' (' + Math.round((stats.completedOrderNetProfit / revenueToday) * 1000) / 10 + '%)'
                  : '')
            : (stats ? 'CHƯA ĐỦ DỮ LIỆU GIÁ VỐN' : statsLoading ? 'ĐANG TẢI' : 'CHƯA CÓ DỮ LIỆU'),
        deltaTone: (stats?.completedOrderNetProfit ?? 0) < 0 ? 'coral' : 'sky',
        tone: 'neon',
        hero: true,
        hint: 'Chi tiết ›',
      }"
      @select="openReport('Doanh thu')"
    />
    <KpiTicketCard v-if="maySeeReports"
      :item="{
        id: 'bills',
        code: 'Đơn hàng',
        tag: 'Theo kỳ',
        label:
          activePeriod === 'today'
            ? 'Đơn phát sinh hôm nay'
            : activePeriod === 'week'
            ? 'Đơn phát sinh 7 ngày'
            : 'Đơn phát sinh tháng này',
        value: ordersToday === null ? '—' : ordersToday + ' đơn',
        delta: stats ? stats.completedOrders + ' đơn giao xong trong kỳ' : 'CHƯA CÓ DỮ LIỆU',
        deltaTone: 'sky',
        tone: 'sky',
        hint: maySeeOrders ? 'Chi tiết ›' : undefined,
      }"
      :interactive="maySeeOrders"
      @select="maySeeOrders && openReport('Đơn hàng')"
    />
    <KpiTicketCard v-if="maySeeInventory"
      :item="{
        id: 'stock',
        code: 'Tồn kho',
        tag: 'Theo định mức',
        label: 'Sản phẩm cần nhập',
        value: catalogLoaded ? urgentSkuCount + ' mã' : '—',
        delta: !catalogLoaded ? 'Chưa có dữ liệu' : urgentSkuCount ? 'Hết hàng hoặc dưới định mức' : 'Không có mã cần nhập',
        deltaTone: 'warn',
        tone: urgentSkuCount ? 'amber' : 'sky',
        hint: 'Xem kho ›',
      }"
      @select="openReport('Tồn kho')"
    />
  </section>

  <section v-if="maySeeReports || maySeeCatalog" class="pos-bento-2"
    :class="{ 'dashboard-bento-single': !maySeeReports || !maySeeCatalog }" aria-label="Xu hướng và cơ cấu sản phẩm">
    <div v-if="maySeeReports" class="receipt-ticket" :class="{ 'period-flash': periodFlash }">
      <PosPanelHead
        title="Giá trị đơn hoàn thành 7 ngày"
        subtitle="Doanh thu thuần tiền hàng sau voucher · theo ngày giao xong (giờ Việt Nam)"
        :tagLabel="stats ? `Hôm nay • ${barDays[6]?.val || '0đ'}` : ''"
        tagTone="neon"
      />

      <svg
        v-if="stats"
        class="bar-chart-svg"
        id="revenueBarSvg"
        viewBox="0 0 420 165"
        width="100%"
        height="172"
        role="img"
        aria-label="Biểu đồ doanh thu 7 ngày qua"
      >
        <defs>
          <linearGradient id="posBarNeon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#4ADE80" />
            <stop offset="100%" stop-color="#4ADE80" stop-opacity="0.22" />
          </linearGradient>
          <linearGradient id="posBarPeak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FBBF24" />
            <stop offset="100%" stop-color="#FBBF24" stop-opacity="0.26" />
          </linearGradient>
        </defs>

        <line x1="22" y1="28" x2="402" y2="28" stroke="#2A3546" stroke-dasharray="3 3" />
        <line x1="22" y1="60" x2="402" y2="60" stroke="#2A3546" stroke-dasharray="3 3" />
        <line x1="22" y1="92" x2="402" y2="92" stroke="#2A3546" stroke-dasharray="3 3" />
        <line
          x1="22"
          y1="128"
          x2="402"
          y2="128"
          stroke="#3F4E66"
          stroke-width="1.5"
          stroke-dasharray="4 3"
        />

        <g
          v-for="(b, i) in barDays"
          :key="b.key"
          class="bar-col-group"
          :class="{ active: b.isPeak, 'bar-col-group--zero': b.height === 0 && !b.incomplete }"
          :data-day="b.day"
          :data-val="b.val"
          :data-bills="b.bills"
          :data-note="b.note"
          :aria-label="`${b.day}: ${b.val}, ${b.bills}. ${b.note}`"
          :tabindex="0"
          @focus="setBarHover(b.day, b.val, b.bills, b.note)"
          @blur="clearBarHover"
          @mouseenter="setBarHover(b.day, b.val, b.bills, b.note)"
          @mouseleave="clearBarHover"
        >
          <rect
            class="bar-hit-area"
            :x="barX(i) - 6"
            y="20"
            width="44"
            height="134"
            fill="transparent"
          />
          <rect
            v-if="b.height > 0"
            class="bar-rect"
            :x="barX(i)"
            :y="barY(b.height)"
            width="32"
            :height="b.height"
            rx="4"
            :fill="b.isPeak ? 'url(#posBarPeak)' : 'url(#posBarNeon)'"
            :stroke="b.isPeak ? '#FBBF24' : '#4ADE80'"
            :stroke-width="b.isPeak ? 1.5 : 1.2"
          />
          <rect
            v-else-if="!b.incomplete"
            class="bar-zero-tick"
            :x="barX(i)"
            y="126"
            width="32"
            height="2"
            rx="1"
            fill="#3F4E66"
          />
          <text
            class="val-txt"
            :x="barX(i) + 16"
            :y="barY(b.height) - 7"
            text-anchor="middle"
          >
            {{ b.val }}
          </text>
          <text :x="barX(i) + 16" :y="147" text-anchor="middle">{{ b.day }}</text>
        </g>
      </svg>

      <div v-if="stats" class="bar-hover-readout">
        <span>
          <b>{{ barHover?.day || barDays[6]?.day || "Hôm nay" }}</b
          >:{' '} <span>{{ barHover?.val || barDays[6]?.val || "0đ" }}</span> (
          <span>{{ barHover?.bills || barDays[6]?.bills || "0 đơn hoàn thành" }}</span>
          )
        </span>
        <span style="color: var(--text-dim)">{{
          barHover?.note || barDays[6]?.note || "Tổng giá trị đơn hoàn thành"
        }}</span>
      </div>
    </div>

    <!-- TỶ TRỌNG DANH MỤC -->
    <div v-if="maySeeCatalog" class="receipt-ticket" :class="{ 'period-flash': periodFlash }">
      <PosPanelHead
        title="Cơ cấu sản phẩm theo danh mục"
        subtitle="Tỷ lệ số sản phẩm đang kinh doanh theo danh mục"
        :tagLabel="catalogLoaded ? `${totalActiveCatalogCount} SKU • ${categoryBars.length} nhóm` : ''"
        tagTone="neon"
      />

      <div
        v-if="categoryBars.length"
        class="cat-bars-list"
        role="list"
        aria-label="Cơ cấu sản phẩm theo danh mục"
      >
        <div
          v-for="item in categoryBars"
          :key="item.key"
          class="cat-bar-row"
          :class="{ active: activeCategory === item.key }"
          role="listitem"
          tabindex="0"
          @mouseenter="setActiveCategory(item.key)"
          @mouseleave="clearActiveCategory"
          @focus="setActiveCategory(item.key)"
          @blur="clearActiveCategory"
        >
          <div class="cat-bar-meta">
            <span class="cat-dot" :style="{ background: item.color }"></span>
            <span class="cat-bar-name">{{ item.cat }}</span>
            <span class="cat-bar-stats mono">
              <span class="cat-bar-count">{{ item.count }} SKU</span>
              <span class="cat-bar-pct">{{ item.pct }}</span>
            </span>
          </div>
          <div class="cat-bar-track" aria-hidden="true">
            <div
              class="cat-bar-fill"
              :style="{ width: `${item.pctNum}%`, background: item.color }"
            ></div>
          </div>
        </div>
      </div>
      <div v-else-if="catalogLoaded" class="cat-bars-empty">
        Chưa có dữ liệu sản phẩm đang kinh doanh.
      </div>
    </div>
  </section>

</template>

<style scoped>
.pos-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin-bottom: 4px;
}

.pos-bento-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin-bottom: 4px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-wrap: wrap;
}

.panel-head h2 {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--text-ink);
  letter-spacing: 0.02em;
}

.panel-head p {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-dim);
}

.bar-chart-svg {
  width: 100%;
  height: auto;
  max-height: 190px;
  display: block;
}

.bar-chart-svg text {
  font-family: var(--font-mono);
  fill: var(--text-sub);
  font-size: var(--fs-2xs);
  font-weight: 700;
}

.bar-chart-svg .val-txt {
  fill: var(--text-ink);
  font-size: var(--fs-2xs);
  font-weight: 800;
}

.bar-col-group {
  cursor: pointer;
  transition: opacity 0.14s ease;
}

.bar-col-group--zero .val-txt {
  fill: var(--text-dim);
  font-weight: 700;
}

.bar-col-group rect.bar-rect {
  transition: filter 0.14s ease, stroke-width 0.14s ease;
}

.bar-col-group:hover rect.bar-rect,
.bar-col-group:focus-visible rect.bar-rect,
.bar-col-group.active rect.bar-rect {
  stroke-width: 2;
  filter: brightness(1.18);
}

.bar-col-group:hover rect.bar-zero-tick,
.bar-col-group:focus-visible rect.bar-zero-tick {
  fill: var(--neon);
}

.bar-hover-readout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: rgba(9, 12, 16, 0.72);
  border: 1px dashed var(--line-bright);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--text-sub);
  flex-wrap: wrap;
}

.bar-hover-readout b {
  color: var(--neon);
  font-weight: 800;
}

.cat-bars-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.cat-bar-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--surface-pos);
  border: 1px dashed var(--line-crisp);
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.cat-bar-row:hover,
.cat-bar-row:focus-visible,
.cat-bar-row.active {
  background: var(--surface-elev);
  border-color: var(--neon);
  outline: none;
}

.cat-bar-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cat-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex-shrink: 0;
}

.cat-bar-name {
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cat-bar-stats {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.cat-bar-count {
  color: var(--text-dim);
  font-weight: 600;
}

.cat-bar-pct {
  color: var(--text-ink);
  font-weight: 800;
  min-width: 34px;
  text-align: right;
}

.cat-bar-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(9, 12, 16, 0.72);
  border: 1px solid var(--line-crisp);
  overflow: hidden;
}

.cat-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.22s ease;
}

.cat-bars-empty {
  padding: 20px 12px;
  text-align: center;
  font-size: var(--fs-xs);
  color: var(--text-dim);
  border: 1px dashed var(--line-crisp);
  border-radius: 8px;
}

.pos-table-wrap {
  width: 100%;
  overflow-x: auto;
}

.pos-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}

.pos-table th {
  text-align: left;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  text-transform: uppercase;
  padding: 0 10px 10px;
  border-bottom: 1.5px dashed var(--line-crisp);
  white-space: nowrap;
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}

.pos-table td {
  padding: 11px 10px;
  border-bottom: 1px dashed var(--line-crisp);
  color: var(--text-sub);
  font-weight: 600;
  vertical-align: middle;
}

.pos-table tbody tr {
  cursor: pointer;
  transition: background-color 0.14s ease;
}

.pos-table tbody tr:hover {
  background: rgba(74, 222, 128, 0.04);
}

.prod-box {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  max-width: 230px;
}
.prod-box > div:last-child {
  min-width: 0;
  flex: 1 1 auto;
}

.prod-title {
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prod-meta {
  font-size: var(--fs-xs);
  color: var(--text-dim);
  white-space: nowrap;
}

.stock-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.stock-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 6px;
  border-bottom: 1px dashed var(--line-crisp);
}

.stock-row:last-child {
  border-bottom: none;
}

.stock-main {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.stock-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.stock-top b {
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stock-right {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.stock-sug {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--neon);
}

.stock-qty {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--surface-pill);
  border: 1px dashed var(--line-bright);
  color: var(--text-ink);
}

.stock-meter {
  height: 7px;
  border-radius: 4px;
  background: var(--bg-pos);
  border: 1px dashed var(--line-crisp);
  overflow: hidden;
}

.stock-fill {
  height: 100%;
  border-radius: 3px;
}

.pos-admin-pill {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 11px 4px 5px;
  border-radius: 9px;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
}

.pos-admin-avatar {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--surface-pill);
  border: 1px solid var(--line-neon);
  color: var(--neon);
  font-family: var(--font-mono);
  font-weight: 800;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pos-admin-meta {
  line-height: 1.2;
}

.pos-admin-meta b {
  display: block;
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
}

.pos-admin-meta small {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}

.pos-status-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border-radius: 8px;
  background: var(--neon-soft);
  border: 1.5px dashed var(--line-neon);
  color: var(--neon);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  white-space: nowrap;
}

.pos-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--neon);
}

/* ---- Time-limited period-change feedback ---- */
.period-flash {
  animation: periodFlash 0.6s ease;
}

@keyframes periodFlash {
  0% {
    box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.4);
  }
  40% {
    box-shadow: 0 0 0 4px rgba(74, 222, 128, 0.22);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(74, 222, 128, 0);
  }
}

@media (max-width: 860px) {
  .pos-bento-2 {
    gap: 12px;
  }
  .cat-bar-row {
    min-height: 44px;
    padding: 9px 10px;
  }
  .stock-row {
    min-height: 48px;
    padding: 12px 4px;
  }

}

/* Mobile breakpoints */
@media (max-width: 980px) {
  .pos-kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .pos-bento-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

.mobile-orders-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-dash-order-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--neon);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
}
.m-dash-order-card--amber {
  border-left-color: var(--amber);
}
.m-dash-order-card--coral {
  border-left-color: var(--coral);
}
.m-dash-order-card--sky {
  border-left-color: var(--sky);
}
.m-dash-order-top,
.m-dash-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.m-dash-order-id {
  font-weight: 800;
  color: var(--text-ink);
  min-width: 0;
  overflow-wrap: anywhere;
}
.m-dash-order-prod {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.m-dash-order-prod-meta {
  min-width: 0;
  flex: 1 1 auto;
}
.m-dash-order-title {
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
  overflow-wrap: anywhere;
}
.m-dash-order-foot {
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
}
.m-dash-order-total {
  font-weight: 800;
  color: var(--neon);
}
.m-dash-order-foot .act-btn {
  min-height: 44px;
  min-width: 84px;
}

@media (max-width: 860px) {
  .pos-status-chip,
  .pos-admin-pill .pos-admin-meta {
    display: none;
  }
  .pos-kpis {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 10px;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .pos-kpis::-webkit-scrollbar {
    display: none;
  }
  .pos-kpis .receipt-ticket {
    flex: 0 0 74%;
    scroll-snap-align: start;
  }
  #ordersSection .pos-table-wrap {
    display: none;
  }
  #ordersSection .mobile-orders-list {
    display: flex;
  }
  .recent-orders-footer .act-btn {
    min-height: 44px;
  }
}

.pos-bento-grow {
  flex: 1 1 auto;
  min-height: 0;
  grid-auto-rows: minmax(0, 1fr);
}

@media (max-width: 520px) {
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
  }
  .bar-hover-readout {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}

.pos-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 0;
}
.skeleton-line {
  height: 10px;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
.skeleton-block {
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}

.pos-error {
  background: rgba(255, 107, 87, 0.11);
  border-left: 4px solid var(--coral);
  border-radius: 8px;
  padding: 11px 14px;
  color: var(--coral);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  margin: 0 0 14px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}

.pos-bento-grow {
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  min-width: 0;
}
.pos-bento-grow > .receipt-ticket {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
#ordersSection .dashboard-scroll,
#stockSection .dashboard-scroll {
  max-height: clamp(240px, 40vh, 440px);
  min-height: 0;
  min-width: 0;
  max-width: 100%;
  overflow: auto !important;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
#ordersSection .pos-table {
  width: 100%;
  min-width: 0;
}
#ordersSection .pos-table th,
#ordersSection .pos-table td {
  padding: 9px 6px;
}
#ordersSection .dash-cust-cell {
  max-width: 96px;
  overflow-wrap: anywhere;
}
#ordersSection .prod-box {
  max-width: 155px;
  gap: 8px;
}

@media (max-width: 1360px) {
  #ordersSection .pos-table th,
  #ordersSection .pos-table td {
    padding: 8px 4px;
  }
  #ordersSection .dash-cust-cell {
    max-width: 84px;
  }
  #ordersSection .prod-box {
    max-width: 130px;
    gap: 6px;
  }
}
#stockSection .stock-main {
  min-width: 0;
  flex: 1;
}
#stockSection .stock-top {
  flex-wrap: wrap;
  gap: 6px;
}
#stockSection .stock-top b {
  overflow-wrap: anywhere;
  min-width: 0;
}
@media (max-width: 1180px) {
  .pos-bento-grow {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Keep the card header outside the scrollport; constrain the actual list. */
.pos-bento-grow {
  align-items: start;
}
#ordersSection,
#stockSection {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  max-width: 100%;
}
#ordersSection > :not(.dashboard-scroll),
#stockSection > :not(.dashboard-scroll) {
  flex-shrink: 0;
}
#ordersSection .dashboard-scroll,
#stockSection .dashboard-scroll {
  display: block;
  flex: 0 1 auto;
  width: 100%;
  box-sizing: border-box;
  max-height: clamp(200px, 36vh, 380px);
  max-height: clamp(200px, 36dvh, 380px);
  overflow-y: auto !important;
  overflow-x: auto !important;
  overscroll-behavior: auto;
  touch-action: pan-x pan-y;
  scrollbar-gutter: stable;
  scrollbar-color: var(--line-bright) transparent;
}
#ordersSection .pos-table thead {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--surface-pos);
}
#stockSection .stock-row {
  flex-shrink: 0;
}
#ordersTable thead { position: sticky; top: 0; z-index: 1; background: var(--surface-pos); }
.stock-row:disabled { cursor: default; }
#ordersSection .dashboard-scroll:focus-visible,
#stockSection .dashboard-scroll:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: -2px;
}
@media (max-width: 980px) {
  .pos-bento-grow {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 860px) {
  #ordersSection .dashboard-scroll,
  #stockSection .dashboard-scroll {
    max-height: 320px;
    max-height: min(320px, 55dvh);
  }
}

#ordersSection .pos-table {
  width: 100%;
  min-width: 0;
}
#ordersSection .pos-table th {
  padding-top: 10px;
}
#ordersSection .pos-table tbody tr:last-child td {
  border-bottom: 0;
}
.pos-bento-grow {
  flex: 0 0 auto;
  min-height: auto;
  grid-auto-rows: auto;
  gap: 14px;
  align-items: stretch;
}
#ordersSection,
#stockSection {
  min-height: auto;
}
#ordersSection .dashboard-scroll,
#stockSection .dashboard-scroll {
  flex: 1 1 auto;
  min-height: 240px;
  max-height: clamp(260px, 42dvh, 420px);
}
.recent-orders-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px dashed var(--line-crisp);
  color: var(--text-sub);
  font-size: var(--fs-xs);
}
.recent-orders-footer .act-btn {
  white-space: normal;
}
.recent-empty {
  text-align: center;
  padding: 24px !important;
  color: var(--text-dim);
}
@media (max-width: 860px) {
  .pos-bento-grow {
    gap: 10px;
  }
  #ordersSection .dashboard-scroll,
  #stockSection .dashboard-scroll {
    min-height: 0;
    max-height: 360px;
  }
  #ordersSection .pos-table-wrap.dashboard-scroll {
    display: none;
  }
  #ordersSection .mobile-orders-list {
    display: flex;
  }
}
/* Role-scoped sections use the full row when there is only one authorized panel. */
.dashboard-bento-single { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 861px) {
  .dashboard-kpis-without-stock { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

/* Prioritize the operational work queue; charts can continue below the fold. */
.dashboard-operations {
  align-items: start;
}
.dashboard-operations > .receipt-ticket {
  padding: 12px;
}
.dashboard-operations #ordersSection .dashboard-scroll,
.dashboard-operations #stockSection .dashboard-scroll {
  min-height: 0;
  max-height: clamp(214px, 35dvh, 340px);
}
.stock-row {
  width: 100%;
  min-height: 44px;
  text-align: left;
  background: transparent;
  border: 0;
  border-bottom: 1px dashed var(--line-crisp);
  border-radius: 4px;
}
.stock-row:hover, .stock-row:focus-visible {
  background: var(--surface-elev);
}
.stock-row:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: -2px;
}
.stock-main, .stock-meter, .stock-fill { display: block; }
@media (max-width: 860px) {
  .dashboard-operations > .receipt-ticket { padding: 10px; }
  .dashboard-operations #ordersSection .mobile-orders-list {
    max-height: min(320px, 40dvh);
    overflow-y: auto;
    overscroll-behavior: auto;
    scrollbar-width: thin;
  }
}
</style>
