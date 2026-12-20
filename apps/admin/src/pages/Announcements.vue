<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { AdminRequestError, adminRequest, staff } from '../auth';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosPagination from '../components/common/PosPagination.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosSelect from '../components/common/PosSelect.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { useToast } from '../composables/useToast';
import {
  ANNOUNCEMENT_BODY_LIMIT, ANNOUNCEMENT_TITLE_LIMIT, announcementDraftError,
  announcementKindLabel, canManageAnnouncements, trimAnnouncementDraft,
  type AnnouncementAudience, type AnnouncementCampaign, type AnnouncementDraft,
} from '../utils/announcementCampaign';
import { orderDateTime } from '../utils/orderDisplay';

type Confirmation =
  | { action: 'leave' | 'reload' | 'route-leave' }
  | { action: 'publish'; id: string; title: string; kind: AnnouncementDraft['kind']; revision: number; recipientCount: number };

const endpoint = '/announcement-campaigns';
const countFormat = new Intl.NumberFormat('vi-VN');
const router = useRouter();
const search = ref('');
const header = provideHeaderActions();
const { showToast } = useToast();
type Worklist = { page: number; totalPages: number; rows: AnnouncementCampaign[] };
const worklist = ref<Worklist>({ page: 1, totalPages: 1, rows: [] });
let listRequest = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let resolveRouteLeave: ((allow: boolean) => void) | undefined;
const form = reactive<AnnouncementDraft>({ kind: 'news', title: '', body: '' });
const listHeading = ref<HTMLElement | null>(null);
const editorHeading = ref<HTMLElement | null>(null);
const titleInput = ref<HTMLInputElement | null>(null);
const selected = ref<AnnouncementCampaign | null>(null);
const editing = ref(false);
const loading = ref(false);
const saving = ref(false);
const inspecting = ref(false);
const publishing = ref(false);
const staleDraft = ref(false);
const draftSaved = ref(false);
const listError = ref('');
const editorError = ref('');
const confirmation = ref<Confirmation | null>(null);
let active = false;
let generation = 0;
let confirmTrigger: HTMLElement | null = null;

const kinds = [
  { value: 'news', label: announcementKindLabel('news') },
  { value: 'promotions', label: announcementKindLabel('promotions') },
];
const permitted = computed(() => canManageAnnouncements(staff.value?.role));
const busy = computed(() => saving.value || inspecting.value || publishing.value);
const preview = computed(() => trimAnnouncementDraft(form));
const invalidDraft = computed(() => announcementDraftError(form));
const published = computed(() => selected.value?.publishedAt != null);
const dirty = computed(() => !published.value && (selected.value
  ? preview.value.kind !== selected.value.kind || preview.value.title !== selected.value.title || preview.value.body !== selected.value.body
  : preview.value.title.length > 0 || preview.value.body.length > 0 || preview.value.kind !== 'news'));
const canSave = computed(() => permitted.value && editing.value && !published.value && !staleDraft.value &&
  !busy.value && !confirmation.value && !invalidDraft.value && (!selected.value || dirty.value));
const canPrepare = computed(() => permitted.value && editing.value && !!selected.value && !published.value &&
  !dirty.value && !staleDraft.value && !busy.value && !confirmation.value);
const modalOpen = computed({
  get: () => confirmation.value !== null,
  set: open => { if (!open && !publishing.value) dismissConfirmation(); },
});
const confirmTitle = computed(() => confirmation.value?.action === 'publish' ? 'Xác nhận phát hành' : 'Bỏ thay đổi chưa lưu?');

function showConfirmation(value: Confirmation, trigger = document.activeElement) {
  confirmTrigger = trigger instanceof HTMLElement ? trigger : null;
  confirmation.value = value;
}

function finishRouteLeave(allow: boolean) {
  const resolve = resolveRouteLeave;
  resolveRouteLeave = undefined;
  resolve?.(allow);
}

function dismissConfirmation() {
  if (confirmation.value?.action === 'route-leave') finishRouteLeave(false);
  const trigger = confirmTrigger;
  confirmTrigger = null;
  confirmation.value = null;
  void nextTick(async () => {
    // Let the shared modal release its focus trap before restoring our trigger.
    await nextTick();
    if (!active || !editing.value || confirmation.value) return;
    const target = trigger?.isConnected && trigger.getClientRects().length && !trigger.matches(':disabled')
      ? trigger
      : editorHeading.value;
    target?.focus({ preventScroll: true });
  });
}

