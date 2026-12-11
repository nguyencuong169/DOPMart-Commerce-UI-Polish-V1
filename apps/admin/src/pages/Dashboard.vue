<script setup lang="ts">
import { watchEffect } from "vue";
import { ref, onMounted, computed } from "vue";
import { useRouter } from "vue-router";
import { adminRequest } from "../auth";
import { useAdmin } from "../store";
import { money } from "../domain";
import { useToast } from "../composables/useToast";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosActGroup from "../components/common/PosActGroup.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import PosStockInModal from "../components/common/PosStockInModal.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import type { ProductSkuItem } from "../types/admin";
import { resolveAdminProductImageUrl } from "../utils/productImage";
function normalizeOrderProductName(value: string): string {
  return value
    .trim()
    .replace(/\s*[x×]\s*\d+$/i, "")
    .toLocaleLowerCase("vi");
}

function getOrderProductItems(value: string): Array<{ name: string; images: string[] }> {
  return value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const normalized = normalizeOrderProductName(name);
      const product = catalog.products.find(
        (item) => item.name.trim().toLocaleLowerCase("vi") === normalized
      );
      if (product)
        return {
          name,
          images: [resolveAdminProductImageUrl(product.imagePath)].filter(Boolean),
        };
      const combo = catalog.combos.find(
        (item) => item.name.trim().toLocaleLowerCase("vi") === normalized
      );
      const images = combo
        ? combo.items
            .map(
              (line) =>
                catalog.products.find((item) => item.id === line.productId)?.imagePath
            )
            .map(resolveAdminProductImageUrl)
            .filter(Boolean)
            .slice(0, 4)
        : [];
      return { name, images };
    });
}

const catalog = useAdmin();
const router = useRouter();
const { showToast } = useToast();

const stats = ref<{
  products: number;
  customers: number;
  orders: number;
  completedOrders: number;
  completedOrderRevenue: number;
  completedOrderSubtotal?: number;
  completedOrderMerchandiseDiscount?: number;
  completedOrderNetMerchandiseRevenue?: number;
  completedOrderShippingCollected?: number;
  completedOrderCogs: number;
  completedOrderCostComplete: boolean;
  completedOrderGrossProfitBeforeVoucher: number | null;
  completedOrderNetProfit?: number | null;
  dailyCompletedOrders: { createdAt: string; total: number; netMerchandiseRevenue?: number }[];
} | null>(null);
const error = ref("");
const loading = ref(false);
const catalogLoaded = ref(false);

type RealOrder = {
  id: string;
  status: string;
  subtotal?: number;
  shippingFee?: number;
  discount?: number;
  merchandiseDiscount?: number;
  shippingDiscount?: number;
  promotionCode?: string | null;
  total: number;
  recipient: string;
  createdAt: string;
  items: { productId: string; productNameAtSale?: string | null; quantity: number; unitPrice: number }[];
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

const stockInModalOpen = ref<boolean>(false);
const preselectProductId = ref<string>("");

const selectedOrder = ref<RealOrder | null>(null);
const detailPanelOpen = ref(false);

function openOrderDetail(o: { id: string }) {
  const real = realOrders.value.find((r) => r.id === o.id) || null;
  if (real) {
    selectedOrder.value = real;
    detailPanelOpen.value = true;
    showToast("Đang mở chi tiết đơn hàng...", "neon", 1800);
  }
}

function closeOrderDetail() {
  detailPanelOpen.value = false;
  selectedOrder.value = null;
}

function printDashboardReceipt() {
  if (!selectedOrder.value || !detailPanelOpen.value) return;
  window.print();
}

function openReport(kpi: string) {
  if (kpi === "Doanh thu") {
    router.push("/orders");
    showToast("Mở danh sách đơn hàng để đối chiếu doanh thu", "neon", 1800);
  } else if (kpi === "Đơn hàng") {
    router.push("/orders");
    showToast("Báo cáo đơn hàng mới", "sky", 1800);
  } else {
    router.push("/inventory");
    showToast("Báo cáo tồn kho thấp", "amber", 1800);
  }
}

function openStockInModal(productId?: string) {
  preselectProductId.value = productId ?? "";
  stockInModalOpen.value = true;
}

const barHover = ref<{
  day: string;
  val: string;
  bills: string;
  note: string;
} | null>(null);
const donutHover = ref<{ cat: string; pct: string } | null>(null);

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

type PeriodKey = "today" | "week" | "month";

const activePeriod = ref<PeriodKey>("today");

const periodLabels = ref<Record<PeriodKey, string>>({
  today: "Hôm nay",
  week: "7 ngày",
  month: "Tháng này",
});

const periods: PeriodKey[] = ["today", "week", "month"];

const periodFlash = ref(false);
let periodFlashTimer: ReturnType<typeof setTimeout> | null = null;

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function selectedDateRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (activePeriod.value === "week") start.setDate(start.getDate() - 6);
  if (activePeriod.value === "month") start.setDate(1);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

async function loadDashboardStats() {
  const { from, to } = selectedDateRange();
  const chartStart = new Date();
  chartStart.setHours(0, 0, 0, 0);
  chartStart.setDate(chartStart.getDate() - 6);
  const chartEnd = new Date();
  chartEnd.setHours(0, 0, 0, 0);
  chartEnd.setDate(chartEnd.getDate() + 1);
  stats.value = await adminRequest(
    `/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(
      to
    )}&chartFrom=${encodeURIComponent(
      chartStart.toISOString()
    )}&chartTo=${encodeURIComponent(chartEnd.toISOString())}`
  );
}

function setPeriod(period: string): void {
  if (!["today", "week", "month"].includes(period)) return;
  activePeriod.value = period as PeriodKey;
  stats.value = null;
  periodFlash.value = true;
  if (periodFlashTimer) clearTimeout(periodFlashTimer);
  periodFlashTimer = setTimeout(() => {
    periodFlash.value = false;
  }, 700);
  loadDashboardStats().catch(() => {
    error.value = "Không tải được thống kê theo kỳ đã chọn. Vui lòng thử lại.";
  });
}

const periodOrders = computed(() =>
  realOrders.value.filter((o) => {
    const date = new Date(o.createdAt);
    const now = new Date();
    if (activePeriod.value === "today") return dateKey(date) === dateKey(now);
    if (activePeriod.value === "week") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      return date >= start && date <= now;
    }
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  })
);

