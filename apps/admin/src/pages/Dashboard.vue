<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest, staff } from "../auth";
import { useAdmin } from "../store";
import { money } from "../domain";
const s = useAdmin();
const stats = ref<{
    products: number;
    customers: number;
    orders: number;
    completedOrderRevenue: number;
  } | null>(null),
  error = ref("");
onMounted(async () => {
  if (["SUPER_ADMIN", "STORE_MANAGER"].includes(staff.value?.role || ""))
    try {
      stats.value = await adminRequest("/dashboard");
    } catch (e) {
      error.value = String(e);
    }
});
</script>
<template>
  <div class="dashboard-page">
    <div class="decoration d1"></div>
    <div class="decoration d2"></div>

    <header class="page-header">
      <h1 class="page-title">Tổng quan vận hành</h1>
      <p class="page-sub">Dữ liệu từ hệ thống quản lý</p>
    </header>

    <p v-if="error" class="alert" role="alert">{{ error }}</p>

    <div v-if="stats" class="metrics-grid">
      <article class="metric-card" style="--accent:#3B82F6">
        <span class="metric-label">Khách hàng</span>
        <span class="metric-value" style="color:#3B82F6">{{ stats.customers }}</span>
      </article>
      <article class="metric-card" style="--accent:#10B981">
        <span class="metric-label">Đơn hàng</span>
        <span class="metric-value" style="color:#10B981">{{ stats.orders }}</span>
      </article>
      <article class="metric-card" style="--accent:#F59E0B">
        <span class="metric-label">Giá trị đơn hoàn tất</span>
        <span class="metric-value" style="color:#F59E0B">{{ money(stats.completedOrderRevenue) }}</span>
      </article>
      <article class="metric-card" style="--accent:#3B82F6">
        <span class="metric-label">Sản phẩm</span>
        <span class="metric-value" style="color:#3B82F6">{{ s.products.length }}</span>
      </article>
      <article class="metric-card" style="--accent:#10B981">
        <span class="metric-label">Đang bán</span>
        <span class="metric-value" style="color:#10B981">{{ s.activeCount }}</span>
      </article>
      <article class="metric-card" style="--accent:#F59E0B">
        <span class="metric-label">Sắp hết hàng</span>
        <span class="metric-value" style="color:#F59E0B">{{ s.lowStock }}</span>
      </article>
      <article class="metric-card" style="--accent:#3B82F6">
        <span class="metric-label">Giá trị tồn kho</span>
        <span class="metric-value" style="color:#3B82F6">{{ money(s.products.reduce((n, p) => n + p.stock * p.price, 0)) }}</span>
      </article>
    </div>

    <section class="panel">
      <div class="panel-head">
        <h2 class="panel-title">Sản phẩm gần đây</h2>
        <RouterLink to="/products" class="btn-primary">Quản lý sản phẩm →</RouterLink>
      </div>
      <div class="table-wrap">
        <table v-if="s.products.length" class="data-table">
          <thead>
            <tr>
              <th>Sản phẩm</th>
              <th style="text-align:right">Giá</th>
              <th style="text-align:center">Tồn kho</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in s.products.slice(0, 6)" :key="p.id" :class="{ 'is-new': p.isNew }">
              <td>{{ p.name }}</td>
              <td style="text-align:right">{{ money(p.price) }}</td>
              <td style="text-align:center">{{ p.stock }}</td>
            </tr>
          </tbody>
        </table>
        <div v-else class="empty-state">
          <p class="empty-title">Chưa có sản phẩm</p>
          <p class="empty-desc">Hãy thêm sản phẩm đầu tiên để bắt đầu quản lý tồn kho.</p>
          <RouterLink to="/products" class="btn-primary">Thêm sản phẩm</RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dashboard-page {
  font-family: 'Outfit', sans-serif;
  background: #F3F4F6;
  color: #111827;
  min-height: 100vh;
  max-width: 1500px;
  margin: 0 auto;
  padding: 40px 28px;
  position: relative;
  overflow-x: hidden;
}

