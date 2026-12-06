<script setup lang="ts">
import { ref } from 'vue';
import { useAdmin } from '../store';
import { adminRequest } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';

const s = useAdmin();
const id = ref('');
const name = ref('');
const icon = ref('');
const sortOrder = ref(0);
const editing = ref(false);
const error = ref('');
const busy = ref(false);
async function save() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await adminRequest(
      '/categories' + (editing.value ? '/' + encodeURIComponent(id.value) : ''),
      editing.value ? 'PATCH' : 'POST',
      {
        id: id.value,
        name: name.value,
        icon: icon.value,
        sortOrder: sortOrder.value,
      },
    );
    await s.load();
    resetForm();
    error.value = '';
  } catch (e) {
    error.value = 'Lưu danh mục thất bại. Kiểm tra mã và tên, sau đó thử lại.';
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
async function remove(key: string) {
  if (!confirm('Xóa danh mục?')) return;
  busy.value = true;
  error.value = '';
  try {
    await adminRequest('/categories/' + encodeURIComponent(key), 'DELETE');
    await s.load();
  } catch (e) {
    error.value = `Xóa danh mục "${key}" thất bại. Thử lại hoặc liên hệ quản trị viên.`;
  } finally {
    busy.value = false;
  }
}
function startEdit(c: { id: string; name: string; icon?: string; sortOrder?: number }) {
  id.value = c.id;
  name.value = c.name;
  icon.value = c.icon ?? '';
  sortOrder.value = c.sortOrder ?? 0;
  editing.value = true;
}
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-categories-page">
    <div class="pos-head-row">
      <div>
        <h2 class="pos-section-title">Danh mục sản phẩm</h2>
        <p class="pos-section-subtitle">Quản lý cấu trúc phân loại và thứ tự hiển thị danh mục.</p>
      </div>
      <span class="tag-pos tag-pos--sky">{{ s.categories.length }} DANH MỤC</span>
    </div>

    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy" :lines="2" :blocks="1" />

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[TAO_HOAC_CAP_NHAT_DANH_MUC]</h2>
          <p>Thông tin danh mục được quản lý và đồng bộ qua API</p>
        </div>
        <span class="tag-pos tag-pos--neon">{{ editing ? 'ĐANG CHỈNH SỬA' : 'DANH MỤC MỚI' }}</span>
      </div>
      <form class="pos-admin-form pos-admin-form--categories" @submit.prevent="save">
        <label class="pos-admin-field">
          <span>Mã danh mục</span>
          <input v-model="id" :readonly="editing" required placeholder="Ví dụ: snacks" />
        </label>
        <label class="pos-admin-field">
          <span>Tên danh mục</span>
          <input v-model="name" required placeholder="Tên hiển thị" />
        </label>
        <label class="pos-admin-field">
          <span>Icon</span>
          <input v-model="icon" maxlength="100" placeholder="Emoji hoặc mã icon" />
        </label>
        <label class="pos-admin-field">
          <span>Thứ tự hiển thị</span>
          <input v-model.number="sortOrder" type="number" min="0" max="100000" required />
        </label>
        <div class="pos-admin-form-actions">
          <button type="submit" class="pos-action-primary" :disabled="busy">Lưu danh mục</button>
          <button type="button" class="pos-chip" @click="resetForm">Hủy</button>
        </div>
      </form>
    </section>

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[DANH_SACH_DANH_MUC]</h2>
          <p>Danh mục đang được sử dụng trong catalog sản phẩm</p>
        </div>
        <span class="tag-pos tag-pos--sky">{{ s.categories.length }} MỤC</span>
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
                  <button type="button" class="act-btn act-btn--primary" @click="startEdit(c)">Sửa</button>
                  <button type="button" class="act-btn act-btn--coral" @click="remove(c.id)">Xóa</button>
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


<style scoped>
/* Shared POS visual language for compact administration pages. */
.pos-simple-page { width: 100%; min-width: 0; gap: 16px; }
.pos-simple-page .pos-head-row { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; min-width:0; }
.pos-section-title { margin:0; color:var(--text-ink); font-size:var(--fs-lg); line-height:1.3; font-weight:800; }
.pos-section-subtitle { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.5; }
.pos-data-panel { min-width:0; overflow:hidden; }
.pos-data-panel .panel-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:16px 18px; border-bottom:1px dashed var(--line-bright); }
.pos-data-panel .panel-head h2 { margin:0; color:var(--text-ink); font-size:var(--fs-sm); font-weight:800; letter-spacing:.02em; }
.pos-data-panel .panel-head p { margin:5px 0 0; color:var(--text-dim); font-size:var(--fs-xs); line-height:1.45; }
.pos-simple-page .pos-table-wrap { width:100%; max-width:100%; max-height:min(58vh,560px); overflow:auto; overscroll-behavior:contain; scrollbar-width:auto; scrollbar-color:var(--line-bright) var(--surface-pos); }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar { width:10px; height:10px; }
.pos-simple-page .pos-table-wrap::-webkit-scrollbar-thumb { background:var(--line-bright); border:2px solid var(--surface-pos); border-radius:8px; }
.pos-simple-page .pos-table { width:100%; min-width:560px; border-collapse:separate; border-spacing:0; }
.pos-simple-page .pos-table th { position:sticky; top:0; z-index:2; background:var(--surface-pos); color:var(--text-dim); font-size:var(--fs-2xs); font-weight:800; letter-spacing:.04em; text-align:left; white-space:nowrap; }
.pos-simple-page .pos-table th,.pos-simple-page .pos-table td { padding:12px 14px; border-bottom:1px solid var(--line-crisp); }
.pos-simple-page .pos-table td { color:var(--text-sub); font-size:var(--fs-xs); vertical-align:middle; }
.pos-simple-page .pos-table tbody tr:last-child td { border-bottom:0; }
.pos-simple-page .pos-table tbody tr:hover td { background:rgba(255,255,255,.025); }
.pos-empty-cell { padding:26px 16px!important; text-align:center; color:var(--text-dim)!important; }
.pos-admin-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; padding:18px; }
.pos-admin-form--categories { grid-template-columns:repeat(4,minmax(0,1fr)); }
.pos-admin-field { display:flex; flex-direction:column; gap:7px; min-width:0; color:var(--text-sub); font-size:var(--fs-xs); font-weight:700; }
.pos-admin-field > span { color:var(--text-dim); }
.pos-admin-field input,.pos-admin-field select { width:100%; min-width:0; min-height:40px; box-sizing:border-box; border:1px solid var(--line-bright); border-radius:8px; padding:9px 11px; background:var(--surface-pos); color:var(--text-ink); font:inherit; outline:none; }
.pos-admin-field input:focus,.pos-admin-field select:focus { border-color:var(--neon); box-shadow:0 0 0 2px var(--neon-soft); }
.pos-admin-field input:read-only { opacity:.7; cursor:not-allowed; }
.pos-admin-form-actions { display:flex; align-items:center; flex-wrap:wrap; gap:9px; grid-column:1/-1; min-width:0; }
.pos-admin-form-actions p { margin:0; color:var(--text-dim); font-size:var(--fs-xs); }
.pos-inline-status { color:var(--neon)!important; }
.pos-stock-in { color:var(--neon)!important; font-weight:800; }
.pos-stock-out { color:var(--coral)!important; font-weight:800; }
@media(max-width:860px) {
 .pos-simple-page { gap:14px; }
 .pos-data-panel .panel-head { padding:14px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:repeat(2,minmax(0,1fr)); padding:14px; }
 .pos-simple-page .pos-table-wrap { max-height:54vh; }
}
@media(max-width:560px) {
 .pos-simple-page { gap:12px; }
 .pos-simple-page .pos-head-row { align-items:flex-start; }
 .pos-section-title { font-size:var(--fs-md); }
 .pos-data-panel .panel-head { padding:12px; }
 .pos-admin-form,.pos-admin-form--categories { grid-template-columns:minmax(0,1fr); padding:12px; gap:12px; }
 .pos-admin-form-actions { align-items:stretch; }
 .pos-admin-form-actions > button { flex:1 1 auto; }
 .pos-simple-page .pos-table-wrap { max-height:50vh; }
}
</style>