function ownsSession(epoch: number) {
  return active && permitted.value && generation === epoch;
}

function setCampaign(campaign: AnnouncementCampaign | null) {
  selected.value = campaign;
  Object.assign(form, campaign ? trimAnnouncementDraft(campaign) : { kind: 'news', title: '', body: '' });
  staleDraft.value = false;
  draftSaved.value = false;
}

function report(error: unknown, fallback: string) {
  return error instanceof AdminRequestError && (error.status === 401 || error.status === 403)
    ? 'Không còn quyền quản lý bản tin hoặc phiên đã hết hạn.'
    : fallback;
}

async function load(page = worklist.value.page) {
  if (!active || !permitted.value) return;
  clearTimeout(searchTimer);
  const epoch = generation;
  const request = ++listRequest;
  const current = () => ownsSession(epoch) && request === listRequest;
  loading.value = true;
  listError.value = '';
  try {
    const query = new URLSearchParams({ q: search.value.trim(), page: String(page) });
    const data = await adminRequest<Worklist>(endpoint + '/worklist?' + query.toString());
    if (current()) worklist.value = data;
  } catch (error) {
    if (current()) {
      worklist.value = { page, totalPages: 1, rows: [] };
      listError.value = report(error, 'Không tải được danh sách bản tin. Vui lòng thử lại.');
    }
  } finally {
    if (current()) loading.value = false;
  }
}

watch(search, () => {
  if (!active || !permitted.value || editing.value) return;
  // Invalidate in-flight results immediately, even before the debounce expires.
  ++listRequest;
  clearTimeout(searchTimer);
  loading.value = true;
  listError.value = '';
  worklist.value = { page: 1, totalPages: 1, rows: [] };
  searchTimer = setTimeout(() => { void load(1); }, 220);
});

function changePage(page: number) {
  if (!loading.value) void load(page);
}

async function openEditor(campaign: AnnouncementCampaign | null) {
  if (!permitted.value || busy.value || confirmation.value || loading.value) return;
  setCampaign(campaign);
  editorError.value = '';
  editing.value = true;
  await nextTick();
  (campaign?.publishedAt ? editorHeading.value : titleInput.value)?.focus();
}

async function leaveEditor() {
  confirmation.value = null;
  confirmTrigger = null;
  editing.value = false;
  setCampaign(null);
  editorError.value = '';
  void load();
  await nextTick();
  listHeading.value?.focus();
}

function requestLeave() {
  if (busy.value || confirmation.value) return;
  if (dirty.value) showConfirmation({ action: 'leave' });
  else void leaveEditor();
}

async function saveDraft() {
  if (!canSave.value) return;
  const epoch = generation;
  const previous = selected.value;
  const fields = preview.value;
  saving.value = true;
  editorError.value = '';
  try {
    const saved = await adminRequest<AnnouncementCampaign>(
      previous ? endpoint + '/' + encodeURIComponent(previous.id) : endpoint,
      previous ? 'PATCH' : 'POST',
      previous ? { ...fields, revision: previous.revision } : fields,
    );
    if (!ownsSession(epoch)) return;
    setCampaign(saved);
    draftSaved.value = true;
  } catch (error) {
    if (!ownsSession(epoch)) return;
    if (error instanceof AdminRequestError && error.status === 409) {
      staleDraft.value = true;
      editorError.value = 'Bản nháp đã thay đổi ở nơi khác. Tải lại trước khi chỉnh sửa tiếp.';
    } else {
      editorError.value = report(error, 'Không lưu được bản nháp. Vui lòng thử lại.');
    }
  } finally {
    if (ownsSession(epoch)) saving.value = false;
  }
}

