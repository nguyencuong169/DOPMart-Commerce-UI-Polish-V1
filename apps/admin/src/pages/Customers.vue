<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { adminRequest } from "../auth";
type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  _count: { orders: number };
};
const rows = ref<Customer[]>([]),
  q = ref(""),
  error = ref(""),
  busy = ref(false);
const filtered = computed(() =>
  rows.value.filter((x) =>
    [x.name, x.email, x.phone]
      .join(" ")
      .toLowerCase()
      .includes(q.value.toLowerCase()),
  ),
);
async function load() {
  busy.value = true;
  error.value = "";
  try {
    rows.value = await adminRequest<Customer[]>("/customers");
  } catch (e) {
    error.value = "Không tải được danh sách khách hàng. Kiểm tra kết nối và nhấn Làm mới.";
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>
<template>
  <div class="heading">
    <h1>Khách hàng</h1>
    <button @click="load" :disabled="busy">{{ busy ? "Đang tải…" : "Làm mới" }}</button>
  </div>
  <p class="muted">Dữ liệu API · tối đa 100 hồ sơ · chỉ đọc</p>
  <div v-if="error" role="alert" class="pos-error">{{ error }}</div>
  <div v-if="busy" class="pos-skeleton">
    <div class="skeleton-line" style="width: 40%;"></div>
    <div class="skeleton-line" style="width: 55%;"></div>
    <div class="skeleton-line" style="width: 30%;"></div>
    <div class="skeleton-line" style="width: 20%;"></div>
    <div class="skeleton-block" style="height: 56px;"></div>
  </div>
  <section v-if="!busy && !error" class="panel">
    <input
      v-model="q"
      placeholder="Tìm tên, email, điện thoại"
      aria-label="Tìm khách hàng"
    />
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Họ tên</th>
            <th>Email</th>
            <th>Điện thoại</th>
            <th>Đơn hàng</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="x in filtered" :key="x.id">
            <td>{{ x.name }}</td>
            <td>{{ x.email }}</td>
            <td>{{ x.phone || "—" }}</td>
            <td>{{ x._count.orders }}</td>
          </tr>
          <tr v-if="!filtered.length">
            <td colspan="4">{{ busy ? "Đang tải…" : "Không có dữ liệu" }}</td>
          </tr>
        </tbody>
      </table>
    </div>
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
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}
</style>