async function refreshDashboard() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    await Promise.all([
      loadDashboardStats(),
      catalog.load().then(() => {
        catalogLoaded.value = true;
      }),
      catalog.loadCombos(),
      adminRequest<RealOrder[]>("/orders").then((orders) => {
        realOrders.value = orders;
      }),
    ]);
  } catch {
    error.value = "Không thể làm mới đầy đủ dữ liệu tổng quan. Vui lòng thử lại.";
  } finally {
    loading.value = false;
  }
}

// Provide header actions for AdminShell
const shellActions = provideHeaderActions();
watchEffect(() =>
  shellActions.setActions([
    {
      type: "period-group",
      periods: periods.map((p) => ({ label: periodLabels.value[p], value: p })),
      activeValue: activePeriod.value,
      onChange: setPeriod,
    },
    {
      type: "button",
      label: "↻ Làm mới",
      variant: "filter",
      onClick: refreshDashboard,
    },
    {
      type: "button",
      label: `+ Nhập kho ${urgentSkuCount.value} mã`,
      variant: "primary",
      onClick: () => openStockInModal(),
    },
  ])
);

onMounted(async () => {
  loading.value = true;
  error.value = "";
  try {
    await loadDashboardStats();
  } catch {
    error.value = "Không tải được thống kê tổng quan. Kiểm tra kết nối và thử lại.";
  }
  try {
    await catalog.load();
    await catalog.loadCombos();
    catalogLoaded.value = true;
  } catch {
    catalogLoaded.value = false;
    error.value =
      error.value ||
      "Không tải được dữ liệu sản phẩm & kho. Kiểm tra kết nối và thử lại.";
  }
  try {
    realOrders.value = await adminRequest<RealOrder[]>("/orders");
  } catch {
    error.value =
      error.value || "Không tải được danh sách đơn hàng. Kiểm tra kết nối và thử lại.";
  } finally {
    loading.value = false;
  }
});

const revenueToday = computed(() =>
  stats.value ? (stats.value.completedOrderNetMerchandiseRevenue ?? stats.value.completedOrderRevenue) : null
);
const ordersToday = computed(() => stats.value?.orders ?? null);

function formatVnd(amount: number): string {
  return money(amount);
}

function formatVndShort(amount: number): string {
  const s = new Intl.NumberFormat("vi-VN").format(amount);
  return `${s}đ`;
}

function weekdayLabel(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  const wd = d.getDay();
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[wd];
}

function setBarHover(day: string, val: string, bills: string, note: string) {
  barHover.value = { day, val, bills, note };
}

function clearBarHover() {
  barHover.value = null;
}

function setDonutHover(cat: string, pct: string) {
  donutHover.value = { cat, pct };
}

function clearDonutHover() {
  donutHover.value = null;
}

// Bar chart data from real orders grouped by day (7 days)
const barDays = computed(() => {
  const byDay = new Map<string, { total: number; count: number }>();
  (stats.value?.dailyCompletedOrders ?? []).forEach((o) => {
    const key = dateKey(new Date(o.createdAt));
    const item = byDay.get(key) ?? { total: 0, count: 0 };
    item.total += o.netMerchandiseRevenue ?? o.total;
    item.count += 1;
    byDay.set(key, item);
  });
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 6 + index
    );
    const key = dateKey(date);
    return { key, ...(byDay.get(key) ?? { total: 0, count: 0 }) };
  });
  const maxTotal = Math.max(...days.map((day) => day.total), 1);
  const peak = Math.max(...days.map((day) => day.total));
  return days.map((day) => ({
    key: day.key,
    day: weekdayLabel(day.key),
    val: formatVndShort(day.total),
    valNum: day.total,
    bills: `${day.count} đơn hoàn thành`,
    note: day.total > 0 && day.total === peak ? "Giá trị cao nhất" : "Giá trị trong ngày",
    height: 44 + (day.total / maxTotal) * 60,
    isPeak: day.total > 0 && day.total === peak,
  }));
});

