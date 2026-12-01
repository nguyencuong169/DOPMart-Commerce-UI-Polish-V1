<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest, staff } from "../auth";
const roles = [
  "SUPER_ADMIN",
  "STORE_MANAGER",
  "PRODUCT_MANAGER",
  "WAREHOUSE_STAFF",
  "SALES_STAFF",
];
type Row = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
};
const rows = ref<Row[]>([]),
  error = ref(""),
  busy = ref(false),
  form = ref({ email: "", name: "", role: "SALES_STAFF", password: "" });
async function load() {
  rows.value = await adminRequest<Row[]>("/staff");
}
async function action(fn: () => Promise<unknown>) {
  busy.value = true;
  error.value = "";
  try {
    await fn();
    await load();
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
function create() {
  void action(async () => {
    await adminRequest("/staff", "POST", form.value);
    form.value = { email: "", name: "", role: "SALES_STAFF", password: "" };
  });
}
function save(row: Row) {
  void action(() =>
    adminRequest("/staff/" + encodeURIComponent(row.id), "PATCH", {
      role: row.role,
      active: row.active,
    }),
  );
}
onMounted(() => action(async () => {}));
</script>
<template>
  <div class="heading"><h1>Nhân viên & phân quyền</h1></div>
  <p v-if="error" role="alert">{{ error }}</p>
  <section class="panel">
    <h2>Tạo tài khoản</h2>
    <form @submit.prevent="create">
      <label
        >Họ tên <input v-model="form.name" required maxlength="120" /></label
      ><label>Email <input v-model="form.email" type="email" required /></label
      ><label
        >Vai trò
        <select v-model="form.role">
          <option v-for="r in roles" :key="r">{{ r }}</option>
        </select></label
      ><label
        >Mật khẩu
        <input
          v-model="form.password"
          type="password"
          minlength="12"
          maxlength="256"
          required
          autocomplete="new-password" /></label
      ><button :disabled="busy">Tạo tài khoản</button>
    </form>
  </section>
  <section class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nhân viên</th>
          <th>Vai trò</th>
          <th>Hoạt động</th>
          <th>Thao tác</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ row.name }} · {{ row.email }}</td>
          <td>
            <select v-model="row.role" :disabled="busy || row.id === staff?.id">
              <option v-for="r in roles" :key="r">{{ r }}</option>
            </select>
          </td>
          <td>
            <input
              type="checkbox"
              v-model="row.active"
              :disabled="busy || row.id === staff?.id"
              aria-label="Hoạt động"
            />
          </td>
          <td>
            <button :disabled="busy || row.id === staff?.id" @click="save(row)">
              Lưu
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
