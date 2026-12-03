<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { adminRequest, staff } from "../auth";
import { useAdmin } from "../store";
import { money } from "../domain";
import AdminShell from "../components/common/AdminShell.vue";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import PosButton from "../components/common/PosButton.vue";
import type { ProductSkuItem } from "../types/admin";

const route = useRoute();
const catalog = useAdmin();

const stats = ref<{
  products: number;
  customers: number;
  orders: number;
  completedOrderRevenue: number;
} | null>(null);
const error = ref("");
const loading = ref(false);

const activeTab = ref<string>("all");

const barHover = ref<{
  day: string;
  val: string;
  bills: string;
  note: string;
} | null>(null);
const donutHover = ref<{ cat: string; pct: string } | null>(null);

const kpiLowVal = computed(
  () => catalog.products.filter((p) => p.stock < 10 && p.stock > 0).length,
);
const kpiOutVal = computed(
  () => catalog.products.filter((p) => p.stock === 0).length,
);
const totalStockValue = computed(() =>
  catalog.products.reduce((n, p) => n + p.stock * p.price, 0),
);
const urgentSkuCount = computed(() => kpiLowVal.value + kpiOutVal.value);

type PeriodKey = "today" | "week" | "month";

const activePeriod = ref<PeriodKey>("today");

const periodLabels = ref<Record<PeriodKey, string>>({
  today: "Hôm nay",
  week: "7 ngày",
  month: "Tháng 12",
});

const periods: PeriodKey[] = ["today", "week", "month"];

function setPeriod(period: PeriodKey): void {
  activePeriod.value = period;
}

onMounted(async () => {
  loading.value = true;
  error.value = "";
  try {
    stats.value = await adminRequest("/dashboard");
  } catch {
    error.value = "Không tải được tổng quan doanh thu. Kiểm tra kết nối và thử Làm mới.";
  }
  try {
    await catalog.load();
  } catch {
    error.value = error.value || "Không tải được dữ liệu sản phẩm & kho. Kiểm tra kết nối và thử lại.";
  } finally {
    loading.value = false;
  }
});

const revenueToday = computed(
  () => stats.value?.completedOrderRevenue ?? 12450000,
);
const ordersToday = computed(() => stats.value?.orders ?? 86);
const revenueDelta = computed(() => "▲ +18%");
const ordersDelta = computed(() => "▲ +12%");
const stockDelta = computed(() =>
  urgentSkuCount.value > 0
    ? `Cần nhập ${urgentSkuCount.value} mã`
    : "Tồn kho ổn định",
);

function formatVnd(amount: number): string {
  return money(amount);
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

function setTab(tab: string) {
  activeTab.value = tab;
}

const filteredOrders = computed(() => {
  const allOrders = [
    {
      id: "#DM1082",
      customer: "Minh Anh",
      products: "Coca-Cola, Lay's",
      total: 33000,
      status: "done" as const,
      statusLabel: "Đã giao",
      search: "#dm1082 minh anh coca-cola lay's đã giao",
    },
    {
      id: "#DM1081",
      customer: "Hữu Phát",
      products: "Choco Pie, Lavie",
      total: 52000,
      status: "go" as const,
      statusLabel: "Đang giao",
      search: "#dm1081 hữu phát choco pie lavie đang giao",
    },
    {
      id: "#DM1080",
      customer: "Lan Hương",
      products: "Bánh Choco Pie, Mì Hảo Hảo",
      total: 89000,
      status: "wait" as const,
      statusLabel: "Chờ duyệt",
      search: "#dm1080 lan hương choco pie mì hảo hảo chờ duyệt",
    },
    {
      id: "#DM1079",
      customer: "Trung Kiên",
      products: "Trà Ô Long C2, Snack Lay's",
      total: 26000,
      status: "done" as const,
      statusLabel: "Đã giao",
      search: "#dm1079 trung kiên trà ô long snack lay's đã giao",
    },
    {
      id: "#DM1078",
      customer: "Mai Thuý",
      products: "Nước Suối Lavie, Combo Teabreak",
      total: 95000,
      status: "go" as const,
      statusLabel: "Đang giao",
      search: "#dm1078 mai thuý nước suối combo teabreak đang giao",
    },
  ];
  if (activeTab.value === "all") return allOrders;
  return allOrders.filter((o) => o.status === activeTab.value);
});

const lowStockProducts = computed(() =>
  catalog.products
    .filter((p) => p.stock < 10 && p.stock > 0)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 6),
);

