<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { computed, onMounted, ref } from 'vue';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import { money } from '../domain';
import type { PeriodKey } from '../composables/periodFilter';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { matchesAdminSearch } from '../utils/adminSearch';

type DashboardStats = {
  orders: number;
  completedOrders: number;
  completedOrderRevenue: number;
  completedOrderSubtotal: number;
  completedOrderMerchandiseDiscount: number;
  completedOrderNetMerchandiseRevenue: number;
  completedOrderShippingCollected: number;
  completedOrderCogs: number;
  completedOrderCostComplete: boolean;
  completedOrderGrossProfitBeforeVoucher: number | null;
  completedOrderNetProfit: number | null;
};

const s = useAdmin();
const searchQuery = useAdminHeaderSearch();
const loading = ref(true);
const error = ref('');
const quickPeriod = ref<PeriodKey>('month');
const dashboardStats = ref<DashboardStats | null>(null);

function selectedDateRange(period: PeriodKey) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') start.setDate(start.getDate() - 6);
  if (period === 'month') start.setDate(1);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const chartStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return { from: start.toISOString(), to: end.toISOString(), chartFrom: chartStart.toISOString(), chartTo: end.toISOString() };
}

async function refreshReport() {
  loading.value = true;
  error.value = '';
  const { from, to, chartFrom, chartTo } = selectedDateRange(quickPeriod.value);
  try {
    const [, stats] = await Promise.all([
      s.load(),
      adminRequest<DashboardStats>(
        `/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&chartFrom=${encodeURIComponent(chartFrom)}&chartTo=${encodeURIComponent(chartTo)}`,
      ),
    ]);
    dashboardStats.value = stats;
  }
  catch { error.value = 'Không tải được dữ liệu báo cáo. Kiểm tra kết nối và thử lại.'; }
  finally { loading.value = false; }
}
onMounted(refreshReport);
const rows = computed(() =>
  s.categories.map((c) => {
    const activeItems = s.products.filter((p) => p.active && p.category === c.id);
    const unknownCostCount = activeItems.filter((p) => p.stock > 0 && !p.costKnown).length;
    const costValue = activeItems
      .filter((p) => p.costKnown)
      .reduce((n, p) => n + (p.costPrice ?? 0) * p.stock, 0);
    const retailValue = activeItems.reduce((n, p) => n + p.price * p.stock, 0);
    return {
      name: c.name,
      count: activeItems.length,
      unknownCostCount,
      value: costValue,
      retailValue,
      potentialProfit: unknownCostCount ? null : retailValue - costValue,
    };
  }),
);
const filteredRows = computed(() => rows.value.filter((row) => matchesAdminSearch(searchQuery.value, row.name)));
const totalUnknownCost = computed(() => filteredRows.value.reduce((n, r) => n + r.unknownCostCount, 0));
const totalCostValue = computed(() => filteredRows.value.reduce((n, r) => n + r.value, 0));
const totalRetailValue = computed(() => filteredRows.value.reduce((n, r) => n + r.retailValue, 0));
const netProfitMarginPct = computed(() => {
  const st = dashboardStats.value;
  if (!st?.completedOrderCostComplete || st.completedOrderNetProfit === null || st.completedOrderNetMerchandiseRevenue <= 0) return null;
  return Math.round((st.completedOrderNetProfit / st.completedOrderNetMerchandiseRevenue) * 1000) / 10;
});
function download() {
  const csv =
    'Danh mục,Số sản phẩm,Giá trị tồn theo giá vốn,Giá trị tồn theo giá bán,Lãi gộp tiềm năng,SKU thiếu giá vốn\n' +
    filteredRows.value
      .map((r) => [JSON.stringify(r.name), r.count, r.unknownCostCount ? '' : r.value, r.retailValue, r.potentialProfit ?? '', r.unknownCostCount].join(','))
      .join('\n');
  const url = URL.createObjectURL(
    new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'inventory-report.csv';
  a.click();
  URL.revokeObjectURL(url);
}
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'period-group',periods:[{label:'Hôm nay',value:'today'},{label:'7 ngày',value:'week'},{label:'Tháng này',value:'month'}],activeValue:quickPeriod.value,onChange:(v)=>{quickPeriod.value=v as PeriodKey;void refreshReport();}},{type:'button',label:loading.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:loading.value,onClick:()=>{void refreshReport();}},{type:'button',label:'↓ Xuất CSV',variant:'filter',disabled:loading.value,onClick:()=>{void download();}}]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-report-page">

    <PosError v-if="error" :message="error" tone="coral" />
    <PosSkeleton v-if="loading" :lines="2" :blocks="1" />

    <section v-if="dashboardStats && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Báo cáo doanh thu &amp; lợi nhuận</h2>
          <p>Tính trên các đơn đã giao hoàn tất (completed) theo thời gian hoàn thành · miễn phí giao hàng nội bộ</p>
        </div>
        <span class="tag-pos tag-pos--neon">{{ dashboardStats.completedOrders }} / {{ dashboardStats.orders }} ĐƠN HOÀN THÀNH</span>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Doanh thu hàng gốc</th>
              <th>Giảm giá voucher</th>
              <th>Doanh thu thuần</th>
              <th>Giá vốn hàng bán (COGS)</th>
              <th>Lãi gộp sau voucher</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="mono">{{ money(dashboardStats.completedOrderSubtotal) }}</td>
              <td class="mono">-{{ money(dashboardStats.completedOrderMerchandiseDiscount) }}</td>
              <td class="mono">{{ money(dashboardStats.completedOrderNetMerchandiseRevenue) }}</td>
              <td class="mono">{{ dashboardStats.completedOrderCostComplete ? money(dashboardStats.completedOrderCogs) : 'Chưa đủ dữ liệu' }}</td>
              <td class="mono" :style="dashboardStats.completedOrderNetProfit !== null && dashboardStats.completedOrderNetProfit < 0 ? 'color: var(--coral); font-weight: 800' : 'color: var(--neon); font-weight: 800'">
                <template v-if="dashboardStats.completedOrderCostComplete && dashboardStats.completedOrderNetProfit !== null">
                  {{ money(dashboardStats.completedOrderNetProfit) }}
                  <span v-if="netProfitMarginPct !== null">({{ netProfitMarginPct }}%)</span>
                </template>
                <template v-else>Chưa đủ dữ liệu giá vốn</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Giá trị tồn kho theo danh mục</h2>
          <p>Chỉ tính sản phẩm đang kinh doanh · đối chiếu giá vốn bình quân và giá bán niêm yết (115%). Danh mục còn SKU thiếu giá vốn sẽ không hiển thị tổng giá vốn/lãi tiềm năng.</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag-pos tag-pos--sky">{{ filteredRows.length }} / {{ rows.length }} DANH MỤC</span></div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Danh mục</th>
              <th>Sản phẩm</th>
              <th>Giá trị tồn (giá vốn)</th>
              <th>Giá trị tồn (giá bán)</th>
              <th>Lãi gộp tiềm năng</th>
              <th>SKU thiếu giá vốn</th>
            </tr>
          </thead>
          <tbody v-if="!loading && !error">
            <tr v-for="r in filteredRows" :key="r.name">
              <td>{{ r.name }}</td>
              <td>{{ r.count }}</td>
              <td class="mono">{{ r.unknownCostCount ? 'Chưa đủ dữ liệu' : money(r.value) }}</td>
              <td class="mono">{{ money(r.retailValue) }}</td>
              <td class="mono">{{ r.potentialProfit === null ? 'Chưa đủ dữ liệu' : money(r.potentialProfit) }}</td>
              <td>{{ r.unknownCostCount }}</td>
            </tr>
            <tr v-if="filteredRows.length > 0" style="font-weight: 800">
              <td>Tổng cộng</td>
              <td>{{ filteredRows.reduce((n, r) => n + r.count, 0) }}</td>
              <td class="mono">{{ totalUnknownCost ? 'Chưa đủ dữ liệu' : money(totalCostValue) }}</td>
              <td class="mono">{{ money(totalRetailValue) }}</td>
              <td class="mono">{{ totalUnknownCost ? 'Chưa đủ dữ liệu' : money(totalRetailValue - totalCostValue) }}</td>
              <td>{{ totalUnknownCost }}</td>
            </tr>
            <tr v-if="filteredRows.length === 0">
              <td colspan="6" class="pos-empty-cell">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có dữ liệu báo cáo' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="!loading && !error" class="pos-mobile-list" aria-label="Giá trị tồn kho theo danh mục">
        <div v-if="filteredRows.length === 0" class="pos-mobile-empty">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có dữ liệu báo cáo' }}</div>
        <div
          v-for="r in filteredRows"
          :key="`m-${r.name}`"
          class="pos-mobile-card"
          :class="r.unknownCostCount ? 'pos-mobile-card--amber' : ''"
        >
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">{{ r.name }}</div>
            <span class="tag-pos tag-pos--sky">{{ r.count }} SP</span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Giá trị tồn (giá vốn)</span>
              <b class="mono">{{ r.unknownCostCount ? 'Chưa đủ dữ liệu' : money(r.value) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Giá trị tồn (giá bán)</span>
              <b class="mono">{{ money(r.retailValue) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Lãi gộp tiềm năng</span>
              <b class="mono">{{ r.potentialProfit === null ? 'Chưa đủ dữ liệu' : money(r.potentialProfit) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>SKU thiếu giá vốn</span>
              <b class="mono">{{ r.unknownCostCount }}</b>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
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
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}
</style>

