<script setup lang="ts">
// "Rao vặt DOP": the office board as a small social feed. Markup and behaviour are shared by V1 and V3;
// each version styles the same `cf-*` classes from its own stylesheet.
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch, type Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import {
  Compass, Flame, Flag, Gift, Handshake, Headphones, Heart, ImagePlus, Megaphone, MessageCircle, Pencil, Repeat,
  Search, Send, ShoppingBag, Sparkles, Tag, Trash, Utensils,
} from '@lucide/vue';
import { connected, sessionReady } from '../services/customer';
import { auth } from '../stores/auth';
import {
  CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, CONTACT_FALLBACK,
  classifiedAgo, classifiedRemaining, classifiedState, classifiedsApi, draftError, needsContact, newClassifiedRequestId,
  type Classified, type ClassifiedComment, type ClassifiedDraft, type ClassifiedSnapshot, type ClassifiedType,
} from '../services/classifieds';
import { normalizeSearch } from '../utils/smartSearch';

const route = useRoute();
const POLL_MS = 10_000;

const KINDS: Record<ClassifiedType, { key: string; icon: Component; hint: string }> = {
  'Cần bán': { key: 'ban', icon: Tag, hint: 'Đồ còn dùng tốt, giá hợp lý' },
  'Cần mua': { key: 'mua', icon: ShoppingBag, hint: 'Đang tìm món gì đó' },
  'Trao đổi': { key: 'doi', icon: Repeat, hint: 'Đổi đồ lấy đồ' },
  'Tặng đồ': { key: 'tang', icon: Gift, hint: 'Cho đi, ai cần thì nhận' },
  'Chia sẻ': { key: 'chia-se', icon: Sparkles, hint: 'Chuyện vui, mẹo hay, tin nội bộ' },
  'Tìm đồ thất lạc': { key: 'that-lac', icon: Compass, hint: 'Bỏ quên hoặc nhặt được' },
  'Âm nhạc': { key: 'am-nhac', icon: Headphones, hint: 'Playlist, kèo hát, jam cuối tuần' },
  'Ăn uống': { key: 'an-uong', icon: Utensils, hint: 'Rủ đi ăn, gọi chung, quán ngon' },
};
const kindOf = (type: string) => KINDS[type as ClassifiedType] ?? KINDS['Chia sẻ'];

const empty = (): ClassifiedSnapshot => ({ entries: [], mine: [], hiddenCount: 0 });
const snapshot = ref<ClassifiedSnapshot>(empty());
const loaded = ref(false);
const loadFailed = ref(false);
const tab = ref<'feed' | 'mine'>('feed');
const sort = ref<'new' | 'hot'>('new');
const typeFilter = ref<'all' | ClassifiedType>('all');
const query = ref('');
const notice = ref('');
const busyId = ref('');
const now = ref(Date.now());

const formOpen = ref(false);
const editing = ref<Classified | null>(null);
const draft = reactive<ClassifiedDraft>({ type: 'Chia sẻ', title: '', body: '', contact: '' });
const formError = ref('');
const saving = ref(false);
let requestId = newClassifiedRequestId();
const titleInput = ref<HTMLInputElement | null>(null);
const composerButton = ref<HTMLButtonElement | null>(null);

const reportingId = ref('');
const reportReason = ref<string>(CLASSIFIED_REPORT_REASONS[0]);
const deletingId = ref('');

interface Thread { items: ClassifiedComment[]; loaded: boolean; busy: boolean; text: string; error: string }
const threads = reactive<Record<string, Thread>>({});
const openThreads = ref<string[]>([]);

let timer: number | undefined;
let revision = 0;
let mounted = false;

const myName = computed(() => auth.profile.name || 'Bạn');
// Vietnamese names lead with the family name, so the avatar uses the given (last) name's letter.
function initial(name: string) {
  const words = name.trim().split(/\s+/);
  const word = /\p{L}/u.test(words[words.length - 1] ?? '') ? words[words.length - 1]! : (words[0] ?? '?');
  return word.charAt(0).toUpperCase();
}

