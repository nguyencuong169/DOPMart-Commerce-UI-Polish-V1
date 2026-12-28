<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { AdminRequestError, adminRequest, staff } from '../auth';
import { latestRequest } from '../composables/periodFilter';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosPagination from '../components/common/PosPagination.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import { useToast } from '../composables/useToast';
import { orderDateTime } from '../utils/orderDisplay';

type Status = 'active' | 'ended' | 'expired' | 'removed';
interface ReportedPost {
  id: string; version: number; type: string; title: string; body: string; contact: string; detail: string | null; imageCount: number; ownerName: string;
  created: number; until: number; status: Status; removedBy: 'management' | 'owner' | null; reportCount: number; lastReported: number;
  reasons: { reason: string; count: number }[];
}
interface Page { items: ReportedPost[]; page: number; hasMore: boolean }

const statusLabel: Record<Status, string> = { active: 'Đang hiển thị', ended: 'Đã kết thúc', expired: 'Hết hạn', removed: 'Đã gỡ' };
const statusTone: Record<Status, 'neon' | 'amber' | 'coral' | 'sky'> = { active: 'amber', ended: 'sky', expired: 'sky', removed: 'coral' };

const { showToast } = useToast();
const permitted = computed(() => ['SUPER_ADMIN', 'STORE_MANAGER'].includes(staff.value?.role ?? ''));
type View = 'open' | 'all';
const view = ref<View>('open');
const data = ref<Page>({ items: [], page: 1, hasMore: false });
const loading = ref(false);
const error = ref('');
const target = ref<ReportedPost | null>(null);
const modalOpen = ref(false);
const removing = ref(false);
const restoringId = ref('');
const when = (ms: number) => orderDateTime(new Date(ms).toISOString());
const nextRequest = latestRequest();

async function load(page = data.value.page) {
  const isLatest = nextRequest();
  loading.value = true;
  error.value = '';
  try {
    const result = await adminRequest<Page>(`/classifieds?page=${page}&view=${view.value}`);
    if (!isLatest()) return;
    if (result.items.length === 0 && page > 1) {
      await load(page - 1);
      return;
    }
    data.value = result;
  } catch (e) {
    if (!isLatest()) return;
    error.value = e instanceof AdminRequestError && e.status === 403 ? 'Bạn không có quyền xem báo cáo rao vặt.' : 'Chưa tải được báo cáo. Thử lại sau.';
  } finally {
    if (isLatest()) loading.value = false;
  }
}

watch(modalOpen, (open) => {
  if (!open && !removing.value) target.value = null;
});
function setView(next: View) {
  if (view.value === next) return;
  view.value = next;
  data.value = { items: [], page: 1, hasMore: false };
  void load(1);
}
async function restore(post: ReportedPost) {
  if (restoringId.value) return;
  restoringId.value = post.id;
  try {
    const result = await adminRequest<{ ok: true; status?: Exclude<Status, 'removed'> }>(`/classifieds/${encodeURIComponent(post.id)}/restore`, 'POST');
    showToast(result.status === 'active' ? 'Đã hiển thị lại tin'
      : result.status === 'expired' ? 'Đã hoàn tác gỡ tin. Tin vẫn hết hạn.'
        : result.status === 'ended' ? 'Đã hoàn tác gỡ tin. Tin đã kết thúc và chưa hiển thị lại.'
          : 'Đã hoàn tác gỡ tin');
  } catch (e) {
    showToast(e instanceof AdminRequestError && e.status === 429 ? 'Người đăng đã có 10 tin đang hiển thị, chưa thể khôi phục.'
      : e instanceof AdminRequestError && e.status === 409 ? 'Tin do người đăng tự xóa, không khôi phục được' : 'Chưa khôi phục được tin. Thử lại sau.', 'coral');
  } finally {
    restoringId.value = '';
    await load();
  }
}
function ask(post: ReportedPost) {
  target.value = post;
  modalOpen.value = true;
}
async function confirmRemove() {
  const post = target.value;
  if (!post || removing.value) return;
  removing.value = true;
  try {
    await adminRequest(`/classifieds/${encodeURIComponent(post.id)}/remove`, 'POST', { version: post.version });
    modalOpen.value = false;
    showToast('Đã gỡ tin khỏi bảng tin');
    await load();
  } catch (e) {
    modalOpen.value = false;
    showToast(e instanceof AdminRequestError && e.status === 409 ? 'Tin đã thay đổi. Vui lòng xem lại nội dung trước khi gỡ.'
      : e instanceof AdminRequestError && e.status === 404 ? 'Tin đã được gỡ trước đó'
      : 'Chưa gỡ được tin. Thử lại sau.', 'coral');
    await load();
  } finally {
    removing.value = false;
    if (!modalOpen.value) target.value = null;
  }
}
onMounted(() => { if (permitted.value) void load(1); });
onUnmounted(() => { nextRequest(); });
</script>

