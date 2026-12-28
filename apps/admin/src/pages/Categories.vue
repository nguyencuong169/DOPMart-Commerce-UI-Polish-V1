<script setup lang="ts">
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useAdmin } from '../store';
import { adminRequest } from '../auth';
import { resolveAdminCategoryImageUrl } from '../utils/productImage';
import { matchesAdminSearch } from '../utils/adminSearch';
import PosError from '../components/common/PosError.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import { useToast } from '../composables/useToast';
import PosSkeleton from '../components/common/PosSkeleton.vue';

const s = useAdmin();
const { showToast } = useToast();
const searchQuery = useAdminHeaderSearch();
const filteredCategories = computed(() =>
  s.categories.filter((c) => matchesAdminSearch(searchQuery.value, c.id, c.name, c.icon)),
);
const linkedCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const product of s.products) {
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  }
  return counts;
});
const linkedCount = (key: string) => linkedCounts.value.get(key) ?? 0;
const deleteImpact = ref<{ name: string; count: number } | null>(null);

const id = ref('');
const name = ref('');
const icon = ref('');
const originalIcon = ref('');
const sortOrder = ref(0);
const editing = ref(false);
const formOpen = ref(false);
const formError = ref('');
const error = ref('');
const busy = ref(false);
const imageInput = ref<HTMLInputElement | null>(null);
const pendingImageFile = ref<File | null>(null);
const pendingPreviewUrl = ref('');
const clearImageRequested = ref(false);
const imageStage = ref<{ id: string; action: 'upload' | 'remove' } | null>(null);
const imageError = ref('');


const formImagePreview = computed(() => {
  if (clearImageRequested.value) return '';
  if (pendingPreviewUrl.value) return pendingPreviewUrl.value;
  return resolveAdminCategoryImageUrl(icon.value);
});

function revokePendingPreview() {
  if (pendingPreviewUrl.value.startsWith('blob:')) {
    URL.revokeObjectURL(pendingPreviewUrl.value);
  }
  pendingPreviewUrl.value = '';
}
onBeforeUnmount(revokePendingPreview);

function chooseImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || busy.value) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    formError.value = 'Ảnh danh mục phải là JPEG, PNG hoặc WebP và không vượt quá 5 MB.';
    return;
  }
  formError.value = '';
  revokePendingPreview();
  pendingImageFile.value = file;
  pendingPreviewUrl.value = URL.createObjectURL(file);
  clearImageRequested.value = false;
}

function clearFormImage() {
  revokePendingPreview();
  pendingImageFile.value = null;
  clearImageRequested.value = true;
  formError.value = '';
  if (resolveAdminCategoryImageUrl(icon.value)) {
    icon.value = '';
  }
}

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
async function finishSavedCategory() {
  formOpen.value = false;
  resetForm();
  formError.value = '';
  error.value = '';
  try {
    await s.load();
    showToast('Đã lưu danh mục', 'neon');
  } catch {
    error.value = 'Đã lưu danh mục nhưng chưa tải lại được danh sách. Nhấn Làm mới để kiểm tra.';
  }
}

async function saveImageStage() {
  const job = imageStage.value;
  if (!job) return;
  imageError.value = '';
  try {
    const path = '/categories/' + encodeURIComponent(job.id) + '/images';
    if (job.action === 'upload') {
      const file = pendingImageFile.value;
      if (!file) {
        imageError.value = 'Đã lưu thông tin danh mục. Hãy chọn ảnh để tải lên.';
        return;
      }
      const body = new FormData();
      body.append('file', file);
      await adminRequest(path, 'POST', body);
    } else {
      await adminRequest(path, 'DELETE');
    }
  } catch (e) {
    if (isMissingCategoryError(e)) {
      formOpen.value = false;
      resetForm();
      await s.load().catch(() => undefined);
      error.value = 'Danh mục không còn tồn tại. Không thể cập nhật ảnh.';
      return;
    }
    imageError.value = job.action === 'upload'
      ? 'Đã lưu thông tin danh mục. Chưa xác nhận được ảnh đã tải lên. Anh có thể thử lại riêng phần ảnh.'
      : 'Đã lưu thông tin danh mục. Chưa xác nhận được ảnh đã xóa. Anh có thể thử lại riêng phần ảnh.';
    await s.load().catch(() => undefined);
    return;
  }
  await finishSavedCategory();
}