async function load(quiet = true) {
  if (!connected.value) return;
  const mine = ++revision;
  try {
    const next = await classifiedsApi.list();
    if (mine !== revision || !Array.isArray(next?.entries) || !Array.isArray(next?.mine)) return;
    snapshot.value = next;
    now.value = Date.now();
    loadFailed.value = false;
  } catch {
    if (mine === revision && (!quiet || !loaded.value)) loadFailed.value = true;
  } finally {
    if (mine === revision) loaded.value = true;
  }
}
function visibleRefresh() {
  if (document.hidden) return;
  void load();
  for (const id of openThreads.value) void loadThread(id, true);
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
    openThreads.value = [];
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
  const rows = source.value.filter(p => (typeFilter.value === 'all' || p.type === typeFilter.value)
    && (!q || normalizeSearch(`${p.title} ${p.body} ${p.contact} ${p.type} ${p.author}`).includes(q)));
  return sort.value === 'hot'
    ? [...rows].sort((a, b) => (b.likeCount + b.commentCount * 2) - (a.likeCount + a.commentCount * 2) || b.created - a.created)
    : rows;
});
// Right rail: the three liveliest posts right now.
const trending = computed(() => snapshot.value.entries
  .filter(p => p.likeCount + p.commentCount > 0)
  .sort((a, b) => (b.likeCount + b.commentCount * 2) - (a.likeCount + a.commentCount * 2))
  .slice(0, 3));
const loginTarget = computed(() => ({ name: 'login', query: { redirect: route.fullPath } }));

function fail(error: unknown, fallback: string) {
  const status = (error as { status?: number })?.status;
  if (status === 429) notice.value = 'Bạn thao tác hơi nhiều. Đợi một chút rồi thử lại.';
  else if (status === 409 || status === 404) {
    notice.value = 'Tin vừa thay đổi ở nơi khác. Đã tải lại bảng tin, hãy thử lại.';
    void load(false);
  } else if (status === 401) notice.value = 'Phiên đăng nhập đã hết hạn.';
  else notice.value = fallback;
}

function openForm(post?: Classified) {
  editing.value = post ?? null;
  const fallbackType: ClassifiedType = typeFilter.value === 'all' ? 'Chia sẻ' : typeFilter.value;
  Object.assign(draft, post
    ? { type: post.type, title: post.title, body: post.body, contact: post.contact === CONTACT_FALLBACK ? '' : post.contact }
    : { type: fallbackType, title: '', body: '', contact: '' });
  formError.value = '';
  formOpen.value = true;
  void nextTick(() => titleInput.value?.focus());
}
function closeForm() {
  formOpen.value = false;
  editing.value = null;
  formError.value = '';
  void nextTick(() => composerButton.value?.focus());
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
    notice.value = editing.value ? 'Đã lưu bài.' : 'Đã đăng. Bài hiển thị 7 ngày.';
    tab.value = 'feed';
    typeFilter.value = 'all';
    sort.value = 'new';
    query.value = '';
    closeForm();
    await load(false);
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 429) formError.value = 'Bạn đang có 10 bài hiển thị. Kết thúc hoặc xóa bớt bài trước khi đăng thêm.';
    else if (status === 400) formError.value = 'Nội dung chưa hợp lệ. Kiểm tra lại các trường.';
    else if (status === 409 && !editing.value) {
      requestId = newClassifiedRequestId();
      formError.value = 'Không đăng được bài này. Thử lại.';
    } else if (status === 409 || status === 404) { closeForm(); fail(error, ''); }
    else formError.value = 'Chưa lưu được bài. Kiểm tra kết nối rồi thử lại.';
  } finally {
    saving.value = false;
  }
}
async function change(post: Classified, action: 'finish' | 'renew' | 'delete') {
  if (busyId.value) return;
  busyId.value = post.id;
  try {
    await classifiedsApi.change(post.id, post.version, action);
    notice.value = action === 'finish' ? 'Đã kết thúc bài.' : action === 'renew' ? 'Đã gia hạn thêm 7 ngày.' : 'Đã xóa bài.';
    deletingId.value = '';
    await load(false);
  } catch (error) {
    if ((error as { status?: number })?.status === 429) notice.value = 'Bạn đang có 10 bài hiển thị. Kết thúc hoặc xóa bớt bài trước khi gia hạn thêm.';
    else fail(error, 'Chưa thực hiện được. Thử lại sau.');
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
    notice.value = 'Đã báo cáo và ẩn bài khỏi bảng tin của bạn.';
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
    notice.value = 'Đã hiện lại các bài đã ẩn.';
    await load(false);
  } catch (error) {
    fail(error, 'Chưa hiện lại được bài đã ẩn.');
  }
}

