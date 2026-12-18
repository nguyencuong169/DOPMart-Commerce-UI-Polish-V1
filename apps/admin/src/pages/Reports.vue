<script setup lang="ts">
import { computed, nextTick, ref, watch, watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useRoute, useRouter } from 'vue-router';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import { money } from '../domain';
import { isPeriodKey, latestRequest, vietnamDayKey, vietnamPeriod, type PeriodKey } from '../composables/periodFilter';
import type { RevenuePage } from '../types/financialReport';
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
  { value: 'inventory', label: 'Tồn kho' },
] as const;
type ReportTab = typeof reportTabs[number]['value'];
const activeTab = computed<ReportTab>(() => route.query.tab === 'inventory' ? 'inventory' : 'revenue');
async function changeTab(tab: ReportTab) {
  if (tab === activeTab.value) return;
  const query = { ...route.query };
  if (tab === 'inventory') query.tab = tab;
  else delete query.tab;
  await router.push({ path: route.path, query });
}
async function onTabKey(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 'revenue'
    : event.key === 'End' ? 'inventory'
      : activeTab.value === 'inventory' ? 'revenue' : 'inventory';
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
const exportError = ref('');
const report = ref<RevenuePage | null>(null);
const dashboardStats = computed(() => report.value?.summary ?? null);
const page = computed(() => report.value?.page ?? 1);
const pageCount = computed(() => Math.max(1, Math.ceil((report.value?.total ?? 0) / (report.value?.pageSize ?? 20))));
const loadedRange = ref(vietnamPeriod(period.value));
let requestedPeriod: PeriodKey | null = null;
let inventoryStarted = false;
const beginRequest = latestRequest();

function reportPath(range: ReturnType<typeof vietnamPeriod>, options: { page: string } | { format: 'csv' }) {
  return `/reports/revenue?${new URLSearchParams({ from: range.from, to: range.to, ...options })}`;
}

async function refreshReport(targetPage = 1, reset = false) {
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
const netProfitMarginPct = computed(() => {
  const st = dashboardStats.value;
  if (!st?.completedOrderCostComplete || st.completedOrderNetProfit === null || st.completedOrderNetMerchandiseRevenue === null || st.completedOrderNetMerchandiseRevenue <= 0) return null;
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
    'Danh mục,Số sản phẩm,Giá trị tồn theo giá vốn,Giá trị tồn theo giá bán,Lãi gộp tiềm năng,SKU thiếu giá vốn,SKU thiếu giá bán cơ sở\r\n' +
    filteredRows.value.map((r) => [
      '"' + (/^[\t\n\r]|^\s*[=+@-]/.test(r.name) ? "'" : '') + r.name.replaceAll('"', '""') + '"',
      r.count, r.unknownCostCount ? '' : r.value, r.retailValue ?? '', r.potentialProfit ?? '', r.unknownCostCount, r.unknownBasePriceCount,
    ].join(',')).join('\r\n');
  const day = vietnamDayKey(new Date());
  saveCsv(`ton-kho-${searchQuery.value.trim() ? 'theo-bo-loc-' : ''}${day}.csv`, csv);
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
watchEffect(() => {
  if (activeTab.value === 'inventory') {
    shellActions.setActions([
      { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: inventoryLoading.value, onClick: () => { void refreshInventory(); } },
    ]);
    return;
  }
  shellActions.setActions([
    { type: 'period-group', periods: [
      { label: 'Hôm nay', value: 'today' }, { label: '7 ngày', value: 'week' }, { label: 'Tháng này', value: 'month' },
    ], activeValue: period.value, onChange: (value) => {
      if (isPeriodKey(value)) void router.replace({ path: route.path, query: { ...route.query, period: value } });
    } },
    { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: loading.value, onClick: () => { void refreshReport(); } },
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
      <b>Kỳ báo cáo · {{ rangeLabel }}</b>
      <span>Chỉ tính đơn đã giao trong kỳ theo giờ Việt Nam. Đơn cũ thiếu ngày hoàn thành dùng ngày tạo.</span>
    </div>
    <PosError v-if="error" :message="error" tone="coral" />
    <PosError v-if="exportError" :message="exportError" tone="coral" />
    <PosSkeleton v-if="loading && !report" :lines="2" :blocks="1" />

    <section v-if="dashboardStats && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Doanh thu và lãi gộp</h2>
          <p>{{ dashboardStats.completedOrders }} đơn đã giao · Không gồm phí giao trong doanh thu tiền hàng</p>
        </div>
        <button type="button" class="pos-btn report-export" :aria-label="`Xuất CSV doanh thu kỳ ${rangeLabel}`" :disabled="loading || exportPending" @click="downloadRevenue">
          {{ exportPending ? 'Đang xuất…' : '↓ CSV kỳ này' }}
        </button>
      </div>
      <PosAlertBar v-if="dashboardStats.completedOrderUnreconciledCount" tone="amber" role="status">
        {{ dashboardStats.completedOrderUnreconciledCount }} đơn chưa tách được tiền hàng và phí giao. Tổng tiền đơn vẫn lấy theo số đã lưu.
      </PosAlertBar>
      <dl class="revenue-summary revenue-summary--key">
        <div><dt>Doanh thu thuần tiền hàng</dt><dd>{{ optionalMoney(dashboardStats.completedOrderNetMerchandiseRevenue) }}</dd></div>
        <div><dt>Voucher giảm tiền hàng</dt><dd>{{ reportMoney(-dashboardStats.completedOrderMerchandiseDiscount) }}</dd></div>
        <div><dt>Lãi gộp sau giảm giá</dt><dd>
          {{ optionalMoney(dashboardStats.completedOrderNetProfit) }}
          <span v-if="netProfitMarginPct !== null"> ({{ netProfitMarginPct }}%)</span>
        </dd></div>
      </dl>
      <dl class="revenue-summary">
        <div><dt>Tiền hàng trước voucher</dt><dd>{{ reportMoney(dashboardStats.completedOrderSubtotal) }}</dd></div>
        <div v-if="dashboardStats.completedOrderUnclassifiedDiscount">
          <dt>Giảm chưa phân loại</dt><dd>{{ reportMoney(-dashboardStats.completedOrderUnclassifiedDiscount) }}</dd>
        </div>
        <div><dt>Giá vốn hàng bán</dt><dd>{{ optionalMoney(dashboardStats.completedOrderCogs) }}</dd></div>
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
            <th scope="row"><b>{{ order.id }}</b><br />{{ formatFinancialDate(order.recognizedAt) }}
              <br v-if="order.usedCreatedAtFallback" /><small v-if="order.usedCreatedAtFallback">Theo ngày tạo</small>
            </th>
            <td>{{ order.promotionCode || '—' }}<br v-if="order.merchandiseDiscount" />
              <small v-if="order.merchandiseDiscount">{{ reportMoney(-order.merchandiseDiscount) }}</small>
              <small v-if="order.unclassifiedDiscount"><br />Giảm chưa phân loại: {{ reportMoney(-order.unclassifiedDiscount) }}</small>
              <small v-if="order.needsReconciliation"><br />Cần đối chiếu</small>
            </td>
            <td class="mono">{{ optionalMoney(order.netMerchandiseRevenue) }}</td>
            <td class="mono">{{ optionalMoney(order.shippingCollected) }}</td>
            <td class="mono">{{ reportMoney(order.total) }}</td>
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
              <span>Voucher {{ order.promotionCode }}</span><b>{{ reportMoney(-order.merchandiseDiscount) }}</b>
            </div>
            <div v-if="order.unclassifiedDiscount" class="pos-mobile-card-kv">
              <span>Giảm chưa phân loại</span><b>{{ reportMoney(-order.unclassifiedDiscount) }}</b>
            </div>
            <p v-if="order.needsReconciliation">Cần đối chiếu tiền hàng và phí giao.</p>
            <div class="pos-mobile-card-kv"><span>Tiền hàng thuần</span><b>{{ optionalMoney(order.netMerchandiseRevenue) }}</b></div>
            <div v-if="order.shippingCollected !== 0" class="pos-mobile-card-kv">
              <span>Phí giao sau ưu đãi</span><b>{{ optionalMoney(order.shippingCollected) }}</b>
            </div>
            <div class="pos-mobile-card-kv"><span>Tổng tiền đơn</span><b>{{ reportMoney(order.total) }}</b></div>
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

    </div>

    <div v-show="activeTab === 'inventory'" id="reports-panel-inventory" class="report-tabpanel"
      role="tabpanel" aria-labelledby="reports-tab-inventory" tabindex="0">
    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Giá trị tồn kho theo danh mục</h2>
          <p>Tồn kho hiện tại · {{ filteredRows.length }} / {{ rows.length }} danh mục</p>
        </div>
        <button type="button" class="pos-btn report-export" :disabled="inventoryLoading || !!inventoryError || !filteredRows.length" @click="downloadInventory">{{ searchQuery.trim() ? '↓ CSV kết quả lọc' : '↓ CSV tồn hiện tại' }}</button>
      </div>
      <details class="report-method">
        <summary>Cách tính giá trị tồn</summary>
        <p>Chỉ tính tồn vật lý của sản phẩm đang kinh doanh, gồm phần đang giữ. Dùng giá vốn bình quân và giá bán mỗi đơn vị cơ sở, không dùng giá của cả lốc. Chỉ hiện tổng tiền khi đủ giá tương ứng.</p>
      </details>
      <PosError v-if="inventoryError" :message="inventoryError" tone="coral" />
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
            <tr v-for="r in filteredRows" :key="r.id">
              <td>{{ r.name }}</td>
              <td>{{ r.count }}</td>
              <td class="mono">{{ inventoryAmount(r.unknownCostCount ? null : r.value) }}</td>
              <td class="mono">{{ inventoryAmount(r.retailValue) }}</td>
              <td class="mono">{{ inventoryAmount(r.potentialProfit) }}</td>
              <td>{{ r.unknownCostCount }}</td>
              <td>{{ r.unknownBasePriceCount }}</td>
            </tr>
            <tr v-if="filteredRows.length > 0" style="font-weight: 800">
              <td>Tổng cộng</td>
              <td>{{ totalProducts }}</td>
              <td class="mono">{{ inventoryAmount(totalCostValue) }}</td>
              <td class="mono">{{ inventoryAmount(totalRetailValue) }}</td>
              <td class="mono">{{ inventoryAmount(totalPotentialProfit) }}</td>
              <td>{{ totalUnknownCost }}</td>
              <td>{{ totalUnknownBasePrice }}</td>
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
            <div class="pos-mobile-card-kv"><span>Giá trị tồn (giá vốn)</span>
              <b class="mono">{{ inventoryAmount(totalCostValue) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Giá trị tồn (giá bán)</span>
              <b class="mono">{{ inventoryAmount(totalRetailValue) }}</b></div>
            <div class="pos-mobile-card-kv"><span>Lãi gộp tiềm năng</span>
              <b class="mono">{{ inventoryAmount(totalPotentialProfit) }}</b></div>
            <div class="pos-mobile-card-kv"><span>SKU thiếu giá vốn</span><b class="mono">{{ totalUnknownCost }}</b></div>
            <div class="pos-mobile-card-kv"><span>SKU thiếu giá cơ sở</span><b class="mono">{{ totalUnknownBasePrice }}</b></div>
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
              <b class="mono">{{ inventoryAmount(r.unknownCostCount ? null : r.value) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Giá trị tồn (giá bán)</span>
              <b class="mono">{{ inventoryAmount(r.retailValue) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Lãi gộp tiềm năng</span>
              <b class="mono">{{ inventoryAmount(r.potentialProfit) }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>SKU thiếu giá vốn</span>
              <b class="mono">{{ r.unknownCostCount }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>SKU thiếu giá cơ sở</span><b class="mono">{{ r.unknownBasePriceCount }}</b>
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
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
  background: var(--surface-elev);
  border-bottom: 1px dashed var(--line-crisp);
}
.revenue-summary--key dd { color: var(--text-ink); font-size: var(--fs-lg); }
.revenue-summary dt { color: var(--text-dim); font-size: var(--fs-xs); }
.revenue-summary dd { margin: 4px 0 0; font-family: var(--font-mono); font-weight: 800; }
.revenue-pages { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 12px 18px; }
@media (max-width: 860px) {
  .revenue-summary, .revenue-pages, .report-method { padding: 12px 14px; }
  .report-tabs { width: 100%; }
  .report-tabs button { flex: 1 1 0; min-width: 0; min-height: 44px; }
  .report-export { min-height: 44px; }
}
@media (max-width: 560px) { .revenue-summary, .revenue-pages { padding: 12px; } }
.revenue-pages :deep(button) { min-height: 44px; }
.pos-report-page .pos-table th[scope="row"] {
  position: static; white-space: normal; overflow-wrap: anywhere;
  color: var(--text-sub); letter-spacing: normal; font-weight: 600;
}
.pos-mobile-card-title { overflow-wrap: anywhere; }
</style>