const barX = (i: number) => 34 + i * 54;
const barY = (h: number) => 84 - (h - 44);

// Donut segments from catalog categories (6 design categories)
const categoryMap: Record<string, { label: string; color: string; order: number }> = {
  drinks: { label: "Đồ uống", color: "var(--cat-drink)", order: 0 },
  snacks: { label: "Snack", color: "var(--cat-snack)", order: 1 },
  noodles: { label: "Mì & ăn liền", color: "var(--cat-noodle)", order: 2 },
  candy: { label: "Bánh kẹo", color: "var(--cat-sweet)", order: 3 },
  dry: { label: "Đồ khô", color: "var(--cat-dry)", order: 4 },
  combo: { label: "Combo", color: "var(--cat-combo)", order: 5 },
};

const donutSegs = computed(() => {
  if (!catalogLoaded.value) return [];
  const counts: Record<string, number> = {};
  catalog.products
    .filter((p) => p.active)
    .forEach((p) => {
      if (categoryMap[p.category]) {
        counts[p.category] = (counts[p.category] || 0) + 1;
      }
    });
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const C = 2 * Math.PI * 68;
  let offset = 0;
  return Object.entries(categoryMap)
    .filter(([k]) => counts[k])
    .sort((a, b) => a[1].order - b[1].order)
    .map(([k, m]) => {
      const cnt = counts[k];
      const pct = Math.round((cnt / total) * 100);
      const dash = (pct / 100) * C;
      const gap = C - dash;
      const seg = {
        cat: m.label,
        pct: `${pct}%`,
        color: m.color,
        dash,
        gap,
        offset: -offset,
      };
      offset += dash;
      return seg;
    });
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
          return p ? p.name : i.productId;
        })
        .join(", ");
      return {
        id: o.id,
        customer: o.recipient || "Khách lẻ",
        products: prodNames || "Sản phẩm",
        total: o.total,
        status,
        statusLabel: statusLabelMap.value[status],
      };
    })
);

function productName(productId: string): string {
  const p = catalog.products.find((pp) => pp.id === productId);
  return p ? p.name : productId;
}

function mappedOrderStatus(o: RealOrder): OrderStatus {
  return realStatusToDashboard[o.status] || "wait";
}

