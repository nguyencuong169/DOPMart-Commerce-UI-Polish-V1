<script setup lang="ts">
import { ref, reactive, onMounted } from "vue";
import { adminRequest } from "../auth";
type Promo = {
  code: string;
  kind: string;
  value: number;
  minimum: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
};
const rows = ref<Promo[]>([]),
  error = ref(""),
  busy = ref(false);
const form = reactive<Promo>({
  code: "",
  kind: "fixed",
  value: 10000,
  minimum: 0,
  active: false,
  startsAt: null,
  endsAt: null,
});
async function load() {
  busy.value = true;
  error.value = "";
  try {
    rows.value = await adminRequest<Promo[]>("/promotions");
  } catch (e) {
    error.value = "Không tải được danh sách khuyến mãi. Kiểm tra kết nối và thử lại.";
  } finally {
    busy.value = false;
  }
}
async function save() {
  busy.value = true;
  error.value = "";
  try {
    await adminRequest(
      "/promotions/" + encodeURIComponent(form.code),
      "PUT",
      form,
    );
    await load();
  } catch (e) {
    error.value = "Lưu khuyến mãi thất bại. Kiểm tra mã và giá trị, sau đó thử lại.";
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>
<template>
  <section>
    <h1>Khuyến mãi</h1>
    <div v-if="error" role="alert" class="pos-error">{{ error }}</div>
    <div v-if="busy" class="pos-skeleton">
      <div class="skeleton-line" style="width: 40%;"></div>
      <div class="skeleton-line" style="width: 55%;"></div>
      <div class="skeleton-block" style="height: 56px;"></div>
    </div>
    <form v-if="!busy && !error" class="panel" @submit.prevent="save">
      <label>Mã <input v-model="form.code" required /></label
      ><label
        >Loại
        <select v-model="form.kind">
          <option value="fixed">Giảm tiền</option>
          <option value="percent">Phần trăm</option>
          <option value="shipping">Phí ship</option>
        </select></label
      ><label
        >Giá trị
        <input
          type="number"
          v-model.number="form.value"
          min="1"
          required /></label
      ><label
        >Đơn tối thiểu
        <input
          type="number"
          v-model.number="form.minimum"
          min="0"
          required /></label
      ><label>Bắt đầu (ISO) <input v-model="form.startsAt" /></label
      ><label>Kết thúc (ISO) <input v-model="form.endsAt" /></label
      ><label><input type="checkbox" v-model="form.active" /> Hoạt động</label
      ><button :disabled="busy">Lưu</button>
    </form>
    <div v-if="!busy && !error" class="panel">
      <table>
        <thead>
          <tr>
            <th>Mã</th>
            <th>Loại</th>
            <th>Giá trị</th>
            <th>Trạng thái</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.code">
            <td>{{ p.code }}</td>
            <td>{{ p.kind }}</td>
            <td>{{ p.value }}</td>
            <td>{{ p.active ? "Hoạt động" : "Tạm dừng" }}</td>
            <td><button @click="Object.assign(form, p)">Sửa</button></td>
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
