<script setup lang="ts">
import { computed } from 'vue';
import { useAdmin } from '../store';
import { money } from '../domain';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const rows = computed(() =>
  s.categories.map((c) => ({
    name: c.name,
    count: s.products.filter((p) => p.category === c.id).length,
    value: s.products
      .filter((p) => p.category === c.id)
      .reduce((n, p) => n + p.price * p.stock, 0),
  })),
);
function download() {
  const csv =
    'Danh mục,Số sản phẩm,Giá trị tồn kho\n' +
    rows.value
      .map((r) => [JSON.stringify(r.name), r.count, r.value].join(','))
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
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-report-page">
    <div class="pos-head-row">
      <div>
        <h2 class="pos-section-title">Báo cáo tồn kho</h2>
        <p class="pos-section-subtitle">Giá trị tồn kho theo giá bán, không phải doanh thu.</p>
      </div>
      <button class="pos-action-primary" type="button" @click="download">Xuất CSV</button>
    </div>

    <PosError tone="coral" />

    <section class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[GIA_TRI_TON_KHO_THEO_DANH_MUC]</h2>
          <p>Tổng hợp số lượng sản phẩm và giá trị hàng hóa đang lưu kho</p>
        </div>
        <span class="tag-pos tag-pos--sky">{{ rows.length }} DANH MỤC</span>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Danh mục</th>
              <th>Sản phẩm</th>
              <th>Giá trị tồn kho</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.name">
              <td>{{ r.name }}</td>
              <td>{{ r.count }}</td>
              <td class="mono">{{ money(r.value) }}</td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="3" class="pos-empty-cell">Chưa có dữ liệu báo cáo</td>
            </tr>
          </tbody>
        </table>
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


<style scoped>
/* Shared POS visual language for compact administration pages. */
.pos-simple-page { width: 100%; min-width: 0; gap: 16px; }
.pos-simple-page .pos-head-row { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; min-width:0; }
.pos-section-title { margin:0; color:var(--text-ink); font-size:var(--fs-lg); line-height:1.3; font-weight:800; }
.pos-section-subtitle { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.5; }
.pos-data-panel { min-width:0; overflow:hidden; }
.pos-data-panel .panel-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:16px 18px; border-bottom:1px dashed var(--line-bright); }
.pos-data-panel .panel-head h2 { margin:0; color:var(--text-ink); font-size:var(--fs-sm); font-weight:800; letter-spacing:.02em; }
.pos-data-panel .panel-head p { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.45; }
.pos-simple-page .pos-table-wrap { width:100%; max-width:100%; max-height:min(58vh,560px); overflow:auto; overscroll-behavior:contain; scrollbar-width:auto; scrollbar-color:var(--line-bright) var(--surface-pos); }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar { width:10px; height:10px; }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar-thumb { background:var(--line-bright); border:2px solid var(--surface-pos); border-radius:8px; }
.pos-simple-page .pos-table { width:100%; min-width:560px; border-collapse:separate; border-spacing:0; }
.pos-simple-page .pos-table th { position:sticky; top:0; z-index:2; background:var(--surface-pos); color:var(--text-dim); font-size:var(--fs-2xs); font-weight:800; letter-spacing:.04em; text-align:left; white-space:nowrap; }
.pos-simple-page .pos-table th,.pos-simple-page .pos-table td { padding:12px 14px; border-bottom:1px solid var(--line-crisp); }
.pos-simple-page .pos-table td { color:var(--text-sub); font-size:var(--fs-xs); vertical-align:middle; }
.pos-simple-page .pos-table tbody tr:last-child td { border-bottom:0; }
.pos-simple-page .pos-table tbody tr:hover td { background:rgba(255,255,255,.025); }
.pos-empty-cell { padding:26px 16px!important; text-align:center; color:var(--text-dim)!important; }
.pos-admin-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; padding:18px; }
.pos-admin-form--categories { grid-template-columns:repeat(4,minmax(0,1fr)); }
.pos-admin-field { display:flex; flex-direction:column; gap:7px; min-width:0; color:var(--text-sub); font-size:var(--fs-xs); font-weight:700; }
.pos-admin-field > span { color:var(--text-dim); }
.pos-admin-field input,.pos-admin-field select { width:100%; min-width:0; min-height:40px; box-sizing:border-box; border:1px solid var(--line-bright); border-radius:8px; padding:9px 11px; background:var(--surface-pos); color:var(--text-ink); font:inherit; outline:none; }
.pos-admin-field input:focus,.pos-admin-field select:focus { border-color:var(--neon); box-shadow:0 0 0 2px var(--neon-soft); }
.pos-admin-field input:read-only { opacity:.7; cursor:not-allowed; }
.pos-admin-form-actions { display:flex; align-items:center; flex-wrap:wrap; gap:9px; grid-column:1/-1; min-width:0; }
.pos-admin-form-actions p { margin:0; color:var(--text-dim); font-size:var(--fs-xs); }
.pos-inline-status { color:var(--neon)!important; }
.pos-stock-in { color:var(--neon)!important; font-weight:800; }
.pos-stock-out { color:var(--coral)!important; font-weight:800; }
@media(max-width:860px) {
 .pos-simple-page { gap:14px; }
 .pos-data-panel .panel-head { padding:14px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:repeat(2,minmax(0,1fr)); padding:14px; }
 .pos-simple-page .pos-table-wrap { max-height:54vh; }
}
@media(max-width:560px) {
 .pos-simple-page { gap:12px; }
 .pos-simple-page .pos-head-row { align-items:flex-start; }
 .pos-section-title { font-size:var(--fs-md); }
 .pos-data-panel .panel-head { padding:12px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:minmax(0,1fr); padding:12px; gap:12px; }
 .pos-admin-form-actions { align-items:stretch; }
 .pos-admin-form-actions > button { flex:1 1 auto; }
 .pos-simple-page .pos-table-wrap { max-height:50vh; }
}
</style>