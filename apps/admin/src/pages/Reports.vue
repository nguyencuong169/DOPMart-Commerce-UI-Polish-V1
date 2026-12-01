<script setup lang="ts">
import { computed } from "vue";
import { useAdmin } from "../store";
import { money } from "../domain";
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
    "Danh mục,Số sản phẩm,Giá trị tồn kho\n" +
    rows.value
      .map((r) => [JSON.stringify(r.name), r.count, r.value].join(","))
      .join("\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "inventory-report.csv";
  a.click();
  URL.revokeObjectURL(url);
}
</script>
<template>
  <div class="heading">
    <h1>Báo cáo tồn kho</h1>
    <button class="primary" @click="download">Xuất CSV</button>
  </div>
  <p class="muted">Giá trị tồn kho theo giá bán, không phải doanh thu.</p>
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
