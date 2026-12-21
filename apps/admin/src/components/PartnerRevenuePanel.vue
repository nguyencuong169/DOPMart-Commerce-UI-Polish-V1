<script setup lang="ts">
import { onScopeDispose, ref, watch } from "vue";
import { adminRequest } from "../auth";
import { money } from "../domain";
import { latestRequest, type PeriodKey } from "../composables/periodFilter";
import PosButton from "./common/PosButton.vue";
import PosError from "./common/PosError.vue";
import PosSkeleton from "./common/PosSkeleton.vue";
import QuickPeriod from "./common/QuickPeriod.vue";

const props = defineProps<{ refreshKey: number }>();
interface RevenueAmount { completedOrders: number; baseUnits: number; netMerchandiseRevenue: number }
interface RevenueReport {
  totals: RevenueAmount;
  rows: (RevenueAmount & { partnerStoreId: string; name: string })[];
}
const period = ref<PeriodKey>("today");
const loading = ref(true);
const error = ref("");
const report = ref<RevenueReport | null>(null);
const nextRequest = latestRequest();
onScopeDispose(() => { nextRequest(); });

const fmtCount = new Intl.NumberFormat("vi-VN").format;
const selected = ref<{ id: string; name: string } | null>(null);
type ProductDetails = {
  page: number; pageSize: number; totalProducts: number;
  products: { productId: string; name: string; baseUnits: number; units: { name: string | null; multiplier: number; quantity: number }[] }[];
};
const details = ref<ProductDetails | null>(null);
const detailsBusy = ref(false);
const detailsError = ref(false);
const detailsRequest = latestRequest();
onScopeDispose(() => { detailsRequest(); });

function closeDetails() {
  detailsRequest();
  selected.value = null;
  details.value = null;
  detailsError.value = false;
  detailsBusy.value = false;
}

async function loadDetails(page = 1) {
  if (!selected.value) return;
  const current = detailsRequest();
  detailsBusy.value = true;
  detailsError.value = false;
  try {
    const result = await adminRequest<ProductDetails>(`/partner-stores/revenue/${encodeURIComponent(selected.value.id)}/products?period=${period.value}&page=${page}`);
    if (current()) details.value = result;
  } catch {
    if (current()) detailsError.value = true;
  } finally {
    if (current()) detailsBusy.value = false;
  }
}

function toggleDetails(id: string, name: string) {
  const same = selected.value?.id === id;
  closeDetails();
  if (!same) {
    selected.value = { id, name };
    void loadDetails();
  }
}

async function load() {
  const current = nextRequest();
  report.value = null;
  error.value = "";
  loading.value = true;
  try {
    const result = await adminRequest<RevenueReport>(`/partner-stores/revenue?period=${period.value}`);
    if (current()) report.value = result;
  } catch (e) {
    if (current()) error.value = e instanceof Error ? e.message : "Vui lòng thử lại.";
  } finally {
    if (current()) loading.value = false;
  }
}
watch([period, () => props.refreshKey], () => { closeDetails(); void load(); }, { immediate: true });
</script>

