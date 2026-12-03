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
  historyError = ref(""),
  historyBusy = ref(false);
async function history() {
  historyBusy.value = true;
  historyError.value = "";
  try {
    movements.value = await adminRequest("/inventory/movements");
  } catch (e) {
    historyError.value = "Không tải được lịch sử nhập xuất. Kiểm tra kết nối và nhấn Làm mới.";
  } finally {
    historyBusy.value = false;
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
    message.value = `Cập nhật tồn kho "${p.name}" thất bại. Thử lại hoặc kiểm tra kết nối.`;
  }
}
</script>
<template>
  <h1>Quản lý tồn kho</h1>
  <div v-if="historyError" role="alert" class="pos-error">{{ historyError }}</div>
  <div v-if="historyBusy" class="pos-skeleton">
    <div class="skeleton-line" style="width: 40%;"></div>
    <div class="skeleton-line" style="width: 55%;"></div>
    <div class="skeleton-block" style="height: 56px;"></div>
  </div>
  <section v-if="!historyBusy && !historyError" class="panel">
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
  <section v-if="!historyBusy && !historyError" class="panel table-wrap">
    <div class="heading">
      <h2>100 giao dịch gần nhất</h2>
      <button @click="history" :disabled="historyBusy">{{ historyBusy ? "Đang tải…" : "Làm mới" }}</button>
    </div>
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
