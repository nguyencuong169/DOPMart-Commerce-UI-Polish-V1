<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { connected, sessionReady } from '../services/customer';
import {
  CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, classifiedRemaining, classifiedState, classifiedsApi,
  draftError, newClassifiedRequestId, type Classified, type ClassifiedDraft, type ClassifiedSnapshot,
} from '../services/classifieds';
import { normalizeSearch } from '../utils/smartSearch';

const route = useRoute();
const POLL_MS = 10_000;
const empty = (): ClassifiedSnapshot => ({ entries: [], mine: [], hiddenCount: 0 });
const snapshot = ref<ClassifiedSnapshot>(empty());
const loaded = ref(false);
const loadFailed = ref(false);
const tab = ref<'board' | 'mine'>('board');
const typeFilter = ref<'all' | (typeof CLASSIFIED_TYPES)[number]>('all');
const query = ref('');
const notice = ref('');
const busyId = ref('');

const formOpen = ref(false);
const editing = ref<Classified | null>(null);
const draft = reactive<ClassifiedDraft>({ type: CLASSIFIED_TYPES[0], title: '', body: '', contact: '' });
const formError = ref('');
const saving = ref(false);
let requestId = newClassifiedRequestId();
const titleInput = ref<HTMLInputElement | null>(null);
const addButton = ref<HTMLButtonElement | null>(null);

const reportingId = ref('');
const reportReason = ref<string>(CLASSIFIED_REPORT_REASONS[0]);
const deletingId = ref('');

let timer: number | undefined;
let revision = 0;
let mounted = false;

async function load(quiet = true) {
  if (!connected.value) return;
  const mine = ++revision;
  try {
    const next = await classifiedsApi.list();
    if (mine !== revision || !Array.isArray(next?.entries) || !Array.isArray(next?.mine)) return;
    snapshot.value = next;
    loadFailed.value = false;
  } catch {
    if (mine === revision && (!quiet || !loaded.value)) loadFailed.value = true;
  } finally {
    if (mine === revision) loaded.value = true;
  }
}
function visibleRefresh() {
  if (!document.hidden) void load();
}
function start() {
  stop();
  void load(false);
  timer = window.setInterval(visibleRefresh, POLL_MS);
}
function stop() {
  window.clearInterval(timer);
  timer = undefined;
  revision++;
}
onMounted(() => {
  mounted = true;
  document.addEventListener('visibilitychange', visibleRefresh);
  window.addEventListener('online', visibleRefresh);
  window.addEventListener('focus', visibleRefresh);
  if (connected.value) start();
});
onUnmounted(() => {
  mounted = false;
  stop();
  document.removeEventListener('visibilitychange', visibleRefresh);
  window.removeEventListener('online', visibleRefresh);
  window.removeEventListener('focus', visibleRefresh);
});
watch(connected, ok => {
  if (!mounted) return;
  if (ok) start();
  else {
    stop();
    snapshot.value = empty();
    loaded.value = false;
    closeForm();
  }
});

const source = computed(() => tab.value === 'mine' ? snapshot.value.mine : snapshot.value.entries);
const counts = computed(() => {
  const by: Record<string, number> = { all: source.value.length };
  for (const t of CLASSIFIED_TYPES) by[t] = source.value.filter(p => p.type === t).length;
  return by;
});
const shown = computed(() => {
  const q = normalizeSearch(query.value);
  return source.value.filter(p => (typeFilter.value === 'all' || p.type === typeFilter.value)
    && (!q || normalizeSearch(`${p.title} ${p.body} ${p.contact} ${p.type}`).includes(q)));
});
const loginTarget = computed(() => ({ name: 'login', query: { redirect: route.fullPath } }));

function fail(error: unknown, fallback: string) {
  const status = (error as { status?: number })?.status;
  if (status === 429) notice.value = 'Bạn đang có 10 tin hiển thị. Kết thúc hoặc xóa bớt tin trước khi gia hạn thêm.';
  else if (status === 409 || status === 404) {
    notice.value = 'Tin vừa thay đổi ở nơi khác. Đã tải lại danh sách, hãy thử lại.';
    void load(false);
  } else if (status === 401) notice.value = 'Phiên đăng nhập đã hết hạn.';
  else notice.value = fallback;
}

