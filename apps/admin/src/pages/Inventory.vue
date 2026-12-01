<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest } from "../auth";
import { useAdmin } from "../store";
const s = useAdmin();
const movements = ref<
    {
      id: string;
      productId: string;
      delta: number;
      reason: string;
      staffId: string;
      createdAt: string;
    }[]
  >([]),
  historyError = ref("");
async function history() {
  try {
    movements.value = await adminRequest("/inventory/movements");
    historyError.value = "";
  } catch (e) {
    historyError.value = String(e);
  }
}
onMounted(history);
const id = ref(""),
  delta = ref(0),
  message = ref(""),
  reason = ref("");
async function apply() {
  const p = s.products.find((p) => p.id === id.value);
  if (
    !p ||
    !Number.isSafeInteger(delta.value) ||
    delta.value === 0 ||
    p.stock + delta.value < 0
  ) {
    message.value = "Số lượng hoặc sản phẩm không hợp lệ";
    return;
  }
  try {
    await s.adjust(p.id, delta.value, reason.value);
    message.value = "Đã cập nhật tồn kho";
    delta.value = 0;
    await history();
  } catch (e) {
    message.value = String(e);
  }
}
</script>
<template>
  <h1>Quản lý tồn kho</h1>
  <section class="panel">
    <form @submit.prevent="apply">
      <label
        >Sản phẩm<select v-model="id" required>
          <option value="">Chọn sản phẩm</option>
          <option v-for="p in s.products" :key="p.id" :value="p.id">
            {{ p.name }}
          </option>
        </select></label
      ><label
        >Điều chỉnh (+ nhập, − xuất)<input
          v-model.number="delta"
          type="number"
          required /></label
      ><label>Lý do<input v-model="reason" required /></label
      ><button class="primary">Cập nhật</button>
      <p role="status">{{ message }}</p>
    </form>
  </section>
  <section class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Sản phẩm</th>
          <th>Tồn kho</th>
          <th>Cảnh báo</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in s.products" :key="p.id">
          <td>{{ p.name }}</td>
          <td>{{ p.stock }}</td>
          <td>{{ p.stock < 10 ? "Tồn thấp" : "Bình thường" }}</td>
        </tr>
      </tbody>
    </table>
  </section>
  <section class="panel table-wrap">
    <div class="heading">
      <h2>100 giao dịch gần nhất</h2>
      <button @click="history">Làm mới</button>
    </div>
    <p v-if="historyError" role="alert">{{ historyError }}</p>
    <table>
      <thead>
        <tr>
          <th>Thời gian</th>
          <th>Sản phẩm</th>
          <th>Biến động</th>
          <th>Lý do</th>
          <th>Nhân viên</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in movements" :key="m.id">
          <td>{{ new Date(m.createdAt).toLocaleString("vi-VN") }}</td>
          <td>
            {{
              s.products.find((p) => p.id === m.productId)?.name || m.productId
            }}
          </td>
          <td>{{ m.delta > 0 ? "+" : "" }}{{ m.delta }}</td>
          <td>{{ m.reason }}</td>
          <td>{{ m.staffId }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
