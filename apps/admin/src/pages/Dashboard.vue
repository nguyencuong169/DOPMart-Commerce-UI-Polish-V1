<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { adminRequest, staff } from "../auth";
import { useAdmin } from "../store";
import { money } from "../domain";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosActGroup from "../components/common/PosActGroup.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import type { ProductSkuItem } from "../types/admin";
import colaBottleImg from "../assets/products/cola-bottle.webp";
import laysImg from "../assets/products/lays.webp";
import chocopieImg from "../assets/products/classic44.webp";
import waterImg from "../assets/products/water.webp";
import noodleImg from "../assets/products/noodle.webp";
import peanutsImg from "../assets/products/peanuts.webp";
import chinsuImg from "../assets/products/chinsu.webp";
import modernImg from "../assets/products/modern.webp";
import redbullImg from "../assets/products/redbull.webp";
import spicyImg from "../assets/products/spicy.webp";
import stingImg from "../assets/products/sting.webp";
import comboOfficeImg from "../assets/products/deals/office.webp";
import comboEnergyImg from "../assets/products/deals/energy.webp";
import comboNoodleImg from "../assets/products/deals/noodles.webp";

const PRODUCT_IMG_MAP: Record<string, string> = {
  coca: colaBottleImg,
  cola: colaBottleImg,
  lays: laysImg,
  lay: laysImg,
  choco: chocopieImg,
  pie: chocopieImg,
  lavie: waterImg,
  "nước suối": waterImg,
  noodle: noodleImg,
  mì: noodleImg,
  hảo: noodleImg,
  peanuts: peanutsImg,
  đậu: peanutsImg,
  chinsu: chinsuImg,
  c2: modernImg,
  trà: modernImg,
  redbull: redbullImg,
  bò: redbullImg,
  spicy: spicyImg,
  cay: spicyImg,
  sting: stingImg,
  combo: comboOfficeImg,
  teabreak: comboOfficeImg,
  office: comboOfficeImg,
  energy: comboEnergyImg,
  noodles: comboNoodleImg,
  "combo mì": comboNoodleImg,
  "combo năng lượng": comboEnergyImg,
};

function getProductImageSrc(name: string): string {
  const lower = name.toLowerCase();
  for (const [key, img] of Object.entries(PRODUCT_IMG_MAP)) {
    if (lower.includes(key)) return img;
  }
  return comboOfficeImg;
}

function getOrderProductItems(
  products: string,
): Array<{ name: string; img: string }> {
  return products
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((name) => ({ name, img: getProductImageSrc(name) }));
}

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

type RealOrder = {
  id: string;
  status: string;
  total: number;
  recipient: string;
  createdAt: string;
  items: { productId: string; quantity: number; unitPrice: number }[];
};
const realOrders = ref<RealOrder[]>([]);

const realStatusToDashboard: Record<string, OrderStatus> = {
  pending: "wait",
  confirmed: "go",
  shipping: "go",
  completed: "done",
  cancelled: "wait",
};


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

function setPeriod(period: string): void {
  activePeriod.value = period as PeriodKey;
}

// Provide header actions for AdminShell
provideHeaderActions([
  {
    type: "period-group",
    periods: periods.map((p) => ({ label: periodLabels.value[p], value: p })),
    activeValue: activePeriod.value,
    onChange: setPeriod,
  },
  {
    type: "button",
    label: `+ Nhập kho ${urgentSkuCount.value} mã`,
    variant: "primary",
    onClick: () => {},
  },
]);