// Reconcile the exact draft regardless of the worklist's active search or page.
async function reconcile(id: string, epoch: number) {
  staleDraft.value = true;
  try {
    const latest = await adminRequest<AnnouncementCampaign>(endpoint + '/' + encodeURIComponent(id));
    if (!ownsSession(epoch)) return;
    setCampaign(latest);
    if (latest.publishedAt) editorError.value = '';
  } catch (error) {
    if (!ownsSession(epoch)) return;
    editorError.value = error instanceof AdminRequestError && error.status === 404
      ? 'Không còn tìm thấy bản tin. Về danh sách để kiểm tra.'
      : report(error, 'Chưa tải được bản tin mới nhất. Tải lại trước khi tiếp tục.');
  }
}

async function reloadDraft() {
  const item = selected.value;
  if (!item || busy.value || !permitted.value) return;
  const epoch = generation;
  inspecting.value = true;
  editorError.value = '';
  await reconcile(item.id, epoch);
  if (ownsSession(epoch)) inspecting.value = false;
}

function requestReload() {
  if (dirty.value) showConfirmation({ action: 'reload' });
  else void reloadDraft();
}

async function preparePublish() {
  const campaign = selected.value;
  if (!campaign || !canPrepare.value) return;
  const trigger = document.activeElement;
  const epoch = generation;
  inspecting.value = true;
  editorError.value = '';
  try {
    const audience = await adminRequest<AnnouncementAudience>(endpoint + '/' + encodeURIComponent(campaign.id) + '/audience');
    if (!ownsSession(epoch)) return;
    if (audience.revision !== campaign.revision) {
      editorError.value = 'Bản nháp đã thay đổi. Hãy xem lại nội dung trước khi tiếp tục.';
      await reconcile(campaign.id, epoch);
      return;
    }
    if (!Number.isSafeInteger(audience.recipientCount) || audience.recipientCount < 1) {
      editorError.value = 'Chưa có khách hàng bật nhận loại thông báo này.';
      return;
    }
    showConfirmation({ action: 'publish', id: campaign.id, title: campaign.title, kind: campaign.kind, ...audience }, trigger);
  } catch (error) {
    if (!ownsSession(epoch)) return;
    if (error instanceof AdminRequestError && error.status === 409) {
      editorError.value = 'Bản nháp đã thay đổi. Hãy xem lại nội dung trước khi tiếp tục.';
      await reconcile(campaign.id, epoch);
    } else {
      editorError.value = report(error, 'Không tải được số người nhận. Vui lòng thử lại.');
    }
  } finally {
    if (ownsSession(epoch)) inspecting.value = false;
  }
}

async function confirmAction() {
  const agreed = confirmation.value;
  if (!agreed || busy.value || !permitted.value) return;
  if (agreed.action === 'route-leave') {
    confirmation.value = null;
    confirmTrigger = null;
    finishRouteLeave(true);
    return;
  }
  if (agreed.action === 'leave') { await leaveEditor(); return; }
  if (agreed.action === 'reload') {
    dismissConfirmation();
    await reloadDraft();
    return;
  }
  if (agreed.action !== 'publish' || selected.value?.id !== agreed.id ||
    selected.value.revision !== agreed.revision || published.value || dirty.value || staleDraft.value) return;

  const epoch = generation;
  publishing.value = true;
  editorError.value = '';
  try {
    const saved = await adminRequest<AnnouncementCampaign>(
      endpoint + '/' + encodeURIComponent(agreed.id) + '/publish', 'POST',
      { revision: agreed.revision, recipientCount: agreed.recipientCount },
    );
    if (!ownsSession(epoch)) return;
    setCampaign(saved);
    showToast('Đã phát hành thông báo');
  } catch (error) {
    if (!ownsSession(epoch)) return;
    editorError.value = error instanceof AdminRequestError && error.status === 409
      ? 'Nội dung hoặc số người nhận đã thay đổi. Hãy xem lại và xác nhận mới, bản tin chưa được gửi từ lần này.'
      : report(error, 'Chưa xác nhận được bản tin đã gửi. Đang kiểm tra trạng thái, không tự gửi lại.');
    await reconcile(agreed.id, epoch);
    if (ownsSession(epoch) && !published.value && !staleDraft.value &&
        !(error instanceof AdminRequestError && error.status === 409)) {
      editorError.value = 'Bản tin vẫn là bản nháp. Xem lại và xác nhận mới nếu muốn phát hành.';
    }
  } finally {
    if (ownsSession(epoch)) {
      publishing.value = false;
      dismissConfirmation();
    }
  }
}

