<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useRoute, useRouter } from 'vue-router';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import { money } from '../domain';
import { isPeriodKey, latestRequest, vietnamDayKey, vietnamPeriod, type PeriodKey } from '../composables/periodFilter';
import type { RevenuePage } from '../types/financialReport';
import PosButton from '../components/common/PosButton.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { matchesAdminSearch } from '../utils/adminSearch';

const s = useAdmin();
const searchQuery = useAdminHeaderSearch();
const route = useRoute();
const router = useRouter();
const period = computed<PeriodKey>(() => isPeriodKey(route.query.period) ? route.query.period : 'month');
const loading = ref(true);
const inventoryLoading = ref(true);
const exportPending = ref(false);
const error = ref('');
const inventoryError = ref('');
const exportError = ref('');
const report = ref<RevenuePage | null>(null);
const dashboardStats = computed(() => report.value?.summary ?? null);
const page = computed(() => report.value?.page ?? 1);
const pageCount = computed(() => Math.max(1, Math.ceil((report.value?.total ?? 0) / (report.value?.pageSize ?? 20))));
const loadedRange = ref(vietnamPeriod(period.value));
const beginRequest = latestRequest();

function reportPath(range: ReturnType<typeof vietnamPeriod>, options: { page: string } | { format: 'csv' }) {
  return `/reports/revenue?${new URLSearchParams({ from: range.from, to: range.to, ...options })}`;
}

async function refreshReport(targetPage = 1, reset = false) {
  const isLatest = beginRequest();
  const range = reset || targetPage === 1 ? vietnamPeriod(period.value) : loadedRange.value;
  loading.value = true;
  error.value = '';
  if (reset) report.value = null;
  try {
    const result = await adminRequest<RevenuePage>(reportPath(range, { page: String(targetPage) }));
    if (!isLatest()) return;
    if (!result.summary || !Array.isArray(result.rows)) throw new Error('Missing financial report');
    report.value = result;
    loadedRange.value = range;
  } catch {
    if (isLatest()) error.value = 'Không tải được báo cáo doanh thu. Vui lòng thử lại.';
  } finally {
    if (isLatest()) loading.value = false;
  }
}

async function refreshInventory() {
  inventoryLoading.value = true;
  inventoryError.value = '';
  try { await s.load(); }
  catch { inventoryError.value = 'Không tải được báo cáo tồn kho.'; }
  finally { inventoryLoading.value = false; }
}

watch(period, () => { void refreshReport(1, true); }, { immediate: true });
onMounted(refreshInventory);