onMounted(async () => {
  loading.value = true;
  error.value = "";
  try {
    stats.value = await adminRequest("/dashboard");
  } catch {
    error.value =
      "Không tải được tổng quan doanh thu. Kiểm tra kết nối và thử Làm mới.";
  }
  try {
    await catalog.load();
  } catch {
    error.value =
      error.value ||
      "Không tải được dữ liệu sản phẩm & kho. Kiểm tra kết nối và thử lại.";
  }
  try {
    realOrders.value = await adminRequest<RealOrder[]>("/orders");
  } catch {
    error.value =
      error.value ||
      "Không tải được danh sách đơn hàng. Kiểm tra kết nối và thử lại.";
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

function setTab(tab: string) {
  activeTab.value = tab;
}

// Bar chart data from real orders grouped by day (7 days)
const barDays = computed(() => {
  const byDay = new Map<string, { total: number; count: number }>();
  realOrders.value.forEach((o) => {
    const key = o.createdAt.slice(0, 10);
    if (!byDay.has(key)) byDay.set(key, { total: 0, count: 0 });
    const e = byDay.get(key)!;
    e.total += o.total;
    e.count++;
  });
  const days = [...byDay.entries()]
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 7);
  const maxTotal = Math.max(...days.map((d) => d.total), 1);
  return days.map((d, i) => ({
    key: d.key,
    day: weekdayLabel(d.key),
    val: formatVndShort(d.total),
    valNum: d.total,
    bills: `${d.count} đơn`,
    note: i === 0 ? "Cao điểm nhất tuần" : "Doanh thu ổn định",
    height: 44 + (d.total / maxTotal) * 60,
    isPeak: i === 0,
  }));
});

const barX = (i: number) => 34 + i * 54;
const barY = (h: number) => 84 - (h - 44);

// Donut segments from catalog categories (6 design categories)
const categoryMap: Record<
  string,
  { label: string; color: string; order: number }
> = {
  drinks: { label: "Đồ uống", color: "var(--cat-drink)", order: 0 },
  snacks: { label: "Snack", color: "var(--cat-snack)", order: 1 },
  noodles: { label: "Mì & ăn liền", color: "var(--cat-noodle)", order: 2 },
  candy: { label: "Bánh kẹo", color: "var(--cat-sweet)", order: 3 },
  dry: { label: "Đồ khô", color: "var(--cat-dry)", order: 4 },
  combo: { label: "Combo", color: "var(--cat-combo)", order: 5 },
};

const donutSegs = computed(() => {
  const counts: Record<string, number> = {};
  catalog.products.forEach((p) => {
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
  realOrders.value.map((o) => {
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
  }),
);

const filteredOrders = computed(() => {
  const list = allRealOrders.value;
  if (activeTab.value === "all") return list.slice(0, 5);
  return list.filter((o) => o.status === activeTab.value).slice(0, 5);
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
  <PosSkeleton v-if="loading" :lines="3" :blocks="2" />
  <PosError v-if="error" :message="error" tone="coral" />

  <!-- THANH CẦN XỬ LÝ NGAY -->
    <PosAlertBar
      v-if="urgentSkuCount > 0"
      tone="coral"
      :message="`Cần xử lý ngay: ${kpiOutVal > 0 ? kpiOutVal + ' mã hết hàng' : ''} ${kpiLowVal > 0 ? kpiLowVal + ' mã tồn kho thấp' : ''} cần bổ sung.`"
    >
      <template #actions>
        <PosActGroup
          :buttons="[
            {
              label: 'Lọc đơn chờ',
              tone: 'primary',
              handler: () => setTab('wait'),
            },
            { label: 'Lập phiếu nhập', tone: 'ghost' },
          ]"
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
          label: 'Doanh thu hôm nay',
          value: formatVnd(revenueToday),
          delta: '▲ +18%',
          deltaTone: 'up',
          tone: 'neon',
          hint: 'Chi tiết ›',
        }"
        @click="null"
      />
      <KpiTicketCard
        :item="{
          id: 'bills',
          code: 'KPI_02 // BILLS',
          tag: 'LIVE',
          label: 'Đơn hàng mới',
          value: ordersToday + ' đơn',
          delta: '▲ +12%',
          deltaTone: 'up',
          tone: 'sky',
          hint: 'Chi tiết ›',
        }"
        @click="null"
      />
      <KpiTicketCard
        :item="{
          id: 'stock',
          code: 'KPI_03 // SKU_STOCK',
          tag: 'REPLENISH',
          label: 'Sản phẩm sắp hết',
          value: urgentSkuCount + ' mã',
          delta: 'NHẬP NGAY',
          deltaTone: 'warn',
          tone: 'amber',
          hint: 'Xem kho ›',
        }"
        @click="null"
      />
    </section>

    <!-- HÀNG 2: BIỂU ĐỒ DOANH THU 7 NGÀY & TỶ TRỌNG DANH MỤC -->
    <section class="pos-bento-2">
      <div class="receipt-ticket">
        <PosPanelHead
          title="[DOANH_THU_7_NGAY]"
          subtitle="Rê chuột hoặc chạm từng cột để xem chi tiết ngày"
          :tagLabel="`CN • ${barDays[0]?.val || '14.900.000đ'}`"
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
                      <g
            v-for="(b, i) in barDays"
            :key="b.key"
            class="bar-col-group"
            :class="{ active: b.isPeak }"
            :data-day="b.day"
            :data-val="b.val"
            :data-bills="b.bills"
            :data-note="b.note"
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
            <text class="val-txt" :x="barX(i)+16" :y="barY(b.height)-7" text-anchor="middle">{{ b.val }}</text>
            <text :x="barX(i)+16" :y="147" text-anchor="middle">{{ b.day }}</text>
          </g>
        </svg>

        <div class="bar-hover-readout">
          <span>
            <b>{{ barHover?.day || barDays[0]?.day || "Chủ nhật" }}</b>:{' '}
            <span>{{ barHover?.val || barDays[0]?.val || "14.900.000đ" }}</span> (
            <span>{{ barHover?.bills || barDays[0]?.bills || "98 đơn" }}</span>
            )
          </span>
          <span style="color: var(--text-dim)">{{
            barHover?.note || "Cao điểm nhất tuần (14,9 Tr)"
          }}</span>
        </div>
      </div>

      <!-- TỶ TRỌNG DANH MỤC -->
      <div class="receipt-ticket">
        <PosPanelHead
          title="[TY_TRONG_DANH_MUC]"
          subtitle="Biểu đồ 2/3 trái • Giải thích 1/3 phải"
          :tagLabel="`ĐỒ UỐNG • ${donutSegs[0]?.pct || '32%'}`"
          tagTone="neon"
        />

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
        <PosPanelHead
          title="[DON_HANG_GAN_DAY]"
          subtitle="Duyệt &amp; hoàn tất hóa đơn trực tiếp tại quầy"
        />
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

        <div class="pos-table-wrap" style="overflow-x: auto">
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
                    <div
                      v-for="item in getOrderProductItems(o.products)"
                      :key="item.name"
                      class="prod-thumb"
                    >
                      <img
                        width="44"
                        height="44"
                        :src="item.img"
                        :alt="o.products"
                      />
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
                  <PosStatusTag
                    :label="statusLabelMap[o.status]"
                    :tone="statusTone[o.status]"
                  />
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

      <div class="receipt-ticket" id="stockSection">
        <PosPanelHead
          title="[TON_KHO_CAN_NHAP]"
          subtitle="Danh sách sản phẩm cần nhập kho"
          :tagLabel="urgentSkuCount + ' mã'"
          tagTone="amber"
        />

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
</template>

<style scoped>
.pos-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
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

.pos-bento-grow {
  flex: 1 1 auto;
  min-height: 0;
  grid-auto-rows: minmax(0, 1fr);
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