const outStockProducts = computed(() =>
  catalog.products.filter((p) => p.stock === 0).slice(0, 6),
);

type OrderStatus = "done" | "go" | "wait";
type StatusTone = Record<OrderStatus, "neon" | "amber" | "coral" | "sky">;

const statusTone = ref<StatusTone>({
  done: "neon",
  go: "sky",
  wait: "amber",
});

const statusLabelMap = ref<Record<OrderStatus, string>>({
  done: "Đã giao",
  go: "Đang giao",
  wait: "Chờ duyệt",
});
</script>

<template>
  <AdminShell
    :nav-items="[
      { key: '/', label: 'Tổng quan', to: '/' },
      { key: '/products', label: 'Sản phẩm & Kho', to: '/products' },
      { key: '/orders', label: 'Đơn hàng', to: '/orders' },
      { key: '/customers', label: 'Khách hàng', to: '/customers' },
      { key: '/reports', label: 'Báo cáo', to: '/reports' },
    ]"
    search-placeholder="Tìm mã #DM, khách hàng, sản phẩm & tồn kho…"
    terminal-code="POS_01 // 80MM"
    cashier-name="Cường"
    cashier-role="ADMIN_01"
  >
    <template #topbar-actions>
      <span class="pos-status-chip">
        <span class="pos-status-dot"></span>
        POS ONLINE • 02/12/2026
      </span>
      <PosButton tone="ghost" @click="null">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.3"
        >
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
        <span class="mono pos-hide-sm">Đồng bộ</span>
      </PosButton>
      <PosButton tone="primary" @click="null">
        <span>+ Tạo đơn POS</span>
      </PosButton>
      <div class="pos-admin-pill">
        <div class="pos-admin-avatar">{{ staff?.name.charAt(0) || "C" }}</div>
        <div class="pos-admin-meta">
          <b>{{ staff?.name || "Cường" }}</b>
          <small class="mono">{{ staff?.role || "ADMIN_01" }}</small>
        </div>
      </div>
    </template>

    <div class="dashboard-page">
      <div v-if="loading" class="pos-skeleton">
        <div class="skeleton-line" style="width: 48%;"></div>
        <div class="skeleton-line" style="width: 32%;"></div>
        <div class="skeleton-line" style="width: 60%;"></div>
        <div class="skeleton-block" style="height: 88px;"></div>
        <div class="skeleton-line" style="width: 44%;"></div>
        <div class="skeleton-line" style="width: 28%;"></div>
        <div class="skeleton-line" style="width: 52%;"></div>
        <div class="skeleton-block" style="height: 120px;"></div>
      </div>
      <div v-if="error" role="alert" class="pos-error">{{ error }}</div>
      <!-- TIÊU ĐỀ & BỘ LỌC KỲ -->
      <div class="pos-head-row">
        <div>
          <h1>DOP Mart • Bảng điều khiển POS</h1>
          <p>
            Quản trị viên: <b>{{ staff?.name || "Cường" }}</b> — Vận hành cửa
            hàng tiện lợi &amp; ăn vặt ngày 02/12/2026
          </p>
        </div>
        <div class="pos-head-actions">
          <div class="pos-period-group">
            <button
              v-for="period in periods"
              :key="period"
              type="button"
              class="pos-period-btn"
              :class="{ active: activePeriod === period }"
              :data-period="period"
              @click="setPeriod(period)"
            >
              {{ periodLabels[period] }}
            </button>
          </div>
          <PosButton tone="primary" @click="null">
            <span>+ Nhập kho {{ urgentSkuCount }} mã</span>
          </PosButton>
        </div>
      </div>

      <!-- THANH CẦN XỬ LÝ NGAY -->
      <div class="pos-alert-bar" v-if="urgentSkuCount > 0">
        <span>
          <b>Cần xử lý ngay:</b>
          <span v-if="kpiOutVal > 0">{{ kpiOutVal }} mã hàng hết hàng</span>
          <span v-if="kpiLowVal > 0">{{ kpiLowVal }} mã tồn kho thấp</span>
          cần bổ sung.
        </span>
        <div style="display: flex; gap: 8px; flex-wrap: wrap">
          <button
            type="button"
            class="act-btn act-btn--go"
            @click="setTab('wait')"
          >
            Lọc đơn chờ
          </button>
          <button type="button" class="act-btn" @click="null">
            Lập phiếu nhập
          </button>
        </div>
      </div>

      <!-- 3 KPI TICKETS (1 DÒNG) -->
      <section class="pos-kpis" aria-label="Chỉ số vận hành">
        <div class="receipt-ticket" style="cursor: pointer">
          <div class="kpi-code">
            <span>KPI_01 // REV</span><span>02/12</span>
          </div>
          <div class="kpi-title">Doanh thu hôm nay</div>
          <div class="kpi-num">{{ formatVnd(revenueToday) }}</div>
          <div class="kpi-foot">
            <span class="tag-pos tag-pos--neon">{{ revenueDelta }}</span>
            <span style="color: var(--text-dim)">Chi tiết ›</span>
          </div>
        </div>
        <div class="receipt-ticket" style="cursor: pointer">
          <div class="kpi-code">
            <span>KPI_02 // BILLS</span><span>LIVE</span>
          </div>
          <div class="kpi-title">Đơn hàng mới</div>
          <div class="kpi-num">{{ ordersToday }} đơn</div>
          <div class="kpi-foot">
            <span class="tag-pos tag-pos--sky">{{ ordersDelta }}</span>
            <span style="color: var(--text-dim)">Chi tiết ›</span>
          </div>
        </div>
        <div
          class="receipt-ticket receipt-ticket--amber"
          style="cursor: pointer"
        >
          <div class="kpi-code">
            <span>KPI_03 // SKU_STOCK</span
            ><span style="color: var(--amber)">LOW</span>
          </div>
          <div class="kpi-title">Sản phẩm sắp hết</div>
          <div class="kpi-num">{{ urgentSkuCount }} mã</div>
          <div class="kpi-foot">
            <span class="tag-pos tag-pos--amber">NHẬP NGAY</span>
            <span style="color: var(--text-dim)">Xem kho ›</span>
          </div>
        </div>
      </section>

      <!-- HÀNG 2: BIỂU ĐỒ DOANH THU 7 NGÀY & TỶ TRỌNG DANH MỤC -->
      <section class="pos-bento-2">
        <div class="receipt-ticket">
          <div class="panel-head">
            <div>
              <h2>[DOANH_THU_7_NGAY]</h2>
              <p>Rê chuột hoặc chạm từng cột để xem chi tiết ngày</p>
            </div>
            <span class="tag-pos tag-pos--neon">CN • 14.900.000đ</span>
          </div>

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

            <line
              x1="22"
              y1="28"
              x2="402"
              y2="28"
              stroke="#2A3546"
              stroke-dasharray="3 3"
            />
            <line
              x1="22"
              y1="60"
              x2="402"
              y2="60"
              stroke="#2A3546"
              stroke-dasharray="3 3"
            />
            <line
              x1="22"
              y1="92"
              x2="402"
              y2="92"
              stroke="#2A3546"
              stroke-dasharray="3 3"
            />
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
              class="bar-col-group"
              data-day="Thứ 2"
              data-val="7.200.000đ"
              data-bills="52 đơn"
              data-note="Ngày đầu tuần, ổn định"
              @mouseenter="
                setBarHover(
                  'Thứ 2',
                  '7.200.000đ',
                  '52 đơn',
                  'Ngày đầu tuần, ổn định',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="34"
                y="84"
                width="32"
                height="44"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="50" y="77" text-anchor="middle">
                7.2
              </text>
              <text x="50" y="147" text-anchor="middle">T2</text>
            </g>

            <g
              class="bar-col-group"
              data-day="Thứ 3"
              data-val="8.800.000đ"
              data-bills="64 đơn"
              data-note="Tăng nhẹ nhờ combo trưa"
              @mouseenter="
                setBarHover(
                  'Thứ 3',
                  '8.800.000đ',
                  '64 đơn',
                  'Tăng nhẹ nhờ combo trưa',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="88"
                y="72"
                width="32"
                height="56"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="104" y="65" text-anchor="middle">
                8.8
              </text>
              <text x="104" y="147" text-anchor="middle">T3</text>
            </g>

            <g
              class="bar-col-group"
              data-day="Thứ 4"
              data-val="6.400.000đ"
              data-bills="47 đơn"
              data-note="Thấp nhất tuần, ít đơn giao"
              @mouseenter="
                setBarHover(
                  'Thứ 4',
                  '6.400.000đ',
                  '47 đơn',
                  'Thấp nhất tuần, ít đơn giao',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="142"
                y="90"
                width="32"
                height="38"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="158" y="83" text-anchor="middle">
                6.4
              </text>
              <text x="158" y="147" text-anchor="middle">T4</text>
            </g>

            <g
              class="bar-col-group"
              data-day="Thứ 5"
              data-val="9.600.000đ"
              data-bills="70 đơn"
              data-note="Đồ uống & snack bán chạy"
              @mouseenter="
                setBarHover(
                  'Thứ 5',
                  '9.600.000đ',
                  '70 đơn',
                  'Đồ uống & snack bán chạy',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="196"
                y="64"
                width="32"
                height="64"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="212" y="57" text-anchor="middle">
                9.6
              </text>
              <text x="212" y="147" text-anchor="middle">T5</text>
            </g>

            <g
              class="bar-col-group"
              data-day="Thứ 6"
              data-val="11.400.000đ"
              data-bills="81 đơn"
              data-note="Sức mua cuối tuần tăng tốt"
              @mouseenter="
                setBarHover(
                  'Thứ 6',
                  '11.400.000đ',
                  '81 đơn',
                  'Sức mua cuối tuần tăng tốt',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="250"
                y="48"
                width="32"
                height="80"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="266" y="41" text-anchor="middle">
                11.4
              </text>
              <text x="266" y="147" text-anchor="middle">T6</text>
            </g>

            <g
              class="bar-col-group"
              data-day="Thứ 7"
              data-val="10.200.000đ"
              data-bills="74 đơn"
              data-note="Khách mua lẻ & teabreak"
              @mouseenter="
                setBarHover(
                  'Thứ 7',
                  '10.200.000đ',
                  '74 đơn',
                  'Khách mua lẻ & teabreak',
                )
              "
              @mouseleave="clearBarHover"
            >
              <rect
                x="304"
                y="58"
                width="32"
                height="70"
                rx="4"
                fill="url(#posBarNeon)"
                stroke="#4ADE80"
                stroke-width="1.2"
              />
              <text class="val-txt" x="320" y="51" text-anchor="middle">
                10.2
              </text>
              <text x="320" y="147" text-anchor="middle">T7</text>
            </g>

            <g
              class="bar-col-group active"
              data-day="Chủ nhật"
              data-val="14.900.000đ"
              data-bills="98 đơn"
              data-note="Cao điểm nhất tuần (14,9 Tr)"
            >
              <rect
                x="358"
                y="24"
                width="32"
                height="104"
                rx="4"
                fill="url(#posBarPeak)"
                stroke="#FBBF24"
                stroke-width="1.5"
              />
              <text class="val-txt" x="374" y="17" text-anchor="middle">
                14.9
              </text>
              <text x="374" y="147" text-anchor="middle">CN</text>
            </g>
          </svg>

          <div class="bar-hover-readout">
            <span>
              <b>{{ barHover?.day || "Chủ nhật" }}</b
              >:{' '} <span>{{ barHover?.val || "14.900.000đ" }}</span> (
              <span>{{ barHover?.bills || "98 đơn" }}</span>
              )
            </span>
            <span style="color: var(--text-dim)">{{
              barHover?.note || "Cao điểm nhất tuần (14,9 Tr)"
            }}</span>
          </div>
        </div>

        <!-- TỶ TRỌNG DANH MỤC -->
        <div class="receipt-ticket">
          <div class="panel-head">
            <div>
              <h2>[TY_TRONG_DANH_MUC]</h2>
              <p>Biểu đồ 2/3 trái • Giải thích 1/3 phải</p>
            </div>
            <span class="tag-pos tag-pos--neon">ĐỒ UỐNG • 32%</span>
          </div>

          <div class="donut-split-2-1">
            <div class="donut-stage">
              <svg
                class="donut-ring-svg"
                viewBox="0 0 180 180"
                role="img"
                aria-label="Biểu đồ tỷ trọng 6 danh mục"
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
                    class="seg"
                    data-cat="Đồ uống"
                    data-pct="32%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-drink)"
                    stroke-width="20"
                    stroke-dasharray="136.7 290.5"
                    stroke-dashoffset="0"
                    @mouseenter="setDonutHover('Đồ uống', '32%')"
                    @mouseleave="clearDonutHover"
                  />
                  <circle
                    class="seg"
                    data-cat="Snack"
                    data-pct="24%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-snack)"
                    stroke-width="20"
                    stroke-dasharray="102.5 324.7"
                    stroke-dashoffset="-136.7"
                    @mouseenter="setDonutHover('Snack', '24%')"
                    @mouseleave="clearDonutHover"
                  />
                  <circle
                    class="seg"
                    data-cat="Mì & ăn liền"
                    data-pct="18%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-noodle)"
                    stroke-width="20"
                    stroke-dasharray="76.9 350.3"
                    stroke-dashoffset="-239.2"
                    @mouseenter="setDonutHover('Mì & ăn liền', '18%')"
                    @mouseleave="clearDonutHover"
                  />
                  <circle
                    class="seg"
                    data-cat="Bánh kẹo"
                    data-pct="14%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-sweet)"
                    stroke-width="20"
                    stroke-dasharray="59.8 367.4"
                    stroke-dashoffset="-316.1"
                    @mouseenter="setDonutHover('Bánh kẹo', '14%')"
                    @mouseleave="clearDonutHover"
                  />
                  <circle
                    class="seg"
                    data-cat="Đồ khô"
                    data-pct="8%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-dry)"
                    stroke-width="20"
                    stroke-dasharray="34.2 393.0"
                    stroke-dashoffset="-375.9"
                    @mouseenter="setDonutHover('Đồ khô', '8%')"
                    @mouseleave="clearDonutHover"
                  />
                  <circle
                    class="seg"
                    data-cat="Combo"
                    data-pct="4%"
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="var(--cat-combo)"
                    stroke-width="20"
                    stroke-dasharray="17.1 410.1"
                    stroke-dashoffset="-410.1"
                    @mouseenter="setDonutHover('Combo', '4%')"
                    @mouseleave="clearDonutHover"
                  />
                </g>
              </svg>

              <div class="donut-center-readout">
                <div class="donut-center-pct">
                  {{ donutHover?.pct || "32%" }}
                </div>
                <div class="donut-center-name">
                  {{ donutHover?.cat || "Đồ uống" }}
                </div>
                <div class="donut-center-sub">6 NHÓM</div>
              </div>
            </div>

            <div class="cat-chip-grid">
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Đồ uống' }"
                data-cat="Đồ uống"
                data-pct="32%"
                @mouseenter="setDonutHover('Đồ uống', '32%')"
                @mouseleave="clearDonutHover"
              >
                <span
                  class="cat-dot"
                  style="background: var(--cat-drink)"
                ></span>
                <span class="cat-chip-name">Đồ uống</span>
                <span class="cat-chip-pct">32%</span>
              </button>
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Snack' }"
                data-cat="Snack"
                data-pct="24%"
                @mouseenter="setDonutHover('Snack', '24%')"
                @mouseleave="clearDonutHover"
              >
                <span
                  class="cat-dot"
                  style="background: var(--cat-snack)"
                ></span>
                <span class="cat-chip-name">Snack</span>
                <span class="cat-chip-pct">24%</span>
              </button>
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Mì & ăn liền' }"
                data-cat="Mì & ăn liền"
                data-pct="18%"
                @mouseenter="setDonutHover('Mì & ăn liền', '18%')"
                @mouseleave="clearDonutHover"
              >
                <span
                  class="cat-dot"
                  style="background: var(--cat-noodle)"
                ></span>
                <span class="cat-chip-name">Mì ăn liền</span>
                <span class="cat-chip-pct">18%</span>
              </button>
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Bánh kẹo' }"
                data-cat="Bánh kẹo"
                data-pct="14%"
                @mouseenter="setDonutHover('Bánh kẹo', '14%')"
                @mouseleave="clearDonutHover"
              >
                <span
                  class="cat-dot"
                  style="background: var(--cat-sweet)"
                ></span>
                <span class="cat-chip-name">Bánh kẹo</span>
                <span class="cat-chip-pct">14%</span>
              </button>
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Đồ khô' }"
                data-cat="Đồ khô"
                data-pct="8%"
                @mouseenter="setDonutHover('Đồ khô', '8%')"
                @mouseleave="clearDonutHover"
              >
                <span class="cat-dot" style="background: var(--cat-dry)"></span>
                <span class="cat-chip-name">Đồ khô</span>
                <span class="cat-chip-pct">8%</span>
              </button>
              <button
                type="button"
                class="cat-chip"
                :class="{ active: donutHover?.cat === 'Combo' }"
                data-cat="Combo"
                data-pct="4%"
                @mouseenter="setDonutHover('Combo', '4%')"
                @mouseleave="clearDonutHover"
              >
                <span
                  class="cat-dot"
                  style="background: var(--cat-combo)"
                ></span>
                <span class="cat-chip-name">Combo</span>
                <span class="cat-chip-pct">4%</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- HÀNG 3: ĐƠN HÀNG GẦN ĐÂY & SẢN PHẨM / KHO HÀNG CẦN NHẬP -->
      <section class="pos-bento-2">
        <div class="receipt-ticket" id="ordersSection">
          <div class="panel-head">
            <div>
              <h2>[DON_HANG_GAN_DAY]</h2>
              <p>Duyệt &amp; hoàn tất hóa đơn trực tiếp tại quầy</p>
            </div>
            <div class="pos-mini-tabs">
              <button
                type="button"
                class="pos-mini-tab"
                :class="{ active: activeTab === 'all' }"
                @click="setTab('all')"
              >
                Tất cả
              </button>
              <button
                type="button"
                class="pos-mini-tab"
                :class="{ active: activeTab === 'wait' }"
                @click="setTab('wait')"
              >
                Cần xử lý
              </button>
            </div>
          </div>

          <div class="pos-table-wrap">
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
                <tr
                  v-for="o in filteredOrders"
                  :key="o.id"
                  :data-status="o.status"
                  class="mono"
                >
                  <td
                    style="
                      font-weight: 800;
                      color: var(--text-ink);
                      white-space: nowrap;
                    "
                  >
                    {{ o.id }}
                  </td>
                  <td style="white-space: nowrap">{{ o.customer }}</td>
                  <td>
                    <div class="prod-box">
                      <div class="prod-thumb">
                        <img :alt="o.products" />
                      </div>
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
                    style="
                      font-weight: 800;
                      color: var(--text-ink);
                      white-space: nowrap;
                    "
                  >
                    {{ formatVnd(o.total) }}
                  </td>
                  <td style="white-space: nowrap">
                    <span
                      class="tag-pos"
                      :class="`tag-pos--${statusTone[o.status]}`"
                      >{{ statusLabelMap[o.status] }}</span
                    >
                  </td>
                  <td style="white-space: nowrap">
                    <button type="button" class="act-btn" @click="null">
                      Xem ›
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="receipt-ticket">
          <div class="panel-head">
            <div>
              <h2>[TON_KHO_CAN_NHAP]</h2>
              <p>Danh sách sản phẩm cần nhập kho</p>
            </div>
            <span class="tag-pos tag-pos--amber">{{ urgentSkuCount }} mã</span>
          </div>

          <div v-if="lowStockProducts.length > 0" class="stock-list">
            <div v-for="p in lowStockProducts" :key="p.id" class="stock-row">
              <div class="stock-main">
                <div class="stock-top">
                  <b>{{ p.name }}</b>
                  <div class="stock-right">
                    <span class="stock-sug"
                      >+{{ p.stock < 5 ? 12 : 6 }} {{ p.unit }}</span
                    >
                    <span class="stock-qty"
                      >{{ p.stock }} /
                      {{ Math.max(10, Math.ceil(p.stock / 0.5)) }}
                      {{ p.unit }}</span
                    >
                  </div>
                </div>
                <div class="stock-meter">
                  <div
                    class="stock-fill"
                    :style="{
                      width:
                        Math.min(100, Math.round((p.stock / 10) * 100)) + '%',
                      background: p.stock < 5 ? 'var(--coral)' : 'var(--amber)',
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

      <!-- Mobile cards list (hidden on desktop) -->
      <div class="mobile-cards-list" v-if="false">
        <div class="m-order-card">
          <div class="m-order-top">
            <span class="mono" style="font-weight: 800; color: var(--text-ink)"
              >#DM1082</span
            >
            <span class="tag-pos tag-pos--neon">Đã giao</span>
          </div>
          <div>
            <div style="font-weight: 700; color: var(--text-ink)">
              Coca-Cola, Lay's
            </div>
            <div style="color: var(--text-dim); font-size: var(--fs-xs)">
              Minh Anh • 33.000đ
            </div>
          </div>
          <div class="m-order-foot">
            <span style="color: var(--text-sub); font-size: var(--fs-xs)"
              >Đã giao</span
            >
            <button type="button" class="act-btn">Xem ›</button>
          </div>
        </div>
      </div>
    </div>
  </AdminShell>
</template>

<style scoped>
.dashboard-page {
  width: 100%;
  padding: 20px 24px 44px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.pos-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.pos-head-row h1 {
  margin: 0;
  font-size: var(--fs-2xl);
  font-weight: 800;
  letter-spacing: -0.015em;
  color: var(--text-ink);
}

.pos-head-row p {
  margin: 2px 0 0;
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-sub);
}

.pos-head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}

.pos-period-btn {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 6px 11px;
  border-radius: 6px;
  cursor: pointer;
}

.pos-period-btn.active {
  background: var(--neon);
  color: #07100a;
  font-weight: 800;
}

.pos-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
}

.pos-alert-bar {
  background: rgba(255, 107, 87, 0.09);
  border-top: 2px dashed var(--line-coral);
  border-right: 2px dashed var(--line-coral);
  border-bottom: 2px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  border-radius: 10px;
  padding: 11px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-sub);
}

.pos-alert-bar b {
  color: var(--text-ink);
  font-weight: 800;
}

.pos-bento-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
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
  transition:
    filter 0.14s ease,
    stroke-width 0.14s ease;
}

.bar-col-group:hover rect,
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
  transition:
    stroke-width 0.16s ease,
    opacity 0.16s ease;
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
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease,
    color 0.14s ease;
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
  gap: 11px;
  min-width: 165px;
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

.prod-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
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

.pos-mini-tabs {
  display: inline-flex;
  background: var(--bg-pos);
  border: 1.5px dashed var(--line-crisp);
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}

.pos-mini-tab {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.pos-mini-tab.active {
  background: var(--surface-pill);
  color: var(--neon);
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

.act-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-pill);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition:
    border-color 0.14s ease,
    background-color 0.14s ease,
    color 0.14s ease;
}

.act-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}

.act-btn--go {
  background: var(--neon);
  color: #07100a;
  border-style: solid;
  border-color: var(--neon);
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

/* Mobile breakpoints */
@media (max-width: 980px) {
  .pos-kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .pos-bento-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 860px) {
  .dashboard-page {
    padding: 14px 14px calc(78px + var(--safe-bottom));
    gap: 14px;
  }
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
  .pos-table-wrap {
    display: none;
  }
}

@media (max-width: 480px) {
  .donut-split-2-1 {
    grid-template-columns: minmax(0, 1fr);
  }
  .cat-chip-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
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
</style>