const lowStockProducts = computed(() =>
  catalogLoaded.value
    ? catalog.products
        .filter((p) => p.active && p.stock < p.target)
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

const statusLabelMap = ref<Record<OrderStatus, string>>({
  done: "Đã giao",
  go: "Đang giao",
  wait: "Chờ duyệt",
  cancel: "Đã hủy",
});

function receiptFootStatusText(status: string): string {
  if (status === "completed") return "Đã thanh toán & hoàn tất hóa đơn";
  if (status === "cancelled") return "Đơn hàng đã hủy";
  return "Chờ xác nhận / thanh toán COD khi nhận hàng";
}
</script>

<template>
  <PosSkeleton v-if="loading" :lines="3" :blocks="2" />
  <PosError v-if="error" :message="error" tone="coral" />

  <!-- THANH CẦN XỬ LÝ NGAY -->
  <PosAlertBar
    v-if="urgentSkuCount > 0"
    tone="coral"
    :message="`Cần xử lý ngay: ${kpiOutVal > 0 ? kpiOutVal + ' mã hết hàng' : ''} ${
      kpiLowVal > 0 ? kpiLowVal + ' mã tồn kho thấp' : ''
    } cần bổ sung.`"
  >
    <template #actions>
      <PosActGroup
        :buttons="[
          {
            label: 'Quản lý đơn hàng',
            tone: 'primary',
            handler: () => router.push('/orders'),
          },
          { label: 'Lập phiếu nhập', tone: 'ghost' },
        ]"
        @click="
          (btn) => {
            if (btn.label === 'Lập phiếu nhập') router.push('/receipts');
            if (btn.label === 'Quản lý đơn hàng') router.push('/orders');
          }
        "
      />
    </template>
  </PosAlertBar>

  <!-- 3 KPI TICKETS (1 DÒNG) -->
  <section class="pos-kpis" aria-label="Chỉ số vận hành">
    <KpiTicketCard
      :item="{
        id: 'rev',
        code: 'KPI_01 // REV',
        tag: 'CATALOG',
        label:
          activePeriod === 'today'
            ? 'Doanh thu thuần đơn hoàn thành hôm nay'
            : activePeriod === 'week'
            ? 'Doanh thu thuần đơn hoàn thành 7 ngày'
            : 'Doanh thu thuần đơn hoàn thành tháng này',
        value: revenueToday === null ? '—' : formatVnd(revenueToday),
        delta: stats?.completedOrderCostComplete
          ? 'LÃI GỘP SAU VOUCHER: ' +
            formatVnd(stats.completedOrderNetProfit ?? stats.completedOrderGrossProfitBeforeVoucher ?? 0) +
            ((revenueToday ?? 0) > 0
              ? ' (' +
                Math.round(
                  ((stats.completedOrderNetProfit ?? stats.completedOrderGrossProfitBeforeVoucher ?? 0) /
                    (revenueToday || 1)) *
                    1000
                ) /
                  10 +
                '%)'
              : '')
          : 'CHƯA ĐỦ DỮ LIỆU GIÁ VỐN',
        deltaTone:
          stats?.completedOrderCostComplete &&
          (stats.completedOrderNetProfit ?? stats.completedOrderGrossProfitBeforeVoucher ?? 0) < 0
            ? 'coral'
            : 'sky',
        tone: 'neon',
        hint: 'Chi tiết ›',
      }"
      @click="openReport('Doanh thu')"
    />
    <KpiTicketCard
      :item="{
        id: 'bills',
        code: 'KPI_02 // BILLS',
        tag: 'LIVE',
        label:
          activePeriod === 'today'
            ? 'Đơn phát sinh hôm nay'
            : activePeriod === 'week'
            ? 'Đơn phát sinh 7 ngày'
            : 'Đơn phát sinh tháng này',
        value: ordersToday === null ? '—' : ordersToday + ' đơn',
        delta: stats ? stats.completedOrders + ' đơn hoàn thành' : 'CHƯA CÓ DỮ LIỆU',
        deltaTone: 'sky',
        tone: 'sky',
        hint: 'Chi tiết ›',
      }"
      @click="openReport('Đơn hàng')"
    />
    <KpiTicketCard
      :item="{
        id: 'stock',
        code: 'KPI_03 // SKU_STOCK',
        tag: 'REPLENISH',
        label: 'Sản phẩm sắp hết',
        value: catalogLoaded ? urgentSkuCount + ' mã' : '—',
        delta: catalogLoaded ? 'NHẬP NGAY' : 'CHƯA CÓ DỮ LIỆU',
        deltaTone: 'warn',
        tone: 'amber',
        hint: 'Xem kho ›',
      }"
      @click="openReport('Tồn kho')"
    />
  </section>

  <!-- HÀNG 2: BIỂU ĐỒ DOANH THU 7 NGÀY & TỶ TRỌNG DANH MỤC -->
  <section class="pos-bento-2">
    <div class="receipt-ticket" :class="{ 'period-flash': periodFlash }">
      <PosPanelHead
        title="[GIA_TRI_DON_HOAN_THANH_7_NGAY]"
        subtitle="Doanh thu thuần sau khuyến mãi · miễn phí giao nội bộ · đủ 7 ngày"
        :tagLabel="`Hôm nay • ${barDays[6]?.val || '0đ'}`"
        tagTone="neon"
      />

      <svg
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
          :class="{ active: b.isPeak }"
          :data-day="b.day"
          :data-val="b.val"
          :data-bills="b.bills"
          :data-note="b.note"
          :tabindex="0"
          @focus="setBarHover(b.day, b.val, b.bills, b.note)"
          @blur="clearBarHover"
          @mouseenter="setBarHover(b.day, b.val, b.bills, b.note)"
          @mouseleave="clearBarHover"
        >
          <rect
            :x="barX(i)"
            :y="barY(b.height)"
            width="32"
            :height="b.height"
            rx="4"
            :fill="b.isPeak ? 'url(#posBarPeak)' : 'url(#posBarNeon)'"
            :stroke="b.isPeak ? '#FBBF24' : '#4ADE80'"
            :stroke-width="b.isPeak ? 1.5 : 1.2"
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

      <div class="bar-hover-readout">
        <span>
          <b>{{ barHover?.day || barDays[6]?.day || "Hôm nay" }}</b
          >:{' '} <span>{{ barHover?.val || barDays[6]?.val || "0đ" }}</span> (
          <span>{{ barHover?.bills || barDays[6]?.bills || "0 đơn hoàn thành" }}</span>
          )
        </span>
        <span style="color: var(--text-dim)">{{
          barHover?.note || "Tổng giá trị đơn hoàn thành"
        }}</span>
      </div>
    </div>

    <!-- TỶ TRỌNG DANH MỤC -->
    <div class="receipt-ticket" :class="{ 'period-flash': periodFlash }">
      <PosPanelHead
        title="[CO_CAU_SAN_PHAM_THEO_DANH_MUC]"
        subtitle="Tỷ lệ số sản phẩm đang kinh doanh theo danh mục"
        :tagLabel="`${donutSegs[0]?.pct || '0%'} cơ cấu`"
        tagTone="neon"
      />

      <div class="donut-split-2-1">
        <div class="donut-stage">
          <svg
            class="donut-ring-svg"
            viewBox="0 0 180 180"
            role="img"
            aria-label="Biểu đồ cơ cấu sản phẩm theo danh mục"
          >
            <circle
              cx="90"
              cy="90"
              r="68"
              fill="none"
              stroke="#182130"
              stroke-width="20"
              stroke-dasharray="4 3"
            />
            <g transform="rotate(-90 90 90)">
              <circle
                v-for="s in donutSegs"
                :key="s.cat"
                class="seg"
                :data-cat="s.cat"
                :data-pct="s.pct"
                cx="90"
                cy="90"
                r="68"
                fill="none"
                :stroke="s.color"
                stroke-width="20"
                :stroke-dasharray="s.dash.toFixed(1) + ' ' + s.gap.toFixed(1)"
                :stroke-dashoffset="s.offset.toFixed(1)"
                :tabindex="0"
                @focus="setDonutHover(s.cat, s.pct)"
                @blur="clearDonutHover"
                @mouseenter="setDonutHover(s.cat, s.pct)"
                @mouseleave="clearDonutHover"
              />
            </g>
          </svg>

          <div class="donut-center-readout">
            <div class="donut-center-pct">
              {{ donutHover?.pct || donutSegs[0]?.pct || "32%" }}
            </div>
            <div class="donut-center-name">
              {{ donutHover?.cat || donutSegs[0]?.cat || "Đồ uống" }}
            </div>
            <div class="donut-center-sub">{{ donutSegs.length }} NHÓM</div>
          </div>
        </div>

        <div class="cat-chip-grid">
          <button
            v-for="s in donutSegs"
            :key="s.cat"
            type="button"
            class="cat-chip"
            :class="{ active: donutHover?.cat === s.cat }"
            data-cat="s.cat"
            data-pct="s.pct"
            @mouseenter="setDonutHover(s.cat, s.pct)"
            @mouseleave="clearDonutHover"
          >
            <span class="cat-dot" :style="{ background: s.color }"></span>
            <span class="cat-chip-name">{{ s.cat }}</span>
            <span class="cat-chip-pct">{{ s.pct }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>

  <!-- HÀNG 3: ĐƠN HÀNG GẦN ĐÂY & SẢN PHẨM / KHO HÀNG CẦN NHẬP -->
  <section class="pos-bento-2 pos-bento-grow">
    <div class="receipt-ticket" id="ordersSection">
      <PosPanelHead title="[DON_HANG_GAN_DAY]" subtitle="10 đơn hàng mới nhất" />
      <div
        class="pos-table-wrap dashboard-scroll"
        tabindex="0"
        role="region"
        aria-label="Đơn hàng gần đây"
      >
        <table class="pos-table" id="ordersTable">
          <thead style="position: sticky; top: 0">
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
            <tr v-if="!allRealOrders.length">
              <td colspan="6" class="recent-empty">Chưa có đơn hàng.</td>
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
                  <template
                    v-for="item in getOrderProductItems(o.products).slice(0, 1)"
                    :key="item.name"
                  >
                    <div
                      v-if="item.images.length"
                      class="prod-thumb"
                      :class="{ 'prod-thumb--combo': item.images.length > 1 }"
                    >
                      <img
                        v-for="(src, index) in item.images"
                        :key="index"
                        width="36"
                        height="36"
                        :src="src"
                        :alt="item.name"
                      />
                    </div>
                  </template>
                  <div>
                    <div class="prod-title">{{ o.products }}</div>
                    <div class="prod-meta">
                      {{ o.products.split(",").length }} sản phẩm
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
                  :label="statusLabelMap[o.status]"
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
        <div v-if="!allRealOrders.length" class="recent-empty">Chưa có đơn hàng.</div>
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
              :label="statusLabelMap[o.status]"
              :tone="statusTone[o.status]"
            />
          </div>
          <div class="m-dash-order-prod">
            <div
              v-if="getOrderProductItems(o.products)[0]?.images.length"
              class="prod-thumb"
              :class="{
                'prod-thumb--combo':
                  getOrderProductItems(o.products)[0].images.length > 1,
              }"
            >
              <img
                v-for="(src, index) in getOrderProductItems(o.products)[0].images"
                :key="index"
                width="44"
                height="44"
                :src="src"
                :alt="o.products"
              />
            </div>
            <div class="m-dash-order-prod-meta">
              <div class="m-dash-order-title">{{ o.products }}</div>
              <div class="prod-meta">{{ o.products.split(",").length }} sản phẩm</div>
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
        <span>{{ allRealOrders.length }} đơn gần nhất</span
        ><button type="button" class="act-btn" @click="router.push('/orders')">
          Xem tất cả đơn hàng ›
        </button>
      </div>
    </div>

    <div class="receipt-ticket" id="stockSection">
      <PosPanelHead
        title="[TON_KHO_CAN_NHAP]"
        subtitle="Danh sách sản phẩm cần nhập kho"
        :tagLabel="urgentSkuCount + ' mã'"
        tagTone="amber"
      />

      <div
        v-if="lowStockProducts.length > 0"
        class="stock-list dashboard-scroll"
        tabindex="0"
        role="region"
        aria-label="Tồn kho cần nhập"
      >
        <div
          v-for="p in lowStockProducts"
          :key="p.id"
          class="stock-row"
          @click="openStockInModal(p.id)"
        >
          <div class="stock-main">
            <div class="stock-top">
              <b>{{ p.name }}</b>
              <div class="stock-right">
                <span class="stock-sug"
                  >+{{ Math.max(1, p.target - p.stock) }} {{ p.unit }}</span
                >
                <span class="stock-qty"
                  >{{ p.stock }} /
                  {{ p.target }}
                  {{ p.unit }}</span
                >
              </div>
            </div>
            <div class="stock-meter">
              <div
                class="stock-fill"
                :style="{
                  width: Math.min(100, Math.round((p.stock / p.target) * 100)) + '%',
                  background: p.stock < p.target / 2 ? 'var(--coral)' : 'var(--amber)',
                }"
              />
            </div>
          </div>
        </div>
      </div>
      <div v-else class="empty-stock">
        <p style="color: var(--text-dim); font-size: var(--fs-xs)">
          Không có sản phẩm nào cần nhập kho.
        </p>
      </div>
    </div>
  </section>

  <Teleport to="body">
    <div
      v-if="detailPanelOpen"
      class="pos-drawer-backdrop"
      @click.self="closeOrderDetail"
    >
      <div
        class="pos-drawer-panel"
        :class="`pos-drawer--${
          selectedOrder ? statusTone[mappedOrderStatus(selectedOrder)] || 'neon' : 'neon'
        }`"
      >
        <div class="pos-drawer-head">
          <h3 class="pos-drawer-head-title">
            BIÊN LAI 80MM // {{ selectedOrder?.id || "" }}
          </h3>
          <button
            type="button"
            class="act-btn"
            @click="closeOrderDetail"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>
        <div class="pos-drawer-body">
          <div v-if="selectedOrder" class="receipt-80mm">
            <div class="r80-store-head">
              <div class="r80-logo-badge">DOP&nbsp;MART&nbsp;SYSTEM</div>
              <div style="font-size: 10px; color: #334155; font-weight: 700">
                QUẦY POS_01 • 128 NGUYỄN TRÃI
              </div>
            </div>
            <div class="r80-title">PHIẾU THANH TOÁN BÁN LẺ</div>
            <div
              class="r80-status-stamp"
              :class="
                  'r80-status-stamp--' +
                    (mappedOrderStatus(selectedOrder) as any)
                "
            >
              <span>TRẠNG THÁI BILL</span>
              <span>
                {{
                  statusLabelMap[mappedOrderStatus(selectedOrder)] || selectedOrder.status
                }}
              </span>
            </div>
            <div class="r80-meta-grid">
              <div class="r80-meta-row">
                <span>Số hóa đơn:</span><b>{{ selectedOrder.id }}</b>
              </div>
              <div class="r80-meta-row">
                <span>Khách hàng:</span><b>{{ selectedOrder.recipient }}</b>
              </div>
              <div class="r80-meta-row">
                <span>Tổng tiền:</span
                ><b> {{ selectedOrder.total.toLocaleString("vi-VN") }}đ </b>
              </div>
            </div>
            <div
              v-for="i in selectedOrder.items"
              class="r80-item"
              :key="`item-${i.productId}`"
            >
              <span>{{ i.productNameAtSale || productName(i.productId) }} (×{{ i.quantity }})</span>
              <b> {{ (i.unitPrice * i.quantity).toLocaleString("vi-VN") }}đ </b>
            </div>
            <div v-if="selectedOrder.subtotal !== undefined" class="r80-item" style="border-bottom: none; padding-bottom: 2px">
              <span>Tạm tính:</span>
              <span>{{ selectedOrder.subtotal.toLocaleString("vi-VN") }}đ</span>
            </div>
            <div v-if="(selectedOrder.merchandiseDiscount ?? 0) > 0" class="r80-item" style="border-bottom: none; padding-block: 2px">
              <span>Ưu đãi{{ selectedOrder.promotionCode ? ` (${selectedOrder.promotionCode})` : "" }}:</span>
              <b>-{{ (selectedOrder.merchandiseDiscount ?? 0).toLocaleString("vi-VN") }}đ</b>
            </div>
            <div class="r80-item" style="padding-top: 2px">
              <span>Phí giao hàng:</span>
              <span>{{ (selectedOrder.shippingFee ?? 0) === 0 ? "Miễn phí" : (selectedOrder.shippingFee ?? 0).toLocaleString("vi-VN") + "đ" }}</span>
            </div>
            <div class="r80-grand-total">
              <span>TỔNG CỘNG</span>
              <span> {{ selectedOrder.total.toLocaleString("vi-VN") }}đ </span>
            </div>
            <div class="r80-foot-note">
              <span style="font-size: 10px; color: #475569; font-weight: 700">
                {{ receiptFootStatusText(selectedOrder.status) }}
              </span>
              <span>★ SMALL MONEY - BIG HAPPY ★</span>
            </div>
          </div>
        </div>
        <div class="pos-drawer-foot">
          <button type="button" class="pos-btn" @click="closeOrderDetail">Đóng</button>
          <button
            type="button"
            class="pos-btn pos-btn--neon"
            @click="printDashboardReceipt"
          >
            In bill 80mm
          </button>
        </div>
      </div>
    </div>
  </Teleport>

  <PosStockInModal
    :is-open="stockInModalOpen"
    :preselect-product-id="preselectProductId"
    @update:is-open="stockInModalOpen = $event"
    @submitted="() => showToast('Đã cập nhật tồn kho', 'neon')"
  />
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

.bar-col-group rect {
  transition: filter 0.14s ease, stroke-width 0.14s ease;
}

.bar-col-group:hover rect,
.bar-col-group:focus-visible rect,
.bar-col-group.active rect {
  stroke-width: 2;
  filter: brightness(1.18);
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

.donut-split-2-1 {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  width: 100%;
}

.donut-stage {
  position: relative;
  width: 172px;
  height: 172px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(9, 12, 16, 0.65);
  border: 1.5px dashed var(--line-bright);
}

.donut-ring-svg {
  width: 172px;
  height: 172px;
  overflow: visible;
}

.donut-ring-svg circle.seg {
  cursor: pointer;
  transition: stroke-width 0.16s ease, opacity 0.16s ease;
}

.donut-ring-svg circle.seg:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}

.donut-center-readout {
  position: absolute;
  inset: 34px;
  border-radius: 50%;
  background: #0b0f15;
  border: 1.5px dashed var(--line-neon);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;
  padding: 6px;
}

.donut-center-pct {
  font-family: var(--font-mono);
  font-size: var(--fs-2xl);
  font-weight: 800;
  color: var(--neon);
  line-height: 1.1;
}

.donut-center-name {
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
  margin-top: 2px;
}

.donut-center-sub {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}

.cat-chip-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  width: 100%;
}

.cat-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--surface-pos);
  border: 1px dashed var(--line-crisp);
  cursor: pointer;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
  min-width: 0;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;
}

.cat-chip:hover,
.cat-chip.active {
  background: var(--surface-elev);
  border-color: var(--neon);
  color: var(--text-ink);
}

.cat-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex-shrink: 0;
}

.cat-chip-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cat-chip-pct {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
  flex-shrink: 0;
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

.prod-thumb {
  width: 44px;
  height: 44px;
  border-radius: 9px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-bright);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.prod-thumb--combo {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 1px;
  overflow: hidden;
}
.prod-thumb--combo img {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  object-fit: cover;
}
.prod-thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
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

/* ---- Order detail drawer ---- */
.pos-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: rgba(4, 6, 9, 0.78);
  display: flex;
  justify-content: flex-end;
}

.pos-drawer-panel {
  box-sizing: border-box;
  width: 100%;
  max-width: 440px;
  height: 100%;
  background: var(--surface-pos);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  padding: 20px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  animation: posDrawerIn 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  transition: border-left-color 0.18s ease;
}

.pos-drawer--amber {
  border-left-color: var(--amber);
}
.pos-drawer--coral {
  border-left-color: var(--coral);
}
.pos-drawer--sky {
  border-left-color: var(--sky);
}

@keyframes posDrawerIn {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}

.pos-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}

.pos-drawer-head-title {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}

.pos-drawer-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pos-drawer-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1.5px dashed var(--line-crisp);
}

.receipt-80mm {
  position: relative;
  background: #f8fafc;
  color: #0f172a;
  padding: 22px 18px 24px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
  border-left: 1px solid #cbd5e1;
  border-right: 1px solid #cbd5e1;
  margin-top: 10px;
}

.receipt-80mm::before,
.receipt-80mm::after {
  content: "";
  position: absolute;
  left: -1px;
  right: -1px;
  height: 7px;
  background-size: 12px 7px;
  background-repeat: repeat-x;
}

.receipt-80mm::before {
  top: -7px;
  background-image: linear-gradient(135deg, transparent 50%, #f8fafc 50%),
    linear-gradient(225deg, transparent 50%, #f8fafc 50%);
  background-position: 0 0, 6px 0;
}

.receipt-80mm::after {
  bottom: -7px;
  background-image: linear-gradient(45deg, transparent 50%, #f8fafc 50%),
    linear-gradient(315deg, transparent 50%, #f8fafc 50%);
  background-position: 0 0, 6px 0;
}

.r80-store-head {
  text-align: center;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed #64748b;
}

.r80-logo-badge {
  display: inline-block;
  background: #0f172a;
  color: #4ade80;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.06em;
  padding: 3px 10px;
  border-radius: 4px;
  margin-bottom: 6px;
}

.r80-title {
  text-align: center;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #090c10;
  margin: 12px 0 8px;
}

.r80-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 0 10px;
  margin-bottom: 6px;
  border-bottom: 1px dashed #94a3b8;
  font-size: 11px;
  color: #1e293b;
}

.r80-meta-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.r80-status-stamp {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 10px 0 8px;
  padding: 7px 10px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  border: 1.5px dashed currentColor;
}

.r80-status-stamp--wait {
  color: #92400e;
  background: rgba(251, 191, 36, 0.16);
}

.r80-status-stamp--go {
  color: #075985;
  background: rgba(56, 189, 248, 0.16);
}

.r80-status-stamp--done {
  color: #166534;
  background: rgba(74, 222, 128, 0.18);
}

.r80-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dotted #cbd5e1;
}

.r80-grand-total {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  margin: 10px 0 12px;
  border-top: 1.5px solid #0f172a;
  border-bottom: 1.5px solid #0f172a;
  font-size: 13px;
  font-weight: 800;
}

.r80-foot-note {
  text-align: center;
  padding-top: 6px;
  font-size: 10.5px;
  font-weight: 800;
  color: #0f172a;
  display: flex;
  flex-direction: column;
  gap: 4px;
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
  .pos-drawer-backdrop {
    align-items: flex-end;
  }
  .pos-drawer-panel {
    width: 100%;
    max-width: 100%;
    height: auto;
    max-height: 90dvh;
    border-left-width: 1.5px;
    border-left-style: dashed;
    border-top: 4px solid var(--neon);
    border-radius: 16px 16px 0 0;
    padding: 16px 16px calc(20px + env(safe-area-inset-bottom, 0px));
    animation: posDrawerInMobile 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .pos-drawer--amber.pos-drawer-panel {
    border-top-color: var(--amber);
    border-left-color: var(--line-amber);
  }
  .pos-drawer--coral.pos-drawer-panel {
    border-top-color: var(--coral);
    border-left-color: var(--line-coral);
  }
  .pos-drawer--sky.pos-drawer-panel {
    border-top-color: var(--sky);
    border-left-color: var(--line-sky);
  }
  .pos-drawer-head .act-btn {
    min-width: 44px;
    min-height: 44px;
  }
  .pos-drawer-foot {
    flex-wrap: wrap;
  }
  .pos-drawer-foot .pos-btn {
    flex: 1 1 auto;
    min-height: 44px;
  }
  .cat-chip {
    min-height: 44px;
    padding: 8px 10px;
  }
  .stock-row {
    min-height: 48px;
    padding: 12px 4px;
  }
  @keyframes posDrawerInMobile {
    from {
      transform: translateY(100%);
    }
    to {
      transform: translateY(0);
    }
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
  .donut-split-2-1 {
    grid-template-columns: minmax(0, 1fr);
  }
  .cat-chip-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
  }
  .bar-hover-readout {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}
@media (max-width: 360px) {
  .cat-chip-grid {
    grid-template-columns: minmax(0, 1fr);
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
#ordersSection .prod-thumb {
  width: 36px;
  height: 36px;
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
</style>
<style scoped>
@media print {
  @page {
    size: 80mm auto;
    margin: 3mm;
  }
  :global(html),
  :global(body) {
    background: #fff !important;
    margin: 0 !important;
  }
  :global(body *) {
    visibility: hidden !important;
  }
  :global(.pos-drawer-backdrop),
  :global(.pos-drawer-panel),
  :global(.pos-drawer-body),
  :global(.receipt-80mm),
  :global(.receipt-80mm *) {
    visibility: visible !important;
  }
  :global(.pos-drawer-backdrop) {
    display: block !important;
    position: static !important;
    inset: auto !important;
    background: transparent !important;
  }
  :global(.pos-drawer-panel) {
    display: block !important;
    position: static !important;
    width: auto !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    padding: 0 !important;
    overflow: visible !important;
    transform: none !important;
    border: 0 !important;
    background: transparent !important;
    box-shadow: none !important;
  }
  :global(.pos-drawer-head),
  :global(.pos-drawer-foot) {
    display: none !important;
  }
  :global(.pos-drawer-body) {
    display: block !important;
    overflow: visible !important;
  }
  :global(.receipt-80mm) {
    width: 80mm !important;
    max-width: 80mm !important;
    margin: 0 auto !important;
    padding: 3mm !important;
    box-shadow: none !important;
    border: 0 !important;
    break-inside: avoid;
  }
}
</style>
