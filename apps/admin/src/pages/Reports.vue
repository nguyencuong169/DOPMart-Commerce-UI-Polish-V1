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
  <div class="heading">
    <div>
      <h1>Báo cáo tồn kho</h1>
      <p class="muted">Giá trị tồn kho theo giá bán, không phải doanh thu.</p>
    </div>
    <button class="primary" @click="download">Xuất CSV</button>
  </div>
    <PosError tone="coral" />
  <section class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Danh mục</th>
          <th>Sản phẩm</th>
          <th>Giá trị</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.name">
          <td>{{ r.name }}</td>
          <td>{{ r.count }}</td>
          <td>{{ money(r.value) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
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
