<script setup lang="ts">
import { watchEffect } from "vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { ref, onMounted } from 'vue';
import { adminRequest } from '../auth';
import PosError from '../components/common/PosError.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';

type Banner = {
  id: string;
  title: string;
  image: string;
  href: string;
  sortOrder: number;
  active: boolean;
};
const rows = ref<Banner[]>([]);
const draft = ref<Banner | null>(null);
const error = ref('');
const busy = ref(false);
async function load() {
  busy.value = true;
  error.value = '';
  try {
    rows.value = await adminRequest<Banner[]>('/banners');
  } catch (e) {
    error.value = 'Không tải được danh sách banner. Kiểm tra kết nối và thử lại.';
  } finally {
    busy.value = false;
  }
}
function edit(b?: Banner) {
  error.value = '';
  draft.value = b
    ? { ...b }
    : {
        id: crypto.randomUUID(),
        title: '',
        image: '/assets/',
        href: '',
        sortOrder: 0,
        active: false,
      };
}
async function save() {
  if (!draft.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await adminRequest(
      '/banners/' + encodeURIComponent(draft.value.id),
      'PUT',
      draft.value,
    );
    draft.value = null;
    await load();
  } catch (e) {
    error.value = 'Lưu banner thất bại. Kiểm tra tiêu đề, ảnh và liên kết, sau đó thử lại.';
  } finally {
    busy.value = false;
  }
}
onMounted(load);
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}},{type:'button',label:'+ Banner',variant:'primary',disabled:busy.value,onClick:()=>{void edit();}}]));
</script>
<template>
  <div class="heading">
    <div>
      <h1>Banner &amp; Homepage</h1>
      <div style="display:flex;gap:8px;flex-wrap:wrap"></div>
    </div>
    <p class="muted">
      Quản lý banner API. DOP New và Nổi bật được thiết lập tại Sản phẩm. Banner
      đang bật được tải trên Homepage khi mở trang.
    </p>
  </div>
  <PosError :message="error" tone="coral" />
  <PosSkeleton v-if="busy" :lines="2" :blocks="1" />
  <section v-if="draft && !busy && !error" class="panel">
    <form class="wide-form" @submit.prevent="save">
      <label>Tiêu đề<input v-model="draft.title" required maxlength="200" /></label>
      <label>
        Ảnh nội bộ
        <input v-model="draft.image" required pattern="/assets/.*" maxlength="500" />
      </label>
      <label>Liên kết nội bộ<input v-model="draft.href" maxlength="500" /></label>
      <label>
        Thứ tự
        <input v-model.number="draft.sortOrder" type="number" min="0" max="100000" required />
      </label>
      <label><input type="checkbox" v-model="draft.active" /> Hiển thị</label>
      <button type="submit" class="pos-btn pos-btn--primary" :disabled="busy">Lưu</button>
      <button type="button" class="pos-btn pos-btn--ghost" :disabled="busy" @click="draft = null">Hủy</button>
    </form>
  </section>
  <section v-if="!busy && !error" class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Tiêu đề</th>
          <th>Ảnh</th>
          <th>Thứ tự</th>
          <th>Trạng thái</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="b in rows" :key="b.id">
          <td>{{ b.title }}</td>
          <td>{{ b.image }}</td>
          <td>{{ b.sortOrder }}</td>
          <td>{{ b.active ? 'Hiện' : 'Ẩn' }}</td>
          <td><button type="button" class="act-btn" @click="edit(b)">Sửa</button></td>
        </tr>
        <tr v-if="!rows.length">
          <td colspan="5">Chưa có banner</td>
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
