<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { ref, onMounted } from 'vue';
import { useAdmin } from '../store';
import { adminRequest } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const id = ref('');
const name = ref('');
const icon = ref('');
const sortOrder = ref(0);
const editing = ref(false);
const error = ref('');
const busy = ref(false);
async function refreshCategories() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try { await s.load(); }
  catch { error.value = 'Không tải được danh mục và sản phẩm. Vui lòng thử lại.'; }
  finally { busy.value = false; }
}
onMounted(refreshCategories);
function isMissingCategoryError(e: unknown) {
  const message = e instanceof Error ? e.message : String(e ?? '');
  return /\b404\b|not found|không tồn tại/i.test(message);
}
async function save() {
  if (busy.value) return;
  const normalizedId = id.value.trim().toLowerCase();
  const normalizedName = name.value.trim();
  const normalizedIcon = icon.value.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedId)) {
    error.value = 'Mã danh mục chỉ gồm chữ thường không dấu, số và dấu gạch ngang.';
    return;
  }
  if (!normalizedName || normalizedName.length > 100) {
    error.value = 'Tên danh mục không được để trống và tối đa 100 ký tự.';
    return;
  }
  if (!Number.isSafeInteger(sortOrder.value) || sortOrder.value < 0 || sortOrder.value > 100000) {
    error.value = 'Thứ tự hiển thị phải là số nguyên từ 0 đến 100.000.';
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    await adminRequest(
      '/categories' + (editing.value ? '/' + encodeURIComponent(id.value) : ''),
      editing.value ? 'PATCH' : 'POST',
      {
        id: normalizedId,
        name: normalizedName,
        icon: normalizedIcon,
        sortOrder: sortOrder.value,
      },
    );
    resetForm();
    try {
      await s.load();
      error.value = '';
    } catch {
      error.value = 'Danh mục đã được lưu nhưng danh sách chưa làm mới được. Vui lòng nhấn Làm mới.';
    }
  } catch (e) {
    if (editing.value && isMissingCategoryError(e)) {
      resetForm();
      try { await s.load(); } catch { /* Keep the missing-category message visible. */ }
      error.value = 'Danh mục không tồn tại';
    } else {
      error.value = 'Lưu danh mục thất bại. Kiểm tra mã và tên, sau đó thử lại.';
    }
  } finally {
    busy.value = false;
  }
}
function resetForm() {
  id.value = '';
  name.value = '';
  icon.value = '';
  sortOrder.value = 0;
  editing.value = false;
}
function isCategoryInUseError(e: unknown) {
  const message = e instanceof Error ? e.message : String(e ?? '');
  return /sản phẩm|product|foreign.?key|constraint|referenced|in use|đang sử dụng|ràng buộc/i.test(message);
}
const categoryInUseMessage = 'Không thể xóa danh mục này vì vẫn còn sản phẩm thuộc danh mục. Vui lòng chuyển sản phẩm sang danh mục khác hoặc xóa sản phẩm trước.';
async function remove(key: string) {
  if (busy.value || !await askConfirm('Xác nhận xóa danh mục', `Xóa danh mục ${key}? Danh mục đang có sản phẩm sẽ không được xóa.`) || busy.value) return;
  error.value = '';
  if (s.products.some((product) => product.category === key)) {
    error.value = categoryInUseMessage;
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    await adminRequest('/categories/' + encodeURIComponent(key), 'DELETE');
    if (editing.value && id.value === key) resetForm();
    try {
      await s.load();
    } catch {
      error.value = 'Danh mục đã được xóa nhưng danh sách chưa làm mới được. Vui lòng nhấn Làm mới.';
    }
  } catch (e) {
    if (isMissingCategoryError(e)) {
      if (editing.value && id.value === key) resetForm();
      try { await s.load(); } catch { /* Keep the missing-category message visible. */ }
      error.value = 'Danh mục không tồn tại';
    } else if (isCategoryInUseError(e)) {
      error.value = categoryInUseMessage;
    } else {
      error.value = `Xóa danh mục "${key}" thất bại. Thử lại hoặc liên hệ quản trị viên.`;
    }
  } finally {
    busy.value = false;
  }
}
function startEdit(c: { id: string; name: string; icon?: string; sortOrder?: number }) {
  if (busy.value) return;
  error.value = '';
  id.value = c.id;
  name.value = c.name;
  icon.value = c.icon ?? '';
  sortOrder.value = c.sortOrder ?? 0;
  editing.value = true;
}
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void refreshCategories();}}]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-categories-page" :aria-busy="busy">

    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy" :lines="2" :blocks="1" />

    <section v-if="!busy" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>{{ editing ? 'Cập nhật danh mục' : 'Tạo danh mục mới' }}</h2>
          <p>Thông tin danh mục được quản lý và đồng bộ qua API</p>
        </div>
        <span class="tag-pos tag-pos--neon">{{ editing ? 'ĐANG CHỈNH SỬA' : 'DANH MỤC MỚI' }}</span>
      </div>
      <form class="pos-admin-form pos-admin-form--categories" @submit.prevent="save">
        <label class="pos-admin-field">
          <span>Mã danh mục</span>
          <input v-model="id" :readonly="editing" :disabled="busy" required maxlength="80" pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="Ví dụ: snacks" />
        </label>
        <label class="pos-admin-field">
          <span>Tên danh mục</span>
          <input v-model="name" :disabled="busy" required maxlength="100" placeholder="Tên hiển thị" />
        </label>
        <label class="pos-admin-field">
          <span>Icon</span>
          <input v-model="icon" :disabled="busy" maxlength="100" placeholder="Emoji hoặc mã icon" />
        </label>
        <label class="pos-admin-field">
          <span>Thứ tự hiển thị</span>
          <input v-model.number="sortOrder" :disabled="busy" type="number" min="0" max="100000" step="1" required />
        </label>
        <div class="pos-admin-form-actions">
          <button type="submit" class="pos-btn pos-btn--neon" :disabled="busy">Lưu danh mục</button>
          <button type="button" class="pos-btn" :disabled="busy" @click="resetForm">Hủy</button>
        </div>
      </form>
    </section>

    <section v-if="!busy" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>Danh sách danh mục</h2>
          <p>Danh mục đang được sử dụng trong catalog sản phẩm</p>
        </div>
        <div class="act-group"><span class="tag-pos tag-pos--sky">{{ s.categories.length }} MỤC</span></div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Danh mục</th>
              <th>Icon / Thứ tự</th>
              <th>Số sản phẩm</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in s.categories" :key="c.id">
              <td class="mono">{{ c.id }}</td>
              <td>{{ c.name }}</td>
              <td>{{ c.icon }} / {{ c.sortOrder }}</td>
              <td class="mono">{{ s.products.filter((p) => p.category === c.id).length }}</td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--primary" :disabled="busy" @click="startEdit(c)">Sửa</button>
                  <button type="button" class="act-btn act-btn--coral" :disabled="busy" @click="remove(c.id)">Xóa</button>
                </div>
              </td>
            </tr>
            <tr v-if="s.categories.length === 0">
              <td colspan="5" class="pos-empty-cell">Chưa có danh mục nào</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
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

