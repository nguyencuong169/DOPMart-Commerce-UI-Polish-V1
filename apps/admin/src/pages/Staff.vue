<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { ref, onMounted } from 'vue';
import { adminRequest } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const roles = [
  'SUPER_ADMIN',
  'STORE_MANAGER',
  'PRODUCT_MANAGER',
  'WAREHOUSE_STAFF',
  'SALES_STAFF',
];
type Row = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
};
const rows = ref<Row[]>([]);
const error = ref('');
const busy = ref(false);
const form = ref({ email: '', name: '', role: 'SALES_STAFF', password: '' });
async function load() {
  busy.value = true;
  error.value = '';
  try {
    rows.value = await adminRequest<Row[]>('/staff');
  } catch (e) {
    error.value = 'Không tải được danh sách nhân viên. Kiểm tra kết nối và thử lại.';
  } finally {
    busy.value = false;
  }
}
async function action(fn: () => Promise<unknown>) {
  busy.value = true;
  error.value = '';
  try {
    await fn();
    await load();
  } catch (e) {
    error.value = 'Thao tác trên nhân viên thất bại. Thử lại hoặc liên hệ quản trị viên.';
  } finally {
    busy.value = false;
  }
}
function create() {
  if (busy.value) return;
  const name = form.value.name.trim();
  const email = form.value.email.trim();
  if (!name) { error.value = 'Vui lòng nhập họ tên nhân viên.'; return; }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    error.value = 'Vui lòng nhập địa chỉ email hợp lệ.';
    return;
  }
  if (form.value.password.length < 12) {
    error.value = 'Mật khẩu phải có ít nhất 12 ký tự.';
    return;
  }
  void action(async () => {
    await adminRequest('/staff', 'POST', { ...form.value, name, email });
    form.value = { email: '', name: '', role: 'SALES_STAFF', password: '' };
  });
}
function save(row: Row) {
  void action(() =>
    adminRequest('/staff/' + encodeURIComponent(row.id), 'PATCH', {
      role: row.role,
      active: row.active,
    }),
  );
}
onMounted(load);
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}}]));
</script>
<template>
  <div class="heading" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><h1>Nhân viên &amp; phân quyền</h1></div>
  <PosError :message="error" tone="coral" />
  <PosSkeleton v-if="busy" :lines="2" :blocks="1" />
  <section v-if="!busy && !error" class="panel">
    <h2>Tạo tài khoản</h2>
    <form @submit.prevent="create">
      <label>Họ tên <input v-model="form.name" required maxlength="120" /></label>
      <label>Email <input v-model="form.email" type="email" required /></label>
      <label>
        Vai trò
        <select v-model="form.role">
          <option v-for="r in roles" :key="r">{{ r }}</option>
        </select>
      </label>
      <label>
        Mật khẩu
        <input
          v-model="form.password"
          type="password"
          minlength="12"
          maxlength="256"
          required
          autocomplete="new-password" />
      </label>
      <PosButton type="submit" tone="primary" :loading="busy">Tạo tài khoản</PosButton>
    </form>
  </section>
  <section v-if="!busy && !error" class="panel table-wrap">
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
              aria-label="Hoạt động" />
          </td>
          <td>
            <button type="button" class="act-btn act-btn--primary" :disabled="busy || row.id === staff?.id" @click="save(row)">
              Lưu
            </button>
          </td>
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
