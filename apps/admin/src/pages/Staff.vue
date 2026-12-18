<script setup lang="ts">
import { computed, nextTick, watchEffect, ref, onMounted } from 'vue';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { adminRequest, staff } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { useToast } from '../composables/useToast';
import { staffRoleLabels as roleLabels } from '../utils/staffRole';
import { matchesAdminSearch } from '../utils/adminSearch';

const roles = Object.keys(roleLabels);
const { showToast } = useToast();
type Row = {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
};
const rows = ref<Row[]>([]);
const drafts = ref<Record<string, Pick<Row, 'role' | 'active'>>>({});
const pending = ref<Row | null>(null);
const saving = ref(false);
const saveError = ref('');
const pendingDraft = computed(() => pending.value ? drafts.value[pending.value.id] : undefined);
function changed(row: Row) {
  const draft = drafts.value[row.id];
  return Boolean(draft && (draft.role !== row.role || draft.active !== row.active));
}
const searchQuery = useAdminHeaderSearch();
const filteredRows = computed(() =>
  rows.value.filter((row) => matchesAdminSearch(searchQuery.value, row.id, row.name, row.email, row.role, roleLabels[row.role], row.active ? 'đang bật hoạt động' : 'đã khóa', row.id === staff.value?.id ? 'bạn đang đăng nhập' : '')),
);
const error = ref('');
const createError = ref('');
const busy = ref(false);
const creating = ref(false);
const createModalOpen = ref(false);
const form = ref({ email: '', name: '', role: 'SALES_STAFF', password: '' });

