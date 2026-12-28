<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, watchEffect, ref, onMounted } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { canRestoreAdminFocus, moduleActionTrigger, provideHeaderActions } from '../composables/useHeaderActions';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { AdminRequestError, adminRequest, staff } from '../auth';
import PosButton from '../components/common/PosButton.vue';
import PosSelect from '../components/common/PosSelect.vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { useToast } from '../composables/useToast';
import { staffRoleLabels as roleLabels } from '../utils/staffRole';
import { matchesAdminSearch } from '../utils/adminSearch';

const roles = Object.keys(roleLabels);
const roleOptions = roles.map(value => ({ value, label: roleLabels[value] }));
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
const accessConflicts = ref(new Map<string, 'changed' | 'unknown'>());
const unverified = computed(() => pending.value && accessConflicts.value.get(pending.value.id) === 'unknown');
const pendingConflict = computed(() => !!pending.value && accessConflicts.value.has(pending.value.id));
const reloadAccessButton = ref<InstanceType<typeof PosButton> | null>(null);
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
const emailError = ref('');
const nameInput = ref<HTMLInputElement | null>(null);
const emailInput = ref<HTMLInputElement | null>(null);
const leaveOpen = ref(false);
const listHeading = ref<HTMLElement | null>(null);
let resolveLeave: ((allow: boolean) => void) | undefined;
let leaveTrigger: HTMLElement | null = null;
const busy = ref(false);
const creating = ref(false);
const createModalOpen = ref(false);
const form = ref({ email: '', name: '', role: 'SALES_STAFF', password: '' });
const dirtyRows = computed(() => rows.value.some(changed));
const dirtyForm = computed(() => createModalOpen.value && (
  form.value.email.trim() || form.value.name.trim() || form.value.password || form.value.role !== 'SALES_STAFF'
));

function finishLeave(allow: boolean) {
  const resolve = resolveLeave;
  resolveLeave = undefined;
  const trigger = leaveTrigger;
  leaveTrigger = null;
  if (allow) {
    // Intentionally discarding the form is covered by the confirmed navigation.
    closeCreateModal();
  }
  leaveOpen.value = false;
  resolve?.(allow);
  if (!allow) void nextTick(async () => {
    await nextTick();
    const target = trigger?.isConnected && trigger.getClientRects().length && !trigger.matches(':disabled')
      ? trigger
      : createModalOpen.value ? nameInput.value : listHeading.value;
    target?.focus({ preventScroll: true });
  });
}

onBeforeRouteLeave(() => {
  if (!staff.value) return true; // Logging out or a revoked session must not be held by a draft.
  if (creating.value || saving.value || pending.value) return false;
  if (!dirtyRows.value && !dirtyForm.value) return true;
  // Vue Router allows a newer navigation to supersede an earlier one.
  resolveLeave?.(false);
  leaveTrigger = leaveOpen.value ? leaveTrigger : document.activeElement instanceof HTMLElement ? document.activeElement : null;
  return new Promise<boolean>(resolve => {
    resolveLeave = resolve;
    leaveOpen.value = true;
  });
});
onBeforeUnmount(() => {
  resolveLeave?.(false);
  resolveLeave = undefined;
  leaveTrigger = null;
});

function resetForm() {
  form.value = { email: '', name: '', role: 'SALES_STAFF', password: '' };
  createError.value = '';
  emailError.value = '';
}
function openCreateModal() {
  resetForm();
  createModalOpen.value = true;
  void nextTick(async () => {
    await nextTick();
    if (createModalOpen.value && !leaveOpen.value) nameInput.value?.focus();
  });
}
function createFocusFallback() {
  if (createModalOpen.value || leaveOpen.value) return null;
  const launcher = moduleActionTrigger('create-staff');
  return canRestoreAdminFocus(launcher) ? launcher : listHeading.value;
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
      const keep = old && old.role === row.role && old.active === row.active && changed(old) && !accessConflicts.value.has(row.id);
      return [row.id, keep ? drafts.value[row.id] : { role: row.role, active: row.active }];
    }));
    rows.value = incoming;
    accessConflicts.value.clear();
  } catch (e) {
    error.value = 'Không tải được danh sách nhân viên. Kiểm tra kết nối và thử lại.';
  } finally {
    busy.value = false;
  }
}
async function create() {
  if (creating.value || emailError.value || leaveOpen.value) return;
  creating.value = true;
  createError.value = '';
  try {
    await adminRequest('/staff', 'POST', form.value);
    createModalOpen.value = false;
    resetForm();
    await load();
  } catch (e) {
    if (e instanceof AdminRequestError && e.status === 409) {
      // On POST /staff the conflict is the unique email check.
      emailError.value = 'Email này đã có tài khoản. Hãy dùng email khác.';
    } else if (e instanceof AdminRequestError && e.status === 400) {
      createError.value = 'Thông tin chưa hợp lệ. Kiểm tra họ tên, email và mật khẩu.';
    } else {
      createError.value = 'Không tạo được tài khoản. Vui lòng thử lại.';
    }
  } finally {
    creating.value = false;
  }
  if (emailError.value && createModalOpen.value) {
    await nextTick();
    emailInput.value?.focus();
  }
}
function requestSave(row: Row) {
  if (busy.value || saving.value || row.id === staff.value?.id || (!changed(row) && !accessConflicts.value.has(row.id))) return;
  saveError.value = '';
  pending.value = row;
}