watch([editing, loading, busy, permitted, confirmation], () => {
  const disabled = !permitted.value || busy.value || confirmation.value !== null;
  header.setActions(editing.value
    ? [{ type: 'button', label: 'Về danh sách', disabled, onClick: requestLeave }]
    : [
        { type: 'button', label: 'Làm mới', disabled: disabled || loading.value, onClick: () => { void load(); } },
        { type: 'module', id: 'create-announcement', label: 'Tạo thông báo', primary: true, disabled: disabled || loading.value, onClick: () => { void openEditor(null); } },
      ]);
}, { immediate: true });
watch([() => staff.value?.id, permitted], () => {
  generation++;
  worklist.value = { page: 1, totalPages: 1, rows: [] };
  clearTimeout(searchTimer);
  finishRouteLeave(false);
  confirmation.value = null;
  confirmTrigger = null;
  search.value = '';
  editing.value = loading.value = saving.value = inspecting.value = publishing.value = false;
  setCampaign(null);
  listError.value = editorError.value = '';
  if (!permitted.value) void router.replace('/');
  else void load();
}, { flush: 'sync' });
onMounted(() => { active = true; void load(); });
onBeforeRouteLeave(() => {
  if (!permitted.value || !editing.value) return true;
  if (busy.value || confirmation.value) return false;
  if (!dirty.value) return true;
  return new Promise<boolean>(resolve => {
    resolveRouteLeave = resolve;
    showConfirmation({ action: 'route-leave' });
  });
});
onBeforeUnmount(() => {
  active = false;
  clearTimeout(searchTimer);
  finishRouteLeave(false);
});
</script>

