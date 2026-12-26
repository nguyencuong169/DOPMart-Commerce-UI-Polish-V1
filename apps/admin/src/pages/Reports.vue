<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useRoute, useRouter } from 'vue-router';
import { adminRequest, staff } from '../auth';
import { useAdmin } from '../store';
import { money } from '../domain';
import { isPeriodKey, latestRequest, vietnamDayKey, vietnamPeriod, type PeriodKey } from '../composables/periodFilter';
import type { RevenuePage, RevenueWorkbookData } from '../types/financialReport';
import SkuReconciliation from '../components/common/SkuReconciliation.vue';
import PosButton from '../components/common/PosButton.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { matchesAdminSearch } from '../utils/adminSearch';
import { inventoryValuation } from '../utils/inventoryValuation';

const s = useAdmin();
const searchQuery = useAdminHeaderSearch();
const route = useRoute();
const router = useRouter();
const reportTabs = [
  { value: 'revenue', label: 'Doanh thu' },
  { value: 'sku', label: 'Đối soát SKU' },
  { value: 'inventory', label: 'Tồn kho' },
] as const;
type ReportTab = typeof reportTabs[number]['value'];
const activeTab = computed<ReportTab>(() => route.query.tab === 'inventory' || route.query.tab === 'sku' ? route.query.tab : 'revenue');
async function changeTab(tab: ReportTab) {
  if (tab === activeTab.value) return;
  const query = { ...route.query };
  if (tab !== 'revenue') query.tab = tab;
  else delete query.tab;
  await router.push({ path: route.path, query });
}
async function onTabKey(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 'revenue'
    : event.key === 'End' ? 'inventory'
      : reportTabs[(reportTabs.findIndex(t=>t.value===activeTab.value)+(event.key==='ArrowRight'?1:reportTabs.length-1))%reportTabs.length].value;
  await changeTab(next);
  await nextTick();
  document.getElementById(`reports-tab-${next}`)?.focus();
}
const period = computed<PeriodKey>(() => isPeriodKey(route.query.period) ? route.query.period : 'month');
const loading = ref(true);
const inventoryLoading = ref(true);
const exportPending = ref(false);
const error = ref('');
const inventoryError = ref('');
const inventoryExportError = ref('');
const inventoryExportPending = ref(false);
const exportError = ref('');
const report = ref<RevenuePage | null>(null);
const dashboardStats = computed(() => report.value?.summary ?? null);
const page = computed(() => report.value?.page ?? 1);
const pageCount = computed(() => Math.max(1, Math.ceil((report.value?.total ?? 0) / (report.value?.pageSize ?? 20))));
const loadedRange = ref(vietnamPeriod(period.value));
let requestedPeriod: PeriodKey | null = null;
let inventoryStarted = false;
const beginRequest = latestRequest();
let exportScope = 0;
function resetExportScope() {
  ++exportScope;
  exportPending.value = inventoryExportPending.value = false;
  exportError.value = inventoryExportError.value = '';
}
watch([activeTab, period, () => staff.value?.id], resetExportScope, { flush: 'sync' });
onBeforeUnmount(resetExportScope);

function reportPath(range: ReturnType<typeof vietnamPeriod>, options: { page: string } | { format: 'workbook-data' }) {
  return `/reports/revenue?${new URLSearchParams({ from: range.from, to: range.to, ...options })}`;
}

async function refreshReport(targetPage = 1, reset = false) {
  if (exportPending.value && !reset) return;
  requestedPeriod = period.value;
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
  if (inventoryExportPending.value) return;
  inventoryStarted = true;
  inventoryLoading.value = true;
  inventoryError.value = '';
  try { await s.load(); }
  catch { inventoryError.value = 'Không tải được báo cáo tồn kho.'; }
  finally { inventoryLoading.value = false; }
}

watch([activeTab, period], ([tab, current]) => {
  if (tab === 'revenue' && requestedPeriod !== current) void refreshReport(1, true);
  if (tab === 'inventory' && !inventoryStarted) void refreshInventory();
}, { immediate: true });

