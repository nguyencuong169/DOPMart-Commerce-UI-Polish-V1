<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { computed, onMounted, ref } from 'vue';
import { useAdmin } from '../store';
import { money } from '../domain';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const loading = ref(true);
const error = ref('');
async function refreshReport() {
  loading.value = true;
  error.value = '';
  try { await s.load(); }
  catch { error.value = 'Không tải được dữ liệu báo cáo. Kiểm tra kết nối và thử lại.'; }
  finally { loading.value = false; }
}
onMounted(refreshReport);
const rows = computed(() =>
  s.categories.map((c) => ({
    name: c.name,
    count: s.products.filter((p) => p.active && p.category === c.id).length,
    unknownCostCount: s.products.filter((p) => p.active && p.category === c.id && p.stock > 0 && !p.costKnown).length,
    value: s.products
      .filter((p) => p.active && p.category === c.id && p.costKnown)
      .reduce((n, p) => n + (p.costPrice ?? 0) * p.stock, 0),
  })),
);
function download() {
  const csv =
    'Danh mục,Số sản phẩm,Giá trị tồn theo giá vốn,SKU thiếu giá vốn\n' +
    rows.value
      .map((r) => [JSON.stringify(r.name), r.count, r.unknownCostCount ? '' : r.value, r.unknownCostCount].join(','))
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
watchEffect(()=>shellActions.setActions([{type:'button',label:loading.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:loading.value,onClick:()=>{void refreshReport();}},{type:'button',label:'↓ Xuất CSV',variant:'filter',disabled:loading.value,onClick:()=>{void download();}}]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-report-page">

    <PosError v-if="error" :message="error" tone="coral" />
    <PosSkeleton v-if="loading" :lines="2" :blocks="1" />

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[GIA_TRI_TON_KHO_THEO_DANH_MUC]</h2>
          <p>Chỉ tính sản phẩm đang kinh doanh · giá trị = tồn kho × giá vốn bình quân. Danh mục còn SKU thiếu giá vốn sẽ không hiển thị tổng giá trị.</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag-pos tag-pos--sky">{{ rows.length }} DANH MỤC</span></div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Danh mục</th>
              <th>Sản phẩm</th>
              <th>Giá trị tồn theo giá vốn</th><th>SKU thiếu giá vốn</th>
            </tr>
          </thead>
          <tbody v-if="!loading && !error">
            <tr v-for="r in rows" :key="r.name">
              <td>{{ r.name }}</td>
              <td>{{ r.count }}</td>
              <td class="mono">{{ r.unknownCostCount ? 'Chưa đủ dữ liệu' : money(r.value) }}</td><td>{{ r.unknownCostCount }}</td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="4" class="pos-empty-cell">Chưa có dữ liệu báo cáo</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="!loading && !error" class="pos-mobile-list" aria-label="Giá trị tồn kho theo danh mục">
        <div v-if="rows.length === 0" class="pos-mobile-empty">Chưa có dữ liệu báo cáo</div>
        <div
          v-for="r in rows"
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