<template>
  <section v-if="permitted" class="pos-workspace announcement-workspace">
    <section v-if="!editing" class="receipt-ticket announcement-panel" :aria-busy="loading">
      <div class="panel-head announcement-panel-head">
        <div>
          <h2 ref="listHeading" tabindex="-1">Danh sách bản tin</h2>
          <p>Chỉ gửi trong ứng dụng cho khách hàng đã bật nhận theo loại tin.</p>
        </div>
        <input v-model="search" type="search" maxlength="200" class="pos-input announcement-search"
          aria-label="Tìm bản tin" placeholder="Tìm tiêu đề, nội dung…" />
      </div>
      <PosError :message="listError" />
      <PosSkeleton v-if="loading && !worklist.rows.length" :lines="0" :blocks="2" aria-hidden="true" />
      <p v-if="loading && !worklist.rows.length" class="announcement-hint" role="status">Đang tải bản tin…</p>
      <p v-else-if="!worklist.rows.length && !listError" class="announcement-empty" role="status">
        {{ search.trim() ? 'Không có bản tin phù hợp với tìm kiếm.' : 'Chưa có bản tin. Tạo thông báo để soạn bản nháp đầu tiên.' }}
      </p>
      <ul v-if="worklist.rows.length" class="announcement-list" aria-label="Danh sách bản tin">
        <li v-for="campaign in worklist.rows" :key="campaign.id" class="announcement-list-item">
          <div class="announcement-list-text">
            <div class="announcement-meta">
              <PosStatusTag :label="campaign.publishedAt ? 'Đã phát hành' : 'Bản nháp'" :tone="campaign.publishedAt ? 'neon' : 'amber'" />
              <span>{{ announcementKindLabel(campaign.kind) }}</span>
            </div>
            <strong>{{ campaign.title }}</strong>
            <p>{{ campaign.body }}</p>
          </div>
          <div class="announcement-list-action">
            <time :datetime="campaign.publishedAt || campaign.updatedAt">{{ orderDateTime(campaign.publishedAt || campaign.updatedAt) }}</time>
            <span v-if="campaign.publishedAt && campaign.recipientCount !== null">{{ countFormat.format(campaign.recipientCount) }} người nhận</span>
            <PosButton :disabled="loading" :aria-label="`${campaign.publishedAt ? 'Xem bản tin' : 'Mở bản nháp'}: ${campaign.title}`" @click="openEditor(campaign)">
              {{ campaign.publishedAt ? 'Xem bản tin' : 'Mở bản nháp' }}
            </PosButton>
          </div>
        </li>
      </ul>
      <PosPagination v-if="worklist.totalPages > 1" :page="worklist.page" :total-pages="worklist.totalPages"
        label="Phân trang bản tin" @update:page="changePage" />
    </section>

    <div v-else class="announcement-editor">
      <section class="receipt-ticket announcement-panel">
        <div class="panel-head announcement-panel-head">
          <div>
            <h2 ref="editorHeading" tabindex="-1">{{ published ? 'Bản tin đã phát hành' : selected ? 'Chỉnh sửa bản nháp' : 'Soạn thông báo' }}</h2>
            <p v-if="published && selected?.publishedAt">
              {{ orderDateTime(selected.publishedAt) }}
              <template v-if="selected.recipientCount !== null"> · {{ countFormat.format(selected.recipientCount) }} người nhận</template>
            </p>
            <p v-else>Lưu bản nháp trước khi chọn phát hành.</p>
          </div>
          <PosStatusTag :label="published ? 'Đã phát hành' : 'Bản nháp'" :tone="published ? 'neon' : 'amber'" />
        </div>
        <PosError :message="editorError" />
        <PosButton v-if="staleDraft" :disabled="busy || modalOpen" :loading="inspecting" @click="requestReload">Tải lại bản tin</PosButton>
        <p v-if="published" class="announcement-hint">Nội dung đã phát hành không thể chỉnh sửa hoặc thu hồi.</p>
        <form v-else id="announcement-draft" @submit.prevent="saveDraft">
          <fieldset class="announcement-fields" :disabled="busy || modalOpen || staleDraft">
            <label class="announcement-field">Loại thông báo
              <PosSelect :model-value="form.kind" :options="kinds" @update:model-value="form.kind = $event === 'promotions' ? 'promotions' : 'news'" />
            </label>
            <div class="announcement-field">
              <label for="announcement-title">Tiêu đề</label>
              <input id="announcement-title" ref="titleInput" v-model="form.title" class="pos-input" required :maxlength="ANNOUNCEMENT_TITLE_LIMIT" aria-describedby="announcement-title-count" />
              <small id="announcement-title-count">{{ form.title.length }}/{{ ANNOUNCEMENT_TITLE_LIMIT }} ký tự</small>
            </div>
            <div class="announcement-field">
              <label for="announcement-body">Nội dung</label>
              <textarea id="announcement-body" v-model="form.body" class="pos-input" required :maxlength="ANNOUNCEMENT_BODY_LIMIT" rows="6" aria-describedby="announcement-body-count"></textarea>
              <small id="announcement-body-count">{{ form.body.length }}/{{ ANNOUNCEMENT_BODY_LIMIT }} ký tự</small>
            </div>
          </fieldset>
          <div class="announcement-save-row">
            <PosButton type="submit" tone="primary" :disabled="!canSave" :loading="saving">Lưu bản nháp</PosButton>
            <span v-if="draftSaved && !dirty" class="announcement-saved" role="status">Đã lưu bản nháp</span>
          </div>
        </form>
      </section>

      <section class="receipt-ticket receipt-ticket--sky announcement-panel">
        <PosPanelHead title="Xem trước thông báo" subtitle="Nội dung khách hàng sẽ thấy trong hộp thông báo." />
        <article class="announcement-preview" aria-label="Bản xem trước">
          <PosStatusTag size="sm" tone="sky" :label="announcementKindLabel(preview.kind)" />
          <h3>{{ preview.title || 'Tiêu đề bản tin' }}</h3>
          <p>{{ preview.body || 'Nội dung bản tin sẽ hiển thị tại đây.' }}</p>
          <span v-if="preview.kind === 'promotions'" class="announcement-link-hint">Liên kết tự động: trang Ưu đãi</span>
        </article>
        <p class="announcement-hint">Chỉ nhận trong DOP Mart. Không gửi email, SMS hoặc thông báo đẩy.</p>
        <PosButton v-if="!published" tone="amber" :disabled="!canPrepare" :loading="inspecting && !staleDraft" @click="preparePublish">
          Chuẩn bị phát hành
        </PosButton>
      </section>
    </div>

    <PosModalSheet v-model:is-open="modalOpen" :title="confirmTitle" tone="amber" :busy="publishing" @confirm="confirmAction">
      <template #body>
        <template v-if="confirmation?.action === 'publish'">
          <p class="announcement-confirm-title">{{ confirmation.title }}</p>
          <p>Gửi thông báo <strong>{{ announcementKindLabel(confirmation.kind) }}</strong> cho <strong>{{ countFormat.format(confirmation.recipientCount) }} khách hàng</strong> đã bật nhận loại tin này.</p>
          <p>Không thể thu hồi sau khi phát hành.</p>
        </template>
        <p v-else>Các chỉnh sửa chưa lưu sẽ bị bỏ. Bản đã lưu trên hệ thống không thay đổi.</p>
      </template>
      <template #footer>
        <PosButton :disabled="publishing" @click="modalOpen = false">Hủy</PosButton>
        <PosButton tone="amber" :loading="publishing" @click="confirmAction">
          {{ confirmation?.action === 'publish' ? (publishing ? 'Đang phát hành…' : 'Phát hành') : 'Bỏ thay đổi' }}
        </PosButton>
      </template>
    </PosModalSheet>
  </section>