// Likes are optimistic: the heart answers the tap at once and rolls back if the server refuses.
const liking = new Set<string>();
async function toggleLike(post: Classified) {
  if (liking.has(post.id)) return;
  liking.add(post.id);
  const was = { liked: post.liked, likeCount: post.likeCount };
  post.liked = !was.liked;
  post.likeCount = Math.max(0, was.likeCount + (post.liked ? 1 : -1));
  try {
    const result = await classifiedsApi.like(post.id);
    post.liked = result.liked;
    post.likeCount = result.likeCount;
  } catch (error) {
    post.liked = was.liked;
    post.likeCount = was.likeCount;
    fail(error, 'Chưa thích được bài này. Thử lại sau.');
  } finally {
    liking.delete(post.id);
  }
}

const thread = (id: string): Thread => threads[id] ??= { items: [], loaded: false, busy: false, text: '', error: '' };
async function loadThread(id: string, quiet = false) {
  const t = thread(id);
  try {
    const { comments } = await classifiedsApi.comments(id);
    t.items = comments;
    t.loaded = true;
    t.error = '';
    const post = [...snapshot.value.entries, ...snapshot.value.mine].find(p => p.id === id);
    if (post) post.commentCount = comments.length;
  } catch {
    if (!quiet) t.error = 'Chưa tải được bình luận.';
  }
}
async function toggleThread(post: Classified) {
  if (openThreads.value.includes(post.id)) {
    openThreads.value = openThreads.value.filter(id => id !== post.id);
    return;
  }
  openThreads.value = [...openThreads.value, post.id];
  if (!thread(post.id).loaded) await loadThread(post.id);
  await nextTick();
  document.getElementById(`cf-reply-${post.id}`)?.focus();
}
async function sendComment(post: Classified) {
  const t = thread(post.id), text = t.text.trim();
  if (!text || t.busy) return;
  t.busy = true;
  t.error = '';
  try {
    const created = await classifiedsApi.comment(post.id, text);
    t.items = [...t.items, created];
    t.text = '';
    post.commentCount = t.items.length;
  } catch (error) {
    t.error = (error as { status?: number })?.status === 429
      ? 'Bạn đã bình luận khá nhiều trong bài này.' : 'Chưa gửi được bình luận. Thử lại.';
  } finally {
    t.busy = false;
  }
}
async function removeComment(post: Classified, comment: ClassifiedComment) {
  const t = thread(post.id);
  try {
    await classifiedsApi.removeComment(post.id, comment.id);
    t.items = t.items.filter(c => c.id !== comment.id);
    post.commentCount = t.items.length;
  } catch {
    t.error = 'Chưa xóa được bình luận. Thử lại.';
  }
}