function formatFinancialDate(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}
function optionalMoney(value: number | null) {
  return value === null ? 'Chưa đủ dữ liệu' : money(value);
}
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
function saveCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadInventory() {
  const csv =
    'Danh mục,Số sản phẩm,Giá trị tồn theo giá vốn,Giá trị tồn theo giá bán,Lãi gộp tiềm năng,SKU thiếu giá vốn\r\n' +
    filteredRows.value.map((r) => [
      '"' + (/^[\t\n\r]|^\s*[=+@-]/.test(r.name) ? "'" : '') + r.name.replaceAll('"', '""') + '"',
      r.count, r.unknownCostCount ? '' : r.value, r.retailValue, r.potentialProfit ?? '', r.unknownCostCount,
    ].join(',')).join('\r\n');
  saveCsv('ton-kho.csv', csv);
}
async function downloadRevenue() {
  if (exportPending.value || !report.value || loading.value || error.value) return;
  const range = loadedRange.value;
  exportPending.value = true;
  exportError.value = '';
  try {
    const { csv } = await adminRequest<{ csv: string }>(reportPath(range, { format: 'csv' }));
    const first = vietnamDayKey(new Date(range.from));
    const last = vietnamDayKey(new Date(+new Date(range.to) - 1));
    saveCsv(`doanh-thu-${first}_${last}.csv`, csv);
  } catch { exportError.value = 'Không xuất được CSV doanh thu. Vui lòng thử lại.'; }
  finally { exportPending.value = false; }
}
const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions([
  { type: 'period-group', periods: [
    { label: 'Hôm nay', value: 'today' }, { label: '7 ngày', value: 'week' }, { label: 'Tháng này', value: 'month' },
  ], activeValue: period.value, onChange: (value) => {
    if (isPeriodKey(value)) void router.replace({ path: route.path, query: { ...route.query, period: value } });
  } },
  { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: loading.value || inventoryLoading.value, onClick: () => {
    void refreshReport(); void refreshInventory();
  } },
  { type: 'button', label: exportPending.value ? 'Đang xuất…' : '↓ CSV doanh thu', variant: 'filter',
    disabled: loading.value || exportPending.value || !!error.value || !report.value, onClick: () => { void downloadRevenue(); } },
  { type: 'button', label: '↓ CSV tồn kho', variant: 'filter',
    disabled: inventoryLoading.value || !!inventoryError.value, onClick: downloadInventory },
]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-report-page">

    <PosError v-if="error" :message="error" tone="coral" />
    <PosError v-if="exportError" :message="exportError" tone="coral" />
    <PosSkeleton v-if="loading && !report" :lines="2" :blocks="1" />

    <section v-if="dashboardStats && !error" class="receipt-ticket pos-data-panel">
      <PosPanelHead title="Báo cáo doanh thu &amp; lợi nhuận"
        subtitle="Chỉ tính đơn giao xong trong kỳ (giờ Việt Nam). Đơn cũ thiếu ngày hoàn thành dùng ngày tạo."
        :tagLabel="`${dashboardStats.completedOrders} đơn hoàn thành`" />
      <dl class="revenue-summary">
        <div><dt>Tiền hàng trước voucher</dt><dd>{{ money(dashboardStats.completedOrderSubtotal) }}</dd></div>
        <div><dt>Giảm tiền hàng</dt><dd>{{ money(-dashboardStats.completedOrderMerchandiseDiscount) }}</dd></div>
        <div><dt>Doanh thu thuần tiền hàng</dt><dd>{{ money(dashboardStats.completedOrderNetMerchandiseRevenue) }}</dd></div>
        <div v-if="dashboardStats.completedOrderShippingFee || dashboardStats.completedOrderShippingDiscount">
          <dt>Phí giao sau ưu đãi</dt><dd>{{ money(dashboardStats.completedOrderShippingCollected) }}</dd>
        </div>
        <div><dt>Tổng tiền đơn</dt><dd>{{ money(dashboardStats.completedOrderRevenue) }}</dd></div>
        <div><dt>Giá vốn hàng bán</dt><dd>{{ optionalMoney(dashboardStats.completedOrderCogs) }}</dd></div>
        <div><dt>Lãi gộp sau voucher</dt><dd>
          {{ optionalMoney(dashboardStats.completedOrderNetProfit) }}
          <span v-if="netProfitMarginPct !== null"> ({{ netProfitMarginPct }}%)</span>
        </dd></div>
      </dl>
    </section>

    <section v-if="report && !error" class="receipt-ticket pos-data-panel" :aria-busy="loading">
      <PosPanelHead title="Đơn hàng ghi nhận doanh thu"
        subtitle="Số liệu sau voucher, không cộng phí giao vào doanh thu tiền hàng." />
      <div v-if="report.rows.length === 0" class="pos-empty-cell">Không có đơn hoàn thành trong trang này.</div>
      <div v-else class="pos-table-wrap" role="region" aria-label="Chi tiết doanh thu theo đơn" tabindex="0">
        <table class="pos-table">
          <thead><tr>
            <th scope="col">Mã đơn / Ghi nhận</th><th scope="col">Voucher</th>
            <th scope="col">Tiền hàng thuần</th><th scope="col">Phí giao sau ưu đãi</th>
            <th scope="col">Tổng tiền đơn</th><th scope="col">Giá vốn</th><th scope="col">Lãi gộp</th>
          </tr></thead>
          <tbody><tr v-for="order in report.rows" :key="order.id">
            <th scope="row"><b>{{ order.id }}</b><br />{{ formatFinancialDate(order.recognizedAt) }}
              <br v-if="order.usedCreatedAtFallback" /><small v-if="order.usedCreatedAtFallback">Theo ngày tạo</small>
            </th>
            <td>{{ order.promotionCode || '—' }}<br v-if="order.merchandiseDiscount" />
              <small v-if="order.merchandiseDiscount">{{ money(-order.merchandiseDiscount) }}</small>
            </td>
            <td class="mono">{{ money(order.netMerchandiseRevenue) }}</td>
            <td class="mono">{{ money(order.shippingCollected) }}</td>
            <td class="mono">{{ money(order.total) }}</td>
            <td class="mono">{{ optionalMoney(order.cogs) }}</td>
            <td class="mono">{{ optionalMoney(order.grossProfit) }}</td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="report.rows.length" class="pos-mobile-list" aria-label="Chi tiết doanh thu theo đơn">
        <article v-for="order in report.rows" :key="order.id" class="pos-mobile-card">
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">{{ order.id }}</div>
            <small>{{ formatFinancialDate(order.recognizedAt) }}{{ order.usedCreatedAtFallback ? ' (ngày tạo)' : '' }}</small>
          </div>
          <div class="pos-mobile-card-meta">
            <div v-if="order.promotionCode || order.merchandiseDiscount" class="pos-mobile-card-kv">
              <span>Voucher {{ order.promotionCode }}</span><b>{{ money(-order.merchandiseDiscount) }}</b>
            </div>
            <div class="pos-mobile-card-kv"><span>Tiền hàng thuần</span><b>{{ money(order.netMerchandiseRevenue) }}</b></div>
            <div v-if="order.shippingCollected" class="pos-mobile-card-kv">
              <span>Phí giao sau ưu đãi</span><b>{{ money(order.shippingCollected) }}</b>
            </div>
            <div class="pos-mobile-card-kv"><span>Tổng tiền đơn</span><b>{{ money(order.total) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Giá vốn</span><b>{{ optionalMoney(order.cogs) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Lãi gộp</span><b>{{ optionalMoney(order.grossProfit) }}</b></div>
          </div>
        </article>
      </div>
      <nav v-if="pageCount > 1 || page > 1" class="revenue-pages" aria-label="Phân trang đơn hàng ghi nhận doanh thu">
        <PosButton :disabled="loading || page <= 1" @click="refreshReport(page - 1)">Trang trước</PosButton>
        <span class="mono" aria-live="polite">Trang {{ page }} / {{ pageCount }}</span>
        <PosButton :disabled="loading || page >= pageCount" @click="refreshReport(page + 1)">Trang sau</PosButton>
      </nav>
    </section>

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Giá trị tồn kho theo danh mục</h2>
          <p>Chỉ tính sản phẩm đang kinh doanh · đối chiếu giá vốn bình quân và giá bán niêm yết (115%). Danh mục còn SKU thiếu giá vốn sẽ không hiển thị tổng giá vốn/lãi tiềm năng.</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag-pos tag-pos--sky">{{ filteredRows.length }} / {{ rows.length }} DANH MỤC</span></div>
      </div>
      <PosError v-if="inventoryError" :message="inventoryError" tone="coral" />
      <PosSkeleton v-if="inventoryLoading" :lines="2" :blocks="1" />
      <div v-if="!inventoryLoading && !inventoryError" class="pos-table-wrap">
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
          <tbody v-if="!inventoryLoading && !inventoryError">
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
      <div v-if="!inventoryLoading && !inventoryError" class="pos-mobile-list" aria-label="Giá trị tồn kho theo danh mục">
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
.revenue-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
  gap: 12px 16px;
  margin: 0;
  padding: 16px 18px;
}
.revenue-summary dt { color: var(--text-dim); font-size: var(--fs-xs); }
.revenue-summary dd { margin: 4px 0 0; font-family: var(--font-mono); font-weight: 800; }
.revenue-pages { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 12px 18px; }
@media (max-width: 860px) { .revenue-summary, .revenue-pages { padding: 14px; } }
@media (max-width: 560px) { .revenue-summary, .revenue-pages { padding: 12px; } }
.revenue-pages :deep(button) { min-height: 44px; }
.pos-table th[scope="row"], .pos-mobile-card-title { overflow-wrap: anywhere; }
</style>