</template>

<style scoped>
.announcement-workspace {
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
}
.announcement-panel {
  min-width: 0;
  overflow-wrap: anywhere;
}
.announcement-panel:hover {
  transform: none;
}
.announcement-panel-head {
  display: flex;
  align-items: start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.announcement-panel-head h2 {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
}
.announcement-panel-head p {
  margin: 4px 0 0;
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.announcement-search { width: min(100%, 220px); min-width: 0; }
.announcement-list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.announcement-list-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
  padding: 12px 0;
}
.announcement-list-item + .announcement-list-item {
  border-top: 1px dashed var(--line-bright);
}
.announcement-list-text, .announcement-list-action {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.announcement-list-text p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--text-sub);
}
.announcement-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.announcement-list-action {
  justify-items: end;
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.announcement-empty {
  margin: 0;
  padding: 24px 0;
  color: var(--text-dim);
}
.announcement-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.announcement-fields, .announcement-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.announcement-fields {
  gap: 12px;
  padding: 0;
  border: none;
  margin: 12px 0;
}
.announcement-field {
  color: var(--text-sub);
  font-weight: 700;
  font-size: var(--fs-sm);
}
.announcement-panel .pos-input {
  box-sizing: border-box;
  min-height: 40px;
  padding: 9px 11px;
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-md);
  background: var(--bg-pos);
  color: var(--text-ink);
  font: 600 var(--fs-sm)/1.35 var(--font-sans);
  color-scheme: dark;
}
.announcement-panel .pos-input:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: 2px;
}
.announcement-panel .pos-input::placeholder { color: var(--text-dim); }
.announcement-field .pos-input, .announcement-field .pos-select {
  width: 100%;
  min-width: 0;
  max-width: 100%;
}
.announcement-field textarea {
  resize: vertical;
  min-block-size: 112px;
}
.announcement-field small, .announcement-hint, .announcement-link-hint {
  color: var(--text-dim);
  font-size: var(--fs-xs);
  font-weight: 400;
}
.announcement-save-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.announcement-saved {
  color: var(--neon);
  font-size: var(--fs-xs);
}
.announcement-preview {
  border: 1px dashed var(--line-sky);
  border-inline-start: 3px solid var(--sky);
  border-radius: 8px;
  background: var(--surface-elev);
  display: grid;
  justify-items: start;
  gap: 8px;
  padding: 12px;
}
.announcement-preview h3, .announcement-preview p {
  margin: 0;
}
.announcement-preview h3 {
  font-size: var(--fs-md);
}
.announcement-preview p {
  color: var(--text-sub);
  font-size: var(--fs-sm);
  white-space: pre-wrap;
}
.announcement-confirm-title {
  font-weight: 800;
  overflow-wrap: anywhere;
}
@media (max-width: 860px) {
  .announcement-editor {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .announcement-panel .pos-btn, .announcement-field .pos-input, .announcement-search {
    min-block-size: 44px;
  }
  .announcement-field .pos-input, .announcement-search {
    font-size: 16px;
  }
}
@media (max-width: 560px) {
  .announcement-list-item {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .announcement-list-action {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }
  .announcement-list-action .pos-btn {
    margin-inline-start: auto;
  }
}
</style>
