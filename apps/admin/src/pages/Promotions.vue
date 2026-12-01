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
  try {
    rows.value = await adminRequest<Promo[]>("/promotions");
  } catch (e) {
    error.value = String(e);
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
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>
<template>
  <section>
    <h1>Khuyến mãi</h1>
    <p role="alert">{{ error }}</p>
    <form class="panel" @submit.prevent="save">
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
    <div class="panel">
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