function applySavedAccess(updated: Row) {
  rows.value = rows.value.map(item => item.id === updated.id ? updated : item);
  drafts.value[updated.id] = { role: updated.role, active: updated.active };
  accessConflicts.value.delete(updated.id);
  pending.value = null;
}

async function focusStaffRow(id: string) {
  await nextTick();
  const target = ['staff-name-' + id, 'staff-mobile-name-' + id]
    .map(key => document.getElementById(key)).find(node => node?.getClientRects().length);
  target?.focus();
}

async function reloadStaffAccess() {
  const row = pending.value;
  if (!row || !pendingConflict.value || saving.value) return;
  saving.value = true;
  saveError.value = '';
  try {
    const latest = await adminRequest<Row>('/staff/' + encodeURIComponent(row.id));
    applySavedAccess(latest);
    showToast('Đã tải quyền mới nhất. Kiểm tra trước khi sửa lại.', 'neon');
    await focusStaffRow(row.id);
  } catch {
    saveError.value = 'Chưa tải được quyền mới nhất. Vui lòng thử lại.';
  } finally {
    saving.value = false;
  }
}

async function confirmSave() {
  const row = pending.value;
  const draft = pendingDraft.value;
  if (!row || !draft || !changed(row) || pendingConflict.value || saving.value || row.id === staff.value?.id) return;
  saving.value = true;
  saveError.value = '';
  try {
    const updated = await adminRequest<Row>('/staff/' + encodeURIComponent(row.id), 'PATCH', {
      ...draft, expected: { role: row.role, active: row.active },
    });
    applySavedAccess(updated);
    showToast('Đã lưu quyền truy cập', 'neon');
    await focusStaffRow(updated.id);
  } catch (e) {
    if (e instanceof AdminRequestError && e.status === 409 && e.code === 'STAFF_ACCESS_CHANGED') {
      accessConflicts.value.set(row.id, 'changed');
    } else if (!(e instanceof AdminRequestError) || e.status === 408 || e.status >= 500) {
      // A lost response can follow a committed role change. Never replay the PATCH.
      try {
        const latest = await adminRequest<Row>('/staff/' + encodeURIComponent(row.id));
        if (latest.role === draft.role && latest.active === draft.active) {
          applySavedAccess(latest);
          showToast('Đã đối chiếu. Quyền hiện tại khớp với thay đổi vừa chọn.', 'neon');
          await focusStaffRow(row.id);
        } else {
          accessConflicts.value.set(row.id, 'unknown');
        }
      } catch {
        accessConflicts.value.set(row.id, 'unknown');
      }
    } else {
      saveError.value = 'Không lưu được quyền truy cập. Thử lại hoặc làm mới danh sách để kiểm tra.';
    }
  } finally {
    saving.value = false;
  }
  if (pendingConflict.value) {
    await nextTick();
    (reloadAccessButton.value?.$el as HTMLButtonElement | undefined)?.focus();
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
      type: 'module',
      id: 'create-staff',
      label: 'Tạo nhân viên',
      primary: true,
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
          <h2 ref="listHeading" tabindex="-1">Danh sách nhân viên</h2>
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
                    <PosStatusTag v-if="accessConflicts.has(row.id)" label="Cần tải lại" tone="amber" size="sm" />
                    <PosStatusTag v-else-if="changed(row)" label="Chưa lưu" tone="amber" size="sm" />
                  </div>
                  <span class="mono">{{ row.email }}</span>
                </div>
              </td>
              <td>
                <select v-model="drafts[row.id].role" class="staff-role-select" :aria-label="`Vai trò của ${row.name}`" :disabled="busy || saving || row.id === staff?.id || accessConflicts.has(row.id)">
                  <option v-for="r in roles" :key="r" :value="r">{{ roleLabels[r] }}</option>
                </select>
              </td>
              <td>
                <label class="staff-active-toggle">
                  <input
                    type="checkbox"
                    v-model="drafts[row.id].active"
                    :disabled="busy || saving || row.id === staff?.id || accessConflicts.has(row.id)"
                    :aria-label="`Quyền đăng nhập của ${row.name}`"
                  />
                  <span>{{ drafts[row.id].active ? 'Bật' : 'Khóa' }}</span>
                </label>
              </td>
              <td>
                <button
                  type="button"
                  class="act-btn act-btn--primary"
                  :disabled="busy || saving || row.id === staff?.id || (!changed(row) && !accessConflicts.has(row.id))"
                  :aria-label="(accessConflicts.has(row.id) ? 'Xem xung đột quyền của ' : 'Lưu quyền của ') + row.name"
                  @click="requestSave(row)"
                >
                  {{ accessConflicts.has(row.id) ? 'Xem xung đột' : 'Lưu' }}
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
                <PosStatusTag v-if="accessConflicts.has(row.id)" label="Cần tải lại" tone="amber" size="sm" />
                <PosStatusTag v-else-if="changed(row)" label="Chưa lưu" tone="amber" size="sm" />
              </div>
              <div class="pos-mobile-card-sub mono">{{ row.email }}</div>
            </div>
            <span class="tag-pos" :class="row.active ? 'tag-pos--neon' : 'tag-pos--coral'">
              {{ row.active ? 'Đang bật' : 'Đã khóa' }}
            </span>
          </div>
          <label class="staff-mobile-field">
            <span>Vai trò</span>
            <select v-model="drafts[row.id].role" class="staff-role-select" :aria-label="`Vai trò của ${row.name}`" :disabled="busy || saving || row.id === staff?.id || accessConflicts.has(row.id)">
              <option v-for="r in roles" :key="r" :value="r">{{ roleLabels[r] }}</option>
            </select>
          </label>
          <div class="pos-mobile-card-actions">
            <label class="staff-active-toggle">
              <input
                type="checkbox"
                v-model="drafts[row.id].active"
                :disabled="busy || saving || row.id === staff?.id || accessConflicts.has(row.id)"
                :aria-label="`Quyền đăng nhập của ${row.name}`"
              />
              <span>{{ drafts[row.id].active ? 'Bật tài khoản' : 'Khóa tài khoản' }}</span>
            </label>
            <button
              type="button"
              class="act-btn act-btn--primary"
              :disabled="busy || saving || row.id === staff?.id || (!changed(row) && !accessConflicts.has(row.id))"
              :aria-label="(accessConflicts.has(row.id) ? 'Xem xung đột quyền của ' : 'Lưu quyền của ') + row.name"
                  @click="requestSave(row)"
            >
              {{ accessConflicts.has(row.id) ? 'Xem xung đột' : 'Lưu' }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <PosModalSheet
      :is-open="pending !== null"
      :title="unverified ? 'Cần kiểm tra quyền truy cập' : pendingConflict ? 'Quyền truy cập đã thay đổi' : pendingDraft?.active === false && pending?.active ? 'Khóa quyền đăng nhập?' : 'Lưu quyền truy cập?'"
      :tone="pendingConflict ? 'amber' : pendingDraft?.active === false && pending?.active ? 'coral' : 'amber'"
      :busy="saving"
      @update:is-open="open => { if (!open) pending = null; }"
    >
      <template v-if="pending && pendingDraft">
        <strong>{{ pending.name }}</strong><p class="staff-confirm-email">{{ pending.email }}</p>
        <p v-if="unverified" role="status">Chưa xác nhận được thay đổi. Hãy tải lại quyền hiện tại trước khi chỉnh sửa tiếp.</p>
        <p v-else-if="pendingConflict" role="status">Một phiên khác đã thay đổi quyền của tài khoản này. Thao tác vừa rồi không được lưu. Tải lại sẽ bỏ bản chỉnh sửa của dòng này để bạn xem quyền mới nhất.</p>
        <p v-else-if="pending.role !== pendingDraft.role">Vai trò: {{ roleLabels[pending.role] }} → {{ roleLabels[pendingDraft.role] }}</p>
        <p v-if="!pendingConflict && pending.active !== pendingDraft.active">Tài khoản: {{ pending.active ? 'Đang bật' : 'Đã khóa' }} → {{ pendingDraft.active ? 'Đang bật' : 'Đã khóa' }}</p>
        <p v-if="!pendingConflict">Phiên đăng nhập hiện tại sẽ kết thúc. {{ pendingDraft.active ? 'Nhân viên cần đăng nhập lại.' : 'Tài khoản sẽ không đăng nhập được.' }}</p>
      </template>
      <PosError :message="saveError" tone="coral" />
      <template #footer>
        <PosButton :disabled="saving" @click="pending = null">Hủy</PosButton>
        <PosButton v-if="pendingConflict" ref="reloadAccessButton" tone="amber" :loading="saving" @click="reloadStaffAccess">
          {{ saving ? 'Đang tải…' : 'Tải lại quyền' }}
        </PosButton>
        <PosButton v-else :tone="pendingDraft?.active === false && pending?.active ? 'coral' : 'amber'"
          :loading="saving" @click="confirmSave">{{ saving ? 'Đang xử lý…' : 'Xác nhận' }}</PosButton>
      </template>
    </PosModalSheet>

    <PosModalSheet
      :is-open="createModalOpen && !leaveOpen"
      title="Tạo tài khoản nhân viên"
      width="480px"
      tone="neon"
      :busy="creating"
      :fallback-focus="createFocusFallback"
      @update:is-open="open => { if (!open) closeCreateModal(); }"
    >
      <template #body>
        <PosError :message="createError" tone="coral" />
        <form id="staff-create-form" class="staff-modal-form" @submit.prevent="create" :aria-busy="creating">
          <label class="staff-form-field">
            <span>Họ tên</span>
            <input ref="nameInput" v-model="form.name" class="pos-input" name="name" autocomplete="name"
              required maxlength="120" placeholder="Nguyễn Văn A" :disabled="creating" />
          </label>
          <div class="staff-form-field">
            <label for="staff-create-email">Email</label>
            <input id="staff-create-email" ref="emailInput" v-model="form.email" class="pos-input"
              name="email" type="email" autocomplete="off" required maxlength="254"
              placeholder="nhanvien@dopmart.vn" :disabled="creating" :aria-invalid="!!emailError"
              :aria-describedby="emailError ? 'staff-create-email-error' : undefined" @input="emailError = ''" />
            <p v-if="emailError" id="staff-create-email-error" class="staff-form-error" role="alert">{{ emailError }}</p>
          </div>
          <label class="staff-form-field">
            <span>Vai trò</span>
            <PosSelect v-model="form.role" :options="roleOptions" :disabled="creating" />
          </label>
          <div class="staff-form-field">
            <label for="staff-create-password">Mật khẩu</label>
            <input id="staff-create-password" v-model="form.password" class="pos-input"
              type="password" minlength="12" maxlength="256" required autocomplete="new-password"
              aria-describedby="staff-create-password-hint" :disabled="creating" />
            <p id="staff-create-password-hint" class="staff-form-hint">Tối thiểu 12 ký tự.</p>
          </div>
        </form>
      </template>
      <template #footer>
        <PosButton :disabled="creating" @click="closeCreateModal">Hủy</PosButton>
        <PosButton tone="primary" type="submit" form="staff-create-form" :disabled="!!emailError" :loading="creating">
          {{ creating ? 'Đang tạo…' : 'Tạo tài khoản' }}
        </PosButton>
      </template>
    </PosModalSheet>

    <PosModalSheet :is-open="leaveOpen" title="Bỏ thay đổi chưa lưu?" tone="amber"
      @update:is-open="open => { if (!open) finishLeave(false); }">
      <template #body>
        <p>Các thay đổi chưa lưu sẽ bị bỏ. Dữ liệu đã lưu không thay đổi.</p>
      </template>
      <template #footer>
        <PosButton @click="finishLeave(false)">Hủy</PosButton>
        <PosButton tone="amber" @click="finishLeave(true)">Bỏ thay đổi</PosButton>
      </template>
    </PosModalSheet>
  </div>
</template>

<style scoped>
.staff-modal-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.staff-form-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  color: var(--text-sub);
  font: 600 var(--fs-sm)/1.4 var(--font-sans);
}
.staff-form-field .pos-input, .staff-form-field :deep(.pos-select) {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
}
.staff-form-field .pos-input {
  padding: 8px 12px;
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  background: var(--surface-pos);
  color: var(--text-ink);
  font: 600 var(--fs-sm)/1.4 var(--font-sans);
}
.staff-form-field .pos-input:focus {
  outline: 2px solid var(--neon);
  outline-offset: 1px;
}
.staff-form-field .pos-input[aria-invalid="true"] { border-color: var(--coral); outline-color: var(--coral); }
.staff-form-error, .staff-form-hint { margin: 0; font-size: var(--fs-xs); }
.staff-form-error { color: var(--coral); }
.staff-form-hint { color: var(--text-sub); }
@media (max-width: 860px) { .staff-form-field .pos-input { font-size: 16px; } }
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