function formatFinancialDate(iso: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}
function reportMoney(value: number) {
  return money(value === 0 ? 0 : value);
}
function optionalMoney(value: number | null) {
  return value === null ? 'Chưa đủ dữ liệu' : reportMoney(value);
}
const inventoryCurrency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
function inventoryAmount(value: bigint | null) {
  return value === null ? 'Chưa đủ dữ liệu' : inventoryCurrency.format(value);
}
const rows = computed(() =>
  s.categories.map(category => ({
    id: category.id,
    name: category.name,
    ...inventoryValuation(s.products.filter(product => product.category === category.id)),
  })),
);
const filteredRows = computed(() => rows.value.filter((row) => matchesAdminSearch(searchQuery.value, row.name)));
const totalProducts = computed(() => filteredRows.value.reduce((n, row) => n + row.count, 0));
const totalUnknownCost = computed(() => filteredRows.value.reduce((n, r) => n + r.unknownCostCount, 0));
const totalUnknownBasePrice = computed(() => filteredRows.value.reduce((n, r) => n + r.unknownBasePriceCount, 0));
const totalCostValue = computed(() => totalUnknownCost.value ? null : filteredRows.value.reduce((n, r) => n + r.value, 0n));
const totalRetailValue = computed(() => totalUnknownBasePrice.value ? null : filteredRows.value.reduce((n, r) => n + (r.retailValue ?? 0n), 0n));
const totalPotentialProfit = computed(() => totalRetailValue.value === null || totalCostValue.value === null
  ? null : totalRetailValue.value - totalCostValue.value);
const grossProfitStatus = computed(() => {
  const stats = dashboardStats.value;
  if (!stats) return { label: 'Lãi/lỗ gộp sau giảm giá', tone: 'neutral', detail: '' } as const;
  const profit = stats.completedOrderNetProfit;
  if (profit === null) return { label: 'Lãi/lỗ gộp sau giảm giá', tone: 'warning',
    detail: stats.completedOrderCostComplete ? 'Cần đối chiếu tiền hàng' : 'Thiếu giá vốn' } as const;
  if (profit < 0) return { label: 'Lỗ gộp sau giảm giá', tone: 'negative', detail: '' } as const;
  if (profit > 0) return { label: 'Lãi gộp sau giảm giá', tone: 'positive', detail: '' } as const;
  return { label: stats.completedOrders ? 'Hòa vốn sau giảm giá' : 'Lãi gộp sau giảm giá', tone: 'neutral', detail: '' } as const;
});
const netProfitMarginPct = computed(() => {
  const st = dashboardStats.value;
  if (!st?.completedOrderCostComplete || st.completedOrderNetProfit === null || st.completedOrderNetMerchandiseRevenue === null || st.completedOrderNetMerchandiseRevenue <= 0) return null;
  return Math.round((st.completedOrderNetProfit / st.completedOrderNetMerchandiseRevenue) * 1000) / 10;
});
async function downloadInventory() {
  if (inventoryExportPending.value || inventoryLoading.value || inventoryError.value || !filteredRows.value.length) return;
  const scope = exportScope;
  inventoryExportPending.value = true;
  inventoryExportError.value = '';
  try {
    const { inventoryWorkbook, saveReportWorkbook } = await import('../utils/reportWorkbook');
    if (scope !== exportScope) return;
    const items = filteredRows.value.map(r => ({
      name: r.name, count: r.count, cost: r.unknownCostCount ? null : r.value,
      retail: r.retailValue, profit: r.potentialProfit,
      unknownCostCount: r.unknownCostCount, unknownBasePriceCount: r.unknownBasePriceCount,
    }));
    if (!items.length) return;
    const day = vietnamDayKey(new Date());
    const bytes = inventoryWorkbook(items, {
      name: 'Tổng cộng', count: totalProducts.value, cost: totalCostValue.value, retail: totalRetailValue.value,
      profit: totalPotentialProfit.value, unknownCostCount: totalUnknownCost.value,
      unknownBasePriceCount: totalUnknownBasePrice.value,
    }, day);
    saveReportWorkbook('ton-kho-' + (searchQuery.value.trim() ? 'theo-bo-loc-' : '') + day + '.xlsx', bytes);
  } catch {
    if (scope === exportScope) inventoryExportError.value = 'Không xuất được Excel tồn kho. Vui lòng thử lại.';
  } finally {
    if (scope === exportScope) inventoryExportPending.value = false;
  }
}