function resetForm() {
  form.value = { email: '', name: '', role: 'SALES_STAFF', password: '' };
  createError.value = '';
}
function openCreateModal() {
  resetForm();
  createModalOpen.value = true;
}
function closeCreateModal() {
  if (creating.value) return;
  createModalOpen.value = false;
  resetForm();
}
async function load() {
  busy.value = true;
  error.value = '';
  try {
    const incoming = await adminRequest<Row[]>('/staff');
    const persisted = new Map(rows.value.map(row => [row.id, row]));
    drafts.value = Object.fromEntries(incoming.map(row => {
      const old = persisted.get(row.id);
      // Preserve unsaved edits on unrelated rows; do not reuse drafts after another admin changes the same row.
      const keep = old && old.role === row.role && old.active === row.active && changed(old);
      return [row.id, keep ? drafts.value[row.id] : { role: row.role, active: row.active }];
    }));
    rows.value = incoming;
  } catch (e) {
    error.value = 'Không tải được danh sách nhân viên. Kiểm tra kết nối và thử lại.';
  } finally {
    busy.value = false;
  }
}
async function create() {
  if (creating.value) return;
  creating.value = true;
  createError.value = '';
  try {
    await adminRequest('/staff', 'POST', form.value);
    createModalOpen.value = false;
    resetForm();
    await load();
  } catch (e) {
    createError.value = 'Tạo tài khoản nhân viên thất bại. Kiểm tra email, mật khẩu và thử lại.';
  } finally {
    creating.value = false;
  }
}
function requestSave(row: Row) {
  if (busy.value || saving.value || row.id === staff.value?.id || !changed(row)) return;
  saveError.value = '';
  pending.value = row;
}
async function confirmSave() {
  const row = pending.value;
  const draft = pendingDraft.value;
  if (!row || !draft || !changed(row) || saving.value || row.id === staff.value?.id) return;
  saving.value = true;
  saveError.value = '';
  try {
    const updated = await adminRequest<Row>('/staff/' + encodeURIComponent(row.id), 'PATCH', { ...draft });
    rows.value = rows.value.map(item => item.id === updated.id ? updated : item);
    drafts.value[updated.id] = { role: updated.role, active: updated.active };
    pending.value = null;
    showToast('Đã lưu quyền truy cập', 'neon');
    await nextTick();
    // The save trigger is now disabled; return focus to the updated row instead.
    const target = [`staff-name-${updated.id}`, `staff-mobile-name-${updated.id}`]
      .map(id => document.getElementById(id)).find(node => node?.getClientRects().length);
    target?.focus();
  } catch {
    saveError.value = 'Không lưu được quyền truy cập. Thử lại hoặc làm mới danh sách để kiểm tra.';
  } finally {
    saving.value = false;
  }
}
onMounted(load);
const shellActions = provideHeaderActions();
watchEffect(() =>
  shellActions.setActions([
    {
      type: 'button',
      label: busy.value ? 'Đang tải…' : '↻ Làm mới',
      variant: 'filter',
      disabled: busy.value || saving.value || pending.value !== null,
      onClick: () => {
        void load();
      },
    },
    {
      type: 'button',
      label: '+ Tạo nhân viên',
      variant: 'primary',
      disabled: busy.value || saving.value || pending.value !== null,
      onClick: openCreateModal,
    },
  ]),
);
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-staff-page">
    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy" :lines="2" :blocks="1" />

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Danh sách nhân viên</h2>
          <p>Mỗi dòng được lưu riêng. Bạn không thể tự đổi quyền của tài khoản đang đăng nhập.</p>
        </div>
        <div class="act-group">
          <span class="tag-pos tag-pos--sky">{{ filteredRows.length }} / {{ rows.length }} TÀI KHOẢN</span>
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
            <tr v-for="row in filteredRows" :key="row.id">
              <td>
                <div class="staff-identity">
                  <div class="staff-name-line">
                    <strong :id="`staff-name-${row.id}`" tabindex="-1">{{ row.name }}</strong>
                    <PosStatusTag v-if="row.id === staff?.id" label="Bạn" tone="sky" size="sm" />
                    <PosStatusTag v-if="changed(row)" label="Chưa lưu" tone="amber" size="sm" />
                  </div>
                  <span class="mono">{{ row.email }}</span>
                </div>
              </td>
              <td>
                <select v-model="drafts[row.id].role" class="staff-role-select" :aria-label="`Vai trò của ${row.name}`" :disabled="busy || saving || row.id === staff?.id">
                  <option v-for="r in roles" :key="r" :value="r">{{ roleLabels[r] }}</option>
                </select>
              </td>
              <td>
                <label class="staff-active-toggle">
                  <input
                    type="checkbox"
                    v-model="drafts[row.id].active"
                    :disabled="busy || saving || row.id === staff?.id"
                    :aria-label="`Quyền đăng nhập của ${row.name}`"
                  />
                  <span>{{ drafts[row.id].active ? 'Bật' : 'Khóa' }}</span>
                </label>
              </td>
              <td>
                <button
                  type="button"
                  class="act-btn act-btn--primary"
                  :disabled="busy || saving || row.id === staff?.id || !changed(row)"
                  :aria-label="`Lưu quyền của ${row.name}`"
                  @click="requestSave(row)"
                >
                  Lưu
                </button>
              </td>
            </tr>
            <tr v-if="!filteredRows.length">
              <td colspan="4" class="pos-empty-cell">{{ searchQuery.trim() ? 'Không có nhân viên phù hợp.' : 'Chưa có tài khoản nhân viên' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Danh sách nhân viên">
        <div v-if="!filteredRows.length" class="pos-mobile-empty">{{ searchQuery.trim() ? 'Không có nhân viên phù hợp.' : 'Chưa có tài khoản nhân viên' }}</div>
        <div
          v-for="row in filteredRows"
          :key="`m-${row.id}`"
          class="pos-mobile-card"
          :class="row.active ? '' : 'pos-mobile-card--coral'"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="staff-name-line">
                <div :id="`staff-mobile-name-${row.id}`" class="pos-mobile-card-title" tabindex="-1">{{ row.name }}</div>
                <PosStatusTag v-if="row.id === staff?.id" label="Bạn" tone="sky" size="sm" />
                <PosStatusTag v-if="changed(row)" label="Chưa lưu" tone="amber" size="sm" />
              </div>
              <div class="pos-mobile-card-sub mono">{{ row.email }}</div>
            </div>
            <span class="tag-pos" :class="row.active ? 'tag-pos--neon' : 'tag-pos--coral'">
              {{ row.active ? 'Đang bật' : 'Đã khóa' }}
            </span>
          </div>
          <label class="staff-mobile-field">
            <span>Vai trò</span>
            <select v-model="drafts[row.id].role" class="staff-role-select" :aria-label="`Vai trò của ${row.name}`" :disabled="busy || saving || row.id === staff?.id">
              <option v-for="r in roles" :key="r" :value="r">{{ roleLabels[r] }}</option>
            </select>
          </label>
          <div class="pos-mobile-card-actions">
            <label class="staff-active-toggle">
              <input
                type="checkbox"
                v-model="drafts[row.id].active"
                :disabled="busy || saving || row.id === staff?.id"
                :aria-label="`Quyền đăng nhập của ${row.name}`"
              />
              <span>{{ drafts[row.id].active ? 'Bật tài khoản' : 'Khóa tài khoản' }}</span>
            </label>
            <button
              type="button"
              class="act-btn act-btn--primary"
              :disabled="busy || saving || row.id === staff?.id || !changed(row)"
              :aria-label="`Lưu quyền của ${row.name}`"
                  @click="requestSave(row)"
            >
              Lưu
            </button>
          </div>
        </div>
      </div>
    </section>

    <PosModalSheet
      :is-open="pending !== null"
      :title="pendingDraft?.active === false && pending?.active ? 'Khóa quyền đăng nhập?' : 'Lưu quyền truy cập?'"
      :tone="pendingDraft?.active === false && pending?.active ? 'coral' : 'amber'"
      :busy="saving"
      @update:is-open="open => { if (!open) pending = null; }"
      @confirm="confirmSave"
    >
      <template v-if="pending && pendingDraft">
        <strong>{{ pending.name }}</strong><p class="staff-confirm-email">{{ pending.email }}</p>
        <p v-if="pending.role !== pendingDraft.role">Vai trò: {{ roleLabels[pending.role] }} → {{ roleLabels[pendingDraft.role] }}</p>
        <p v-if="pending.active !== pendingDraft.active">Tài khoản: {{ pending.active ? 'Đang bật' : 'Đã khóa' }} → {{ pendingDraft.active ? 'Đang bật' : 'Đã khóa' }}</p>
        <p>Phiên đăng nhập hiện tại sẽ kết thúc. {{ pendingDraft.active ? 'Nhân viên cần đăng nhập lại.' : 'Tài khoản sẽ không đăng nhập được.' }}</p>
      </template>
      <PosError :message="saveError" tone="coral" />
    </PosModalSheet>

    <PosModalSheet
      :is-open="createModalOpen"
      title="Tạo tài khoản nhân viên"
      width="520px"
      tone="neon"
      :footer-actions="false"
      :busy="creating"
      @update:is-open="createModalOpen = $event"
      @cancel="closeCreateModal"
    >
      <p class="staff-modal-sub">Phân quyền truy cập cổng quản trị DOP Mart theo vai trò</p>
      <PosError :message="createError" tone="coral" />
      <form class="pos-admin-form staff-modal-form" @submit.prevent="create" :aria-busy="creating">
        <label class="pos-admin-field">
          <span>Họ tên</span>
          <input v-model="form.name" required maxlength="120" placeholder="Nguyễn Văn A" :disabled="creating" />
        </label>
        <label class="pos-admin-field">
          <span>Email</span>
          <input v-model="form.email" type="email" required placeholder="nhanvien@dopmart.vn" :disabled="creating" />
        </label>
        <label class="pos-admin-field">
          <span>Vai trò</span>
          <select v-model="form.role" :disabled="creating">
            <option v-for="r in roles" :key="r" :value="r">{{ roleLabels[r] }}</option>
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
            :disabled="creating"
          />
        </label>
        <div class="pos-admin-form-actions staff-modal-actions">
          <button type="button" class="pos-btn pos-btn--ghost" :disabled="creating" @click="closeCreateModal">Hủy</button>
          <button type="submit" class="pos-btn pos-btn--neon" :disabled="creating">
            {{ creating ? 'Đang tạo…' : 'Tạo tài khoản' }}
          </button>
        </div>
      </form>
    </PosModalSheet>
  </div>
</template>

<style scoped>
.staff-modal-sub {
  margin: 0 0 12px;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.staff-modal-form {
  grid-template-columns: minmax(0, 1fr);
}
.staff-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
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
.staff-name-line { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.staff-confirm-email { color: var(--text-dim); margin: 2px 0 10px; }
.staff-identity > span {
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
  .staff-active-toggle, .pos-mobile-card-actions .act-btn { min-height: 44px; }
  .staff-role-select {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    font-size: 16px;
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