<template>
  <section v-if="permitted" class="pos-workspace classified-workspace">
    <section class="receipt-ticket classified-panel" :aria-busy="loading">
      <div class="panel-head classified-head">
        <div>
          <h2>Tin rao vặt bị báo cáo</h2>
          <p>Gỡ tin sẽ ẩn tin với tất cả đồng nghiệp và báo cho người đăng. Thao tác được ghi vào nhật ký.</p>
        </div>
        <div class="classified-views" role="group" aria-label="Lọc tin bị báo cáo">
          <PosButton :aria-pressed="view === 'open'" :tone="view === 'open' ? 'amber' : undefined" @click="setView('open')">Cần xử lý</PosButton>
          <PosButton :aria-pressed="view === 'all'" :tone="view === 'all' ? 'amber' : undefined" @click="setView('all')">Tất cả</PosButton>
        </div>
      </div>
      <PosError :message="error" />
      <PosSkeleton v-if="loading && !data.items.length" :lines="0" :blocks="2" aria-hidden="true" />
      <p v-else-if="!data.items.length && !error" class="classified-empty" role="status">{{ view === 'open' ? 'Không có tin nào cần xử lý.' : 'Chưa có tin nào bị báo cáo.' }}</p>
      <ul v-if="data.items.length" class="classified-list" aria-label="Tin rao vặt bị báo cáo">
        <li v-for="post in data.items" :key="post.id" class="classified-item">
          <div class="classified-text">
            <div class="classified-meta">
              <PosStatusTag :label="statusLabel[post.status]" :tone="statusTone[post.status]" />
              <span>{{ post.type }} · {{ post.ownerName }}</span>
            </div>
            <strong>{{ post.title }}</strong>
            <p>{{ post.body }}</p>
            <p v-if="post.detail">Giá hoặc địa điểm: {{ post.detail }}</p>
            <p>Liên hệ: {{ post.contact }}<template v-if="post.imageCount"> · Kèm {{ post.imageCount }} ảnh</template></p>
            <p>
              <template v-for="(r, i) in post.reasons" :key="r.reason"><template v-if="i"> · </template>{{ r.reason }} ({{ r.count }})</template>
            </p>
          </div>
          <div class="classified-action">
            <time :datetime="new Date(post.lastReported).toISOString()">Báo cáo gần nhất {{ when(post.lastReported) }}</time>
            <span>{{ post.reportCount }} báo cáo</span>
 <PosButton v-if="post.status === 'removed' && post.removedBy === 'management'" :loading="restoringId === post.id" :disabled="!!restoringId" :aria-label="`Khôi phục tin: ${post.title}`" @click="restore(post)">Khôi phục</PosButton>
            <span v-else-if="post.status === 'removed'">Người đăng tự xóa</span>
            <PosButton v-if="post.status !== 'removed'" tone="coral" :disabled="removing" :aria-label="`Gỡ tin: ${post.title}`" @click="ask(post)">Gỡ tin</PosButton>
          </div>
        </li>
      </ul>
      <PosPagination v-if="data.page > 1 || data.hasMore" :page="data.page" :total-pages="data.hasMore ? data.page + 1 : data.page"
        label="Phân trang báo cáo rao vặt" @update:page="load" />
    </section>

    <PosModalSheet v-model:is-open="modalOpen" title="Gỡ tin rao vặt" tone="coral" :busy="removing" @confirm="confirmRemove">
      <template #body>
        <p class="classified-confirm-title">{{ target?.title }}</p>
        <p>Tin sẽ biến mất với mọi đồng nghiệp, kể cả người đăng. Người đăng nhận thông báo. Có thể khôi phục sau trong mục Tất cả.</p>
      </template>
      <template #footer>
        <PosButton :disabled="removing" @click="modalOpen = false">Hủy</PosButton>
        <PosButton tone="coral" :loading="removing" @click="confirmRemove">{{ removing ? 'Đang gỡ…' : 'Gỡ tin' }}</PosButton>
      </template>
    </PosModalSheet>
  </section>
  <p v-else class="classified-empty" role="alert">Bạn không có quyền truy cập mục này.</p>
</template>

<style scoped>
.classified-workspace { display:grid; align-content:start; gap:16px; min-width:0; }
.classified-panel { min-width:0; overflow-wrap:anywhere; }
.classified-panel:hover { transform:none; }
.classified-head { display:flex; align-items:start; justify-content:space-between; flex-wrap:wrap; gap:8px; }
.classified-head h2 { margin:0; font-family:var(--font-mono); font-size:var(--fs-lg); }
.classified-head p { margin:4px 0 0; color:var(--text-dim); font-size:var(--fs-xs); }
.classified-list { list-style:none; padding:0; margin:0; }
.classified-item { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:16px; align-items:center; padding:14px 0; }
.classified-item + .classified-item { border-top:1px dashed var(--line-bright); }
.classified-text, .classified-action { display:grid; gap:6px; min-width:0; }
.classified-text p { margin:0; font-size:var(--fs-sm); color:var(--text-sub); }
.classified-meta { display:flex; flex-wrap:wrap; align-items:center; gap:8px; color:var(--text-dim); font-size:var(--fs-xs); }
.classified-action { justify-items:end; color:var(--text-dim); font-size:var(--fs-xs); }
.classified-views { display:flex; gap:8px; }
.classified-empty { margin:0; padding:24px 0; color:var(--text-dim); }
.classified-confirm-title { font-weight:700; }
@media (max-width:720px) { .classified-item { grid-template-columns:minmax(0,1fr); } .classified-action { justify-items:start; } }
</style>