async function save() {
  if (busy.value) return;
  if (!editing.value && id.value.trim() === 'all') {
    formError.value = 'Mã “all” dành cho bộ lọc Tất cả sản phẩm. Vui lòng chọn mã khác.';
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    // Once metadata is acknowledged, this button can only retry the image request.
    if (imageStage.value) {
      await saveImageStage();
      return;
    }
    const wasEditing = editing.value;
    const action = pendingImageFile.value ? 'upload' : clearImageRequested.value && wasEditing ? 'remove' : null;
    const saved = await adminRequest<{ id: string; icon?: string | null }>(
      '/categories' + (wasEditing ? '/' + encodeURIComponent(id.value) : ''),
      wasEditing ? 'PATCH' : 'POST',
      {
        id: id.value,
        name: name.value,
        ...(!action && (!wasEditing || icon.value !== originalIcon.value) ? { icon: icon.value } : {}),
        sortOrder: sortOrder.value,
      },
    );
    if (action) {
      id.value = saved.id;
      editing.value = true;
      imageStage.value = { id: saved.id, action };
      await saveImageStage();
    } else {
      await finishSavedCategory();
    }
  } catch (e) {
    if (editing.value && isMissingCategoryError(e)) {
      formOpen.value = false;
      resetForm();
      await s.load().catch(() => undefined);
      error.value = 'Danh mục không tồn tại';
    } else {
      formError.value = 'Chưa xác nhận được thông tin danh mục đã lưu. Kiểm tra mã, tên và thử lại.';
    }
  } finally {
    busy.value = false;
  }
}
function resetForm() {
  id.value = '';
  name.value = '';
  icon.value = '';
  originalIcon.value = '';
  imageStage.value = null;
  imageError.value = '';
  sortOrder.value = 0;
  editing.value = false;
  revokePendingPreview();
  pendingImageFile.value = null;
  clearImageRequested.value = false;
}
function startCreate() {
  if (busy.value) return;
  resetForm();
  formError.value = '';
  formOpen.value = true;
}
function closeForm() {
  if (busy.value) return;
  formOpen.value = false;
  resetForm();
  formError.value = '';
}
function isCategoryInUseError(e: unknown) {
  const message = e instanceof Error ? e.message : String(e ?? '');
  return /sản phẩm|product|foreign.?key|constraint|referenced|in use|đang sử dụng|ràng buộc/i.test(message);
}
const categoryInUseMessage = 'Danh mục còn sản phẩm liên kết. Hãy chuyển các SKU sang danh mục khác, kể cả SKU đã ngừng bán, rồi thử lại.';
async function remove(category: { id: string; name: string }) {
  if (busy.value || confirmOpen.value || deleteImpact.value) return;
  const key = category.id;
  error.value = '';
  const count = linkedCount(key);
  if (count > 0) {
    deleteImpact.value = { name: category.name, count };
    return;
  }
  if (!await askConfirm(
    'Xác nhận xóa danh mục',
    `Xóa vĩnh viễn danh mục “${category.name}”? Danh sách đang hiển thị 0 sản phẩm liên kết. Hệ thống sẽ kiểm tra lại trước khi xóa.`,
  ) || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await adminRequest('/categories/' + encodeURIComponent(key), 'DELETE');
    if (editing.value && id.value === key) resetForm();
    await s.load();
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
  formError.value = '';
  id.value = c.id;
  name.value = c.name;
  icon.value = c.icon ?? '';
  originalIcon.value = icon.value;
  imageStage.value = null;
  imageError.value = '';
  sortOrder.value = c.sortOrder ?? 0;
  editing.value = true;
  revokePendingPreview();
  pendingImageFile.value = null;
  clearImageRequested.value = false;
  formOpen.value = true;
}
const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions([
  { type: 'button', label: '↻ Làm mới', variant: 'filter', disabled: busy.value, onClick: () => { void refreshCategories(); } },
  { type: 'module', id: 'create-category', label: 'Thêm danh mục', primary: true, disabled: busy.value, onClick: startCreate },
]));
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-categories-page">

    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy && !s.categories.length && !formOpen" :lines="2" :blocks="1" />

    <section v-if="!busy || s.categories.length" class="receipt-ticket pos-data-panel" :aria-busy="busy">
      <div class="panel-head">
        <div>
          <h2>Danh sách danh mục</h2>
          <p>Thứ tự này được dùng để hiển thị danh mục sản phẩm.</p>
        </div>
        <div class="act-group"><span class="tag-pos tag-pos--sky">{{ filteredCategories.length }} / {{ s.categories.length }} MỤC</span></div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Danh mục</th>
              <th>Thứ tự</th>
              <th>Số sản phẩm</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in filteredCategories" :key="c.id">
              <td class="mono">{{ c.id }}</td>
              <td>
                <div class="cat-cell">
                  <span class="cat-thumb">
                    <img v-if="resolveAdminCategoryImageUrl(c.icon)" :src="resolveAdminCategoryImageUrl(c.icon)" :alt="c.name" loading="lazy" />
                    <span v-else class="cat-thumb-fallback">{{ c.icon || '—' }}</span>
                  </span>
                  <span>{{ c.name }}</span>
                </div>
              </td>
              <td class="mono">{{ c.sortOrder ?? 0 }}</td>
              <td class="mono">{{ linkedCount(c.id) }}</td>
              <td>
                <div class="act-group">
                  <button type="button" class="act-btn act-btn--primary" :disabled="busy" :aria-label="`Sửa danh mục ${c.name}`" :data-admin-row-focus="`category:edit:${c.id}`" @click="startEdit(c)">Sửa</button>
                  <button type="button" class="act-btn act-btn--coral" :disabled="busy" :aria-label="`Xóa danh mục ${c.name}`" @click="remove(c)">Xóa</button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredCategories.length === 0">
              <td colspan="5" class="pos-empty-cell">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có danh mục nào' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Danh sách danh mục">
        <div v-if="filteredCategories.length === 0" class="pos-mobile-empty">{{ searchQuery.trim() ? 'Không có danh mục phù hợp.' : 'Chưa có danh mục nào' }}</div>
        <div v-for="c in filteredCategories" :key="`m-${c.id}`" class="pos-mobile-card">
          <div class="pos-mobile-card-head">
            <div class="cat-cell">
              <span class="cat-thumb">
                <img v-if="resolveAdminCategoryImageUrl(c.icon)" :src="resolveAdminCategoryImageUrl(c.icon)" :alt="c.name" loading="lazy" />
                <span v-else class="cat-thumb-fallback">{{ c.icon || '—' }}</span>
              </span>
              <div>
                <div class="pos-mobile-card-title">{{ c.name }}</div>
                <div class="pos-mobile-card-sub mono">{{ c.id }}</div>
              </div>
            </div>
            <span class="tag-pos tag-pos--sky">{{ linkedCount(c.id) }} SP</span>
          </div>
          <div class="pos-mobile-card-meta">

            <div class="pos-mobile-card-kv">
              <span>Thứ tự</span>
              <b class="mono">{{ c.sortOrder ?? 0 }}</b>
            </div>
          </div>
          <div class="pos-mobile-card-actions">
            <button type="button" class="act-btn act-btn--primary" :disabled="busy" :aria-label="`Sửa danh mục ${c.name}`" :data-admin-row-focus="`category:edit:${c.id}`" @click="startEdit(c)">Sửa</button>
            <button type="button" class="act-btn act-btn--coral" :disabled="busy" :aria-label="`Xóa danh mục ${c.name}`" @click="remove(c)">Xóa</button>
          </div>
        </div>
      </div>
    </section>
  </div>
  <Teleport to="body">
    <PosRightPanel :is-open="formOpen" :title="editing ? 'Sửa danh mục' : 'Thêm danh mục'" width="560px" :busy="busy" @update:is-open="closeForm">
      <template #body>
        <PosError v-if="formError" :message="formError" tone="coral" />
        <PosAlertBar v-if="imageError" :message="imageError" tone="amber" role="status" />
        <form id="category-edit-form" class="category-form" @submit.prevent="save">
          <p v-if="editing" class="category-linked-note">
            {{ linkedCount(id) }} sản phẩm liên kết. Đổi tên, ảnh hoặc thứ tự không chuyển các sản phẩm sang danh mục khác.
          </p>
          <div class="category-form-grid">
            <label>
              <span>Tên danh mục</span>
              <input v-model="name" :disabled="busy || !!imageStage" placeholder="Ví dụ: Đồ uống" required />
            </label>
            <label>
              <span>Mã danh mục</span>
              <input v-model="id" :disabled="busy || !!imageStage" :readonly="editing" placeholder="Ví dụ: drinks" required />
            </label>
          </div>
          <label>
            <span>Thứ tự hiển thị</span>
            <input v-model.number="sortOrder" :disabled="busy || !!imageStage" type="number" min="0" max="100000" required />
          </label>
          <div class="category-image-field">
            <strong>Ảnh danh mục</strong>
            <div class="cat-image-row">
              <div class="cat-thumb cat-thumb--preview">
                <img v-if="formImagePreview" :src="formImagePreview" :alt="name || 'Ảnh danh mục'" />
                <span v-else class="cat-thumb-empty">Chưa có ảnh</span>
              </div>
              <div class="cat-image-controls">
                <input ref="imageInput" type="file" accept="image/jpeg,image/png,image/webp" class="cat-file-input" :disabled="busy || imageStage?.action === 'remove'" @change="chooseImage" />
                <div class="act-group">
                  <button type="button" class="pos-btn" :disabled="busy || imageStage?.action === 'remove'" @click="imageInput?.click()">Chọn ảnh</button>
                  <button v-if="formImagePreview && !imageStage" type="button" class="pos-btn pos-btn--coral" :disabled="busy" @click="clearFormImage">Xóa ảnh</button>
                </div>
                <p class="cat-image-hint">JPEG, PNG hoặc WebP. Tối đa 5 MB.</p>
              </div>
            </div>
          </div>
          <details class="category-form-advanced">
            <summary>Đường dẫn ảnh hoặc icon</summary>
            <label>
              <span>Đường dẫn ảnh hoặc icon</span>
              <input v-model="icon" :disabled="busy || !!imageStage" maxlength="255" placeholder="uploads/categories/drinks.webp" @input="clearImageRequested = false" />
            </label>
          </details>
        </form>
      </template>
      <template #foot>
        <button type="button" class="pos-btn" :disabled="busy" @click="closeForm">{{ imageStage ? 'Đóng' : 'Hủy' }}</button>
        <button type="submit" form="category-edit-form" class="pos-btn pos-btn--primary" :disabled="busy">{{ busy ? 'Đang lưu…' : imageStage?.action === 'remove' ? 'Thử xóa ảnh lại' : imageStage ? 'Thử tải ảnh lại' : 'Lưu danh mục' }}</button>
      </template>
    </PosRightPanel>
  </Teleport>
  <PosModalSheet
    :is-open="!!deleteImpact"
    title="Chưa thể xóa danh mục"
    tone="amber"
    :footer-actions="false"
    @update:is-open="deleteImpact = null"
  >
    <template #body>
      <p class="pos-confirm-desc" v-if="deleteImpact">
        “{{ deleteImpact.name }}” đang có <strong>{{ deleteImpact.count }} sản phẩm liên kết</strong>.
        Hãy chuyển các SKU sang danh mục khác, kể cả SKU đã ngừng bán, rồi thử lại.
      </p>
    </template>
    <template #footer>
      <button type="button" class="pos-btn" @click="deleteImpact = null">Đóng</button>
    </template>
  </PosModalSheet>
