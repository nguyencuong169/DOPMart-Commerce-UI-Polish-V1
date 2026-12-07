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
const previewError = ref('');
const busy = ref(false);
async function load() {
  if (busy.value) return;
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
  if (busy.value || draft.value) return;
  error.value = '';
  previewError.value = '';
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
function cancelEdit() { draft.value = null; previewError.value = ''; }
async function save() {
  if (!draft.value || busy.value) return;
  const payload = { ...draft.value, title: draft.value.title.trim(), image: draft.value.image.trim(), href: draft.value.href.trim() };
  if (!payload.title || payload.title.length > 200) {
    error.value = 'Tiêu đề không được để trống và tối đa 200 ký tự.';
    return;
  }
  if (!/^\/assets\/[\w./-]+\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(payload.image) || payload.image.includes('..')) {
    error.value = 'Ảnh phải là đường dẫn nội bộ hợp lệ trong /assets/ (JPG, PNG, SVG, GIF, AVIF hoặc WebP).';
    return;
  }
  if (payload.href && (!payload.href.startsWith('/') || payload.href.startsWith('//') || payload.href.includes('\\'))) {
    error.value = 'Liên kết phải là đường dẫn nội bộ bắt đầu bằng /.';
    return;
  }
  if (!Number.isSafeInteger(payload.sortOrder) || payload.sortOrder < 0 || payload.sortOrder > 100000) {
    error.value = 'Thứ tự phải là số nguyên từ 0 đến 100.000.';
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    await adminRequest(
      '/banners/' + encodeURIComponent(draft.value.id),
      'PUT',
      payload,
    );
    draft.value = null;
    try {
      rows.value = await adminRequest<Banner[]>('/banners');
    } catch {
      error.value = 'Banner đã được lưu nhưng danh sách chưa làm mới được. Nhấn Làm mới để đồng bộ.';
    }
  } catch (e) {
    error.value = e instanceof Error ? `Lưu banner thất bại: ${e.message}` : 'Lưu banner thất bại. Kiểm tra tiêu đề, ảnh và liên kết, sau đó thử lại.';
  } finally {
    busy.value = false;
  }
}
onMounted(load);
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([{type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}},{type:'button',label:'+ Banner',variant:'primary',disabled:busy.value || !!draft.value,onClick:()=>{void edit();}}]));
</script>
<template>
  <div class="heading" :aria-busy="busy">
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
  <section v-if="draft && !busy" class="panel">
    <form class="wide-form" @submit.prevent="save">
      <label>Tiêu đề<input v-model="draft.title" :disabled="busy" required maxlength="200" /></label>
      <label>
        Ảnh nội bộ
        <input v-model="draft.image" :disabled="busy" @input="previewError = ''" required maxlength="500" placeholder="/assets/banners/home.webp" />
      </label>
      <label>Liên kết nội bộ<input v-model="draft.href" :disabled="busy" maxlength="500" placeholder="/products" /></label>
      <label>
        Thứ tự
        <input v-model.number="draft.sortOrder" :disabled="busy" type="number" min="0" max="100000" step="1" required />
      </label>
      <label><input type="checkbox" v-model="draft.active" :disabled="busy" /> Hiển thị</label>
      <div class="banner-preview" v-if="draft.image.trim().startsWith('/assets/') && !draft.image.includes('..')">
        <span>Xem trước ảnh</span>
        <img :src="draft.image" :alt="draft.title || 'Ảnh banner xem trước'" @error="previewError = 'Không tải được ảnh xem trước. Kiểm tra lại đường dẫn trong /assets/.'" />
      </div>
      <p v-if="previewError" class="preview-error" role="status">{{ previewError }}</p>
      <button type="submit" class="pos-btn pos-btn--primary" :disabled="busy">{{ busy ? 'Đang lưu…' : 'Lưu' }}</button>
      <button type="button" class="pos-btn pos-btn--ghost" :disabled="busy" @click="cancelEdit">Hủy</button>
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
          <td><div class="banner-image-cell"><img :src="b.image" :alt="b.title" loading="lazy" /><span>{{ b.image }}</span></div></td>
          <td>{{ b.sortOrder }}</td>
          <td>{{ b.active ? 'Hiện' : 'Ẩn' }}</td>
          <td><button type="button" class="act-btn" :disabled="busy || !!draft" @click="edit(b)">Sửa</button></td>
        </tr>
        <tr v-if="!rows.length">
          <td colspan="5">Chưa có banner</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.preview-error{grid-column:1/-1;color:var(--coral);font-size:var(--fs-xs)}.banner-preview{display:grid;gap:8px;grid-column:1/-1;max-width:520px}.banner-preview img{display:block;width:100%;max-height:220px;object-fit:contain;background:var(--surface-elev);border:1px solid var(--line-bright);border-radius:10px}.banner-image-cell{display:flex;align-items:center;gap:8px;min-width:180px}.banner-image-cell img{width:64px;height:40px;object-fit:cover;border-radius:6px;background:var(--surface-elev)}.banner-image-cell span{overflow-wrap:anywhere;font-size:var(--fs-xs)}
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
