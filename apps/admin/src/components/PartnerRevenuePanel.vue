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
interface RevenueAmount { completedOrders: number; netMerchandiseRevenue: number }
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
watch([period, () => props.refreshKey], load, { immediate: true });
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
        <b>{{ money(report.totals.netMerchandiseRevenue) }}</b> · {{ report.totals.completedOrders }} phần đơn đã giao
      </p>
      <p v-if="!report.rows.length" class="pos-mobile-empty">Chưa có gian hàng tự vận hành đã duyệt.</p>
      <ul v-else class="partner-revenue-list" role="list" aria-label="Doanh thu theo gian hàng">
        <li v-for="row in report.rows" :key="row.partnerStoreId" class="pos-mobile-card">
          <strong>{{ row.name }}</strong>
          <span>{{ row.completedOrders }} đã giao</span>
          <b class="mono">{{ money(row.netMerchandiseRevenue) }}</b>
        </li>
      </ul>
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
</style>