function openForm(post?: Classified) {
  editing.value = post ?? null;
  Object.assign(draft, post ? { type: post.type, title: post.title, body: post.body, contact: post.contact }
    : { type: CLASSIFIED_TYPES[0], title: '', body: '', contact: '' });
  formError.value = '';
  formOpen.value = true;
  void nextTick(() => titleInput.value?.focus());
}
function closeForm() {
  formOpen.value = false;
  editing.value = null;
  formError.value = '';
  void nextTick(() => addButton.value?.focus());
}
async function submit() {
  if (saving.value) return;
  formError.value = draftError(draft);
  if (formError.value) return;
  saving.value = true;
  try {
    if (editing.value) await classifiedsApi.edit(editing.value.id, editing.value.version, draft);
    else {
      await classifiedsApi.create(draft, requestId);
      requestId = newClassifiedRequestId();
    }
    notice.value = editing.value ? 'Đã lưu tin.' : 'Đã đăng tin. Tin hiển thị 7 ngày.';
    tab.value = 'mine';
    typeFilter.value = 'all';
    query.value = '';
    closeForm();
    await load(false);
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 429) formError.value = 'Bạn đang có 10 tin hiển thị. Kết thúc hoặc xóa bớt tin trước khi đăng thêm.';
    else if (status === 400) formError.value = 'Nội dung chưa hợp lệ. Kiểm tra lại các trường.';
    else if (status === 409 && !editing.value) {
      requestId = newClassifiedRequestId();
      formError.value = 'Không đăng được tin này. Thử lại.';
    } else if (status === 409 || status === 404) { closeForm(); fail(error, ''); }
    else formError.value = 'Chưa lưu được tin. Kiểm tra kết nối rồi thử lại.';
  } finally {
    saving.value = false;
  }
}
async function change(post: Classified, action: 'finish' | 'renew' | 'delete') {
  if (busyId.value) return;
  busyId.value = post.id;
  try {
    await classifiedsApi.change(post.id, post.version, action);
    notice.value = action === 'finish' ? 'Đã kết thúc tin.' : action === 'renew' ? 'Đã gia hạn thêm 7 ngày.' : 'Đã xóa tin.';
    deletingId.value = '';
    await load(false);
  } catch (error) {
    fail(error, 'Chưa thực hiện được. Thử lại sau.');
  } finally {
    busyId.value = '';
  }
}
async function sendReport(post: Classified) {
  if (busyId.value) return;
  busyId.value = post.id;
  try {
    await classifiedsApi.report(post.id, reportReason.value);
    reportingId.value = '';
    notice.value = 'Đã báo cáo và ẩn tin khỏi bảng tin của bạn.';
    await load(false);
  } catch (error) {
    fail(error, 'Chưa gửi được báo cáo. Thử lại sau.');
  } finally {
    busyId.value = '';
  }
}
async function restoreHidden() {
  try {
    await classifiedsApi.restore();
    notice.value = 'Đã hiện lại các tin đã ẩn.';
    await load(false);
  } catch (error) {
    fail(error, 'Chưa hiện lại được tin đã ẩn.');
  }
}
const stateLabel = (p: Classified) => ({ active: 'Đang hiển thị', ended: 'Đã kết thúc', expired: 'Hết hạn' })[classifiedState(p)];
</script>

