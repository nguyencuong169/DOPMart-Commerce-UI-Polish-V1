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
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>
<template>
  <div class="heading">
    <h1>Khách hàng</h1>
    <button @click="load" :disabled="busy">Làm mới</button>
  </div>
  <p class="muted">Dữ liệu API · tối đa 100 hồ sơ · chỉ đọc</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <section class="panel">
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