const stateLabel = (p: Classified) => ({ active: 'Đang hiển thị', ended: 'Đã kết thúc', expired: 'Hết hạn' })[classifiedState(p)];
function jumpTo(id: string) {
  tab.value = 'feed';
  typeFilter.value = 'all';
  query.value = '';
  void nextTick(() => document.getElementById(`cf-post-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
}
</script>

<template>
  <section class="cf" aria-labelledby="cf-title">
    <header class="cf-masthead">
      <div class="cf-masthead-copy">
        <h1 id="cf-title"><Megaphone :size="30" aria-hidden="true" />Rao vặt DOP</h1>
        <p>Bảng tin của cả văn phòng: mua bán, tặng đồ, tìm đồ rơi, rủ nhau ăn uống và nghe nhạc. Mỗi bài hiển thị 7 ngày.</p>
      </div>
    </header>

    <div v-if="!sessionReady" class="cf-state" role="status">Đang kiểm tra đăng nhập…</div>
    <div v-else-if="!connected" class="cf-state">
      <h2>Đăng nhập để vào bảng tin</h2>
      <p>Bài đăng, lượt thích và bình luận được lưu theo tài khoản của bạn.</p>
      <RouterLink class="cf-btn cf-btn--solid" :to="loginTarget">Đăng nhập</RouterLink>
    </div>

    <div v-else class="cf-layout">
      <!-- Chuyên mục -->
      <nav class="cf-rail cf-rail--left" aria-label="Chuyên mục rao vặt">
        <div class="cf-tabs" role="group" aria-label="Bảng tin hoặc bài của tôi">
          <button type="button" :aria-pressed="tab === 'feed'" @click="tab = 'feed'">Bảng tin <span>{{ snapshot.entries.length }}</span></button>
          <button type="button" :aria-pressed="tab === 'mine'" @click="tab = 'mine'">Bài của tôi <span>{{ snapshot.mine.length }}</span></button>
        </div>
        <ul class="cf-cats" role="group" aria-label="Lọc theo chuyên mục">
          <li>
            <button type="button" class="cf-cat" data-kind="all" :aria-pressed="typeFilter === 'all'" @click="typeFilter = 'all'">
              <span class="cf-cat-icon"><Megaphone :size="18" aria-hidden="true" /></span>
              <span class="cf-cat-name">Tất cả</span>
              <span class="cf-cat-count">{{ counts.all }}</span>
            </button>
          </li>
          <li v-for="t in CLASSIFIED_TYPES" :key="t">
            <button type="button" class="cf-cat" :data-kind="kindOf(t).key" :aria-pressed="typeFilter === t" @click="typeFilter = t">
              <span class="cf-cat-icon"><component :is="kindOf(t).icon" :size="18" aria-hidden="true" /></span>
              <span class="cf-cat-name">{{ t }}</span>
              <span class="cf-cat-count">{{ counts[t] }}</span>
            </button>
          </li>
        </ul>
      </nav>

      <!-- Dòng thời gian -->
      <div class="cf-main">
        <div class="cf-composer" :data-open="formOpen">
          <template v-if="!formOpen">
            <span class="cf-avatar" aria-hidden="true">{{ initial(myName) }}</span>
            <button ref="composerButton" type="button" class="cf-composer-prompt" @click="openForm()">
              {{ myName }} ơi, bạn muốn rao gì hôm nay?
            </button>
            <button type="button" class="cf-btn cf-btn--solid cf-composer-go" @click="openForm()"><ImagePlus :size="18" aria-hidden="true" />Đăng bài</button>
          </template>
          <form v-else class="cf-form" novalidate @submit.prevent="submit">
            <h2>{{ editing ? 'Sửa bài' : 'Đăng bài mới' }}</h2>
            <fieldset class="cf-kinds">
              <legend>Chuyên mục</legend>
              <button v-for="t in CLASSIFIED_TYPES" :key="t" type="button" class="cf-kind" :data-kind="kindOf(t).key"
                :aria-pressed="draft.type === t" :disabled="saving" @click="draft.type = t">
                <component :is="kindOf(t).icon" :size="16" aria-hidden="true" />{{ t }}
              </button>
            </fieldset>
            <p class="cf-kind-hint">{{ kindOf(draft.type).hint }}</p>
            <label>Tiêu đề
              <input ref="titleInput" v-model="draft.title" :maxlength="CLASSIFIED_LIMITS.title" :disabled="saving" autocomplete="off" />
              <small>{{ draft.title.length }}/{{ CLASSIFIED_LIMITS.title }}</small>
            </label>
            <label>Nội dung
              <textarea v-model="draft.body" rows="4" :maxlength="CLASSIFIED_LIMITS.body" :disabled="saving"></textarea>
              <small>{{ draft.body.length }}/{{ CLASSIFIED_LIMITS.body }}</small>
            </label>
            <label v-if="needsContact(draft.type)">Liên hệ
              <input v-model="draft.contact" :maxlength="CLASSIFIED_LIMITS.contact" placeholder="Tầng, bàn hoặc Zalo" :disabled="saving" autocomplete="off" />
              <small>{{ draft.contact.length }}/{{ CLASSIFIED_LIMITS.contact }}</small>
            </label>
            <p v-if="formError" class="cf-error" role="alert">{{ formError }}</p>
            <div class="cf-row">
              <button type="submit" class="cf-btn cf-btn--solid" :disabled="saving">{{ saving ? 'Đang lưu…' : editing ? 'Lưu bài' : 'Đăng bài' }}</button>
              <button type="button" class="cf-btn" :disabled="saving" @click="closeForm">Hủy</button>
            </div>
          </form>
        </div>

        <div class="cf-tools">
          <label class="cf-search"><Search :size="18" aria-hidden="true" />
            <input v-model="query" type="search" aria-label="Tìm bài rao vặt" placeholder="Tìm món đồ, người đăng, chuyên mục…" />
          </label>
          <div class="cf-sort" role="group" aria-label="Sắp xếp">
            <button type="button" :aria-pressed="sort === 'new'" @click="sort = 'new'">Mới nhất</button>
            <button type="button" :aria-pressed="sort === 'hot'" @click="sort = 'hot'"><Flame :size="16" aria-hidden="true" />Sôi nổi</button>
          </div>
        </div>

        <p v-if="notice" class="cf-notice" role="status">{{ notice }}</p>
        <p v-if="snapshot.hiddenCount && tab === 'feed'" class="cf-hidden">
          Bạn đã ẩn {{ snapshot.hiddenCount }} bài. <button type="button" class="cf-link" @click="restoreHidden">Hiện lại</button>
        </p>

        <p v-if="!loaded && !loadFailed" class="cf-state" role="status">Đang tải bảng tin…</p>
        <p v-else-if="loadFailed && !loaded" class="cf-state" role="alert">
          Chưa tải được bảng tin. <button type="button" class="cf-link" @click="load(false)">Tải lại</button>
        </p>
        <p v-else-if="!shown.length" class="cf-state" role="status">
          {{ source.length ? 'Không có bài phù hợp. Thử đổi chuyên mục hoặc xóa từ khóa.' : tab === 'mine' ? 'Bạn chưa đăng bài nào.' : 'Bảng tin còn trống. Hãy là người đăng đầu tiên.' }}
        </p>

        <ul v-else class="cf-feed">
          <li v-for="p in shown" :id="`cf-post-${p.id}`" :key="p.id" class="cf-post" :data-kind="kindOf(p.type).key" :data-state="classifiedState(p)">
            <article :aria-labelledby="`cf-post-title-${p.id}`">
              <header class="cf-post-head">
                <span class="cf-avatar" aria-hidden="true">{{ initial(p.author) }}</span>
                <div class="cf-who">
                  <strong>{{ p.own ? `${p.author} (bạn)` : p.author }}</strong>
                  <span>{{ classifiedAgo(p.created, now) }} · {{ tab === 'mine' ? stateLabel(p) + ' · ' : '' }}{{ classifiedRemaining(p, now) }}</span>
                </div>
                <span class="cf-badge"><component :is="kindOf(p.type).icon" :size="15" aria-hidden="true" />{{ p.type }}</span>
              </header>
              <h3 :id="`cf-post-title-${p.id}`">{{ p.title }}</h3>
              <p class="cf-body">{{ p.body }}</p>
              <p v-if="needsContact(p.type) || p.contact !== CONTACT_FALLBACK" class="cf-contact"><span>Liên hệ</span>{{ p.contact }}</p>

              <div class="cf-counts" aria-live="polite">
                <span><Heart :size="15" aria-hidden="true" />{{ p.likeCount }} lượt thích</span>
                <button type="button" class="cf-link" @click="toggleThread(p)">{{ p.commentCount }} bình luận</button>
              </div>
              <div class="cf-actions">
                <button type="button" class="cf-act" :class="{ 'is-on': p.liked }" :aria-pressed="p.liked" @click="toggleLike(p)">
                  <Heart :size="18" aria-hidden="true" />{{ p.liked ? 'Đã thích' : 'Thích' }}
                </button>
                <button type="button" class="cf-act" :aria-expanded="openThreads.includes(p.id)" @click="toggleThread(p)">
                  <MessageCircle :size="18" aria-hidden="true" />Bình luận
                </button>
                <template v-if="p.own">
                  <template v-if="deletingId === p.id">
                    <span class="cf-ask">Xóa bài này?</span>
                    <button type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="change(p, 'delete')"><Trash :size="18" aria-hidden="true" />Xóa bài</button>
                    <button type="button" class="cf-act" @click="deletingId = ''">Giữ lại</button>
                  </template>
                  <template v-else>
                    <button v-if="classifiedState(p) === 'active'" type="button" class="cf-act" :disabled="!!busyId" @click="openForm(p)"><Pencil :size="18" aria-hidden="true" />Sửa</button>
                    <button v-if="classifiedState(p) === 'active'" type="button" class="cf-act" :disabled="!!busyId" @click="change(p, 'finish')"><Handshake :size="18" aria-hidden="true" />Kết thúc</button>
                    <button v-else type="button" class="cf-act" :disabled="!!busyId" @click="change(p, 'renew')"><Repeat :size="18" aria-hidden="true" />Gia hạn 7 ngày</button>
                    <button type="button" class="cf-act" :disabled="!!busyId" @click="deletingId = p.id"><Trash :size="18" aria-hidden="true" />Xóa</button>
                  </template>
                </template>
                <template v-else>
                  <template v-if="reportingId === p.id">
                    <label class="cf-reason">Lý do
                      <select v-model="reportReason" :disabled="!!busyId">
                        <option v-for="r in CLASSIFIED_REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
                      </select>
                    </label>
                    <button type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="sendReport(p)">Gửi báo cáo</button>
                    <button type="button" class="cf-act" @click="reportingId = ''">Hủy</button>
                  </template>
                  <button v-else type="button" class="cf-act cf-act--quiet" @click="reportingId = p.id; reportReason = CLASSIFIED_REPORT_REASONS[0]"><Flag :size="18" aria-hidden="true" />Báo cáo</button>
                </template>
              </div>

              <div v-if="openThreads.includes(p.id)" class="cf-thread">
                <p v-if="!thread(p.id).loaded && !thread(p.id).error" class="cf-thread-note" role="status">Đang tải bình luận…</p>
                <ul v-if="thread(p.id).items.length" class="cf-comments">
                  <li v-for="c in thread(p.id).items" :key="c.id" class="cf-comment">
                    <span class="cf-avatar cf-avatar--sm" aria-hidden="true">{{ initial(c.author) }}</span>
                    <div class="cf-bubble">
                      <strong>{{ c.own ? `${c.author} (bạn)` : c.author }}</strong>
                      <p>{{ c.body }}</p>
                      <span>{{ classifiedAgo(c.created, now) }}
                        <button v-if="c.own || p.own" type="button" class="cf-link" @click="removeComment(p, c)">Xóa</button>
                      </span>
                    </div>
                  </li>
                </ul>
                <p v-else-if="thread(p.id).loaded" class="cf-thread-note">Chưa có bình luận. Mở lời đi nào.</p>
                <p v-if="thread(p.id).error" class="cf-error" role="alert">{{ thread(p.id).error }}</p>
                <form class="cf-reply" @submit.prevent="sendComment(p)">
                  <span class="cf-avatar cf-avatar--sm" aria-hidden="true">{{ initial(myName) }}</span>
                  <input :id="`cf-reply-${p.id}`" v-model="thread(p.id).text" :maxlength="CLASSIFIED_COMMENT_LIMIT" autocomplete="off"
                    aria-label="Viết bình luận" placeholder="Viết bình luận…" :disabled="thread(p.id).busy" />
                  <button type="submit" class="cf-btn cf-btn--solid cf-send" :disabled="thread(p.id).busy || !thread(p.id).text.trim()" aria-label="Gửi bình luận"><Send :size="18" aria-hidden="true" /></button>
                </form>
              </div>
            </article>
          </li>
        </ul>
      </div>

      <!-- Góc DOP -->
      <aside class="cf-rail cf-rail--right" aria-label="Góc DOP">
        <section class="cf-card">
          <h2><Flame :size="18" aria-hidden="true" />Đang sôi nổi</h2>
          <ol v-if="trending.length" class="cf-hot">
            <li v-for="p in trending" :key="p.id">
              <button type="button" class="cf-hot-item" :data-kind="kindOf(p.type).key" @click="jumpTo(p.id)">
                <strong>{{ p.title }}</strong>
                <span>{{ p.likeCount }} thích · {{ p.commentCount }} bình luận</span>
              </button>
            </li>
          </ol>
          <p v-else class="cf-muted">Chưa có bài nào được thả tim hay bình luận.</p>
        </section>
        <section class="cf-card">
          <h2>Quy tắc chung của DOP</h2>
          <ul class="cf-rules">
            <li>Tin hiển thị 7 ngày, tối đa 10 bài cùng lúc.</li>
            <li>Giao dịch trực tiếp với đồng nghiệp, DOP Mart không giữ tiền.</li>
            <li>Bài không phù hợp: bấm Báo cáo, quản lý sẽ xem và gỡ.</li>
          </ul>
        </section>
      </aside>
    </div>
  </section>
</template>