<template>
  <section class="classified-board" aria-labelledby="classified-board-title">
    <header class="cb-head">
      <div>
        <h2 id="classified-board-title">Rao vặt văn phòng</h2>
        <p>Mua, bán, trao đổi hoặc tặng đồ cùng đồng nghiệp. Mỗi tin hiển thị 7 ngày.</p>
      </div>
      <button v-if="connected" ref="addButton" type="button" class="cb-primary" :aria-expanded="formOpen" @click="openForm()">Đăng tin</button>
    </header>

    <div v-if="!sessionReady" class="cb-state" role="status">Đang kiểm tra đăng nhập…</div>
    <div v-else-if="!connected" class="cb-state">
      <h3>Đăng nhập để xem bảng tin</h3>
      <p>Tin rao và báo cáo được lưu theo tài khoản của bạn.</p>
      <RouterLink class="cb-primary" :to="loginTarget">Đăng nhập</RouterLink>
    </div>

    <template v-else>
      <p v-if="notice" class="cb-notice" role="status">{{ notice }}</p>

      <form v-if="formOpen" class="cb-form" novalidate @submit.prevent="submit">
        <h3>{{ editing ? 'Sửa tin' : 'Đăng tin mới' }}</h3>
        <label>Loại tin
          <select v-model="draft.type" :disabled="saving">
            <option v-for="t in CLASSIFIED_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label>Tiêu đề
          <input ref="titleInput" v-model="draft.title" :maxlength="CLASSIFIED_LIMITS.title" :disabled="saving" autocomplete="off" />
          <small>{{ draft.title.length }}/{{ CLASSIFIED_LIMITS.title }}</small>
        </label>
        <label>Nội dung
          <textarea v-model="draft.body" rows="4" :maxlength="CLASSIFIED_LIMITS.body" :disabled="saving"></textarea>
          <small>{{ draft.body.length }}/{{ CLASSIFIED_LIMITS.body }}</small>
        </label>
        <label>Liên hệ
          <input v-model="draft.contact" :maxlength="CLASSIFIED_LIMITS.contact" placeholder="Tầng, bàn hoặc Zalo" :disabled="saving" autocomplete="off" />
          <small>{{ draft.contact.length }}/{{ CLASSIFIED_LIMITS.contact }}</small>
        </label>
        <p v-if="formError" class="cb-error" role="alert">{{ formError }}</p>
        <div class="cb-actions">
          <button type="submit" class="cb-primary" :disabled="saving">{{ saving ? 'Đang lưu…' : editing ? 'Lưu tin' : 'Đăng tin' }}</button>
          <button type="button" class="cb-quiet" :disabled="saving" @click="closeForm">Hủy</button>
        </div>
      </form>

      <div class="cb-tabs" role="group" aria-label="Danh sách tin">
        <button type="button" :aria-pressed="tab === 'board'" @click="tab = 'board'">Bảng tin <span>{{ snapshot.entries.length }}</span></button>
        <button type="button" :aria-pressed="tab === 'mine'" @click="tab = 'mine'">Tin của tôi <span>{{ snapshot.mine.length }}</span></button>
      </div>
      <div class="cb-tools">
        <div class="cb-types" role="group" aria-label="Lọc theo loại tin">
          <button type="button" :aria-pressed="typeFilter === 'all'" @click="typeFilter = 'all'">Tất cả <span>{{ counts.all }}</span></button>
          <button v-for="t in CLASSIFIED_TYPES" :key="t" type="button" :aria-pressed="typeFilter === t" @click="typeFilter = t">{{ t }} <span>{{ counts[t] }}</span></button>
        </div>
        <input v-model="query" type="search" class="cb-search" aria-label="Tìm tin rao vặt" placeholder="Tìm món đồ, phòng ban, tầng…" />
      </div>
      <p v-if="snapshot.hiddenCount && tab === 'board'" class="cb-hidden">
        Bạn đã ẩn {{ snapshot.hiddenCount }} tin. <button type="button" class="cb-link" @click="restoreHidden">Hiện lại</button>
      </p>

      <p v-if="!loaded && !loadFailed" class="cb-state" role="status">Đang tải tin…</p>
      <p v-else-if="loadFailed && !loaded" class="cb-state" role="alert">
        Chưa tải được bảng tin. <button type="button" class="cb-link" @click="load(false)">Thử lại</button>
      </p>
      <p v-else-if="!shown.length" class="cb-state" role="status">
        {{ source.length ? 'Không có tin phù hợp. Thử đổi loại tin hoặc xóa từ khóa.' : tab === 'mine' ? 'Bạn chưa đăng tin nào.' : 'Chưa có tin nào. Hãy là người đăng đầu tiên.' }}
      </p>
      <ul v-else class="cb-list">
        <li v-for="p in shown" :key="p.id" class="cb-card" :data-state="classifiedState(p)">
          <div class="cb-meta">
            <span class="cb-type">{{ p.type }}</span>
            <span class="cb-time">{{ tab === 'mine' ? stateLabel(p) + ' · ' : '' }}{{ classifiedRemaining(p) }}</span>
          </div>
          <h3>{{ p.title }}</h3>
          <p class="cb-body">{{ p.body }}</p>
          <p class="cb-contact"><span>Liên hệ</span> {{ p.contact }}</p>

          <div v-if="p.own" class="cb-actions">
            <template v-if="deletingId === p.id">
              <span>Xóa tin này?</span>
              <button type="button" class="cb-danger" :disabled="!!busyId" @click="change(p, 'delete')">Xóa tin</button>
              <button type="button" class="cb-quiet" @click="deletingId = ''">Giữ lại</button>
            </template>
            <template v-else>
              <button v-if="classifiedState(p) === 'active'" type="button" class="cb-quiet" :disabled="!!busyId" @click="openForm(p)">Sửa</button>
              <button v-if="classifiedState(p) === 'active'" type="button" class="cb-quiet" :disabled="!!busyId" @click="change(p, 'finish')">Kết thúc tin</button>
              <button v-else type="button" class="cb-quiet" :disabled="!!busyId" @click="change(p, 'renew')">Gia hạn 7 ngày</button>
              <button type="button" class="cb-quiet" :disabled="!!busyId" @click="deletingId = p.id">Xóa</button>
            </template>
          </div>
          <div v-else class="cb-actions">
            <template v-if="reportingId === p.id">
              <label class="cb-reason">Lý do
                <select v-model="reportReason" :disabled="!!busyId">
                  <option v-for="r in CLASSIFIED_REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
                </select>
              </label>
              <button type="button" class="cb-danger" :disabled="!!busyId" @click="sendReport(p)">Gửi báo cáo</button>
              <button type="button" class="cb-quiet" @click="reportingId = ''">Hủy</button>
            </template>
            <button v-else type="button" class="cb-quiet" @click="reportingId = p.id; reportReason = CLASSIFIED_REPORT_REASONS[0]">Báo cáo tin</button>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>