.decoration {
  position: absolute;
  border-radius: 50%;
  filter: blur(40px);
  opacity: 0.35;
  z-index: 0;
}
.d1 {
  width: 320px;
  height: 320px;
  background: #3B82F6;
  top: -80px;
  right: -80px;
}
.d2 {
  width: 260px;
  height: 260px;
  background: #F59E0B;
  bottom: -60px;
  left: -60px;
}

.page-header > * {
  position: relative;
  z-index: 1;
}

.page-title {
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.02em;
  margin: 0 0 8px;
  color: #111827;
}

.page-sub {
  font-size: 15px;
  color: #6B7280;
  margin: 0 0 32px;
  font-weight: 500;
}

.alert {
  position: relative;
  z-index: 1;
  font-size: 13px;
  font-weight: 600;
  color: #92400E;
  background: #FEF3C7;
  border: 2px solid #F59E0B;
  border-radius: 8px;
  padding: 12px 16px;
  margin: 0 0 32px;
}

.metrics-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  margin: 0 0 40px;
}

.metric-card {
  background: #FFFFFF;
  border-radius: 8px;
  padding: 24px;
  position: relative;
  overflow: hidden;
  transition: transform 200ms ease, background-color 200ms ease;
  cursor: default;
  z-index: 1;
}

.metric-card::before {
  content: '';
  position: absolute;
  inset: 0;
  border-left: 4px solid var(--accent, #3B82F6);
  z-index: 0;
  transition: background-color 200ms ease;
}

.metric-card > * {
  position: relative;
  z-index: 1;
}

.metric-card:hover {
  transform: scale(1.02);
  background-color: #F9FAFB;
}

.metric-card:hover::before {
  opacity: 0.9;
}

.metric-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #6B7280;
  margin: 0 0 10px;
}

.metric-value {
  font-size: 32px;
  font-weight: 800;
  line-height: 1.1;
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.panel {
  position: relative;
  z-index: 1;
  background: #FFFFFF;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid #E5E7EB;
  margin-bottom: 40px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24px;
  background: #F3F4F6;
  border-bottom: 2px solid #E5E7EB;
}

.panel-title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: #111827;
  margin: 0;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #3B82F6;
  color: #FFFFFF;
  border: none;
  border-radius: 8px;
  padding: 12px 24px;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  font-family: inherit;
  transition: transform 200ms ease, background-color 200ms ease;
}

.btn-primary:hover {
  background: #2563EB;
  transform: scale(1.05);
}

.table-wrap {
  padding: 24px;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 14px;
}

.data-table th {
  background: #F3F4F6;
  color: #4B5563;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 14px 16px;
  border-bottom: 2px solid #E5E7EB;
  white-space: nowrap;
}

.data-table td {
  padding: 14px 16px;
  border-bottom: 1px solid #E5E7EB;
  color: #374151;
}

.data-table tbody tr {
  transition: background-color 200ms ease;
}

.data-table tbody tr:hover {
  background-color: #F9FAFB;
}

.data-table tbody tr.is-new td:first-child {
  color: #10B981;
  font-weight: 700;
}

.empty-state {
  padding: 56px 24px;
  text-align: center;
}

.empty-title {
  font-size: 18px;
  font-weight: 800;
  color: #111827;
  margin: 0 0 8px;
}

.empty-desc {
  font-size: 14px;
  color: #6B7280;
  margin: 0 0 24px;
}

@media (max-width: 900px) {
  .dashboard-page {
    padding: 24px 20px;
  }
  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .panel-head {
    flex-direction: column;
    gap: 14px;
    align-items: flex-start;
  }
  .btn-primary {
    align-self: flex-start;
    width: -webkit-fit-content;
    width: -moz-fit-content;
    width: fit-content;
  }
}

@media (max-width: 600px) {
  .dashboard-page {
    padding: 20px 16px;
  }
  .metrics-grid {
    grid-template-columns: 1fr;
  }
  .page-title {
    font-size: 26px;
  }
  .data-table {
    font-size: 13px;
  }
  .data-table th,
  .data-table td {
    padding: 10px 12px;
  }
}
</style>