<Teleport to="body"><PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)"><template #body><p class="pos-confirm-desc">{{confirmMessage}}</p></template></PosModalSheet></Teleport>
</template>

<style scoped>
.cat-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.cat-thumb {
  width: 52px;
  height: 40px;
  border-radius: var(--radius-sm);
  background: var(--surface-elev);
  border: 1px solid var(--line-bright);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  padding: 2px;
}
.cat-thumb--preview {
  width: 96px;
  height: 75px;
  padding: 4px;
}
.cat-thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: calc(var(--radius-sm) - 2px);
}
.cat-thumb-fallback,
.cat-thumb-empty {
  color: var(--text-dim);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs, 11px);
  text-align: center;
  padding: 0 4px;
}
.cat-image-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.cat-image-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  flex: 1 1 220px;
}
.cat-file-input {
  display: none;
}
.cat-image-hint {
  margin: 0;
  color: var(--text-dim);
  font-size: var(--fs-xs);
  font-weight: 500;
}
.category-form { display: grid; gap: 16px; max-width: none; }
.category-linked-note { margin: 0; color: var(--text-sub); font-size: var(--fs-xs); }
.category-form-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.category-form label { display: grid; gap: 6px; min-width: 0; color: var(--text-sub); font-size: var(--fs-xs); font-weight: 700; }
.category-form input:not([type="file"]) {
  width: 100%; min-height: 42px; background: var(--surface-elev); color: var(--text-ink);
  border: 1px solid var(--line-bright); border-radius: var(--radius-sm); font: inherit;
}
.category-form input:read-only { color: var(--text-dim); }
.category-form input::placeholder { color: var(--text-dim); }
.category-image-field { display: grid; gap: 10px; }
.category-image-field > strong, .category-form-advanced { font-size: var(--fs-xs); color: var(--text-sub); }
.category-form-advanced { border-top: 1px dashed var(--line-crisp); padding-top: 10px; }
.category-form-advanced > summary { display: list-item; cursor: pointer; min-height: 34px; padding-top: 6px; }
.category-form-advanced > label { margin-top: 8px; }
.category-form-advanced label > span { color: var(--text-dim); }
@media (max-width: 560px) {
  .category-form { gap: 12px; }
  .category-form-grid { grid-template-columns: 1fr; }
  .category-form .pos-btn, .category-form-advanced > summary { min-height: 44px; }
  .category-form input:not([type="file"]) { min-height: 44px; font-size: 16px; }
}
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

