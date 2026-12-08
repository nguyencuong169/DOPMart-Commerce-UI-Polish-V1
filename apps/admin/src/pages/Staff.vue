<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { ref, onMounted } from 'vue';
import { adminRequest, staff } from '../auth';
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
  void action(async () => {
    await adminRequest('/staff', 'POST', form.value);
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
  <div class="pos-workspace pos-simple-page pos-staff-page">
    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy" :lines="2" :blocks="1" />

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[TAO_TAI_KHOAN_NHAN_VIEN]</h2>
          <p>Phân quyền truy cập cổng quản trị DOP Mart theo vai trò</p>
        </div>
        <span class="tag-pos tag-pos--neon">ADMIN RBAC</span>
      </div>
      <form class="pos-admin-form" @submit.prevent="create">
        <label class="pos-admin-field">
          <span>Họ tên</span>
          <input v-model="form.name" required maxlength="120" placeholder="Nguyễn Văn A" />
        </label>
        <label class="pos-admin-field">
          <span>Email</span>
          <input v-model="form.email" type="email" required placeholder="nhanvien@dopmart.vn" />
        </label>
        <label class="pos-admin-field">
          <span>Vai trò</span>
          <select v-model="form.role">
            <option v-for="r in roles" :key="r">{{ r }}</option>
          </select>
        </label>
        <label class="pos-admin-field">
          <span>Mật khẩu (tối thiểu 12 ký tự)</span>
          <input
            v-model="form.password"
            type="password"
            minlength="12"
            maxlength="256"
            required
            autocomplete="new-password"
            placeholder="••••••••••••"
          />
        </label>
        <div class="pos-admin-form-actions">
          <button type="submit" class="pos-btn pos-btn--neon" :disabled="busy">Tạo tài khoản</button>
        </div>
      </form>
    </section>

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[DANH_SACH_NHAN_VIEN]</h2>
          <p>Điều chỉnh vai trò hoặc trạng thái hoạt động trực tiếp trên bảng</p>
        </div>
        <div class="act-group">
          <span class="tag-pos tag-pos--sky">{{ rows.length }} TÀI KHOẢN</span>
        </div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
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
              <td>
                <div class="staff-identity">
                  <strong>{{ row.name }}</strong>
                  <span class="mono">{{ row.email }}</span>
                </div>
              </td>
              <td>
                <select v-model="row.role" class="staff-role-select" :disabled="busy || row.id === staff?.id">
                  <option v-for="r in roles" :key="r">{{ r }}</option>
                </select>
              </td>
              <td>
                <label class="staff-active-toggle">
                  <input
                    type="checkbox"
                    v-model="row.active"
                    :disabled="busy || row.id === staff?.id"
                    aria-label="Hoạt động"
                  />
                  <span>{{ row.active ? 'Bật' : 'Khóa' }}</span>
                </label>
              </td>
              <td>
                <button
                  type="button"
                  class="act-btn act-btn--primary"
                  :disabled="busy || row.id === staff?.id"
                  @click="save(row)"
                >
                  Lưu
                </button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="4" class="pos-empty-cell">Chưa có tài khoản nhân viên</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Danh sách nhân viên">
        <div v-if="!rows.length" class="pos-mobile-empty">Chưa có tài khoản nhân viên</div>
        <div
          v-for="row in rows"
          :key="`m-${row.id}`"
          class="pos-mobile-card"
          :class="row.active ? '' : 'pos-mobile-card--coral'"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="pos-mobile-card-title">{{ row.name }}</div>
              <div class="pos-mobile-card-sub mono">{{ row.email }}</div>
            </div>
            <span class="tag-pos" :class="row.active ? 'tag-pos--neon' : 'tag-pos--coral'">
              {{ row.active ? 'Đang bật' : 'Đã khóa' }}
            </span>
          </div>
          <label class="staff-mobile-field">
            <span>Vai trò</span>
            <select v-model="row.role" class="staff-role-select" :disabled="busy || row.id === staff?.id">
              <option v-for="r in roles" :key="r">{{ r }}</option>
            </select>
          </label>
          <div class="pos-mobile-card-actions">
            <label class="staff-active-toggle">
              <input
                type="checkbox"
                v-model="row.active"
                :disabled="busy || row.id === staff?.id"
                aria-label="Hoạt động"
              />
              <span>{{ row.active ? 'Bật tài khoản' : 'Khóa tài khoản' }}</span>
            </label>
            <button
              type="button"
              class="act-btn act-btn--primary"
              :disabled="busy || row.id === staff?.id"
              @click="save(row)"
            >
              Lưu
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.staff-identity {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 160px;
}
.staff-identity strong {
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.staff-identity span {
  color: var(--text-dim);
  font-size: var(--fs-2xs);
  overflow-wrap: anywhere;
}
.staff-role-select {
  min-height: 36px;
  min-width: 170px;
  border: 1px solid var(--line-bright);
  border-radius: 8px;
  padding: 6px 10px;
  background: var(--surface-pos);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  outline: none;
}
.staff-role-select:focus {
  border-color: var(--neon);
  box-shadow: 0 0 0 2px var(--neon-soft);
}
.staff-role-select:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.staff-active-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  cursor: pointer;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.staff-active-toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--neon);
  cursor: pointer;
}
.staff-mobile-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--text-dim);
  font-size: var(--fs-2xs);
  font-weight: 700;
}
@media (max-width: 860px) {
  .staff-role-select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    font-size: 16px;
  }
  .staff-active-toggle {
    min-height: 44px;
  }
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
