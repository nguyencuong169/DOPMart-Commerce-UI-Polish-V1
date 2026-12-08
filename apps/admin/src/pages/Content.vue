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
  <div class="pos-workspace pos-simple-page pos-content-page">
    <PosError :message="error" tone="coral" />
    <PosSkeleton v-if="busy" :lines="2" :blocks="1" />

    <section v-if="draft && !busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[TAO_HOAC_CAP_NHAT_BANNER]</h2>
          <p>Ảnh và liên kết sử dụng đường dẫn nội bộ Storefront (/assets/...)</p>
        </div>
        <span class="tag-pos tag-pos--neon">{{ draft.active ? 'HIỂN THỊ' : 'ĐANG ẨN' }}</span>
      </div>
      <form class="pos-admin-form" @submit.prevent="save">
        <label class="pos-admin-field">
          <span>Tiêu đề</span>
          <input v-model="draft.title" required maxlength="200" placeholder="Banner khuyến mãi cuối tuần" />
        </label>
        <label class="pos-admin-field">
          <span>Ảnh nội bộ</span>
          <input v-model="draft.image" required pattern="/assets/.*" maxlength="500" placeholder="/assets/banners/hero.webp" />
        </label>
        <label class="pos-admin-field">
          <span>Liên kết nội bộ</span>
          <input v-model="draft.href" maxlength="500" placeholder="/combos" />
        </label>
        <label class="pos-admin-field">
          <span>Thứ tự hiển thị</span>
          <input v-model.number="draft.sortOrder" type="number" min="0" max="100000" required />
        </label>
        <label class="pos-admin-check pos-admin-field--wide">
          <input type="checkbox" v-model="draft.active" />
          <span>Hiển thị banner trên Homepage</span>
        </label>
        <div class="pos-admin-form-actions">
          <button type="submit" class="pos-btn pos-btn--neon" :disabled="busy">Lưu banner</button>
          <button type="button" class="pos-btn" :disabled="busy" @click="draft = null">Hủy</button>
        </div>
      </form>
    </section>

    <section v-if="!busy && !error" class="receipt-ticket pos-data-panel">
      <div class="panel-head">
        <div>
          <h2>[BANNER_VA_HOMEPAGE]</h2>
          <p>Quản lý banner API. DOP New và Nổi bật được thiết lập tại Sản phẩm.</p>
        </div>
        <div class="act-group">
          <span class="tag-pos tag-pos--sky">{{ rows.length }} BANNER</span>
        </div>
      </div>
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Tiêu đề</th>
              <th>Ảnh</th>
              <th>Thứ tự</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in rows" :key="b.id">
              <td>{{ b.title }}</td>
              <td class="mono content-path-cell">{{ b.image }}</td>
              <td class="mono">{{ b.sortOrder }}</td>
              <td>
                <span class="tag-pos" :class="b.active ? 'tag-pos--neon' : 'tag-pos--amber'">
                  {{ b.active ? 'Hiện' : 'Ẩn' }}
                </span>
              </td>
              <td>
                <button type="button" class="act-btn act-btn--primary" @click="edit(b)">Sửa</button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="5" class="pos-empty-cell">Chưa có banner</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Danh sách banner">
        <div v-if="!rows.length" class="pos-mobile-empty">Chưa có banner</div>
        <div
          v-for="b in rows"
          :key="`m-${b.id}`"
          class="pos-mobile-card"
          :class="b.active ? '' : 'pos-mobile-card--amber'"
        >
          <div class="pos-mobile-card-head">
            <div class="pos-mobile-card-title">{{ b.title }}</div>
            <span class="tag-pos" :class="b.active ? 'tag-pos--neon' : 'tag-pos--amber'">
              {{ b.active ? 'Hiện' : 'Ẩn' }}
            </span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Đường dẫn ảnh</span>
              <b class="mono">{{ b.image }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Thứ tự</span>
              <b class="mono">{{ b.sortOrder }}</b>
            </div>
          </div>
          <div class="pos-mobile-card-actions">
            <button type="button" class="act-btn act-btn--primary" @click="edit(b)">Sửa</button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.pos-admin-check {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
}
.pos-admin-check input {
  width: 18px;
  height: 18px;
  accent-color: var(--neon);
  cursor: pointer;
}
.content-path-cell {
  max-width: 280px;
  overflow-wrap: anywhere;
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
