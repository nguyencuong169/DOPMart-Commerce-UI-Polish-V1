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
  <div class="heading">
    <div>
      <h1>Danh mục sản phẩm</h1>
      <p class="muted">Danh mục sản phẩm được quản lý và đồng bộ qua API</p>
    </div>
  </div>
  <PosError :message="error" tone="coral" />
  <PosSkeleton v-if="busy" :lines="2" :blocks="1" />
  <section v-if="!busy && !error" class="panel">
    <PosPanelHead
      title="Tạo / Cập nhật danh mục"
      tagLabel="DANH MỤC"
      tagTone="neon"
    />
    <form @submit.prevent="save">
      <label>Mã<input v-model="id" :readonly="editing" required /></label>
      <label>Tên<input v-model="name" required /></label>
      <label>Icon<input v-model="icon" maxlength="100" /></label>
      <label>
        Thứ tự
        <input v-model.number="sortOrder" type="number" min="0" max="100000" required />
      </label>
      <div class="act-group">
        <button type="button" class="act-btn act-btn--primary" @click="save">Lưu</button>
        <button type="button" class="act-btn act-btn--ghost" @click="resetForm">Hủy</button>
      </div>
    </form>
  </section>
  <section v-if="!busy && !error" class="panel table-wrap">
    <PosPanelHead title="Danh sách danh mục" :tagLabel="s.categories.length + ' mục'" tagTone="sky" />
    <table>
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
          <td>{{ c.id }}</td>
          <td>{{ c.name }}</td>
          <td>{{ c.icon }} / {{ c.sortOrder }}</td>
          <td>{{ s.products.filter((p) => p.category === c.id).length }}</td>
          <td>
            <div class="act-group">
              <button type="button" class="act-btn act-btn--primary" @click="startEdit(c)">Sửa</button>
              <button type="button" class="act-btn act-btn--coral" @click="remove(c.id)">Xóa</button>
            </div>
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