<template>
  <section class="receipt-ticket pos-data-panel" aria-labelledby="partner-revenue-title" :aria-busy="loading">
    <div class="panel-head partner-revenue-head">
      <div>
        <h2 id="partner-revenue-title">Doanh thu gian hàng tự vận hành</h2>
        <p>Tính theo thời điểm giao xong (giờ Việt Nam), sau giảm giá của gian hàng, không gồm phí giao. Chưa thu phí sàn.</p>
      </div>
      <QuickPeriod v-model="period" />
    </div>
    <PosSkeleton v-if="loading" :lines="2" />
    <template v-else-if="error">
      <PosError :message="`Không tải được thống kê. ${error}`" tone="coral" />
      <PosButton @click="load">Thử lại</PosButton>
    </template>
    <div v-else-if="report" class="partner-revenue-body">
      <p class="partner-revenue-total mono" aria-live="polite">
        <b>{{ money(report.totals.netMerchandiseRevenue) }}</b> · {{ fmtCount(report.totals.completedOrders) }} phần đơn · {{ fmtCount(report.totals.baseUnits) }} đơn vị lẻ đã giao
      </p>
      <p v-if="!report.rows.length" class="pos-mobile-empty">Chưa có gian hàng tự vận hành đã duyệt.</p>
      <ul v-else class="partner-revenue-list" role="list" aria-label="Doanh thu theo gian hàng">
        <li v-for="row in report.rows" :key="row.partnerStoreId" class="pos-mobile-card">
          <button type="button" class="partner-revenue-product-link" :aria-expanded="selected?.id === row.partnerStoreId"
            :aria-controls="selected?.id === row.partnerStoreId ? 'partner-sold-products' : undefined"
            :aria-label="`Xem sản phẩm đã giao · ${row.name}`" @click="toggleDetails(row.partnerStoreId,row.name)">{{ row.name }}</button>
          <span>{{ fmtCount(row.completedOrders) }} phần đơn · {{ fmtCount(row.baseUnits) }} đơn vị lẻ</span>
          <b class="mono">{{ money(row.netMerchandiseRevenue) }}</b>
        </li>
      </ul>
      <section v-if="selected" id="partner-sold-products" aria-labelledby="partner-sold-products-label" :aria-busy="detailsBusy">
        <div class="partner-sold-header">
          <h3 id="partner-sold-products-label">Đã giao theo sản phẩm · {{ selected.name }}</h3>
        </div>
        <PosSkeleton v-if="detailsBusy && !details" :lines="2" />
        <template v-if="detailsError">
          <PosError message="Không tải được chi tiết sản phẩm đã giao." tone="coral" />
          <PosButton @click="loadDetails(details?.page ?? 1)">Thử lại</PosButton>
        </template>
        <template v-else-if="details">
          <p v-if="!details.products.length" class="pos-mobile-empty">Chưa có sản phẩm đã giao trong kỳ.</p>
          <ul v-else class="partner-revenue-list partner-sold-list" aria-label="Sản phẩm của gian hàng đã giao">
            <li v-for="row in details.products" :key="row.productId">
              <div><strong>{{ row.name }}</strong><small class="mono">{{ row.productId }}</small></div>
              <span>{{ row.units.map(unit => fmtCount(unit.quantity) + ' ' + (unit.name || 'quy cách') + (unit.multiplier === 1 ? '' : ' × ' + fmtCount(unit.multiplier))).join(' · ') }}</span>
              <b>{{ fmtCount(row.baseUnits) }} đơn vị lẻ</b>
            </li>
          </ul>
          <nav v-if="details.totalProducts > details.pageSize" class="partner-sold-header" aria-label="Trang sản phẩm đã giao">
            <PosButton :disabled="detailsBusy || details.page < 2" @click="loadDetails(details.page - 1)">Trang trước</PosButton>
            <span>Trang {{ details.page }} / {{ Math.ceil(details.totalProducts / details.pageSize) }}</span>
            <PosButton :disabled="detailsBusy || details.page * details.pageSize >= details.totalProducts" @click="loadDetails(details.page + 1)">Trang sau</PosButton>
          </nav>
        </template>
      </section>
    </div>
  </section>
</template>

<style scoped>
.partner-revenue-head { flex-wrap: wrap; gap: 12px; }
.partner-revenue-body { padding: 12px 16px 16px; }
.partner-revenue-total { margin: 0 0 10px; }
.partner-revenue-list { display: grid; gap: 6px; list-style: none; padding: 0; margin: 0; max-block-size: 18rem; overflow: auto; }
.partner-revenue-list li {
  display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(7.5ch, auto);
  gap: 4px 14px; align-items: baseline; min-width: 0; overflow-wrap: anywhere;
}
.partner-revenue-list span { color: var(--text-dim); }
.partner-revenue-list b { text-align: end; }
@media (max-width: 480px) {
  .partner-revenue-body { padding: 10px 12px 12px; }
  .partner-revenue-list li { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; }
  .partner-revenue-list strong { grid-column: 1 / -1; }
}

.partner-revenue-product-link{background:none;border:0;color:inherit;min-block-size:38px;padding:0;font:inherit;font-weight:750;text-align:start;text-decoration:underline;text-underline-offset:.19em;cursor:pointer;overflow-wrap:anywhere}
.partner-revenue-product-link:focus-visible{outline:2px solid currentColor;outline-offset:2px}
#partner-sold-products{margin-block-start:12px;border-block-start:1px solid var(--line-bright);padding-block-start:10px}
.partner-sold-header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-block:8px}
.partner-sold-list small{display:block;overflow-wrap:anywhere}
</style>