async function downloadRevenue() {
  if (exportPending.value || !report.value || loading.value || error.value) return;
  const range = loadedRange.value;
  const scope = exportScope;
  const currentPage = page.value;
  exportPending.value = true;
  exportError.value = '';
  try {
    const [data, { revenueWorkbook, saveReportWorkbook }] = await Promise.all([
      adminRequest<RevenueWorkbookData>(reportPath(range, { format: 'workbook-data' })),
      import('../utils/reportWorkbook'),
    ]);
    if (scope !== exportScope) return;
    if (!data.summary || !Array.isArray(data.rows) || data.rows.length !== data.total || data.pageSize < 1)
      throw new Error('Incomplete revenue snapshot');
    const first = vietnamDayKey(new Date(range.from));
    const last = vietnamDayKey(new Date(+new Date(range.to) - 1));
    const bytes = revenueWorkbook(data, first, last);
    // The displayed page and every row in the file come from one PostgreSQL snapshot.
    // Keep the current page when possible if the number of pages has changed.
    const nextPage = Math.max(1, Math.min(currentPage, Math.ceil(data.total / data.pageSize)));
    const start = (nextPage - 1) * data.pageSize;
    report.value = { summary: data.summary, total: data.total, page: nextPage, pageSize: data.pageSize,
      rows: data.rows.slice(start, start + data.pageSize) };
    saveReportWorkbook('doanh-thu-' + first + '_' + last + '.xlsx', bytes);
  } catch (error) {
    if (scope === exportScope) exportError.value = error instanceof Error && error.message.startsWith('Quá nhiều dòng')
      ? error.message : 'Không xuất được Excel doanh thu. Vui lòng thử lại.';
  } finally {
    if (scope === exportScope) exportPending.value = false;
  }
}
const sku = ref<InstanceType<typeof SkuReconciliation> | null>(null);
const skuBusy=ref(false);
const shellActions = provideHeaderActions();
watchEffect(() => {
  if (activeTab.value === 'inventory') {
    shellActions.setActions([
      { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: inventoryLoading.value || inventoryExportPending.value, onClick: () => { void refreshInventory(); } },
    ]);
    return;
  }
  shellActions.setActions([
    { type: 'period-group', periods: [
      { label: 'Hôm nay', value: 'today' }, { label: '7 ngày', value: 'week' }, { label: 'Tháng này', value: 'month' },
    ], activeValue: period.value, onChange: (value) => {
      if (isPeriodKey(value)) void router.replace({ path: route.path, query: { ...route.query, period: value } });
    } },
    { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: activeTab.value==='sku' ? skuBusy.value : loading.value || exportPending.value, onClick: () => { if(activeTab.value==='sku') void sku.value?.refresh(); else void refreshReport(); } },
  ]);
});
const rangeLabel = computed(() => {
  const range = !report.value ? vietnamPeriod(period.value) : loadedRange.value;
  const format = (iso: string) => iso.split('-').reverse().join('/');
  const first = format(vietnamDayKey(new Date(range.from)));
  const last = format(vietnamDayKey(new Date(+new Date(range.to) - 1)));
  return first === last ? first : `${first} – ${last}`;
});
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-report-page">
    <div class="report-tabs" role="tablist" aria-label="Loại báo cáo" @keydown="onTabKey">
      <button v-for="tab in reportTabs" :id="`reports-tab-${tab.value}`" :key="tab.value"
        type="button" role="tab" :aria-selected="activeTab === tab.value"
        :aria-controls="`reports-panel-${tab.value}`" :tabindex="activeTab === tab.value ? 0 : -1"
        @click="changeTab(tab.value)">{{ tab.label }}</button>
    </div>

    <div v-show="activeTab === 'revenue'" id="reports-panel-revenue" class="report-tabpanel"
      role="tabpanel" aria-labelledby="reports-tab-revenue" tabindex="0">
    <div class="report-period-note">
      <div class="report-period-heading">
        <b>Kỳ báo cáo · {{ rangeLabel }}</b>
        <span v-if="dashboardStats && !loading && !error" class="report-delivered">{{ dashboardStats.completedOrders }} đơn đã giao</span>
      </div>
      <span>Chỉ tính đơn đã giao trong kỳ theo giờ Việt Nam. Đơn cũ thiếu ngày hoàn thành dùng ngày tạo.</span>
    </div>
    <PosError v-if="error" :message="error" tone="coral" />
    <PosError v-if="exportError" :message="exportError" tone="coral" />
    <PosSkeleton v-if="loading && !report" :lines="2" :blocks="1" />

    <section v-if="dashboardStats && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Doanh thu và lãi gộp</h2>
          <p>Doanh thu tiền hàng không gồm phí giao</p>
        </div>
        <PosButton tone="primary" class="report-export" :aria-label="`Xuất Excel doanh thu kỳ ${rangeLabel}`"
          :disabled="loading" :loading="exportPending" @click="downloadRevenue">
          {{ exportPending ? 'Đang xuất…' : 'Xuất Excel' }}
        </PosButton>
      </div>
      <PosAlertBar v-if="dashboardStats.completedOrderUnreconciledCount" tone="amber" role="status">
        {{ dashboardStats.completedOrderUnreconciledCount }} đơn chưa tách được tiền hàng và phí giao. Tổng tiền đơn vẫn lấy theo số đã lưu.
      </PosAlertBar>
      <dl class="revenue-summary revenue-summary--key">
        <div><dt>Doanh thu thuần tiền hàng</dt>
          <dd :class="dashboardStats.completedOrderNetMerchandiseRevenue === null
            ? 'report-value--unknown report-tone--warning' : 'report-tone--info'">
            {{ optionalMoney(dashboardStats.completedOrderNetMerchandiseRevenue) }}
          </dd>
        </div>
        <div>
          <dt>{{ grossProfitStatus.label }}</dt>
          <dd :class="['report-tone--' + grossProfitStatus.tone, { 'report-value--unknown': dashboardStats.completedOrderNetProfit === null }]">
            {{ optionalMoney(dashboardStats.completedOrderNetProfit) }}
            <span v-if="netProfitMarginPct !== null" class="report-profit-margin">{{ netProfitMarginPct }}%</span>
          </dd>
          <p v-if="grossProfitStatus.detail" class="report-kpi-note">{{ grossProfitStatus.detail }}</p>
        </div>
      </dl>
      <dl class="revenue-summary">
        <div><dt>Voucher giảm tiền hàng</dt><dd>{{ reportMoney(-dashboardStats.completedOrderMerchandiseDiscount) }}</dd></div>
        <div><dt>Tiền hàng trước voucher</dt><dd>{{ reportMoney(dashboardStats.completedOrderSubtotal) }}</dd></div>
        <div v-if="dashboardStats.completedOrderUnclassifiedDiscount">
          <dt>Giảm chưa phân loại</dt><dd>{{ reportMoney(-dashboardStats.completedOrderUnclassifiedDiscount) }}</dd>
        </div>
        <div><dt>Giá vốn hàng bán</dt><dd>{{ optionalMoney(dashboardStats.completedOrderCogs) }}</dd></div>
        <div v-if="dashboardStats.completedOrderCostAdjustment !== undefined"><dt>Giá vốn gốc</dt><dd>{{ optionalMoney(dashboardStats.completedOrderOriginalCogs ?? null) }}</dd></div>
        <div v-if="dashboardStats.completedOrderCostAdjustment !== undefined"><dt>Điều chỉnh giá vốn hóa đơn</dt><dd>{{ dashboardStats.completedOrderCostAdjustment > 0 ? '+' : '' }}{{ reportMoney(dashboardStats.completedOrderCostAdjustment) }}</dd></div>
        <div v-if="dashboardStats.completedOrderShippingFee || dashboardStats.completedOrderShippingDiscount">
          <dt>Phí giao sau ưu đãi</dt><dd>{{ optionalMoney(dashboardStats.completedOrderShippingCollected) }}</dd>
        </div>
        <div><dt>Tổng tiền đơn</dt><dd>{{ reportMoney(dashboardStats.completedOrderRevenue) }}</dd></div>
      </dl>
    </section>

    <section v-if="report && !error" class="receipt-ticket pos-data-panel" :aria-busy="loading">
      <PosPanelHead title="Đơn hàng ghi nhận doanh thu"
        subtitle="Số liệu sau giảm giá, không cộng phí giao vào doanh thu tiền hàng." />
      <div v-if="report.rows.length === 0" class="pos-empty-cell">Không có đơn hoàn thành trong trang này.</div>
      <div v-else class="pos-table-wrap" role="region" aria-label="Chi tiết doanh thu theo đơn" tabindex="0">
        <table class="pos-table">
          <thead><tr>
            <th scope="col">Mã đơn / Ghi nhận</th><th scope="col">Ưu đãi</th>
            <th scope="col">Tiền hàng thuần</th><th scope="col">Phí giao sau ưu đãi</th>
            <th scope="col">Tổng tiền đơn</th><th scope="col">Giá vốn</th><th scope="col">Lãi gộp</th>
          </tr></thead>
          <tbody><tr v-for="order in report.rows" :key="order.id">
            <th scope="row"><b class="mono">{{ order.id }}</b><br />{{ formatFinancialDate(order.recognizedAt) }}
              <br v-if="order.usedCreatedAtFallback" /><small v-if="order.usedCreatedAtFallback">Theo ngày tạo</small>
            </th>
            <td>{{ order.promotionCode || '—' }}<br v-if="order.merchandiseDiscount" />
              <small v-if="order.merchandiseDiscount">{{ reportMoney(-order.merchandiseDiscount) }}</small>
              <small v-if="order.unclassifiedDiscount"><br />Giảm chưa phân loại: {{ reportMoney(-order.unclassifiedDiscount) }}</small>
              <small v-if="order.needsReconciliation"><br />Cần đối chiếu</small>
            </td>
            <td :class="{ mono: order.netMerchandiseRevenue !== null }">{{ optionalMoney(order.netMerchandiseRevenue) }}</td>
            <td :class="{ mono: order.shippingCollected !== null }">{{ optionalMoney(order.shippingCollected) }}</td>
            <td class="mono">{{ reportMoney(order.total) }}</td>
            <td :class="{ mono: order.cogs !== null }">{{ optionalMoney(order.cogs) }}<small v-if="order.costAdjustment !== undefined"><br />Gốc {{ optionalMoney(order.originalCogs ?? null) }}<br />Điều chỉnh {{ order.costAdjustment > 0 ? '+' : '' }}{{ reportMoney(order.costAdjustment) }}</small></td>
            <td :class="{ mono: order.grossProfit !== null }">{{ optionalMoney(order.grossProfit) }}</td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="report.rows.length" class="pos-mobile-list" aria-label="Chi tiết doanh thu theo đơn">
        <article v-for="order in report.rows" :key="order.id" class="pos-mobile-card">
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title mono">{{ order.id }}</div>
            <small>{{ formatFinancialDate(order.recognizedAt) }}{{ order.usedCreatedAtFallback ? ' (ngày tạo)' : '' }}</small>
          </div>
          <div class="pos-mobile-card-meta">
            <div v-if="order.promotionCode || order.merchandiseDiscount" class="pos-mobile-card-kv">
              <span>Voucher {{ order.promotionCode }}</span><b class="mono">{{ reportMoney(-order.merchandiseDiscount) }}</b>
            </div>
            <div v-if="order.unclassifiedDiscount" class="pos-mobile-card-kv">
              <span>Giảm chưa phân loại</span><b class="mono">{{ reportMoney(-order.unclassifiedDiscount) }}</b>
            </div>
            <p v-if="order.needsReconciliation">Cần đối chiếu tiền hàng và phí giao.</p>
            <div class="pos-mobile-card-kv"><span>Tiền hàng thuần</span><b :class="{ mono: order.netMerchandiseRevenue !== null }">{{ optionalMoney(order.netMerchandiseRevenue) }}</b></div>
            <div v-if="order.shippingCollected !== 0" class="pos-mobile-card-kv">
              <span>Phí giao sau ưu đãi</span><b :class="{ mono: order.shippingCollected !== null }">{{ optionalMoney(order.shippingCollected) }}</b>
            </div>
            <div class="pos-mobile-card-kv"><span>Tổng tiền đơn</span><b class="mono">{{ reportMoney(order.total) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Giá vốn</span><b :class="{ mono: order.cogs !== null }">{{ optionalMoney(order.cogs) }}</b></div>
            <div v-if="order.costAdjustment !== undefined" class="pos-mobile-card-kv"><span>Điều chỉnh giá vốn (gốc {{ optionalMoney(order.originalCogs ?? null) }})</span><b class="mono">{{ order.costAdjustment > 0 ? '+' : '' }}{{ reportMoney(order.costAdjustment) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Lãi gộp</span><b :class="{ mono: order.grossProfit !== null }">{{ optionalMoney(order.grossProfit) }}</b></div>
          </div>
        </article>
      </div>
      <nav v-if="pageCount > 1 || page > 1" class="revenue-pages" aria-label="Phân trang đơn hàng ghi nhận doanh thu">
        <PosButton :disabled="loading || exportPending || page <= 1" @click="refreshReport(page - 1)">Trang trước</PosButton>
        <span class="mono" aria-live="polite">Trang {{ page }} / {{ pageCount }}</span>
        <PosButton :disabled="loading || exportPending || page >= pageCount" @click="refreshReport(page + 1)">Trang sau</PosButton>
      </nav>
    </section>

    </div>

    <div v-if="activeTab === 'sku'" id="reports-panel-sku" class="report-tabpanel" role="tabpanel" aria-labelledby="reports-tab-sku" tabindex="0">
      <SkuReconciliation ref="sku" :period="period" :search="searchQuery" @busy="skuBusy=$event" />
    </div>

    <div v-show="activeTab === 'inventory'" id="reports-panel-inventory" class="report-tabpanel"
      role="tabpanel" aria-labelledby="reports-tab-inventory" tabindex="0">
    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Giá trị tồn kho theo danh mục</h2>
          <p>Tồn kho hiện tại · {{ filteredRows.length }} / {{ rows.length }} danh mục</p>
        </div>
        <PosButton tone="primary" class="report-export"
          :aria-label="searchQuery.trim() ? 'Xuất Excel kết quả lọc tồn kho' : 'Xuất Excel tồn hiện tại'"
          :disabled="inventoryLoading || !!inventoryError || !filteredRows.length" :loading="inventoryExportPending" @click="downloadInventory">
          {{ inventoryExportPending ? 'Đang xuất…' : searchQuery.trim() ? 'Xuất Excel theo lọc' : 'Xuất Excel' }}
        </PosButton>
      </div>
      <details class="report-method">
        <summary>Cách tính giá trị tồn</summary>
        <p>Chỉ tính tồn vật lý của sản phẩm đang kinh doanh, gồm phần đang giữ. Dùng giá vốn bình quân và giá bán mỗi đơn vị cơ sở, không dùng giá của cả lốc. Chỉ hiện tổng tiền khi đủ giá tương ứng.</p>
      </details>
      <PosError v-if="inventoryError" :message="inventoryError" tone="coral" />
      <PosError v-if="inventoryExportError" :message="inventoryExportError" tone="coral" />
      <PosSkeleton v-if="inventoryLoading" :lines="2" :blocks="1" />
      <div v-if="!inventoryLoading && !inventoryError" class="pos-table-wrap" role="region" aria-label="Giá trị tồn kho theo danh mục" tabindex="0">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Danh mục</th>
              <th>Sản phẩm</th>
              <th>Giá trị tồn (giá vốn)</th>
              <th>Giá trị tồn (giá bán)</th>
              <th>Lãi gộp tiềm năng</th>
              <th>SKU thiếu giá vốn</th>
              <th>SKU thiếu giá cơ sở</th>
            </tr>
          </thead>
          <tbody v-if="!inventoryLoading && !inventoryError">
            <tr v-if="filteredRows.length" class="report-inventory-total">
              <th scope="row">Tổng cộng</th>
              <td>{{ totalProducts }}</td>
              <td class="report-stock-capital" :class="totalCostValue === null ? 'report-tone--warning' : 'mono report-tone--info'">
                {{ inventoryAmount(totalCostValue) }}
              </td>
              <td class="mono">{{ inventoryAmount(totalRetailValue) }}</td>
              <td class="mono">{{ inventoryAmount(totalPotentialProfit) }}</td>
              <td :class="{ 'report-tone--warning': totalUnknownCost }">{{ totalUnknownCost }}</td>
              <td :class="{ 'report-tone--warning': totalUnknownBasePrice }">{{ totalUnknownBasePrice }}</td>
            </tr>
            <tr v-for="r in filteredRows" :key="r.id">
              <td>{{ r.name }}</td>
              <td>{{ r.count }}</td>
              <td class="mono">{{ inventoryAmount(r.unknownCostCount ? null : r.value) }}</td>
              <td class="mono">{{ inventoryAmount(r.retailValue) }}</td>
              <td class="mono">{{ inventoryAmount(r.potentialProfit) }}</td>
              <td :class="{ 'report-tone--warning': r.unknownCostCount }">{{ r.unknownCostCount }}</td>
              <td :class="{ 'report-tone--warning': r.unknownBasePriceCount }">{{ r.unknownBasePriceCount }}</td>
            </tr>
            <tr v-if="filteredRows.length === 0">
              <td colspan="7" class="pos-empty-cell">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có dữ liệu báo cáo' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="!inventoryLoading && !inventoryError" class="pos-mobile-list" aria-label="Giá trị tồn kho theo danh mục">
        <div v-if="filteredRows.length === 0" class="pos-mobile-empty">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có dữ liệu báo cáo' }}</div>
        <div v-if="filteredRows.length" class="pos-mobile-card" :class="(totalUnknownCost || totalUnknownBasePrice) ? 'pos-mobile-card--amber' : ''"
          aria-label="Tổng giá trị tồn kho theo bộ lọc">
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">Tổng cộng</div>
            <span class="tag-pos tag-pos--sky">{{ totalProducts }} SP</span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv"><span>Vốn đang nằm trong kho</span>
              <b class="report-stock-capital" :class="totalCostValue === null ? 'report-tone--warning' : 'mono report-tone--info'">{{ inventoryAmount(totalCostValue) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Giá trị tồn (giá bán)</span>
              <b :class="{ mono: totalRetailValue !== null }">{{ inventoryAmount(totalRetailValue) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Lãi gộp tiềm năng</span>
              <b :class="{ mono: totalPotentialProfit !== null }">{{ inventoryAmount(totalPotentialProfit) }}</b></div>
            <div v-if="totalUnknownCost || totalUnknownBasePrice" class="report-stock-warnings">
              <span v-if="totalUnknownCost">{{ totalUnknownCost }} SKU thiếu giá vốn</span>
              <span v-if="totalUnknownBasePrice">{{ totalUnknownBasePrice }} SKU thiếu giá cơ sở</span>
            </div>
          </div>
        </div>
        <div
          v-for="r in filteredRows"
          :key="`m-${r.id}`"
          class="pos-mobile-card"
          :class="(r.unknownCostCount || r.unknownBasePriceCount) ? 'pos-mobile-card--amber' : ''"
        >
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">{{ r.name }}</div>
            <span class="tag-pos tag-pos--sky">{{ r.count }} SP</span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Giá trị tồn (giá vốn)</span>
              <b :class="{ mono: !r.unknownCostCount }">{{ inventoryAmount(r.unknownCostCount ? null : r.value) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Giá trị tồn (giá bán)</span>
              <b :class="{ mono: r.retailValue !== null }">{{ inventoryAmount(r.retailValue) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Lãi gộp tiềm năng</span>
              <b :class="{ mono: r.potentialProfit !== null }">{{ inventoryAmount(r.potentialProfit) }}</b>
            </div>
            <div v-if="r.unknownCostCount || r.unknownBasePriceCount" class="report-stock-warnings">
              <span v-if="r.unknownCostCount">{{ r.unknownCostCount }} SKU thiếu giá vốn</span>
              <span v-if="r.unknownBasePriceCount">{{ r.unknownBasePriceCount }} SKU thiếu giá cơ sở</span>
            </div>
          </div>
        </div>
      </div>
    </section>
    </div>
  </div>
</template>

<style scoped>
.report-tabs {
  display: flex; align-items: stretch; gap: 4px; width: fit-content; max-width: 100%;
  padding: 3px; border: 1px solid var(--line-bright); border-radius: 10px; background: var(--surface-pos);
}
.report-tabs button {
  min-width: 110px; min-height: 38px; padding: 6px 12px; border: 1px solid transparent;
  border-radius: 7px; background: transparent; color: var(--text-sub); font-size: var(--fs-sm); font-weight: 700;
}
.report-tabs button[aria-selected="true"] { border-color: var(--line-neon-border); color: var(--neon); background: var(--neon-soft); }
.report-tabs button:focus-visible, .report-tabpanel:focus-visible { outline: 2px solid var(--sky); outline-offset: 2px; }
.report-tabpanel { display: grid; align-content: start; min-width: 0; gap: 12px; }
.report-method { margin: 0; padding: 10px 18px; color: var(--text-dim); font-size: var(--fs-xs); }
.report-period-note { display: grid; gap: 4px; padding: 8px 12px; border-left: 2px solid var(--sky); color: var(--text-sub); font-size: var(--fs-xs); }
.report-period-note b { color: var(--text-ink); }
.report-period-heading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.report-delivered { font-weight: 700; }
.report-method summary { cursor: pointer; width: fit-content; color: var(--text-sub); }
.report-method p { margin: 5px 0 0; }
.pos-report-page .pos-table td:nth-child(n+3), .pos-report-page .pos-table th:nth-child(n+3) { text-align: right; }
#reports-panel-inventory .pos-table td:nth-child(2), #reports-panel-inventory .pos-table th:nth-child(2) { text-align: right; }
.revenue-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
  gap: 12px 16px;
  margin: 0;
  padding: 16px 18px;
}
.revenue-summary--key {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  background: var(--surface-elev);
  border-bottom: 1px dashed var(--line-crisp);
}
.pos-report-page :deep(.panel-head h2) {
  font-family: var(--font-sans); letter-spacing: normal;
}
.revenue-summary dt { color: var(--text-sub); font-size: var(--fs-xs); }
.revenue-summary dd {
  margin: 4px 0 0; font-family: var(--font-mono); font-weight: 800;
  font-size: var(--fs-sm); overflow-wrap: anywhere;
}
.revenue-summary--key dt { font-size: var(--fs-sm); font-weight: 600; }
.revenue-summary--key dd {
  color: var(--text-ink); font-size: var(--fs-xl); line-height: 1.2;
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px;
}
.revenue-summary--key .report-value--unknown { font-family: var(--font-sans); font-size: var(--fs-sm); }
#reports-panel-inventory .report-tone--info, .revenue-summary--key .report-tone--info { color: var(--sky); }
.revenue-summary--key .report-tone--positive { color: var(--neon); }
.revenue-summary--key .report-tone--negative { color: var(--coral); }
#reports-panel-inventory .report-tone--warning, .revenue-summary--key .report-tone--warning { color: var(--amber); }
.report-kpi-note { margin: 4px 0 0; color: var(--text-sub); font-size: var(--fs-xs); }
.report-inventory-total { background: var(--surface-elev); font-weight: 800; }
.report-inventory-total td { border-bottom: 1px solid var(--line-crisp); }
#reports-panel-inventory .report-stock-capital { font-weight: 800; }
#reports-panel-inventory .report-stock-capital.report-tone--info { font-size: var(--fs-md); }
.report-profit-margin { color: var(--text-sub); font-size: var(--fs-xs); }
.report-stock-warnings {
  display: flex; flex-wrap: wrap; gap: 4px 12px; padding-top: 6px;
  border-top: 1px dashed var(--line-crisp); color: var(--amber); font-size: var(--fs-xs);
}
#reports-panel-inventory .pos-mobile-card-kv {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
  align-items: baseline; gap: 4px 10px;
}
#reports-panel-inventory .pos-mobile-card-kv b { text-align: right; overflow-wrap: anywhere; }
.revenue-pages { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 12px 18px; }
@media (max-width: 860px) {
  .revenue-summary, .revenue-pages, .report-method { padding: 12px 14px; }
  .report-tabs { width: 100%; }
  .report-tabs button { flex: 1 1 0; min-width: 0; min-height: 44px; }
  .report-export { min-height: 44px; }
}
@media (max-width: 560px) {
  .revenue-summary, .revenue-pages { padding: 12px; }
  .revenue-summary--key dd { font-size: var(--fs-lg); }
}
.revenue-pages :deep(button) { min-height: 44px; }
.pos-report-page .pos-table th[scope="row"] {
  position: static; white-space: normal; overflow-wrap: anywhere;
  color: var(--text-sub); letter-spacing: normal; font-weight: 600;
}
.pos-mobile-card-title { overflow-wrap: anywhere; }
</style>

