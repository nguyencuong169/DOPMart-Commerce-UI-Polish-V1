<script setup lang="ts">
import { useCheckoutConnectivity } from '../composables/useCheckoutConnectivity';
import { useVisibleRefresh } from '../composables/useVisibleRefresh';
import DopAsyncButton from "./common/DopAsyncButton.vue";
import DopFormField from "./common/DopFormField.vue";
import DopSearchField from "./common/DopSearchField.vue";
import V1ConfirmationDialog from './common/V1ConfirmationDialog.vue';
import DopSelect from './common/DopSelect.vue';
// "Rao vặt DOP": the office board as a small social feed. Markup and behaviour are shared by V1 and V3;
// each version styles the same `cf-*` classes from its own stylesheet.
import { computed, nextTick, onMounted, onUnmounted, reactive, shallowReactive, ref, watch, type Component } from 'vue';
import { onBeforeRouteLeave, RouterLink, useRoute, useRouter } from 'vue-router';
import {
  ArrowRight, ArrowUp, Banknote, Clock, UserRound, ChevronDown, ChevronLeft, ChevronRight, Compass, Flame, Flag, Gift, Handshake, Headphones, Heart, ImagePlus, MapPin, Megaphone, MessageCircle, Pencil, Repeat, ShieldCheck,
  PanelRightClose, PanelRightOpen, Reply, Search, Send, ShoppingBag, Sparkles, Tag, Trash, Trophy, Utensils, X,
  LoaderCircle, RotateCw,
} from '@lucide/vue';
import { checkoutOwner, connected, sessionReady, sessionRevision } from '../services/customer';
import { auth } from '../stores/auth';
import {
  CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, CONTACT_FALLBACK,
  classifiedAgo, classifiedBodyParts, classifiedShortName, commentThreads, classifiedCommentOperation, detailSpec, classifiedHotScore, classifiedRemaining, classifiedState, classifiedTags,
  BOARD_POINTS, CLASSIFIED_REACTIONS, classifiedImageSrc, hotPostIds, classifiedsApi, draftErrors, leaderboard, needsContact, newClassifiedRequestId, recentAuthors, trendingTags, trimDraft,
  type Classified, type ClassifiedComment, type ClassifiedImage, type ClassifiedDraft, type ClassifiedReactionKind, type ClassifiedReactor, type ClassifiedSnapshot, type ClassifiedType,
} from '../services/classifieds';
import { normalizeSearch } from '../utils/smartSearch';
import { mentionParts } from '../utils/classifiedMentions';
import { useClassifiedMentionPicker, useClassifiedReactors } from '../composables/useClassifiedMentions';
import { useBoardLayout } from '../composables/useBoardLayout';
import { useFieldValidation } from '../composables/useFieldValidation';
import ClassifiedPostActions from './ClassifiedPostActions.vue';
import { draftHasText, dropDraft, readDraft, saveDraft, readPendingCreate, savePendingCreate, clearPendingCreate, readPendingComment, savePendingComment, clearPendingComment } from '../utils/classifiedDraftStore';
import { filtersFromQuery, filtersToQuery, type BoardFilters } from '../utils/classifiedFilters';
import { holdNewPosts } from '../utils/classifiedRefresh';
import { CLASSIFIED_IMAGE_BYTES, CLASSIFIED_IMAGE_MAX, imageProblem, prepareImage } from '../utils/classifiedImages';

import { classifiedPageDestination } from '../utils/notificationDestination';
import { focusClassifiedItem, missingClassifiedComment, unavailableClassified } from '../utils/classifiedDestination';

const route = useRoute();
const router = useRouter();
const linkedTarget = computed(() => classifiedPageDestination(route.fullPath));
const linkedPost = ref<Classified | null>(null);
const linkedMessage = ref('');
const linkedCommentMissing = ref(false);
const linkedRetry = ref(false);
let linkedRevision = 0;
let linkedReactionRevision = 0;
let linkedChecking = false;
const POLL_MS = 10_000;
const reportReasonOptions = CLASSIFIED_REPORT_REASONS.map(r => ({ value: r, label: r }));
const reserveLatestEditLabels = ['Đang tải…', 'Tải bản mới để đối chiếu'];
const reservePostSubmitLabels = ['Đang lưu…', 'Lưu bài', 'Đăng bài', `Đang tải ảnh ${CLASSIFIED_IMAGE_MAX}/${CLASSIFIED_IMAGE_MAX}…`, 'Đang cập nhật ảnh…'];
const reserveLinkedRetryLabels = ['Đang kiểm tra…', 'Thử lại'];
const reserveFeedRetryLabels = ['Đang tải…', 'Tải lại'];
const reserveReportLabels = ['Đang kiểm tra…', 'Đang gửi…', 'Kiểm tra lại', 'Gửi báo cáo'];

const KINDS: Record<ClassifiedType, { key: string; icon: Component; hint: string; title: string; body: string }> = {
  'Cần bán': { key: 'ban', icon: Tag, hint: 'Đồ còn dùng tốt, giá hợp lý', title: 'Bàn phím cơ còn mới 95%', body: 'Tình trạng, lý do bán, có thể xem hàng ở đâu' },
  'Cần mua': { key: 'mua', icon: ShoppingBag, hint: 'Đang tìm món gì đó', title: 'Cần mua ghế công thái học cũ', body: 'Bạn cần gì, yêu cầu tối thiểu, lấy khi nào' },
  'Trao đổi': { key: 'doi', icon: Repeat, hint: 'Đổi đồ lấy đồ', title: 'Đổi sách kỹ năng lấy sách tiểu thuyết', body: 'Bạn có gì, tình trạng ra sao' },
  'Tặng đồ': { key: 'tang', icon: Gift, hint: 'Cho đi, ai cần thì nhận', title: 'Tặng khay hồ sơ 3 tầng', body: 'Món đồ, tình trạng, ai nhận trước thì lấy' },
  'Chia sẻ': { key: 'chia-se', icon: Sparkles, hint: 'Chuyện vui, mẹo hay, tin nội bộ', title: 'Mẹo gom đơn cho cả phòng', body: 'Kể điều bạn muốn chia sẻ. Gắn #chủ-đề để mọi người dễ tìm' },
  'Tìm đồ thất lạc': { key: 'that-lac', icon: Compass, hint: 'Bỏ quên hoặc nhặt được', title: 'Nhặt được thẻ xe màu xanh', body: 'Đặc điểm nhận dạng (không đăng thông tin cá nhân), đang giữ ở đâu' },
  'Âm nhạc': { key: 'am-nhac', icon: Headphones, hint: 'Playlist, kèo hát, jam cuối tuần', title: 'Kèo hát acoustic chiều thứ Sáu', body: 'Thể loại, cần thêm nhạc cụ gì, ai tham gia được' },
  'Ăn uống': { key: 'an-uong', icon: Utensils, hint: 'Rủ đi ăn, gọi chung, quán ngon', title: 'Rủ gọi chung bánh tráng trộn', body: 'Gọi món gì, cần bao nhiêu người, cách chia tiền' },
};
const kindOf = (type: string) => KINDS[type as ClassifiedType] ?? KINDS['Chia sẻ'];

const empty = (): ClassifiedSnapshot => ({ entries: [], mine: [], hiddenCount: 0 });
const snapshot = ref<ClassifiedSnapshot>(empty());
const RAIL_KEY = 'dop_classifieds_rail';
function readRail(): boolean {
  try { return localStorage.getItem(RAIL_KEY) !== 'hidden'; } catch { return true; }
}
const railOpen = ref(readRail());
const mobileRailOpen = ref(false);
function toggleRail() {
  railOpen.value = !railOpen.value;
  try { localStorage.setItem(RAIL_KEY, railOpen.value ? 'shown' : 'hidden'); } catch { /* storage may be blocked */ }
}
const loaded = ref(false);
const loadFailed = ref(false);
const manualLoadBusy = ref(false);
const linkedOpening = ref(false);
// One place for every way of narrowing the board: view, chuyên mục, chủ đề (#tag) and search.
const view = ref<'new' | 'hot' | 'mine'>('new');
const typeFilter = ref<'all' | ClassifiedType>('all');
const tagFilter = ref('');
const authorFilter = ref('');
const query = ref('');
const boardSearch = ref<HTMLInputElement | InstanceType<typeof DopSearchField> | null>(null);
const PAGE = 8;
const visible = ref(PAGE);
type BoardFeedback = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'recovery';
const notice = ref('');
const noticeFeedback = ref<BoardFeedback>('neutral');
function setNotice(message: string, feedback: BoardFeedback = 'neutral') {
  notice.value = message;
  noticeFeedback.value = feedback;
}
const busyId = ref('');
const busyAction=ref<'finish'|'renew'|'delete'|'report'|''>('');
const now = ref(Date.now());

const formOpen = ref(false);
const editing = ref<Classified | null>(null);
const draft = reactive<ClassifiedDraft>({ type: 'Chia sẻ', title: '', body: '', contact: '', detail: '' });
const formError = ref('');
const formFeedback = ref<BoardFeedback>('danger');
function setFormError(message: string, feedback: BoardFeedback = 'danger') {
  formError.value = message;
  formFeedback.value = feedback;
}
const editConflict = ref(false);
const latestEdit = ref<Classified | null>(null);
const loadingLatest = ref(false);
const conflictArea = ref<HTMLElement | null>(null);
const formSubmitted = ref(false);
const formEl = ref<HTMLFormElement | null>(null);
const draftFields = ['type', 'title', 'detail', 'body', 'contact'] as const;
const fieldValidation = useFieldValidation(draftFields,
  field => draftErrors(draft)[field] ?? '',
  field => formEl.value?.querySelector<HTMLElement>(field === 'type' ? '.cf-kind' : `#cf-${field}-field`) ?? null,
);
const fieldErrors = computed(() => v1Board ? fieldValidation.errors : formSubmitted.value ? draftErrors(draft) : {});
const validatingForm = ref(false);
function chooseDraftType(type: ClassifiedType) {
  draft.type = type;
  if (v1Board) {
    fieldValidation.change('type');
    fieldValidation.change('detail');
    fieldValidation.change('contact');
  }
}
const saving = ref(false);
let requestId = newClassifiedRequestId();
const titleInput = ref<HTMLInputElement | null>(null);
const composerButton = ref<HTMLButtonElement | null>(null);
const primaryPostButton = ref<HTMLButtonElement | null>(null);
const redesignedBoard = __STOREFRONT_DESIGN__ !== 'v2';
const stageBoard = __STOREFRONT_DESIGN__ === 'v3';
// V1 only: one colour per colleague everywhere, quiet zero counts, earned Hot flags and topics, no live count chatter.
const v1Board = redesignedBoard && !stageBoard;
const v1Select = __STOREFRONT_DESIGN__ === 'v1';
const online = useCheckoutConnectivity(v1Board);
const reconnecting = ref(v1Board && !online.value);
const networkRefreshBusy = ref(false);
const mutationsInFlight = computed(() => saving.value || !!busyId.value || !!reacting.size || !!likingComment.size || Object.values(threads).some(t => t.busy));
let networkEpoch = 0;
const networkLocked = computed(() => v1Board && (!online.value || reconnecting.value || loadFailed.value));
// A browser online event alone is not evidence that the board is current.
const networkMessage = computed(() => !online.value
  ? 'Đang mất kết nối. Bạn có thể đọc tin đã tải và tiếp tục soạn nháp.'
  : networkRefreshBusy.value || mutationsInFlight.value ? 'Đang kiểm tra lại bảng tin…'
    : loadFailed.value && loaded.value ? 'Chưa tải được bảng tin mới. Đang giữ nội dung đã tải.'
      : 'Chưa xác nhận được bảng tin mới. Tải lại để tiếp tục tương tác.');
function canWrite(epoch = networkEpoch) {
  return !v1Board || (online.value && !reconnecting.value && !loadFailed.value && epoch === networkEpoch);
}
/** Polite note for the reader after the user's own reaction; counts that change from polling stay silent. */
const reactionNote = ref('');
let composerTrigger: HTMLElement | null = null;

/** Keep the same colleague name in stories, composer and the rankings. */
const storyName = classifiedShortName;

// Photos: ones already on the post (when editing) plus new picks that upload after the post is saved.
interface Shot { key: string; file: File; preview: string; requestId?: string; prepared?: File; replaceId?: string | null }
const shots = ref<Shot[]>([]);
const keptImages = ref<ClassifiedImage[]>([]);
const removedImages = ref<string[]>([]);
const imageError = ref('');
const progress = ref('');
const fileInput = ref<HTMLInputElement | null>(null);
const formImages = computed(() => [
  ...keptImages.value.filter(i => !removedImages.value.includes(i.id)).map(i => ({ key: i.id, src: classifiedImageSrc(i), kept: true })),
  ...shots.value.map(s => ({ key: s.key, src: s.preview, kept: false })),
]);
function clearShots() {
  for (const s of shots.value) URL.revokeObjectURL(s.preview);
  shots.value = [];
}
function pickFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  if (v1Board && saving.value) { input.value = ''; return; }
  imageError.value = '';
  for (const file of Array.from(input.files ?? [])) {
    if (formImages.value.length >= CLASSIFIED_IMAGE_MAX) { imageError.value = `Mỗi bài tối đa ${CLASSIFIED_IMAGE_MAX} ảnh.`; break; }
    const problem = imageProblem(file);
    // Phone photos are shrunk before upload, so only absurd sizes are refused up front.
    if (problem || file.size > CLASSIFIED_IMAGE_BYTES * 8) { imageError.value = problem || 'Ảnh quá lớn.'; continue; }
    shots.value = [...shots.value, { key: `${file.name}-${file.size}-${Date.now()}-${shots.value.length}`, file, preview: URL.createObjectURL(file), ...(v1Board ? { requestId: newClassifiedRequestId() } : {}) }];
  }
  input.value = '';
}
function dropImage(item: { key: string; kept: boolean }) {
  imageError.value = '';
  if (item.kept) removedImages.value = [...removedImages.value, item.key];
  else {
    const shot = shots.value.find(s => s.key === item.key);
    if (shot) URL.revokeObjectURL(shot.preview);
    shots.value = shots.value.filter(s => s.key !== item.key);
  }
}
/** Applies the photo changes to a saved post. Returns how many photos could not be sent. */
async function syncImages(id: string): Promise<number> {
  let failed = 0;
  const total = shots.value.length;
  for (const [n, shot] of shots.value.entries()) {
    progress.value = `Đang tải ảnh ${n + 1}/${total}…`;
    try { await classifiedsApi.addImage(id, await prepareImage(shot.file), removedImages.value[n]); } catch { failed++; }
  }
  // Unpaired removals are deliberate. Do not apply them when another photo operation failed.
  const extraRemovals = removedImages.value.slice(total);
  if (failed) failed += extraRemovals.length;
  else for (const imageId of extraRemovals) await classifiedsApi.removeImage(id, imageId).catch(() => { failed++; });
  progress.value = '';
  return failed;
}

// V1 keeps failed photos in the editor. A successful read-back consumes the same shot and replacement slot.
async function syncImagesV1(id: string, current: () => boolean, epoch: number): Promise<boolean> {
  while (shots.value.length && current() && canWrite(epoch)) {
    const shot = shots.value[0]!;
    if (shot.replaceId === undefined) shot.replaceId = removedImages.value[0] ?? null;
    const replaceId = shot.replaceId ?? undefined;
    const key = shot.requestId ?? (shot.requestId = newClassifiedRequestId());
    progress.value = 'Đang cập nhật ảnh…';
    let result: ClassifiedImage | null = null;
    try {
      shot.prepared ??= await prepareImage(shot.file);
      if (!current() || !canWrite(epoch)) return false;
      result = await classifiedsApi.addImage(id, shot.prepared, replaceId, key);
    } catch {
      if (!current()) return false;
      try { result = (await classifiedsApi.photoRequest(id, key)).image; } catch { /* Unknown: retain the same upload key. */ }
    }
    if (!current() || !result) return false;
    keptImages.value = [...keptImages.value.filter(img => img.id !== replaceId && img.id !== result!.id), result];
    if (replaceId) removedImages.value = removedImages.value.filter(x => x !== replaceId);
    URL.revokeObjectURL(shot.preview);
    shots.value = shots.value.filter(x => x.key !== shot.key);
  }
  while (removedImages.value.length && current() && canWrite(epoch)) {
    const imageId = removedImages.value[0]!;
    try { await classifiedsApi.removeImage(id, imageId); }
    catch {
      if (!current()) return false;
      try {
        const state = await classifiedsApi.operationState(id);
        if (!state.post || state.post.images.some(img => img.id === imageId)) return false;
      } catch { return false; }
    }
    if (!current()) return false;
    removedImages.value = removedImages.value.filter(x => x !== imageId);
    keptImages.value = keptImages.value.filter(img => img.id !== imageId);
  }
  return current() && !shots.value.length && !removedImages.value.length;
}

// Full-screen viewer for a post's photos.
const lightbox = ref<{ images: ClassifiedImage[]; index: number; title: string } | null>(null);
const lightboxEl = ref<HTMLDialogElement | null>(null);
const lightboxCloseBtn = ref<HTMLButtonElement | null>(null);
let lightboxTrigger: HTMLElement | null = null;
function openShot(post: Classified, index: number) {
  lightboxTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  lightbox.value = { images: [...post.images], index, title: post.title };
  void nextTick(() => {
    if (lightboxEl.value && !lightboxEl.value.open) {
      lightboxEl.value.showModal();
      lightboxCloseBtn.value?.focus({ preventScroll: true });
    }
  });
}
function closeShot() { lightboxEl.value?.close(); }
function onLightboxClose() {
  lightbox.value = null;
  const origin = lightboxTrigger;
  lightboxTrigger = null;
  if (origin?.isConnected) void nextTick(() => origin.focus({ preventScroll: true }));
}
function stepShot(by: number) {
  const box = lightbox.value;
  if (box) box.index = (box.index + by + box.images.length) % box.images.length;
}

const reportingId = ref('');
const reportReason = ref<string>(CLASSIFIED_REPORT_REASONS[0]);
const deletingId = ref('');
const deletePostReview = ref<Classified | null>(null);

interface Thread { items: ClassifiedComment[]; loaded: boolean; busy: boolean; operation?:'send'|'remove'; revision: number; text: string; error: string; replyTo: ClassifiedComment | null; pending?: { intent: string; requestId: string } }
const threads = reactive<Record<string, Thread>>({});
const threadReads = new WeakMap<Thread, number>();
const openThreads = ref<string[]>([]);

let timer: number | undefined;
let revision = 0;
let readingRevision: number | undefined;
let mounted = false;

const myName = computed(() => auth.profile.name || 'Bạn');
const composerPrompt = computed(() => ['Bạn', 'Đồng nghiệp', 'Người mua', 'Khách hàng'].includes(myName.value.trim())
  ? 'Bạn muốn rao gì hôm nay?'
  : `${v1Board ? storyName(myName.value) : myName.value} ơi, bạn muốn rao gì hôm nay?`);
// Vietnamese names lead with the family name, so the avatar uses the given (last) name's letter.
// Six fixed tones so the same colleague always wears the same colour; each version paints them from its own tokens.
function authorTone(name: string) {
  if (!redesignedBoard) {
    let sum = 0
    for (const ch of name) sum += ch.codePointAt(0) ?? 0
    return String(sum % 6)
  }
  // FNV-1a: a plain sum gave half the office the same colour.
  let hash = 0x811c9dc5
  for (const ch of name.normalize('NFC')) hash = Math.imul(hash ^ (ch.codePointAt(0) ?? 0), 0x01000193) >>> 0
  return String(((hash ^ (hash >>> 15)) >>> 0) % 6)
}

function initial(name: string) {
  const words = name.trim().split(/\s+/);
  const word = /\p{L}/u.test(words[words.length - 1] ?? '') ? words[words.length - 1]! : (words[0] ?? '?');
  return word.charAt(0).toUpperCase();
}

// A background refresh never moves the post being read: new posts wait behind a button (V1 and V3).
const waiting = ref(0);
let latest: ClassifiedSnapshot | null = null;
function showWaiting() {
  if (latest) snapshot.value = latest;
  waiting.value = 0;
  visible.value = PAGE;
  rankHot();
  const first = shown.value[0];
  void nextTick(() => {
    if (first) document.getElementById(`cf-post-title-${first.id}`)?.focus({ preventScroll: true });
    mainColumn.value?.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
}
async function load(quiet = true, force = false) {
  if (!online.value || !connected.value || (quiet && !force && (readingRevision === revision || (v1Board && manualLoadBusy.value)))) return;
  const mine = ++revision;
  const epoch = networkEpoch;
  readingRevision = mine;
  try {
    const next = await classifiedsApi.list();
    if (mine !== revision || epoch !== networkEpoch) return false;
    if (!Array.isArray(next?.entries) || !Array.isArray(next?.mine)) throw new Error('Invalid classified snapshot');
    const held = redesignedBoard && quiet && loaded.value ? holdNewPosts(snapshot.value, next) : null;
    snapshot.value = held?.snapshot ?? next;
    waiting.value = held?.waiting ?? 0;
    latest = next;
    now.value = Date.now();
    if (!held) rankHot();
    loaded.value = true;
    loadFailed.value = false;
    if (v1Board) for (const post of new Map([...snapshot.value.entries, ...snapshot.value.mine].map(row => [row.id,row])).values()) refreshOpen(post);
    return true;
  } catch {
    if (mine === revision && epoch === networkEpoch) loadFailed.value = true;
    return false;
  } finally {
    if (readingRevision === mine) readingRevision = undefined;
  }
}
async function retryFeed() {
  if (!v1Board) { await load(false); return; }
  if (!online.value || manualLoadBusy.value || !connected.value) return;
  if (networkLocked.value) { await refreshConnection(); return; }
  manualLoadBusy.value = true;
  try { await load(false); } finally { manualLoadBusy.value = false; }
}
async function refreshConnection() {
  if (!v1Board || !mounted || !online.value || !connected.value || !networkLocked.value ||
    networkRefreshBusy.value || mutationsInFlight.value || linkedChecking || linkedOpening.value) return;
  const epoch = networkEpoch, session = sessionRevision();
  const current = () => mounted && online.value && epoch === networkEpoch && session === sessionRevision();
  reconnecting.value = true;
  networkRefreshBusy.value = true;
  try {
    if (!await load(true, true) || !current()) return;
    if (linkedTarget.value && !linkedPost.value) {
      await openLinked(true);
      if (linkedRetry.value || !current()) return;
    } else if (linkedPost.value && !await recheckLinked()) return;
    if (!current()) return;
    const visibleIds = new Set([...snapshot.value.entries, ...snapshot.value.mine, ...(linkedPost.value ? [linkedPost.value] : [])].map(p => p.id));
    for (const id of openThreads.value) {
      if (visibleIds.has(id) && !await loadThread(id)) return;
      if (!current()) return;
    }
    // Uncertain writes are reconciled through existing exact read-back paths, never replayed.
    await recheckBoardActions();
    if (current()) reconnecting.value = false;
  } finally { networkRefreshBusy.value = false; }
}
watch(online, ok => {
  if (!v1Board || !mounted) return;
  if (!ok) {
    networkEpoch++;
    reconnecting.value = true;
    revision++;
    linkedRevision++;
    linkedOpening.value = false;
    for (const t of Object.values(threads)) if (!t.busy) t.revision++;
  } else void refreshConnection();
});
function visibleRefresh() {
  if (!mounted || !connected.value || document.hidden || !online.value) return;
  if (networkLocked.value) { void refreshConnection(); return; }
  void load();
  void recheckLinked();
  void recheckBoardActions();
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
useVisibleRefresh(visibleRefresh);
onMounted(() => {
  mounted = true;
  if (connected.value) start();
  if (v1Board) watch(mutationsInFlight, busy => { if (!busy && reconnecting.value) void refreshConnection(); });
  window.addEventListener('dop:classified-notification-open', reopenLinked);
  void openLinked();
  consumeComposeIntent();
});
onUnmounted(() => {
  clearShots();
  window.removeEventListener('dop:classified-notification-open', reopenLinked);
  linkedRevision++;
  mounted = false;
  stop();
});
watch(connected, ok => {
  if (!mounted) return;
  if (ok) { start(); if (reconnecting.value) void refreshConnection(); }
  else {
    stop();
    snapshot.value = empty();
    waiting.value = 0;
    loaded.value = false;
    loadFailed.value = false;
    openThreads.value = [];
    for (const id of Object.keys(threads)) delete threads[id];
    clearReactors();
    clearMentions();
    if (v1Board) {
      deletingId.value = ''; deletePostReview.value = null; deletingCommentId.value = '';
      reacting.clear(); likingComment.clear(); uncertainReactions.clear(); uncertainCommentLikes.clear();
      pendingBoardActions.clear();
    }
    closeForm();
  }
});

const isArchivedLink = (post: Classified) => post.own && (post.ended || post.expired) && linkedTarget.value?.postId === post.id;
const source = computed(() => {
  const post = linkedPost.value;
  const mine = view.value === 'mine';
  const rows = mine ? snapshot.value.mine : snapshot.value.entries;
  if (!post || linkedTarget.value?.postId !== post.id) return rows;
  if (isArchivedLink(post)) return mine ? [post, ...rows.filter(p => p.id !== post.id)] : rows.filter(p => p.id !== post.id);
  if (view.value !== 'new') return rows;
  return [rows.find(p => p.id === post.id) ?? post, ...rows.filter(p => p.id !== post.id)];
});
const counts = computed(() => {
  const by: Record<string, number> = { all: source.value.length };
  for (const t of CLASSIFIED_TYPES) by[t] = source.value.filter(p => p.type === t).length;
  return by;
});
const score = (p: Classified) => classifiedHotScore(p, now.value);
/** Xu hướng keeps the order it opened with; scores drift every refresh and would shuffle posts under the reader. */
const hotRank = ref(new Map<string, number>());
function rankHot() {
  const order = [...snapshot.value.entries].sort((a, b) => score(b) - score(a) || b.created - a.created);
  hotRank.value = new Map(order.map((p, i) => [p.id, i]));
}
watch(view, now => { if (now === 'hot') rankHot(); }, { flush: 'sync' });
const shown = computed(() => {
  const q = normalizeSearch(query.value);
  const rows = source.value.filter(p => (typeFilter.value === 'all' || p.type === typeFilter.value)
    && (!tagFilter.value || classifiedTags(p).includes(tagFilter.value))
    && (!authorFilter.value || p.author === authorFilter.value)
    && (!q || normalizeSearch(`${p.title} ${p.body} ${p.contact} ${p.detail ?? ''} ${p.type} ${p.author}`).includes(q)));
  if (view.value !== 'hot') return rows;
  if (!redesignedBoard) return [...rows].sort((a, b) => score(b) - score(a) || b.created - a.created);
  return [...rows].sort((a, b) => (hotRank.value.get(a.id) ?? Infinity) - (hotRank.value.get(b.id) ?? Infinity) || b.created - a.created);
});
const page = computed(() => shown.value.slice(0, visible.value));
const filtering = computed(() => typeFilter.value !== 'all' || !!tagFilter.value || !!authorFilter.value || !!query.value.trim());
watch([view, typeFilter, tagFilter, authorFilter, query], () => { visible.value = PAGE; });
function clearFilters() { typeFilter.value = 'all'; tagFilter.value = ''; authorFilter.value = ''; query.value = ''; }

function forgetLinked(id: string) {
  if (linkedTarget.value?.postId !== id) return;
  linkedRevision++;
  linkedPost.value = null;
  linkedMessage.value = unavailableClassified;
  linkedRetry.value = false;
  snapshot.value.entries = snapshot.value.entries.filter(post => post.id !== id);
  snapshot.value.mine = snapshot.value.mine.filter(post => post.id !== id);
  openThreads.value = openThreads.value.filter(open => open !== id);
}
async function recheckLinked() {
  const post = linkedPost.value, revision = linkedRevision, reactionRevision = linkedReactionRevision, epoch = networkEpoch;
  const threadRevision = post ? threads[post.id]?.revision : undefined;
  if (!post || !online.value || linkedChecking || !connected.value || busyId.value || threads[post.id]?.busy || (v1Board && reactionInFlight(post.id))) return;
  linkedChecking = true;
  try {
    const next = await classifiedsApi.detail(post.id);
    if (mounted && epoch === networkEpoch && linkedRevision === revision && linkedReactionRevision === reactionRevision && next.id === post.id) {
      if (view.value === 'new' && !isArchivedLink(post) && isArchivedLink(next)) view.value = 'mine';
      if (threads[post.id]?.revision !== threadRevision || threads[post.id]?.busy) next.commentCount = linkedPost.value?.commentCount ?? next.commentCount;
      linkedPost.value = next;
      if (v1Board && !snapshot.value.entries.some(row => row.id === next.id) && !snapshot.value.mine.some(row => row.id === next.id)) refreshOpen(next);
      return true;
    }
    return false;
  } catch (error) {
    if (mounted && epoch === networkEpoch && linkedRevision === revision && (error as { status?: number }).status === 404) { forgetLinked(post.id); return true; }
    return false;
  } finally {
    linkedChecking = false;
  }
}
function reopenLinked() { void openLinked(); }
watch([connected, linkedTarget], () => { if (mounted) void openLinked(); });
async function openLinked(manualRetry = false) {
  if (v1Board && (!online.value || (manualRetry && linkedOpening.value))) return;
  const revision = ++linkedRevision, target = linkedTarget.value;
  const current = () => mounted && connected.value && linkedRevision === revision;
  linkedPost.value = null;
  if (!v1Board || !manualRetry) {
    linkedMessage.value = '';
    linkedRetry.value = false;
  }
  linkedCommentMissing.value = false;
  if (!target || !connected.value) { linkedOpening.value = false; return; }
  linkedOpening.value = true;
  try {
    const post = await classifiedsApi.detail(target.postId);
    if (!current()) return;
    if (post?.id !== target.postId) throw new Error('Invalid classified post');
    view.value = isArchivedLink(post) ? 'mine' : 'new';
    clearFilters();
    linkedPost.value = post;
    linkedMessage.value = '';
    linkedRetry.value = false;
    if (target.commentId) {
      if (!openThreads.value.includes(post.id)) openThreads.value = [...openThreads.value, post.id];
      await loadThread(post.id);
      if (!current()) return;
      if (thread(post.id).loaded && !thread(post.id).items.some(c => c.id === target.commentId)) linkedCommentMissing.value = true;
    }
    await nextTick();
    if (!current()) return;
    if (!target.commentId || !focusClassifiedItem(`cf-comment-${target.commentId}`)) focusClassifiedItem(`cf-post-title-${post.id}`);
  } catch (error) {
    if (!current()) return;
    linkedRetry.value = (error as { status?: number }).status !== 404;
    linkedMessage.value = linkedRetry.value ? 'Chưa mở được tin từ thông báo.' : unavailableClassified;
    await nextTick();
    if (current()) focusClassifiedItem('cf-linked-message');
  } finally {
    if (linkedRevision === revision) linkedOpening.value = false;
  }
}

// Board-wide signals always read from the public feed, whatever the view.
const ranked = computed(() => snapshot.value.entries.filter(p => score(p) > 0).sort((a, b) => score(b) - score(a) || b.created - a.created));
const hotIds = computed(() => v1Board ? hotPostIds(snapshot.value.entries, now.value) : new Set(ranked.value.slice(0, 3).map(p => p.id)));
// A tag only one post used is not a topic yet.
const topics = computed(() => trendingTags(snapshot.value.entries, 8).filter(t => !v1Board || t.count >= 2));
const standings = computed(() => leaderboard(snapshot.value.entries, 5));
const stories = computed(() => recentAuthors(snapshot.value.entries, now.value, 48, 8));
const loginTarget = computed(() => ({ name: 'login', query: { redirect: route.fullPath } }));

function fail(error: unknown, fallback: string) {
  const status = (error as { status?: number })?.status;
  if (status === 429) setNotice('Bạn thao tác hơi nhiều. Đợi một chút rồi thử lại.', 'warning');
  else if (status === 409 || status === 404) {
    setNotice('Tin vừa thay đổi ở nơi khác. Đã tải lại bảng tin, hãy thử lại.', 'warning');
    void load(false);
  } else if (status === 401) setNotice('Phiên đăng nhập đã hết hạn.', 'danger');
  else setNotice(fallback, 'danger');
}

// Writing is never lost by accident (V1 and V3): a new post is kept as a draft while typing, and an edit asks before it is dropped.
const discarding = ref(false);
const restoredAt = ref('');
const offerPendingDraft = ref(false);
const draftOwner = () => auth.profile.email;
const editTouched = () => !!editing.value && (shots.value.length > 0 || removedImages.value.length > 0
  || draft.type !== editing.value.type || draft.title !== editing.value.title || draft.body !== editing.value.body
  || draft.detail !== (editing.value.detail ?? '') || draft.contact !== (editing.value.contact === CONTACT_FALLBACK ? '' : editing.value.contact));
const wouldLose = () => redesignedBoard && formOpen.value && (editing.value ? editTouched() : shots.value.length > 0);
watch(draft, () => { if (redesignedBoard && formOpen.value && !editing.value && !saving.value) saveDraft(draftOwner(), draft); });
const leaveDialogEl = ref<HTMLDialogElement | null>(null);
const leavePrompt = ref('');
const leaveOpen = ref(false);
let resolveLeave: ((allow: boolean) => void) | null = null;
function answerLeave(allow: boolean) {
  const done = resolveLeave;
  resolveLeave = null;
  leaveOpen.value = false;
  if (leaveDialogEl.value?.open) leaveDialogEl.value.close();
  done?.(allow);
}
function warnUnload(event: BeforeUnloadEvent) { if (wouldLose()) event.preventDefault(); }
onMounted(() => window.addEventListener('beforeunload', warnUnload));
onUnmounted(() => {
  window.removeEventListener('beforeunload', warnUnload);
  answerLeave(false);
});
onBeforeRouteLeave(() => {
  if (!wouldLose()) {
    if (v1Board && resolveLeave) answerLeave(false);
    return true;
  }
  leavePrompt.value = editing.value
    ? 'Bài đang sửa chưa lưu. Thay đổi sẽ mất nếu bạn rời trang.'
    : 'Ảnh đã chọn sẽ không được giữ trong nháp nếu bạn rời trang.';
  return new Promise<boolean>(resolve => {
    if (v1Board) {
      // A second navigation (including browser Back) supersedes the first
      // guard. Never leave an earlier promise unresolved or confirm twice.
      resolveLeave?.(false);
      resolveLeave = resolve;
      leaveOpen.value = true;
      return;
    }
    resolveLeave = resolve;
    void nextTick(() => {
      if (leaveDialogEl.value && !leaveDialogEl.value.open) leaveDialogEl.value.showModal();
    });
  });
});
function showForm() {
  void nextTick(() => {
    const form = formEl.value;
    if (redesignedBoard && form && (form.getBoundingClientRect().top < 0 || form.getBoundingClientRect().top > window.innerHeight / 2)) form.scrollIntoView({ block: 'start', behavior: 'instant' });
    titleInput.value?.focus({ preventScroll: redesignedBoard });
  });
}
function startOver() {
  if (v1Board && (saving.value || validatingForm.value || loadingLatest.value)) return;
  const pending = v1Board && readPendingCreate(draftOwner());
  if (pending) {
    clearShots();
    offerPendingDraft.value = false;
    if (v1Board) fieldValidation.reset();
    Object.assign(draft, pending.draft);
    setFormError('Đã khôi phục nội dung lần gửi trước. Bấm Đăng bài để kiểm tra kết quả.', 'info');
    return;
  }
  dropDraft(draftOwner());
  clearShots();
  Object.assign(draft, { type: typeFilter.value === 'all' ? '' : typeFilter.value, title: '', body: '', contact: '', detail: '' });
  restoredAt.value = '';
  formSubmitted.value = false;
  if (v1Board) fieldValidation.reset();
  titleInput.value?.focus();
}
function cancelForm() {
  if (redesignedBoard && editing.value && editTouched()) { discarding.value = true; return; }
  const kept = redesignedBoard && !editing.value && draftHasText(draft), hadPhotos = shots.value.length > 0;
  closeForm();
  if (kept) setNotice(hadPhotos ? 'Đã lưu nháp, trừ ảnh. Bấm Đăng bài để viết tiếp.' : 'Đã lưu nháp. Bấm Đăng bài để viết tiếp.');
}

function openForm(post?: Classified) {
  if (saving.value || loadingLatest.value) return;
  // The same form is already open: go back to it instead of starting again.
  if (redesignedBoard && formOpen.value) {
    if (editing.value?.id === post?.id) return showForm();
    if (wouldLose()) { discarding.value = true; return showForm(); }
  }
  discarding.value = false;
  restoredAt.value = '';
  editConflict.value = false;
  latestEdit.value = null;
  if (redesignedBoard && !formOpen.value) {
    composerTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  editing.value = post ?? null;
  const fallbackType = typeFilter.value !== 'all' ? typeFilter.value : redesignedBoard ? '' : 'Chia sẻ';
  const saved = redesignedBoard && !post ? readDraft(draftOwner()) : null;
  Object.assign(draft, post
    ? { type: post.type, title: post.title, body: post.body, contact: post.contact === CONTACT_FALLBACK ? '' : post.contact, detail: post.detail ?? '' }
    : saved?.draft ?? (v1Board ? readPendingCreate(draftOwner())?.draft : undefined) ?? { type: fallbackType, title: '', body: '', contact: '', detail: '' });
  if (saved) restoredAt.value = new Date(saved.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  setFormError('');
  offerPendingDraft.value = false;
  formSubmitted.value = false;
  if (v1Board) fieldValidation.reset();
  imageError.value = '';
  clearShots();
  keptImages.value = post?.images ? [...post.images] : [];
  removedImages.value = [];
  formOpen.value = true;
  showForm();
}
/** An explicit Home invitation opens the existing composer after authentication.
 * Consume the intent so refresh/back does not reopen a dismissed form. */
function consumeComposeIntent() {
  if (!v1Board || !mounted || !sessionReady.value || !connected.value ||
      route.name !== 'classifieds' || route.query['dang-bai'] !== '1' || route.query.post) return;
  if (!formOpen.value) openForm();
  if (!formOpen.value) return;
  const next = { ...route.query };
  delete next['dang-bai'];
  void router.replace({ name: 'classifieds', query: next, hash: route.hash });
}
watch([connected, sessionReady, () => route.query['dang-bai']], consumeComposeIntent, { flush: 'post' });

function closeForm() {
  discarding.value = false;
  restoredAt.value = '';
  clearShots();
  formOpen.value = false;
  editing.value = null;
  editConflict.value = false;
  latestEdit.value = null;
  setFormError('');
  offerPendingDraft.value = false;
  formSubmitted.value = false;
  if (v1Board) fieldValidation.reset();
  void nextTick(() => {
    const trigger = composerTrigger?.isConnected ? composerTrigger
      : composerTrigger?.classList.contains('cf-composer-prompt') ? composerButton.value : primaryPostButton.value;
    (redesignedBoard ? trigger : composerButton.value)?.focus();
    composerTrigger = null;
  });
}
async function loadLatestEdit() {
  const current = editing.value;
  if (!current || loadingLatest.value || networkLocked.value) return;
  loadingLatest.value = true;
  setFormError('');
  try {
    const latest = await classifiedsApi.detail(current.id);
    if (editing.value !== current) return;
    if (!latest.own || classifiedState(latest) !== 'active') {
      setFormError('Bài không còn mở để sửa. Bản nháp vẫn ở đây.');
      return;
    }
    latestEdit.value = latest;
    void nextTick(() => conflictArea.value?.focus());
  } catch {
    if (editing.value === current) setFormError('Chưa tải được bản mới. Bản nháp vẫn ở đây.');
  } finally {
    loadingLatest.value = false;
  }
}
function continueWithDraft() {
  const latest = latestEdit.value;
  if (!latest || loadingLatest.value) return;
  editing.value = latest;
  keptImages.value = [...(latest.images ?? [])];
  removedImages.value = removedImages.value.filter(id => keptImages.value.some(image => image.id === id));
  editConflict.value = false;
  latestEdit.value = null;
  setFormError('');
  void nextTick(() => titleInput.value?.focus());
}
const draftFromPost = (post: Classified): ClassifiedDraft => ({ type: post.type, title: post.title, body: post.body, contact: post.contact, detail: post.detail ?? '' });
const sameDraft = (a: ClassifiedDraft, b: ClassifiedDraft) => JSON.stringify(trimDraft(a)) === JSON.stringify(trimDraft(b));
const uncertainError = (error: unknown) => {
  const status = (error as { status?: number })?.status;
  return status === undefined || status >= 500;
};
async function createV1(owner: string, intent: ClassifiedDraft, current: () => boolean, epoch: number): Promise<Classified | null> {
  let pending = readPendingCreate(owner);
  const verify = async () => {
    const state = await classifiedsApi.createdRequest(pending!.requestId);
    if (!current()) return null;
    if (state.removed) {
      clearPendingCreate(owner, pending!.requestId);
      requestId = newClassifiedRequestId();
      setFormError('Lần đăng trước đã được xử lý nhưng bài không còn hiển thị. Bấm Đăng bài nếu muốn tạo bài mới.', 'warning');
      return null;
    }
    if (state.post) {
      if (!state.post.own) throw new Error('Invalid create result');
      // Another edit may have changed the already created post; never create a second copy.
      clearPendingCreate(owner, pending!.requestId);
      requestId = newClassifiedRequestId();
      if (!sameDraft(intent, pending!.draft)) {
        setFormError('Nội dung lần gửi trước đã được đăng. Bấm Đăng bài lần nữa nếu muốn đăng nội dung mới.', 'warning');
        return null;
      }
      if (!sameDraft(draftFromPost(state.post), pending!.draft)) {
        editing.value = state.post;
        keptImages.value = [...state.post.images];
        editConflict.value = true;
        latestEdit.value = state.post;
        setFormError('Bài đã được đăng nhưng nội dung đã thay đổi. Kiểm tra trước khi lưu tiếp.', 'warning');
        return null;
      }
      return state.post;
    }
    return undefined;
  };
  if (pending) {
    let verified: Classified | null | undefined;
    try { verified = await verify(); } catch { if (current()) setFormError('Chưa xác nhận được lần đăng trước. Bấm Đăng bài để kiểm tra lại.', 'recovery'); return null; }
    if (verified !== undefined) return verified;
    if (!sameDraft(pending.draft, intent)) {
      offerPendingDraft.value = true;
      setFormError('Lần đăng trước chưa được xác nhận. Kiểm tra nội dung cũ trước khi đăng bài khác.', 'recovery');
      return null;
    }
  } else {
    pending = { requestId: requestId, draft: intent };
    if (!savePendingCreate(owner, pending)) {
      setFormError('Chưa lưu được khóa chống đăng trùng. Kiểm tra bộ nhớ trình duyệt và thử lại.');
      return null;
    }
  }
  try {
    if (!current() || !canWrite(epoch)) return null;
    const created = await classifiedsApi.create(pending.draft, pending.requestId);
    if (!current()) return null;
    clearPendingCreate(owner, pending.requestId);
    return created;
  } catch (error) {
    if (!current()) return null;
    const status = (error as {status?:number})?.status;
    if (status === 400 || status === 429) {
      clearPendingCreate(owner, pending.requestId);
      throw error;
    }
    try { const verified = await verify(); if (verified !== undefined) return verified; } catch { /* Keep the pending key. */ }
    if (current()) setFormError('Chưa xác nhận được lần đăng. Bấm Đăng bài để kiểm tra lại.', 'recovery');
    return null;
  }
}
let pendingEdit: { id: string; version: number; intent: ClassifiedDraft } | null = null;
async function editV1(post: Classified, intent: ClassifiedDraft, current: () => boolean, epoch: number): Promise<Classified | null> {
  const verify = async (attempt: NonNullable<typeof pendingEdit>) => {
    const state = await classifiedsApi.operationState(post.id);
    if (!current()) return null;
    if (!state.post) { pendingEdit = null; throw Object.assign(new Error('Listing not found'), { status: 404 }); }
    if (state.post.version === attempt.version + 1 && sameDraft(draftFromPost(state.post), attempt.intent)) {
      pendingEdit = null;
      return state.post;
    }
    if (state.post.version !== attempt.version) { pendingEdit = null; throw Object.assign(new Error('Listing changed'), { status: 409 }); }
    pendingEdit = null;
    return undefined;
  };
  if (pendingEdit?.id === post.id) {
    try {
      const result = await verify(pendingEdit);
      if (result === null) return null;
      if (result) return sameDraft(draftFromPost(result), intent) ? result : await editV1(result, intent, current, epoch);
    } catch (error) {
      if (!uncertainError(error)) throw error;
      setFormError('Chưa xác nhận được lần lưu trước. Bấm Lưu bài để kiểm tra lại.', 'recovery');
      return null;
    }
  }
  if (!current() || !canWrite(epoch)) return null;
  if (sameDraft(draftFromPost(post), intent)) return post;
  pendingEdit = { id: post.id, version: post.version, intent };
  try {
    await classifiedsApi.edit(post.id, post.version, intent);
    if (!current()) return null;
    pendingEdit = null;
    return { ...post, ...intent, detail: intent.detail || null, version: post.version + 1 };
  } catch (error) {
    if (!current()) return null;
    if (!uncertainError(error)) { pendingEdit = null; throw error; }
    try {
      const verified = await verify(pendingEdit!);
      if (verified !== undefined) return verified;
    } catch (readError) {
      if (!uncertainError(readError)) throw readError;
    }
    if (current()) setFormError('Chưa xác nhận được lần lưu. Bấm Lưu bài để kiểm tra lại.', 'recovery');
    return null;
  }
}
async function submitV1() {
  const owner = draftOwner(), session = sessionRevision(), intent = trimDraft(draft), original = editing.value, epoch = networkEpoch;
  const current = () => mounted && connected.value && sessionRevision() === session && formOpen.value;
  if (original && !pendingEdit && sameDraft(draftFromPost(original), intent) && (shots.value.length || removedImages.value.length)) {
    const state = await classifiedsApi.operationState(original.id);
    if (!current()) return;
    if (!state.post || classifiedState(state.post) !== 'active' || state.post.version !== original.version) {
      editConflict.value = true;
      latestEdit.value = state.post && classifiedState(state.post) === 'active' ? state.post : null;
      setFormError(!state.post || classifiedState(state.post) !== 'active'
        ? 'Bài không còn mở để sửa. Bản nháp và ảnh vẫn ở đây.'
        : 'Bài đã thay đổi. Kiểm tra trước khi lưu ảnh.', 'warning');
      return;
    }
  }
  const saved = original ? await editV1(original, intent, current, epoch) : await createV1(owner, intent, current, epoch);
  if (!saved || !current()) return;
  const wasNew = !original;
  if (wasNew) { requestId = newClassifiedRequestId(); dropDraft(owner); }
  editing.value = saved;
  // The confirmed text is the new baseline. Only unconfirmed photos remain in the editor.
  const hasPhotos = shots.value.length || removedImages.value.length;
  if (hasPhotos && !await syncImagesV1(saved.id, current, epoch)) {
    if (!current()) return;
    editing.value = { ...saved, images: [...keptImages.value] };
    setFormError('Đã lưu nội dung bài. Còn ảnh chưa xác nhận; bấm Lưu bài để kiểm tra lại.', 'recovery');
    try {
      const state = await classifiedsApi.operationState(saved.id);
      if (!current()) return;
      if (!state.post || classifiedState(state.post) !== 'active') {
        editConflict.value = true;
        latestEdit.value = null;
        setFormError('Bài không còn mở để sửa. Ảnh chưa lưu vẫn ở đây.');
      }
    } catch { /* Preserve the pending keyed photo on an uncertain read. */ }
    await load(false);
    return;
  }
  if (!current()) return;
  setNotice(wasNew ? 'Đã đăng. Bài hiển thị 7 ngày.' : 'Đã lưu bài.', 'success');
  view.value = 'new'; clearFilters(); closeForm(); await load(false);
}
async function submit() {
  if (saving.value || editConflict.value || validatingForm.value || networkLocked.value) return;
  setFormError('');
  offerPendingDraft.value = false;
  formSubmitted.value = true;
  if (v1Board) {
    const session = sessionRevision(), epoch = networkEpoch;
    validatingForm.value = true;
    try {
      if (!await fieldValidation.validateAll(draftFields) || !mounted || !connected.value ||
        sessionRevision() !== session || !formOpen.value || !canWrite(epoch)) return;
    } finally { validatingForm.value = false; }
  } else if (Object.keys(fieldErrors.value).length) {
    await nextTick();
    const firstInvalid = formEl.value?.querySelector<HTMLElement>(fieldErrors.value.type ? '.cf-kind' : '[aria-invalid="true"]');
    firstInvalid?.focus({ preventScroll: true });
    firstInvalid?.scrollIntoView({ block: 'center', behavior: 'instant' });
    return;
  }
  if (formImages.value.length > CLASSIFIED_IMAGE_MAX) {
    setFormError(`Bài đã có thêm ảnh. Chọn lại để còn tối đa ${CLASSIFIED_IMAGE_MAX} ảnh.`, 'warning');
    return;
  }
  saving.value = true;
  const savingSession = sessionRevision();
  try {
    if (v1Board) { await submitV1(); return; }
    let postId: string;
    if (editing.value) {
      postId = editing.value.id;
      await classifiedsApi.edit(postId, editing.value.version, draft);
    } else {
      postId = (await classifiedsApi.create(draft, requestId)).id;
      requestId = newClassifiedRequestId();
      if (redesignedBoard) dropDraft(draftOwner());
    }
    // The post is saved at this point; photos follow and a failed photo never loses the post.
    const failed = shots.value.length || removedImages.value.length ? await syncImages(postId) : 0;
    setNotice(failed
      ? `Đã lưu bài, nhưng ${failed} ảnh chưa cập nhật được. Bấm Sửa để thử lại.`
      : editing.value ? 'Đã lưu bài.' : 'Đã đăng. Bài hiển thị 7 ngày.', failed ? 'warning' : 'success');
    view.value = 'new';
    clearFilters();
    closeForm();
    await load(false);
  } catch (error) {
    if (v1Board && (sessionRevision() !== savingSession || !mounted)) return;
    const status = (error as { status?: number })?.status;
    if (status === 429) setFormError('Bạn đang có 10 bài hiển thị. Kết thúc hoặc xóa bớt bài trước khi đăng thêm.', 'warning');
    else if (status === 400) setFormError('Nội dung chưa hợp lệ. Kiểm tra lại các trường.');
    else if (status === 409 && !editing.value) {
      requestId = newClassifiedRequestId();
      setFormError('Không đăng được bài này. Thử lại.');
    } else if (status === 409 && editing.value) {
      editConflict.value = true;
      latestEdit.value = null;
      void nextTick(() => conflictArea.value?.focus());
    } else if (status === 404 && editing.value) {
      editConflict.value = true;
      setFormError('Không tìm thấy bài để lưu. Bản nháp vẫn ở đây.');
      void nextTick(() => conflictArea.value?.focus());
    }
    else setFormError('Chưa lưu được bài. Kiểm tra kết nối rồi thử lại.');
  } finally {
    saving.value = false;
    progress.value = '';
  }
}
const pendingBoardActions = shallowReactive(new Map<string, { session: number; retry: () => Promise<void> }>());
const boardCheckingKey = ref('');
function boardActionPhase(key: string, writing: boolean) {
  if (boardCheckingKey.value === key || (writing && pendingBoardActions.get(key)?.session === sessionRevision())) return 'checking';
  if (writing) return 'pending';
  return pendingBoardActions.get(key)?.session === sessionRevision() ? 'recovery' : 'idle';
}
async function boardAction<T>(key: string, write: () => Promise<unknown>, check: () => Promise<T | null>, complete: (verified?: T) => Promise<void>, fallback: string) {
  const session = sessionRevision();
  const current = () => mounted && connected.value && sessionRevision() === session;
  const previous = pendingBoardActions.get(key);
  if (previous?.session === session) { await previous.retry(); return; }
  const retry = async () => {
    boardCheckingKey.value = key;
    try {
      const verified = await check();
      if (!current()) return;
      pendingBoardActions.delete(key);
      if (verified !== null) await complete(verified);
      else {
        setNotice('Chưa xác nhận thao tác đã thành công. Đã kiểm tra, hãy thử lại.', 'warning');
        await load(false);
      }
    } catch {
      if (!current()) return;
      pendingBoardActions.set(key, { session, retry });
      setNotice('Chưa xác nhận được kết quả. Bấm lại để kiểm tra, không gửi lại thao tác.', 'recovery');
    } finally {
      if (boardCheckingKey.value === key) boardCheckingKey.value = '';
    }
  };
  try {
    await write();
    if (current()) await complete();
  } catch (error) {
    if (!current()) return;
    if (!uncertainError(error) && ![404,409].includes((error as {status?:number})?.status ?? 0)) {
      fail(error, fallback);
      return;
    }
    await retry();
  }
}
// If polling removes an action button (e.g. the already deleted post), still reconcile its exact result.
async function recheckBoardActions() {
  if (!v1Board || busyId.value || !connected.value) return;
  const session = sessionRevision();
  for (const [key, action] of pendingBoardActions) {
    if (action.session !== session) { pendingBoardActions.delete(key); continue; }
    busyId.value = 'verify-board';
    try { await action.retry(); } finally { busyId.value = ''; }
    if (sessionRevision() !== session) break;
  }
}
function dropFromBoard(id: string, own = false) {
  revision++;
  for (const state of [snapshot.value, latest]) if (state) {
    state.entries = state.entries.filter(row => row.id !== id);
    if (own) state.mine = state.mine.filter(row => row.id !== id);
  }
  forgetLinked(id);
}
function applyOwnerPost(post: Classified) {
  revision++;
  for (const state of [snapshot.value, latest]) if (state) {
    state.mine = state.mine.map(row => row.id === post.id ? post : row);
    state.entries = state.entries.filter(row => row.id !== post.id);
    if (classifiedState(post) === 'active') state.entries = [post, ...state.entries].sort((a,b) => b.created - a.created || b.id.localeCompare(a.id));
  }
  if (linkedPost.value?.id === post.id) linkedPost.value = post;
}
async function changeV1(post: Classified, action: 'finish' | 'renew' | 'delete') {
  const message = action === 'finish' ? 'Đã kết thúc bài.' : action === 'renew' ? 'Đã gia hạn thêm 7 ngày.' : 'Đã xóa bài.';
  await boardAction(action + ':' + post.id, () => classifiedsApi.change(post.id, post.version, action), async () => {
    const state = await classifiedsApi.operationState(post.id);
    if (action === 'delete') return state.removed ? state : null;
    if (!state.post || state.post.version <= post.version) return null;
    return (action === 'finish' ? state.post.ended : classifiedState(state.post) === 'active' && state.post.until > post.until) ? state : null;
  }, async verified => {
    if (action === 'delete') dropFromBoard(post.id, true);
    else if (verified?.post) applyOwnerPost(verified.post);
    setNotice(message, 'success');
    deletingId.value = '';
    deletePostReview.value = null;
    await load(false);
    if (action === 'delete') void nextTick(() => {
      if (document.activeElement === document.body) (primaryPostButton.value ?? composerButton.value)?.focus({ preventScroll: true });
    });
  }, 'Chưa thực hiện được. Thử lại sau.');
}
async function change(post: Classified, action: 'finish' | 'renew' | 'delete') {
  if (busyId.value || networkLocked.value) return;
  busyId.value = post.id;
  busyAction.value=action;
  try {
    if (v1Board) { await changeV1(post, action); return; }
    await classifiedsApi.change(post.id, post.version, action);
    if (action === 'delete') forgetLinked(post.id);
    setNotice(action === 'finish' ? 'Đã kết thúc bài.' : action === 'renew' ? 'Đã gia hạn thêm 7 ngày.' : 'Đã xóa bài.', 'success');
    deletingId.value = '';
    await load(false);
  } catch (error) {
    if ((error as { status?: number })?.status === 429) setNotice('Bạn đang có 10 bài hiển thị. Kết thúc hoặc xóa bớt bài trước khi gia hạn thêm.', 'warning');
    else fail(error, 'Chưa thực hiện được. Thử lại sau.');
  } finally {
    busyId.value = '';busyAction.value='';
    void recheckLinked();
  }
}
async function sendReport(post: Classified) {
  if (busyId.value || networkLocked.value) return;
  busyId.value = post.id;
  busyAction.value='report';
  try {
    if (v1Board) {
      await boardAction('report:' + post.id, () => classifiedsApi.report(post.id, reportReason.value),
        async () => (await classifiedsApi.operationState(post.id)).hidden ? true : null,
        async () => {
          dropFromBoard(post.id);
          reportingId.value = '';
          setNotice('Đã báo cáo và ẩn bài khỏi bảng tin của bạn.', 'success');
          await load(false);
        }, 'Chưa gửi được báo cáo. Thử lại sau.');
      return;
    }
    await classifiedsApi.report(post.id, reportReason.value);
    forgetLinked(post.id);
    reportingId.value = '';
    setNotice('Đã báo cáo và ẩn bài khỏi bảng tin của bạn.', 'success');
    await load(false);
  } catch (error) {
    fail(error, 'Chưa gửi được báo cáo. Thử lại sau.');
  } finally {
    busyId.value = '';busyAction.value='';
  }
}
async function restoreHidden() {
  if (v1Board) {
    if (busyId.value || networkLocked.value) return;
    busyId.value = 'restore-hidden';
    try {
      await boardAction('restore-hidden', () => classifiedsApi.restore(),
        async () => (await classifiedsApi.hiddenState()).hiddenCount === 0 ? true : null,
        async () => { setNotice('Đã hiện lại các bài đã ẩn.', 'success'); await load(false); },
        'Chưa hiện lại được bài đã ẩn.');
    } finally { busyId.value = ''; }
    return;
  }
  try {
    await classifiedsApi.restore();
    setNotice('Đã hiện lại các bài đã ẩn.', 'success');
    await load(false);
  } catch (error) {
    fail(error, 'Chưa hiện lại được bài đã ẩn.');
  }
}

// V1 writes an explicit state and verifies uncertain responses before accepting another toggle.
type TogglePhase = 'idle' | 'pending' | 'checking' | 'recovery';
type ToggleOperation = { owner: number; run: symbol; phase: 'pending' | 'checking' };
const reacting = shallowReactive(new Map<string, ToggleOperation>());
const likingComment = shallowReactive(new Map<string, ToggleOperation>());
const uncertainReactions = shallowReactive(new Map<string, number>());
const uncertainCommentLikes = shallowReactive(new Map<string, number>());
function togglePhase(id: string, operations: Map<string, ToggleOperation>, uncertain: Map<string, number>): TogglePhase {
  const operation = operations.get(id);
  if (operation?.owner === sessionRevision()) return operation.phase;
  return uncertain.get(id) === sessionRevision() ? 'recovery' : 'idle';
}
const reactionPhase = (id: string) => togglePhase(id, reacting, uncertainReactions);
const commentLikePhase = (id: string) => togglePhase(id, likingComment, uncertainCommentLikes);
const reactionInFlight = (id: string) => ['pending', 'checking'].includes(reactionPhase(id));
const commentLikeInFlight = (id: string) => ['pending', 'checking'].includes(commentLikePhase(id));
function beginToggle(id: string, operations: Map<string, ToggleOperation>, checking: boolean) {
  const owner = sessionRevision(), run = Symbol();
  operations.set(id, { owner, run, phase: checking ? 'checking' : 'pending' });
  return {
    checking: () => { if (operations.get(id)?.run === run) operations.set(id, { owner, run, phase: 'checking' }); },
    end: () => { if (operations.get(id)?.run === run) operations.delete(id); },
  };
}
const reactionCheckMessage = 'Chưa xác nhận được cảm xúc. Bấm lại để kiểm tra.';
const reactionFailureMessage = 'Chưa cập nhật được cảm xúc. Thử lại.';
const commentLikeCheckMessage = 'Chưa xác nhận được lượt thích. Bấm lại để kiểm tra.';
const commentLikeFailureMessage = 'Chưa cập nhật được lượt thích. Thử lại.';
const hasReactions = (p: Classified) => p.likeCount > 0;
async function react(post: Classified, kind: ClassifiedReactionKind) {
  if (reactionInFlight(post.id) || networkLocked.value) return;
  const owner = sessionRevision();
  const checking = v1Board && uncertainReactions.get(post.id) === owner;
  const operation = beginToggle(post.id, reacting, checking);
  const current = () => mounted && connected.value && sessionRevision() === owner;
  const was = { liked: post.liked, likeCount: post.likeCount, reaction: post.reaction, reactions: { ...post.reactions } };
  const apply = (p: Classified, next: typeof was) => { p.liked = next.liked; p.likeCount = next.likeCount; p.reaction = next.reaction; p.reactions = { ...next.reactions }; };
  const optimistic = { liked: was.reaction !== kind, likeCount: was.likeCount, reaction: was.reaction === kind ? null : kind, reactions: { ...was.reactions } };
  if (was.reaction) { optimistic.reactions[was.reaction] = Math.max(0, optimistic.reactions[was.reaction] - 1); optimistic.likeCount -= 1; }
  if (optimistic.reaction) { optimistic.reactions[optimistic.reaction] += 1; optimistic.likeCount += 1; }
  const copies = () => [post, linkedPost.value, ...snapshot.value.entries, ...snapshot.value.mine,
    ...(latest?.entries ?? []), ...(latest?.mine ?? [])].filter((p): p is Classified => p?.id === post.id);
  const settle = (result: typeof was) => {
    if (!current()) return;
    if (v1Board) {
      revision++;
      if (linkedPost.value?.id === post.id) linkedReactionRevision++;
      uncertainReactions.delete(post.id);
      if ([reactionCheckMessage, reactionFailureMessage].includes(notice.value)) setNotice('');
    }
    for (const p of copies()) apply(p, result);
    if (v1Board) refreshOpen(post);
    if (redesignedBoard) {
      const label = CLASSIFIED_REACTIONS.find(r => r.kind === result.reaction)?.label;
      reactionNote.value = `${label ? `Đã chọn ${label}` : 'Đã bỏ cảm xúc'}. Bài có ${result.likeCount} cảm xúc.`;
    }
  };
  try {
    if (checking) {
      const verified = await classifiedsApi.detail(post.id);
      if (verified.id !== post.id) throw new Error('Invalid post');
      settle(verified);
      return;
    }
    apply(post, optimistic);
    settle(await classifiedsApi.react(post.id, kind, v1Board ? optimistic.reaction : undefined));
  } catch (error) {
    if (!current()) return;
    if (v1Board) {
      // Never replay a mutation after a lost response. Read the exact post, not a possibly capped feed.
      if (!checking) {
        operation.checking();
        try {
          const verified = await classifiedsApi.detail(post.id);
          if (verified.id !== post.id) throw new Error('Invalid post');
          settle(verified);
          if (current() && verified.reaction !== optimistic.reaction) fail(error, reactionFailureMessage);
          return;
        } catch { /* Neither response established the current state. */ }
      }
      if (!current()) return;
      uncertainReactions.set(post.id, owner);
      for (const p of copies()) apply(p, was);
      setNotice(reactionCheckMessage, 'recovery');
    } else {
      for (const p of copies()) apply(p, was);
      fail(error, 'Chưa gửi được cảm xúc. Thử lại sau.');
    }
  } finally {
    operation.end();
  }
}

// The reactor list and the mention picker share one post-local lookup.
const { reactorsOf, toggleReactors, prime, people, refreshOpen, clear: clearReactors } = useClassifiedReactors<Classified, ClassifiedReactor>(
  post => post.id, post => post.likeCount, async post => (await classifiedsApi.reactors(post.id)).reactions,
  v1Board ? post => JSON.stringify([post.reaction, post.reactions]) : undefined,
);
const emojiOf = (kind: ClassifiedReactionKind) => CLASSIFIED_REACTIONS.find(r => r.kind === kind)?.emoji ?? '';
const { selectedMentionRefs, clearMentionDraft, mentionOptions, mentionIndex, mentionListId, mentionOptionId, mentionActiveId, mentionFocus, mentionBlur, mentionBeforeInput, mentionInput, mentionKey, pickMention, clear: clearMentions } = useClassifiedMentionPicker<Classified>({
  prefix: 'cf-mentions', key: post => post.id,
  text: post => thread(post.id).text, write: (post, text) => { thread(post.id).text = text; }, prime,
  names: post => [
    ...(!post.own ? [{ name: post.author, ref: post.mentionRef, source: 'Người đăng' }] : []),
    ...thread(post.id).items.filter(c => !c.own).map(c => ({ name: c.author, ref: c.mentionRef, source: 'Đã bình luận' })),
    ...people(post).filter(r => !r.own).map(r => ({ name: r.author, ref: r.mentionRef, source: 'Đã thả cảm xúc' })),
  ],
});

function thread(id: string): Thread {
  if (!threads[id]) threads[id] = { items: [], loaded: false, busy: false, revision: 0, text: '', error: '', replyTo: null }
  return threads[id]!
}
// A thread is a capped window; only an authoritative server total can update the feed.
function applyCommentCount(id: string, count: unknown, post?: Classified): boolean {
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return false;
  const copies = [post, linkedPost.value, ...snapshot.value.entries, ...snapshot.value.mine,
    ...(latest?.entries ?? []), ...(latest?.mine ?? [])];
  for (const copy of copies) if (copy?.id === id) copy.commentCount = count;
  return true;
}
async function reconcileCommentCount(post: Classified, t: Thread, count: unknown) {
  // Old deployments may not send the additive total yet; never infer it from the window.
  if (applyCommentCount(post.id, count, post)) return;
  try {
    const current = await classifiedsApi.detail(post.id);
    if (threads[post.id] === t) applyCommentCount(post.id, current.commentCount, post);
  } catch { /* The next normal feed refresh will verify the total. */ }
}
async function loadThread(id: string, quiet = false) {
  const t = thread(id), pendingAtRead = t.pending, epoch = networkEpoch;
  if (!online.value || t.busy || (quiet && threadReads.get(t) === t.revision)) return;
  const readRevision = ++t.revision;
  threadReads.set(t, readRevision);
  const current = () => epoch === networkEpoch && threads[id] === t && t.revision === readRevision && !t.busy && t.pending === pendingAtRead;
  try {
    const focus = linkedTarget.value?.postId === id ? linkedTarget.value.commentId : undefined;
    const { comments, commentCount } = await classifiedsApi.comments(id, focus);
    if (!current()) return;
    if (!Array.isArray(comments)) throw new Error('Invalid comments');
    t.items = comments;
    t.loaded = true;
    if (!t.pending && t.error !== commentLikeCheckMessage) t.error = '';
    applyCommentCount(id, commentCount);
    return true;
  } catch {
    if (current() && !quiet) t.error = 'Chưa tải được bình luận.';
    return false;
  } finally {
    if (threadReads.get(t) === readRevision) threadReads.delete(t);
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
  if (!text || t.busy || networkLocked.value) return;
  const parentId = t.replyTo?.id, refs = selectedMentionRefs(post).sort();
  // Both board and Home thread use the exact same idempotency intent.
  const owner = v1Board ? checkoutOwner.value : '';
  const previous = t.pending ?? (owner ? readPendingComment(owner,post.id) : undefined);
  const operation = classifiedCommentOperation(previous, text, parentId, refs);
  t.pending = operation;
  if(owner)savePendingComment(owner,post.id,operation);
  const intent = operation.intent;
  t.busy = true;t.operation='send';
  t.revision++;
  t.error = '';
  try {
    const created = await classifiedsApi.comment(post.id, text, parentId, refs, operation.requestId);
    if(owner)clearPendingComment(owner,post.id,operation.requestId);
    if (threads[post.id] !== t) return;
    // Reconnect/background refresh may already have loaded the committed comment.
    if (!t.items.some(c => c.id === created.id)) t.items = [...t.items, created];
    t.pending = undefined;
    if (JSON.stringify([t.text.trim(), t.replyTo?.id ?? null, selectedMentionRefs(post).sort()]) === intent) {
      clearMentionDraft(post);
      t.text = '';
      t.replyTo = null;
    }
    revision++; // Ignore a feed snapshot that began before this acknowledged write.
    await reconcileCommentCount(post, t, created.commentCount);
  } catch (error) {
    const failure = error as { status?: number; reason?: string };
    t.error = failure?.reason === 'CLASSIFIED_COMMENT_REMOVED' ? 'Bình luận đã được gửi nhưng sau đó bị xóa.'
      : failure?.reason === 'CLASSIFIED_COMMENT_REQUEST_CONFLICT' ? 'Lần gửi này đã được dùng cho nội dung khác. Hãy sửa nội dung trước khi gửi lại.'
      : failure?.status === 429 ? 'Bạn đã bình luận khá nhiều trong bài này.' : 'Chưa gửi được bình luận. Thử lại.';
  } finally {
    t.busy = false;t.operation=undefined;
  }
}
const deletingCommentId = ref('');
async function removeComment(post: Classified, comment: ClassifiedComment) {
  const t = thread(post.id);
  if (t.busy || networkLocked.value || (v1Board && commentLikeInFlight(comment.id))) return;
  t.busy = true;t.operation='remove';
  t.revision++;
  t.error = '';
  const current = () => threads[post.id] === t;
  async function removed(count: unknown) {
    if (!current()) return;
    if (deletingCommentId.value === comment.id) deletingCommentId.value = '';
    const removedIds = new Set(t.items.filter(c => c.id === comment.id || c.parentId === comment.id).map(c => c.id));
    t.items = t.items.filter(c => !removedIds.has(c.id));
    if (t.replyTo && removedIds.has(t.replyTo.id)) t.replyTo = null;
    if (linkedTarget.value?.postId === post.id && linkedTarget.value.commentId &&
      removedIds.has(linkedTarget.value.commentId)) linkedCommentMissing.value = true;
    revision++;
    await reconcileCommentCount(post, t, count);
    if (v1Board) void nextTick(() => {
      if (document.activeElement === document.body) (document.getElementById(`cf-reply-${post.id}`) ?? document.getElementById(`cf-post-${post.id}`)?.querySelector<HTMLElement>('.cf-act--comment'))?.focus({ preventScroll: true });
    });
  }
  try {
    const result = await classifiedsApi.removeComment(post.id, comment.id);
    await removed(result.commentCount);
  } catch (error) {
    if (!current()) return;
    const status = (error as {status?: number})?.status;
    if (status === undefined || status === 404 || status >= 500) {
      try {
        // Exact focus distinguishes a genuinely removed comment from one outside the 200-row window.
        const verified = await classifiedsApi.comments(post.id, comment.id);
        if (!current()) return;
        if (Array.isArray(verified.comments) && !verified.comments.some(c => c.id === comment.id)) {
          await removed(verified.commentCount);
          return;
        }
      } catch { /* A failed read is not proof that deletion succeeded. */ }
    }
    if (current()) t.error = 'Chưa xóa được bình luận. Thử lại.';
  } finally {
    t.busy = false;t.operation=undefined;
  }
}

// A thread reads top to bottom: each comment followed by its replies.
const threadRows = (id: string) => commentThreads(thread(id).items).flatMap(({ comment, replies }) => [
  { c: comment, reply: false }, ...replies.map(c => ({ c, reply: true })),
]);
// Browser focus scroll can place a focused control behind the fixed mobile dock.
function keepReplyInView(event: Event) {
  const form = (event.currentTarget as HTMLElement).closest('.cf-reply');
  if (!form || !window.matchMedia('(max-width: 767px)').matches) return;
  void nextTick(() => requestAnimationFrame(() => {
    if (!form.contains(document.activeElement)) return;
    const viewport = window.visualViewport;
    const viewportBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    const dock = document.querySelector<HTMLElement>('.mobile-bnav')?.getBoundingClientRect();
    const safeBottom = Math.min(viewportBottom, dock?.height ? dock.top : viewportBottom) - 12;
    const overlap = form.getBoundingClientRect().bottom - safeBottom;
    if (overlap > 0) window.scrollBy({ top: Math.ceil(overlap), behavior: 'instant' });
  }));
}
async function startReply(post: Classified, comment: ClassifiedComment) {
  if (v1Board && thread(post.id).busy) return;
  thread(post.id).replyTo = comment;
  await nextTick();
  document.getElementById(`cf-reply-${post.id}`)?.focus();
}
async function toggleCommentLike(post: Classified, comment: ClassifiedComment) {
  if (commentLikeInFlight(comment.id) || networkLocked.value) return;
  const t = thread(post.id), owner = sessionRevision();
  if (v1Board && t.busy) return;
  const checking = v1Board && uncertainCommentLikes.get(comment.id) === owner;
  const operation = beginToggle(comment.id, likingComment, checking);
  const current = () => mounted && connected.value && sessionRevision() === owner && threads[post.id] === t;
  const was = { liked: comment.liked, likeCount: comment.likeCount };
  const desired = !was.liked;
  const live = () => t.items.find(c => c.id === comment.id);
  const apply = (result: typeof was) => {
    if (!current()) return;
    for (const c of [comment, live()]) if (c) { c.liked = result.liked; c.likeCount = result.likeCount; }
  };
  const settle = (result: typeof was) => {
    if (!current()) return;
    if (v1Board) {
      t.revision++;
      uncertainCommentLikes.delete(comment.id);
      if ([commentLikeCheckMessage, commentLikeFailureMessage].includes(t.error)) t.error = '';
    }
    apply(result);
  };
  const verify = async () => {
    const { comments, commentCount } = await classifiedsApi.comments(post.id, comment.id);
    if (!Array.isArray(comments)) throw new Error('Invalid comments');
    const verified = comments.find(c => c.id === comment.id);
    if (!current()) return;
    if (!verified) {
      t.revision++;
      uncertainCommentLikes.delete(comment.id);
      t.items = t.items.filter(c => c.id !== comment.id && c.parentId !== comment.id);
      applyCommentCount(post.id, commentCount, post);
      t.error = 'Bình luận không còn hiển thị.';
      return;
    }
    settle(verified);
    return verified;
  };
  try {
    if (checking) { await verify(); return; }
    apply({ liked: desired, likeCount: Math.max(0, was.likeCount + (desired ? 1 : -1)) });
    settle(await classifiedsApi.likeComment(post.id, comment.id, v1Board ? desired : undefined));
  } catch {
    if (!current()) return;
    if (v1Board) {
      if (!checking) {
        operation.checking();
        try {
          const verified = await verify();
          if (current() && verified && verified.liked !== desired) t.error = commentLikeFailureMessage;
          return;
        } catch { /* Require a successful exact read before another mutation. */ }
      }
      if (!current()) return;
      uncertainCommentLikes.set(comment.id, owner);
      apply(was);
      t.error = commentLikeCheckMessage;
    } else {
      apply(was);
      t.error = 'Chưa thích được bình luận. Thử lại.';
    }
  } finally {
    operation.end();
  }
}
const detailIcon = (type: string) => (type === 'Cần bán' || type === 'Cần mua' || type === 'Trao đổi' ? Banknote : MapPin);

const stateLabel = (p: Classified) => ({ active: 'Đang hiển thị', ended: 'Đã kết thúc', expired: 'Hết hạn' })[classifiedState(p)];
const canReact = (p: Classified) => classifiedState(p) === 'active';
const boardBar = ref<HTMLElement | null>(null);
const channelList = ref<HTMLElement | null>(null);
const mainColumn = ref<HTMLElement | null>(null);
const feedList = ref<HTMLElement | null>(null);
function pickAuthor(name: string) { authorFilter.value = authorFilter.value === name ? '' : name; view.value = 'new'; }
function pickTag(tag: string) { tagFilter.value = tagFilter.value === tag ? '' : tag; }
/** "Tất cả" means every post, so it also drops the #tag and colleague filters. */
const allSelected = computed(() => typeFilter.value === 'all' && (!redesignedBoard || (!tagFilter.value && !authorFilter.value)));
function pickAll() {
  typeFilter.value = 'all';
  if (redesignedBoard) { tagFilter.value = ''; authorFilter.value = ''; }
}
// The board's filters live in the address (V1 and V3): they survive a reload and a filtered board can be shared.
const boardFilters = (): BoardFilters => ({ view: view.value, type: typeFilter.value, tag: tagFilter.value, author: authorFilter.value, query: query.value });
function readFilters() {
  const next = filtersFromQuery(route.query);
  view.value = next.view; typeFilter.value = next.type; tagFilter.value = next.tag; authorFilter.value = next.author;
  if (next.query !== query.value.trim()) query.value = next.query;
}
if (redesignedBoard) {
  if (!linkedTarget.value) readFilters();
  watch([view, typeFilter, tagFilter, authorFilter, query], () => {
    // A post opened from a link keeps its own address.
    if (linkedTarget.value || !route.path.startsWith('/rao-vat')) return;
    const next = router.resolve({ path: route.path, query: filtersToQuery(boardFilters(), route.query) as Record<string, string> });
    if (next.fullPath !== route.fullPath) void router.replace(next.fullPath);
  });
  watch(() => route.query, () => { if (route.path.startsWith('/rao-vat') && !linkedTarget.value) readFilters(); });
}
/** Brings the start of the results back under the header when a filter changed further down the feed. */
function showResultsStart() {
  if (mainColumn.value && mainColumn.value.getBoundingClientRect().top < 0) mainColumn.value.scrollIntoView({ block: 'start', behavior: 'instant' });
}
watch([view, typeFilter, tagFilter, authorFilter, query], ([, , tag, author], [, , oldTag, oldAuthor]) => {
  if (!redesignedBoard || linkedPost.value) return;
  void nextTick(() => {
    // The filter chip is added in front of the channels.
    if ((tag && tag !== oldTag) || (author && author !== oldAuthor)) channelList.value?.scrollTo({ left: 0, behavior: 'instant' });
    showResultsStart();
  });
});
function filterFromRail(apply: () => void) {
  apply();
  if (!window.matchMedia('(max-width: 767px)').matches) return;
  void nextTick(() => {
    if (redesignedBoard) showResultsStart();
    else boardSearch.value?.scrollIntoView({ block: 'center', behavior: 'instant' });
    // Don't force the on-screen keyboard open when moving from a browse-only filter.
    document.querySelector<HTMLElement>('.cf-cats button[aria-label^="Bỏ lọc"]')?.focus({ preventScroll: true });
  });
}
const { overflowing } = useBoardLayout(feedList, boardBar, channelList, () => page.value, redesignedBoard);
const expandedPosts = reactive(new Set<string>());
function toggleBody(id: string) { if (!expandedPosts.delete(id)) expandedPosts.add(id); }

/** The next step for a post without a phone or email: write to the poster in the comments. */
async function askPoster(post: Classified) {
  if (!openThreads.value.includes(post.id)) return toggleThread(post);
  document.getElementById(`cf-reply-${post.id}`)?.focus();
}
function startReport(post: Classified) {
  if (v1Board && busyId.value) return;
  reportReason.value = CLASSIFIED_REPORT_REASONS[0];
  reportingId.value = post.id;
  void nextTick(() => document.getElementById(`cf-report-${post.id}`)?.focus());
}
function askDelete(post: Classified) {
  deletingId.value = post.id;
  if (v1Board) { deletePostReview.value = { ...post }; setNotice(''); }
  else void nextTick(() => document.getElementById(`cf-delete-${post.id}`)?.focus());
}
function cancelDelete() { deletingId.value = ''; deletePostReview.value = null; }
function askDeleteComment(postId: string, id: string) {
  if (v1Board && (thread(postId).busy || commentLikeInFlight(id))) return;
  deletingCommentId.value = id;
  if (v1Board) thread(postId).error = '';
}
</script>

<template>
  <section class="cf" :class="{ 'cf-is-filtered': filtering || view === 'mine', 'cf-is-guest': redesignedBoard && sessionReady && !connected }" aria-labelledby="cf-title">
    <header class="cf-masthead">
      <div class="cf-masthead-copy">
        <template v-if="redesignedBoard && !stageBoard">
          <p class="cf-eyebrow"><Megaphone :size="16" aria-hidden="true" />Cộng đồng DOP</p>
          <h1 id="cf-title">Rao vặt</h1>
          <p class="cf-board-meta"><span>Mua bán, trao đổi và chia sẻ cùng đồng nghiệp.</span></p>
        </template>
        <template v-else-if="stageBoard">
          <p class="cf-eyebrow"><Megaphone :size="16" aria-hidden="true" />Cộng đồng DOP</p>
          <h1 id="cf-title">Rao vặt DOP</h1>
          <p>Đồ hay, chuyện vui, kết nối đồng nghiệp.</p>
        </template>
        <template v-else>
          <h1 id="cf-title"><Megaphone :size="30" aria-hidden="true" />Rao vặt DOP</h1>
          <p class="cf-masthead-desktop">Bảng tin của cả văn phòng: mua bán, tặng đồ, tìm đồ rơi, rủ nhau ăn uống và nghe nhạc. Mỗi bài hiển thị 7 ngày.</p>
          <p class="cf-masthead-mobile">Mua, bán và chia sẻ cùng đồng nghiệp. Tin hiển thị 7 ngày.</p>
        </template>
      </div>
      <span v-if="stageBoard" class="cf-stage-word" aria-hidden="true">KẾT NỐI</span>
    </header>

    <div v-if="!sessionReady" class="cf-state" :data-feedback="v1Board ? 'info' : undefined" role="status">Đang kiểm tra đăng nhập…</div>
    <div v-else-if="!connected && redesignedBoard" class="cf-welcome">
      <section class="cf-welcome-intro" aria-labelledby="cf-welcome-title">
        <span class="cf-welcome-icon" aria-hidden="true"><MessageCircle :size="36" :stroke-width="1.8" /></span>
        <div class="cf-welcome-copy">
          <p class="cf-welcome-label">Bảng tin nội bộ</p>
          <h2 id="cf-welcome-title">Chợ nhỏ, kết nối lớn.</h2>
          <p>Một nơi để đồng nghiệp tìm đồ cần mua, trao lại món đồ còn tốt, hoặc chia sẻ những điều thú vị mỗi ngày.</p>
          <RouterLink class="cf-btn cf-btn--solid cf-welcome-login" :to="loginTarget">Đăng nhập để vào bảng tin <ArrowRight :size="18" aria-hidden="true" /></RouterLink>
          <p class="cf-welcome-caption"><ShieldCheck :size="16" aria-hidden="true" />Bài đăng và tương tác gắn với tài khoản của bạn.</p>
        </div>
      </section>
      <section class="cf-directory" aria-labelledby="cf-directory-title">
        <h2 id="cf-directory-title">Khám phá chuyên mục</h2>
        <p>Đăng nhập để xem tin và tham gia.</p>
        <ul class="cf-directory-list">
          <li v-for="t in CLASSIFIED_TYPES" :key="t" :data-kind="kindOf(t).key">
            <span class="cf-directory-icon"><component :is="kindOf(t).icon" :size="21" aria-hidden="true" /></span>
            <span class="cf-directory-copy"><strong>{{ t }}</strong><small>{{ kindOf(t).hint }}</small></span>
          </li>
        </ul>
      </section>
      <div class="cf-community-note">
        <ShieldCheck :size="20" aria-hidden="true" />
        <p><strong>Trao đổi trực tiếp, an toàn.</strong> Tin hiển thị 7 ngày. DOP Mart không giữ tiền giao dịch giữa đồng nghiệp.</p>
      </div>
    </div>
    <div v-else-if="!connected" class="cf-state">
      <h2>Đăng nhập để vào bảng tin</h2>
      <p>Bài đăng, lượt thích và bình luận được lưu theo tài khoản của bạn.</p>
      <RouterLink class="cf-btn cf-btn--solid" :to="loginTarget">Đăng nhập</RouterLink>
    </div>

    <template v-else>
      <!-- Thanh menu ngang, tràn hết bề ngang: chế độ xem + tìm kiếm + đăng bài, bên dưới là chuyên mục. -->
      <nav ref="boardBar" class="cf-bar" aria-label="Menu rao vặt">
        <div class="cf-bar-inner">
          <div class="cf-bar-row">
            <div class="cf-views" role="group" aria-label="Chế độ xem">
              <button type="button" :aria-pressed="view === 'new'" @click="view = 'new'"><Clock v-if="v1Board" :size="16" aria-hidden="true" />Mới nhất</button>
              <button type="button" :aria-pressed="view === 'hot'" @click="view = 'hot'"><Flame :size="16" aria-hidden="true" />Xu hướng</button>
              <button type="button" :aria-pressed="view === 'mine'" @click="view = 'mine'"><UserRound v-if="v1Board" :size="16" aria-hidden="true" />Của tôi<span v-if="snapshot.mine.length">{{ snapshot.mine.length }}</span></button>
            </div>
            <div class="cf-bar-actions">
              <DopSearchField v-if="v1Board" ref="boardSearch" v-model="query" class="cf-search" label="Tìm bài rao vặt" placeholder="Tìm bài"/>
              <label v-else class="cf-search"><Search :size="18" aria-hidden="true" />
                <input ref="boardSearch" v-model="query" type="search" aria-label="Tìm bài rao vặt" placeholder="Tìm bài" />
              </label>
              <button type="button" class="cf-rail-toggle" aria-controls="cf-rail" :aria-pressed="railOpen" :aria-label="railOpen ? 'Ẩn bảng Góc DOP' : 'Hiện bảng Góc DOP'" :title="railOpen ? 'Ẩn bảng Góc DOP' : 'Hiện bảng Góc DOP'" @click="toggleRail">
                <component :is="railOpen ? PanelRightClose : PanelRightOpen" :size="20" aria-hidden="true" />
              </button>
              <button ref="primaryPostButton" type="button" class="cf-btn cf-btn--solid cf-bar-post" aria-label="Đăng bài" @click="openForm()"><ImagePlus :size="18" aria-hidden="true" /><span>Đăng bài</span></button>
            </div>
          </div>
          <ul ref="channelList" class="cf-cats" :role="v1Board ? 'list' : 'group'" aria-label="Lọc theo chuyên mục">
            <li v-if="tagFilter">
              <button type="button" class="cf-cat cf-cat--tag" :aria-label="`Bỏ lọc #${tagFilter}`" @click="tagFilter = ''">#{{ tagFilter }}<X :size="14" aria-hidden="true" /></button>
            </li>
            <li v-if="authorFilter">
              <button type="button" class="cf-cat cf-cat--tag" :aria-label="`Bỏ lọc ${authorFilter}`" @click="authorFilter = ''">{{ authorFilter }}<X :size="14" aria-hidden="true" /></button>
            </li>
            <li>
              <button type="button" class="cf-cat" data-kind="all" :aria-pressed="allSelected" @click="pickAll"><span v-if="v1Board" class="cf-hash" aria-hidden="true">#</span>Tất cả<span v-if="v1Board" class="cf-cat-count" aria-hidden="true">{{ counts.all }}</span></button>
            </li>
            <li v-for="t in CLASSIFIED_TYPES" :key="t">
              <button type="button" class="cf-cat" :data-kind="kindOf(t).key" :aria-pressed="typeFilter === t" @click="typeFilter = t">
                <span v-if="v1Board" class="cf-hash" aria-hidden="true">#</span><component :is="kindOf(t).icon" v-else :size="15" aria-hidden="true" />{{ t }}<span v-if="v1Board" class="cf-cat-count" aria-hidden="true">{{ counts[t] }}</span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

    <div class="cf-layout" :class="{ 'is-solo': !railOpen }">
      <div ref="mainColumn" class="cf-main">
        <!-- Phones only: Góc DOP sits below the whole feed there, so its hot topics open the feed instead. -->
        <div v-if="redesignedBoard && view !== 'mine' && topics.length && (!filtering || tagFilter)" class="cf-hot-strip" role="group" aria-label="Chủ đề đang hot">
          <span class="cf-hot-label"><Flame :size="16" aria-hidden="true" />Đang hot</span>
          <button v-for="t in topics.slice(0, 5)" :key="t.tag" type="button" :aria-pressed="tagFilter === t.tag" :aria-label="`#${t.tag}, ${t.count} bài`" @click="pickTag(t.tag)">#{{ t.tag }}<span aria-hidden="true">{{ t.count }}</span></button>
        </div>
        <section v-if="stories.length" class="cf-stories cf-desktop-stories" aria-label="Đồng nghiệp vừa đăng bài">
          <ul>
            <li v-for="r in stories" :key="r.author">
              <button type="button" class="cf-story" :aria-pressed="authorFilter === r.author" :aria-label="`Xem bài của ${r.author}`" @click="pickAuthor(r.author)">
                <span class="cf-story-ring" :aria-hidden="v1Board ? true : undefined"><span class="cf-avatar" :data-tone="authorTone(r.author)">{{ initial(r.author) }}</span></span>
                <span class="cf-story-name" :title="r.author">{{ storyName(r.author) }}</span>
              </button>
            </li>
          </ul>
        </section>

        <div v-if="redesignedBoard" class="cf-new-posts" role="status">
          <button v-if="waiting && view !== 'mine'" type="button" @click="showWaiting"><ArrowUp :size="16" aria-hidden="true" />{{ waiting }} bài mới</button>
        </div>

        <div v-if="formOpen || !redesignedBoard || v1Board" class="cf-composer" :data-open="formOpen">
          <template v-if="!formOpen">
            <span class="cf-avatar" :data-tone="v1Board ? authorTone(myName) : undefined" aria-hidden="true">{{ initial(myName) }}</span>
            <button ref="composerButton" type="button" class="cf-composer-prompt" @click="openForm()">
              {{ typeFilter === 'all' ? composerPrompt : `Đăng bài ${typeFilter}: ${kindOf(typeFilter).hint.toLowerCase()}` }}
            </button>
          </template>
          <form v-else ref="formEl" class="cf-form" novalidate @submit.prevent="submit">
            <h2>{{ editing ? 'Sửa bài' : 'Đăng bài mới' }}</h2>
            <p v-if="restoredAt" class="cf-draft-note" role="status">Đã mở lại nháp lúc {{ restoredAt }}. Ảnh cần chọn lại. <button type="button" class="cf-link" :disabled="v1Board && (saving || validatingForm || loadingLatest)" @click="startOver">Xóa nháp</button></p>
            <fieldset class="cf-kinds">
              <legend>Chuyên mục</legend>
              <button v-for="t in CLASSIFIED_TYPES" :key="t" type="button" class="cf-kind" :data-kind="kindOf(t).key"
                :aria-pressed="draft.type === t" :disabled="saving" @click="chooseDraftType(t)">
                <component :is="kindOf(t).icon" :size="16" aria-hidden="true" />{{ t }}
              </button>
            </fieldset>
            <p v-if="fieldErrors.type" class="cf-error cf-field-error" role="alert">{{ fieldErrors.type }}</p>
            <p v-else class="cf-kind-hint">{{ draft.type ? kindOf(draft.type).hint : 'Chọn chuyên mục để hiện đúng ô cần điền.' }}</p>
            <DopFormField v-if="v1Board" id="cf-title-field" label="Tiêu đề" :error="fieldErrors.title" error-id="cf-error-title" :hint="`${draft.title.length}/${CLASSIFIED_LIMITS.title}`" :state="saving?'disabled':'idle'">
              <template #default="{attrs}"><input v-bind="attrs" ref="titleInput" v-model="draft.title" @blur="fieldValidation.blur('title')" @input="fieldValidation.change('title')" :maxlength="CLASSIFIED_LIMITS.title" :placeholder="`Ví dụ: ${kindOf(draft.type).title}`" :disabled="saving" autocomplete="off" /></template>
            </DopFormField>
            <label v-else>Tiêu đề
              <input ref="titleInput" v-model="draft.title" :aria-invalid="fieldErrors.title ? 'true' : undefined" :aria-describedby="fieldErrors.title ? 'cf-error-title' : undefined" :maxlength="CLASSIFIED_LIMITS.title" :placeholder="`Ví dụ: ${kindOf(draft.type).title}`" :disabled="saving" autocomplete="off" />
              <span v-if="fieldErrors.title" id="cf-error-title" class="cf-error cf-field-error">{{ fieldErrors.title }}</span>
              <small>{{ draft.title.length }}/{{ CLASSIFIED_LIMITS.title }}</small>
            </label>
            <DopFormField v-if="v1Board && detailSpec(draft.type)" id="cf-detail-field" :label="detailSpec(draft.type)!.label + (detailSpec(draft.type)!.required?'':' (không bắt buộc)')" :error="fieldErrors.detail" error-id="cf-error-detail" :hint="`${draft.detail.length}/${CLASSIFIED_LIMITS.detail}`" :state="saving?'disabled':'idle'">
              <template #default="{attrs}"><input v-bind="attrs" v-model="draft.detail" @blur="fieldValidation.blur('detail')" @input="fieldValidation.change('detail')" :maxlength="CLASSIFIED_LIMITS.detail" :placeholder="detailSpec(draft.type)!.placeholder" :disabled="saving" autocomplete="off" /></template>
            </DopFormField>
            <label v-else-if="detailSpec(draft.type)">{{ detailSpec(draft.type)!.label }}<em v-if="!detailSpec(draft.type)!.required"> (không bắt buộc)</em>
              <input v-model="draft.detail" :aria-invalid="fieldErrors.detail ? 'true' : undefined" :aria-describedby="fieldErrors.detail ? 'cf-error-detail' : undefined" :maxlength="CLASSIFIED_LIMITS.detail" :placeholder="detailSpec(draft.type)!.placeholder" :disabled="saving" autocomplete="off" />
              <span v-if="fieldErrors.detail" id="cf-error-detail" class="cf-error cf-field-error">{{ fieldErrors.detail }}</span>
              <small>{{ draft.detail.length }}/{{ CLASSIFIED_LIMITS.detail }}</small>
            </label>
            <DopFormField v-if="v1Board" id="cf-body-field" label="Nội dung" :error="fieldErrors.body" error-id="cf-error-body" :hint="`${draft.body.length}/${CLASSIFIED_LIMITS.body}`" :state="saving?'disabled':'idle'">
              <template #default="{attrs}"><textarea v-bind="attrs" v-model="draft.body" @blur="fieldValidation.blur('body')" @input="fieldValidation.change('body')" rows="4" :maxlength="CLASSIFIED_LIMITS.body" :placeholder="kindOf(draft.type).body" :disabled="saving"></textarea></template>
            </DopFormField>
            <label v-else>Nội dung
              <textarea v-model="draft.body" :aria-invalid="fieldErrors.body ? 'true' : undefined" :aria-describedby="fieldErrors.body ? 'cf-error-body' : undefined" rows="4" :maxlength="CLASSIFIED_LIMITS.body" :placeholder="kindOf(draft.type).body" :disabled="saving"></textarea>
              <span v-if="fieldErrors.body" id="cf-error-body" class="cf-error cf-field-error">{{ fieldErrors.body }}</span>
              <small>{{ draft.body.length }}/{{ CLASSIFIED_LIMITS.body }}</small>
            </label>
            <div class="cf-photos">
              <span class="cf-photos-label">Ảnh <em>(không bắt buộc, tối đa {{ CLASSIFIED_IMAGE_MAX }})</em></span>
              <ul class="cf-thumbs">
                <li v-for="(img, i) in formImages" :key="img.key" class="cf-thumb">
                  <img :src="img.src" :alt="`Ảnh ${i + 1}`" />
                  <button type="button" class="cf-thumb-x" :aria-label="`Bỏ ảnh ${i + 1}`" :disabled="saving" @click="dropImage(img)"><X :size="14" aria-hidden="true" /></button>
                </li>
                <li v-if="formImages.length < CLASSIFIED_IMAGE_MAX">
                  <button type="button" class="cf-thumb cf-thumb--add" :disabled="saving" @click="fileInput?.click()"><ImagePlus :size="20" aria-hidden="true" /><span>Thêm ảnh</span></button>
                </li>
              </ul>
              <input ref="fileInput" type="file" class="cf-file" hidden multiple accept="image/jpeg,image/png,image/webp" aria-label="Chọn ảnh" :disabled="v1Board && saving" @change="pickFiles" />
              <p v-if="imageError" class="cf-error" role="alert">{{ imageError }}</p>
            </div>
            <DopFormField v-if="v1Board && needsContact(draft.type)" id="cf-contact-field" label="Liên hệ" :error="fieldErrors.contact" error-id="cf-error-contact" :hint="`${draft.contact.length}/${CLASSIFIED_LIMITS.contact}`" :state="saving?'disabled':'idle'">
              <template #default="{attrs}"><input v-bind="attrs" v-model="draft.contact" @blur="fieldValidation.blur('contact')" @input="fieldValidation.change('contact')" :maxlength="CLASSIFIED_LIMITS.contact" placeholder="Tầng, bàn hoặc Zalo" :disabled="saving" autocomplete="off" /></template>
            </DopFormField>
            <label v-else-if="needsContact(draft.type)">Liên hệ
              <input v-model="draft.contact" :aria-invalid="fieldErrors.contact ? 'true' : undefined" :aria-describedby="fieldErrors.contact ? 'cf-error-contact' : undefined" :maxlength="CLASSIFIED_LIMITS.contact" placeholder="Tầng, bàn hoặc Zalo" :disabled="saving" autocomplete="off" />
              <span v-if="fieldErrors.contact" id="cf-error-contact" class="cf-error cf-field-error">{{ fieldErrors.contact }}</span>
              <small>{{ draft.contact.length }}/{{ CLASSIFIED_LIMITS.contact }}</small>
            </label>
            <section v-if="editConflict" ref="conflictArea" tabindex="-1" aria-label="Đối chiếu bản mới">
              <p class="cf-error" :data-feedback="v1Board ? 'warning' : undefined" role="alert">Bài đã thay đổi ở phiên khác. Bản nháp của bạn vẫn ở đây.</p>
              <div v-if="latestEdit">
                <strong>Bản đang đăng: {{ latestEdit.title }}</strong>
                <p>{{ latestEdit.body }}</p>
                <p>{{ latestEdit.type }} · {{ latestEdit.detail || 'Không có chi tiết' }} · {{ latestEdit.contact }}</p>
                <p>Đối chiếu xong, tiếp tục chỉnh bản nháp. Khi bấm Lưu bài, nội dung trong form sẽ thay bản đang đăng.</p>
                <button type="button" class="cf-btn" @click="continueWithDraft">Tiếp tục với bản nháp</button>
              </div>
              <DopAsyncButton v-else-if="v1Board" class="cf-btn" variant="outline" icon="search" :reserve-labels="reserveLatestEditLabels" :phase="loadingLatest?'checking':'idle'" :label="loadingLatest?'Đang tải…':'Tải bản mới để đối chiếu'" :disabled="networkLocked" @click="loadLatestEdit"/>
              <button v-else type="button" class="cf-btn" :disabled="loadingLatest" @click="loadLatestEdit">{{ loadingLatest ? 'Đang tải…' : 'Tải bản mới để đối chiếu' }}</button>
            </section>
            <div v-if="networkLocked" class="dop-offline-banner" :data-tone="online ? 'info' : 'warning'" role="status"><span>{{ networkMessage }}</span></div>
            <p v-if="formError" class="cf-error" :data-feedback="v1Board ? formFeedback : undefined" role="alert">{{ formError }} <button v-if="offerPendingDraft" type="button" class="cf-link" :disabled="v1Board && (saving || validatingForm || loadingLatest)" @click="startOver">Khôi phục nội dung lần gửi trước</button></p>
            <div class="cf-row">
              <DopAsyncButton v-if="v1Board" type="submit" class="cf-btn cf-btn--solid" :label="saving?progress||'Đang lưu…':editing?'Lưu bài':'Đăng bài'" :reserve-labels="reservePostSubmitLabels" :phase="saving?'pending':formError && formFeedback==='recovery'?'recovery':'idle'" :disabled="saving||editConflict||networkLocked"/>
              <button v-else type="submit" class="cf-btn cf-btn--solid" :disabled="saving || editConflict">{{ saving ? progress || 'Đang lưu…' : editing ? 'Lưu bài' : 'Đăng bài' }}</button>
              <template v-if="!v1Board && discarding">
                <span class="cf-ask">Bỏ các thay đổi?</span>
                <button type="button" class="cf-btn" @click="closeForm">Bỏ thay đổi</button>
                <button type="button" class="cf-btn" @click="discarding = false">Sửa tiếp</button>
              </template>
              <button v-else type="button" class="cf-btn" :disabled="saving || loadingLatest" @click="cancelForm">{{ redesignedBoard && !editing && draftHasText(draft) ? 'Lưu nháp và đóng' : 'Hủy' }}</button>
            </div>
            <V1ConfirmationDialog v-if="v1Board" :open="discarding" primary-action="cancel" title="Bỏ các thay đổi?" message="Những thay đổi hoặc ảnh chưa lưu sẽ bị bỏ. Bài đã đăng trước đó không thay đổi."
              confirm-label="Bỏ thay đổi" cancel-label="Sửa tiếp" @confirm="closeForm" @cancel="discarding = false" />
          </form>
        </div>

        <div v-if="networkLocked && (loaded || linkedPost || !online)" class="dop-offline-banner" :data-tone="online ? 'info' : 'warning'" :role="loadFailed && online && !networkRefreshBusy ? 'alert' : 'status'"><span>{{ networkMessage }}</span>
          <DopAsyncButton v-if="online && !networkRefreshBusy && !mutationsInFlight && (loaded || linkedPost)" variant="ghost" icon="none" label="Tải lại" @click="retryFeed"/>
        </div>
        <p v-if="notice" class="cf-notice" :data-feedback="v1Board ? noticeFeedback : undefined" role="status">{{ notice }}</p>
        <p v-if="snapshot.hiddenCount && view !== 'mine'" class="cf-hidden">
          Bạn đã ẩn {{ snapshot.hiddenCount }} bài.
          <button v-if="v1Board" type="button" class="cf-link dop-inline-action" :data-phase="boardActionPhase('restore-hidden',busyId==='restore-hidden')" :disabled="!!busyId||networkLocked" :aria-busy="boardActionPhase('restore-hidden',busyId==='restore-hidden')==='pending'||boardActionPhase('restore-hidden',busyId==='restore-hidden')==='checking'||undefined" @click="restoreHidden">{{ boardActionPhase('restore-hidden',busyId==='restore-hidden')==='checking'?'Đang kiểm tra…':busyId==='restore-hidden'?'Đang hiện lại…':boardActionPhase('restore-hidden',false)==='recovery'?'Kiểm tra lại':'Hiện lại' }}</button>
          <button v-else type="button" class="cf-link" @click="restoreHidden">Hiện lại</button>
        </p>

        <p v-if="linkedMessage" id="cf-linked-message" class="cf-thread-note" role="status" tabindex="-1">
          {{ linkedMessage }} <DopAsyncButton v-if="v1Board&&linkedRetry" variant="ghost" icon="none" class="cf-link" :disabled="linkedOpening||networkLocked" :label="linkedOpening?'Đang kiểm tra…':'Thử lại'" :reserve-labels="reserveLinkedRetryLabels" :phase="linkedOpening?'checking':'retry'" @click="openLinked(true)"/>
          <button v-else-if="linkedRetry" type="button" class="cf-link" @click="openLinked(true)">Thử lại</button>
        </p>
        <p v-if="loadFailed && !networkLocked && (loaded || linkedPost)" class="cf-notice" role="alert">
          Chưa tải được bảng tin mới. Đang giữ nội dung đã tải. <DopAsyncButton v-if="v1Board" variant="ghost" icon="none" class="cf-link" :disabled="manualLoadBusy||!online||networkRefreshBusy" :label="manualLoadBusy?'Đang tải…':'Tải lại'" :reserve-labels="reserveFeedRetryLabels" :phase="manualLoadBusy?'checking':'retry'" @click="retryFeed"/>
          <button v-else type="button" class="cf-link" @click="retryFeed">Tải lại</button>
        </p>
        <ul v-if="!loaded && !loadFailed && !linkedPost && !networkLocked" class="cf-feed cf-feed--loading" role="status" aria-label="Đang tải bảng tin">
          <li v-for="n in 3" :key="n" class="cf-post cf-skeleton" aria-hidden="true"><i></i><i></i><i></i></li>
        </ul>
        <p v-else-if="(loadFailed || networkLocked) && !loaded && !linkedPost" class="cf-state" role="alert">
          {{ !online ? "Chưa có dữ liệu đã tải." : "Chưa tải được bảng tin." }} <DopAsyncButton v-if="v1Board" variant="ghost" icon="none" class="cf-link" :disabled="manualLoadBusy||!online||networkRefreshBusy" :label="manualLoadBusy?'Đang tải…':'Tải lại'" :reserve-labels="reserveFeedRetryLabels" :phase="manualLoadBusy?'checking':'retry'" @click="retryFeed"/>
          <button v-else type="button" class="cf-link" @click="retryFeed">Tải lại</button>
        </p>
        <div v-else-if="!shown.length" class="cf-state" :class="{ 'cf-state--designed': redesignedBoard }" role="status">
          <template v-if="redesignedBoard">
            <span class="cf-state-icon" aria-hidden="true"><component :is="filtering ? Search : view === 'mine' ? Pencil : MessageCircle" :size="32" :stroke-width="1.8" /></span>
            <h2>{{ filtering ? 'Chưa tìm thấy bài phù hợp' : view === 'mine' ? 'Bạn chưa đăng bài nào' : 'Bảng tin đang chờ bạn' }}</h2>
            <p>{{ filtering ? 'Thử thay đổi từ khóa hoặc bỏ bộ lọc để xem thêm bài.' : view === 'mine' ? 'Chia sẻ món đồ hoặc câu chuyện đầu tiên của mình.' : 'Hãy mở đầu bằng một tin mua bán, trao đổi hay chia sẻ với đồng nghiệp.' }}</p>
          </template>
          <p v-else>{{ source.length ? 'Không có bài phù hợp với bộ lọc này.' : view === 'mine' ? 'Bạn chưa đăng bài nào.' : 'Bảng tin còn trống. Hãy là người đăng đầu tiên.' }}</p>
          <button v-if="filtering" type="button" class="cf-btn" @click="clearFilters">Xóa lọc</button>
          <button v-else type="button" class="cf-btn cf-btn--solid" @click="openForm()">{{ typeFilter === 'all' ? 'Đăng bài đầu tiên' : `Đăng bài ${typeFilter}` }}</button>
        </div>

        <template v-else>
        <h2 class="commerce27-sr-only">Bài đăng</h2>
        <p v-if="redesignedBoard" class="commerce27-sr-only" role="status">{{ reactionNote }}</p>
        <ul ref="feedList" class="cf-feed">
          <li v-for="p in page" :id="`cf-post-${p.id}`" :key="p.id" class="cf-post" :data-kind="kindOf(p.type).key" :data-state="classifiedState(p)">
            <article :aria-labelledby="`cf-post-title-${p.id}`">
              <!-- V1 and V3: a scannable entry. What it is and what it costs first, one photo beside it, one next step below. -->
              <template v-if="redesignedBoard">
                <div class="cf-entry" :class="{ 'has-cover': p.images?.length }">
                  <div class="cf-lead">
                    <header class="cf-post-head">
                      <span class="cf-avatar" :data-tone="authorTone(p.author)" aria-hidden="true">{{ initial(p.author) }}</span>
                      <div class="cf-who">
                        <strong>{{ p.own ? `${p.author} (bạn)` : p.author }}</strong>
                        <span>{{ classifiedAgo(p.created, now) }} · {{ view === 'mine' && classifiedState(p) === 'active' ? stateLabel(p) + ' · ' : '' }}{{ classifiedRemaining(p, now) }}</span>
                      </div>
                      <span v-if="hotIds.has(p.id)" class="cf-hotflag"><Flame :size="14" aria-hidden="true" />Hot</span>
                      <span class="cf-badge"><component :is="kindOf(p.type).icon" :size="15" aria-hidden="true" />{{ p.type }}</span>
                    </header>
                    <h3 :id="`cf-post-title-${p.id}`" tabindex="-1">{{ p.title }}</h3>
                    <p v-if="p.detail && detailSpec(p.type)" class="cf-detail" :class="{ 'cf-detail--price': p.type === 'Cần bán' || p.type === 'Cần mua' }"><component :is="detailIcon(p.type)" :size="16" aria-hidden="true" /><span>{{ detailSpec(p.type)!.label }}</span>{{ p.detail }}</p>
                  </div>
                  <div class="cf-text">
                    <p class="cf-body" :data-post="p.id" :data-open="expandedPosts.has(p.id)" @focusin="overflowing.has(p.id) && expandedPosts.add(p.id)"><template v-for="(part, i) in classifiedBodyParts(p.body)" :key="i"><button v-if="part.tag" type="button" class="cf-tag" @click="pickTag(part.tag)">{{ part.text }}</button><template v-else>{{ part.text }}</template></template></p>
                    <button v-if="overflowing.has(p.id)" type="button" class="cf-link cf-expand" :aria-expanded="expandedPosts.has(p.id)" @click="toggleBody(p.id)">{{ expandedPosts.has(p.id) ? 'Thu gọn' : 'Xem thêm' }}</button>
                    <p v-if="p.contact !== CONTACT_FALLBACK" class="cf-contact"><span>Liên hệ</span>{{ p.contact }}</p>
                  </div>
                  <button v-if="p.images?.length" type="button" class="cf-cover" :aria-label="p.images.length > 1 ? `Xem ${p.images.length} ảnh của bài ${p.title}` : `Xem ảnh của bài ${p.title}`" @click="openShot(p, 0)">
                    <img :src="classifiedImageSrc(p.images[0]!)" alt="" loading="lazy" decoding="async" />
                    <span v-if="p.images.length > 1" aria-hidden="true">1/{{ p.images.length }}</span>
                  </button>
                </div>
                <ClassifiedPostActions :reaction-phase="v1Board?reactionPhase(p.id):undefined" :network-locked="networkLocked" :post="p" :read-only="isArchivedLink(p)" :thread-open="openThreads.includes(p.id)" :reactors-open="reactorsOf(p.id).open" :busy="!!busyId" :pending-action="v1Board && busyId===p.id?busyAction:undefined"
                  @react="kind => react(p, kind)" @thread="toggleThread(p)" @ask="askPoster(p)" @reactors="toggleReactors(p)" @report="startReport(p)"
                  @edit="openForm(p)" @finish="change(p, 'finish')" @renew="change(p, 'renew')" @remove="askDelete(p)" />
                <div v-if="hasReactions(p) && reactorsOf(p.id).open" class="cf-reactors">
                  <p v-if="reactorsOf(p.id).loading && (!v1Board || !reactorsOf(p.id).items.length)" class="cf-thread-note" role="status">Đang tải…</p>
                  <p v-else-if="reactorsOf(p.id).error" class="cf-error" role="alert">Chưa tải được danh sách.</p>
                  <ul v-else><li v-for="(who, i) in reactorsOf(p.id).items" :key="i"><span aria-hidden="true">{{ emojiOf(who.reaction) }}</span>{{ who.own ? `${who.author} (bạn)` : who.author }}</li></ul>
                </div>
                <V1ConfirmationDialog v-if="v1Board" :open="deletingId === p.id && !!deletePostReview" title="Xóa bài này?" :message="`Bài “${deletePostReview?.title ?? p.title}” sẽ bị gỡ khỏi bảng tin.`"
                  confirm-label="Xóa bài" cancel-label="Giữ lại" :busy="!!busyId" :can-confirm="!networkLocked" :error="networkLocked ? networkMessage : notice" @confirm="deletePostReview && change(deletePostReview, 'delete')" @cancel="cancelDelete" />
                <div v-else-if="!v1Board && deletingId === p.id" class="cf-confirm" role="group" aria-label="Xác nhận xóa bài">
                  <span class="cf-ask">Xóa bài này?</span>
                  <button :id="`cf-delete-${p.id}`" type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="change(p, 'delete')" :aria-busy="v1Board && busyId===p.id && busyAction==='delete'||undefined"><Trash :size="18" aria-hidden="true" />{{v1Board && busyId===p.id && busyAction==='delete'?'Đang xóa…':'Xóa bài'}}</button>
                  <button type="button" class="cf-act" :disabled="v1Board && !!busyId" @click="deletingId = ''">Giữ lại</button>
                </div>
                <div v-if="reportingId === p.id" class="cf-report">
                  <p class="cf-report-note">Báo cáo được gửi để xem xét. Tin chỉ ẩn với tài khoản của bạn.</p>
                  <DopSelect v-if="v1Select" class="cf-reason" :trigger-id="`cf-report-${p.id}`" label="Lý do báo cáo"
                    :model-value="reportReason" :options="reportReasonOptions"
                    :disabled="!!busyId" size="lg" @change="reportReason=String($event)" />
                  <label v-else class="cf-reason">Lý do báo cáo
                    <select :id="`cf-report-${p.id}`" v-model="reportReason" :disabled="!!busyId">
                      <option v-for="r in CLASSIFIED_REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
                    </select>
                  </label>
                  <DopAsyncButton v-if="v1Board" class="cf-act cf-act--danger" variant="danger" :reserve-labels="reserveReportLabels" :phase="boardActionPhase('report:'+p.id,busyId===p.id && busyAction==='report')" :label="boardActionPhase('report:'+p.id,busyId===p.id && busyAction==='report')==='checking'?'Đang kiểm tra…':busyId===p.id && busyAction==='report'?'Đang gửi…':boardActionPhase('report:'+p.id,false)==='recovery'?'Kiểm tra lại':'Gửi báo cáo'" :disabled="!!busyId||networkLocked" @click="sendReport(p)"/>
                  <button v-else type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="sendReport(p)">Gửi báo cáo</button>
                  <button type="button" class="cf-act" :disabled="v1Board && !!busyId" @click="reportingId = ''">Hủy</button>
                </div>
              </template>
              <template v-else>
                <header class="cf-post-head">
                  <span class="cf-avatar" :data-tone="authorTone(p.author)" aria-hidden="true">{{ initial(p.author) }}</span>
                  <div class="cf-who">
                    <strong>{{ p.own ? `${p.author} (bạn)` : p.author }}</strong>
                    <span>{{ classifiedAgo(p.created, now) }} · {{ view === 'mine' && classifiedState(p) === 'active' ? stateLabel(p) + ' · ' : '' }}{{ classifiedRemaining(p, now) }}</span>
                  </div>
                  <span v-if="hotIds.has(p.id)" class="cf-hotflag"><Flame :size="14" aria-hidden="true" />Hot</span>
                  <span class="cf-badge"><component :is="kindOf(p.type).icon" :size="15" aria-hidden="true" />{{ p.type }}</span>
                </header>
                <h3 :id="`cf-post-title-${p.id}`" tabindex="-1">{{ p.title }}</h3>
                <p class="cf-body"><template v-for="(part, i) in classifiedBodyParts(p.body)" :key="i"><button v-if="part.tag" type="button" class="cf-tag" @click="pickTag(part.tag)">{{ part.text }}</button><template v-else>{{ part.text }}</template></template></p>
                <ul v-if="p.images?.length" class="cf-gallery" :data-count="p.images.length">
                  <li v-for="(img, i) in p.images" :key="img.id">
                    <button type="button" class="cf-shot" :aria-label="`Xem ảnh ${i + 1} trên ${p.images.length} của bài ${p.title}`" @click="openShot(p, i)">
                      <img :src="classifiedImageSrc(img)" :alt="`Ảnh ${i + 1} của bài ${p.title}`" loading="lazy" decoding="async" />
                    </button>
                  </li>
                </ul>
                <p v-if="p.detail && detailSpec(p.type)" class="cf-detail"><component :is="detailIcon(p.type)" :size="16" aria-hidden="true" /><span>{{ detailSpec(p.type)!.label }}</span>{{ p.detail }}</p>
                <p v-if="needsContact(p.type) || p.contact !== CONTACT_FALLBACK" class="cf-contact"><span>Liên hệ</span>{{ p.contact }}</p>

                <div class="cf-counts" aria-live="polite">
                  <button v-if="hasReactions(p)" type="button" class="cf-reacted" :aria-label="`${p.likeCount} cảm xúc`" :aria-expanded="reactorsOf(p.id).open" title="Xem ai đã thả cảm xúc" @click="toggleReactors(p)">
                    <template v-for="r in CLASSIFIED_REACTIONS" :key="r.kind"><span v-if="p.reactions[r.kind]" class="cf-reacted-item"><span aria-hidden="true">{{ r.emoji }}</span>{{ p.reactions[r.kind] }}</span></template>
                  </button>
                  <span v-else class="cf-reacted cf-reacted--none">Chưa có cảm xúc</span>
                  <button type="button" class="cf-link" @click="toggleThread(p)">{{ p.commentCount }} bình luận</button>
                </div>
                <div v-if="hasReactions(p) && reactorsOf(p.id).open" class="cf-reactors">
                  <p v-if="reactorsOf(p.id).loading && (!v1Board || !reactorsOf(p.id).items.length)" class="cf-thread-note" role="status">Đang tải…</p>
                  <p v-else-if="reactorsOf(p.id).error" class="cf-error" role="alert">Chưa tải được danh sách.</p>
                  <ul v-else><li v-for="(who, i) in reactorsOf(p.id).items" :key="i"><span aria-hidden="true">{{ emojiOf(who.reaction) }}</span>{{ who.own ? `${who.author} (bạn)` : who.author }}</li></ul>
                </div>
                <div class="cf-actions">
                  <template v-if="canReact(p)">
                    <div class="cf-react" role="group" aria-label="Thả cảm xúc">
                      <button v-for="r in CLASSIFIED_REACTIONS" :key="r.kind" type="button" class="cf-react-btn" :class="{ 'is-on': p.reaction === r.kind }" :aria-pressed="p.reaction === r.kind" :aria-label="r.label" :title="r.label" @click="react(p, r.kind)">
                        <span aria-hidden="true">{{ r.emoji }}</span>
                      </button>
                    </div>
                    <button type="button" class="cf-act cf-act--comment" aria-label="Bình luận" title="Bình luận" :aria-expanded="openThreads.includes(p.id)" @click="toggleThread(p)">
                      <MessageCircle :size="18" aria-hidden="true" /><span class="cf-act-label">Bình luận</span>
                    </button>
                  </template>
                  <button v-else type="button" class="cf-act" :aria-expanded="openThreads.includes(p.id)" @click="toggleThread(p)">
                    <MessageCircle :size="18" aria-hidden="true" />Xem bình luận
                  </button>
                  <template v-if="isArchivedLink(p)"><span class="cf-thread-note">Chỉ xem</span></template>
                  <template v-else-if="p.own">
                    <template v-if="deletingId === p.id">
                      <span class="cf-ask">Xóa bài này?</span>
                      <button type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="change(p, 'delete')" :aria-busy="v1Board && busyId===p.id && busyAction==='delete'||undefined"><Trash :size="18" aria-hidden="true" />{{v1Board && busyId===p.id && busyAction==='delete'?'Đang xóa…':'Xóa bài'}}</button>
                      <button type="button" class="cf-act" :disabled="v1Board && !!busyId" @click="deletingId = ''">Giữ lại</button>
                    </template>
                    <template v-else>
                      <button v-if="classifiedState(p) === 'active'" type="button" class="cf-act" :disabled="!!busyId" @click="openForm(p)"><Pencil :size="18" aria-hidden="true" />Sửa</button>
                      <button v-if="classifiedState(p) === 'active'" type="button" class="cf-act" :disabled="!!busyId" @click="change(p, 'finish')" :aria-busy="v1Board && busyId===p.id && busyAction==='finish'||undefined"><Handshake :size="18" aria-hidden="true" />{{v1Board && busyId===p.id && busyAction==='finish'?'Đang kết thúc…':'Kết thúc'}}</button>
                      <button v-else type="button" class="cf-act" :disabled="!!busyId" @click="change(p, 'renew')" :aria-busy="v1Board && busyId===p.id && busyAction==='renew'||undefined"><Repeat :size="18" aria-hidden="true" />{{v1Board && busyId===p.id && busyAction==='renew'?'Đang gia hạn…':'Gia hạn 7 ngày'}}</button>
                      <button type="button" class="cf-act" :disabled="!!busyId" @click="deletingId = p.id"><Trash :size="18" aria-hidden="true" />Xóa</button>
                    </template>
                  </template>
                  <template v-else>
                    <div v-if="reportingId === p.id" class="cf-report">
                      <p class="cf-report-note">Báo cáo được gửi để xem xét. Tin chỉ ẩn với tài khoản của bạn.</p>
                      <DopSelect v-if="v1Select" class="cf-reason" :trigger-id="`cf-report-${p.id}`" label="Lý do báo cáo"
                        :model-value="reportReason" :options="CLASSIFIED_REPORT_REASONS.map(r=>({value:r,label:r}))"
                        :disabled="!!busyId" size="lg" @change="reportReason=String($event)" />
                      <label v-else class="cf-reason">Lý do báo cáo
                        <select v-model="reportReason" :disabled="!!busyId">
                          <option v-for="r in CLASSIFIED_REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
                        </select>
                      </label>
                      <button type="button" class="cf-act cf-act--danger" :disabled="!!busyId" @click="sendReport(p)" :aria-busy="v1Board && busyId===p.id && busyAction==='report'||undefined">{{v1Board && busyId===p.id && busyAction==='report'?'Đang gửi…':'Gửi báo cáo'}}</button>
                      <button type="button" class="cf-act" :disabled="v1Board && !!busyId" @click="reportingId = ''">Hủy</button>
                    </div>
                    <button v-else type="button" class="cf-act cf-act--quiet" aria-label="Báo cáo" title="Báo cáo" @click="reportingId = p.id; reportReason = CLASSIFIED_REPORT_REASONS[0]"><Flag :size="18" aria-hidden="true" /><span class="cf-act-label">Báo cáo</span></button>
                  </template>
                </div>
              </template>

              <div v-if="openThreads.includes(p.id)" class="cf-thread">
                <p v-if="linkedTarget?.postId === p.id && linkedCommentMissing" class="cf-thread-note" role="status">{{ missingClassifiedComment }}</p>
                <p v-if="!thread(p.id).loaded && !thread(p.id).error" class="cf-thread-note" role="status">{{ !online ? "Chưa tải được bình luận khi mất kết nối." : "Đang tải bình luận…" }}</p>
                <ul v-if="thread(p.id).items.length" class="cf-comments">
                  <li v-for="row in threadRows(p.id)" :id="`cf-comment-${row.c.id}`" :key="row.c.id" tabindex="-1" class="cf-comment" :class="{ 'is-reply': row.reply }">
                    <span class="cf-avatar cf-avatar--sm" :data-tone="authorTone(row.c.author)" aria-hidden="true">{{ initial(row.c.author) }}</span>
                    <div class="cf-bubble">
                      <strong>{{ row.c.own ? `${row.c.author} (bạn)` : row.c.author }}</strong>
                      <p><template v-for="(part, i) in mentionParts(row.c.body)" :key="i"><span v-if="part.mention" class="cf-mention">{{ part.text }}</span><template v-else>{{ part.text }}</template></template></p>
                      <span class="cf-cmeta">{{ classifiedAgo(row.c.created, now) }}
                        <template v-if="canReact(p)">
                          <button type="button" class="cf-link cf-clike" :class="{ 'is-on': row.c.liked && (!v1Board || commentLikePhase(row.c.id)==='idle'), 'dop-inline-action':v1Board }" :aria-pressed="v1Board && commentLikePhase(row.c.id)==='recovery'?undefined:row.c.liked" :aria-label="v1Board && commentLikeInFlight(row.c.id)?(commentLikePhase(row.c.id)==='checking'?'Đang kiểm tra lượt thích':'Đang cập nhật lượt thích'):v1Board && commentLikePhase(row.c.id)==='recovery'?'Kiểm tra lượt thích':row.c.likeCount ? `Thích, ${row.c.likeCount} lượt thích` : 'Thích'"
                            :data-phase="v1Board?commentLikePhase(row.c.id):undefined" :disabled="v1Board && (networkLocked||thread(p.id).busy||commentLikeInFlight(row.c.id))" :aria-busy="v1Board && commentLikeInFlight(row.c.id)||undefined" @click="toggleCommentLike(p, row.c)">
                            <LoaderCircle v-if="v1Board && commentLikeInFlight(row.c.id)" :size="13" aria-hidden="true" class="dop-action-icon"/>
                            <RotateCw v-else-if="v1Board && commentLikePhase(row.c.id)==='recovery'" :size="13" aria-hidden="true"/>
                            <Heart v-else :size="13" aria-hidden="true" />
                            {{ v1Board && commentLikePhase(row.c.id)==='recovery'?'Kiểm tra':row.c.likeCount ? row.c.likeCount : 'Thích' }}
                          </button>
                          <button type="button" class="cf-link" :disabled="v1Board && thread(p.id).busy" @click="startReply(p, row.c)">Trả lời</button>
                          <template v-if="row.c.own || p.own">
                            <template v-if="!v1Board && deletingCommentId === row.c.id">
                              <span class="cf-cdelete-ask">Xóa bình luận?</span>
                              <button type="button" class="cf-link cf-link--danger" :disabled="thread(p.id).busy" @click="removeComment(p, row.c)" :aria-busy="v1Board && thread(p.id).operation==='remove'||undefined">{{v1Board && thread(p.id).operation==='remove'?'Đang xóa…':'Xóa'}}</button>
                              <button type="button" class="cf-link" :disabled="thread(p.id).busy" @click="deletingCommentId = ''">Hủy</button>
                            </template>
                            <button v-else type="button" class="cf-link" :disabled="thread(p.id).busy||(v1Board && commentLikeInFlight(row.c.id))" @click="askDeleteComment(p.id, row.c.id)">Xóa</button>
                          </template>
                        </template>
                        <span v-else-if="row.c.likeCount" class="cf-clike"><Heart :size="13" aria-hidden="true" />{{ row.c.likeCount }}</span>
                      </span>
                      <V1ConfirmationDialog v-if="v1Board" :open="deletingCommentId === row.c.id" title="Xóa bình luận?" message="Bình luận và các phản hồi trực tiếp (nếu có) sẽ được gỡ khỏi bài viết."
                        confirm-label="Xóa" cancel-label="Hủy" :busy="thread(p.id).busy" :can-confirm="!networkLocked" :error="networkLocked ? networkMessage : thread(p.id).error"
                        @confirm="removeComment(p, row.c)" @cancel="deletingCommentId = ''" />
                    </div>
                  </li>
                </ul>
                <p v-else-if="thread(p.id).loaded" class="cf-thread-note">{{ canReact(p) ? 'Chưa có bình luận. Mở lời đi nào.' : 'Bài này chưa có bình luận.' }}</p>
                <p v-if="thread(p.id).error" class="cf-error" :data-feedback="v1Board && thread(p.id).error===commentLikeCheckMessage?'recovery':undefined" role="alert">{{ thread(p.id).error }}</p>
                <p v-if="thread(p.id).replyTo" class="cf-replying">
                  <Reply :size="14" aria-hidden="true" />Đang trả lời {{ thread(p.id).replyTo!.author }}
                  <button type="button" class="cf-link" aria-label="Hủy trả lời" :disabled="v1Board && thread(p.id).busy" @click="thread(p.id).replyTo = null"><X :size="14" aria-hidden="true" /></button>
                </p>
                <form v-if="canReact(p)" class="cf-reply" @focusin="keepReplyInView" @input="keepReplyInView" @submit.prevent="sendComment(p)">
                  <span class="cf-avatar cf-avatar--sm" :data-tone="redesignedBoard ? authorTone(myName) : undefined" aria-hidden="true">{{ initial(myName) }}</span>
                  <input :id="`cf-reply-${p.id}`" v-model="thread(p.id).text" :maxlength="CLASSIFIED_COMMENT_LIMIT" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="mentionOptions(p).length > 0" :aria-controls="mentionActiveId(p) ? mentionListId(p) : undefined" :aria-activedescendant="mentionActiveId(p)" @focus="mentionFocus(p, $event)" @blur="mentionBlur(p)" @beforeinput="mentionBeforeInput(p, $event)" @input="mentionInput(p, $event)" @keydown="mentionKey(p, $event)"
                    :aria-label="thread(p.id).replyTo ? `Trả lời ${thread(p.id).replyTo!.author}` : 'Viết bình luận'" :placeholder="thread(p.id).replyTo ? `Trả lời ${thread(p.id).replyTo!.author}…` : 'Viết bình luận…'" :disabled="thread(p.id).busy" />
                  <ul v-if="mentionOptions(p).length" :id="mentionListId(p)" class="cf-mentions" role="listbox" aria-label="Nhắc đồng nghiệp">
                    <li v-for="(person, i) in mentionOptions(p)" :id="mentionOptionId(p, i)" :key="person.key" role="option" :aria-selected="i === mentionIndex(p)" :class="{ 'is-on': i === mentionIndex(p) }" @mousedown.prevent @click="pickMention(p, person, ($event.currentTarget as HTMLElement).closest('form')?.querySelector('input'))">
                      <span class="cf-avatar cf-avatar--sm" :data-tone="authorTone(person.name)" aria-hidden="true">{{ initial(person.name) }}</span><span>{{ person.name }}<small v-if="person.hint" class="cf-mention-hint">{{ person.hint }}</small></span>
                    </li>
                  </ul>
                  <DopAsyncButton v-if="v1Board" type="submit" class="cf-btn cf-btn--solid cf-send" icon-only icon="none" :label="thread(p.id).operation==='send'?'Đang gửi bình luận':'Gửi bình luận'" :phase="thread(p.id).operation==='send'?'pending':'idle'" :disabled="networkLocked || thread(p.id).busy || !thread(p.id).text.trim()"><Send v-if="thread(p.id).operation!=='send'" :size="18" aria-hidden="true"/></DopAsyncButton>
                  <button v-else type="submit" class="cf-btn cf-btn--solid cf-send" :disabled="thread(p.id).busy || !thread(p.id).text.trim()" aria-label="Gửi bình luận"><Send :size="18" aria-hidden="true" /></button>
                </form>
                <p v-else class="cf-thread-note">Bài đã đóng nên không nhận thêm bình luận.</p>
              </div>
            </article>
          </li>
        </ul>
        </template>
        <button v-if="shown.length > page.length" type="button" class="cf-btn cf-more" @click="visible += PAGE">
          Xem thêm {{ Math.min(PAGE, shown.length - page.length) }} bài <span>còn {{ shown.length - page.length }}</span>
        </button>
      </div>

      <!-- Góc DOP -->
      <button type="button" class="cf-mobile-rail-toggle cf-btn" :aria-expanded="mobileRailOpen" aria-controls="cf-rail" @click="mobileRailOpen = !mobileRailOpen">
        Góc DOP <ChevronDown :size="17" aria-hidden="true" />
      </button>
      <aside id="cf-rail" v-show="railOpen || mobileRailOpen" class="cf-rail" :data-mobile-open="mobileRailOpen" aria-label="Góc DOP">
        <section v-if="stories.length" class="cf-mobile-stories cf-card" aria-label="Đồng nghiệp vừa đăng bài">
          <h2><Sparkles :size="18" aria-hidden="true" />Vừa đăng</h2>
          <div class="cf-mobile-authors">
            <button v-for="r in stories" :key="r.author" type="button" class="cf-btn" :aria-label="`Xem bài của ${r.author}`" @click="filterFromRail(() => pickAuthor(r.author))">{{ storyName(r.author) }}</button>
          </div>
        </section>
        <section v-if="topics.length" class="cf-card cf-topics">
          <h2><Flame :size="18" aria-hidden="true" />Chủ đề đang hot</h2>
          <p class="cf-hint">Hashtag được nhắc nhiều nhất. Bấm để lọc bài.</p>
          <ul class="cf-trends">
            <li v-for="t in topics.slice(0, 5)" :key="t.tag">
              <button type="button" :aria-pressed="tagFilter === t.tag" @click="filterFromRail(() => pickTag(t.tag))"><strong>#{{ t.tag }}</strong><span>{{ t.count }} bài</span></button>
            </li>
          </ul>
        </section>
        <section v-if="standings.length" class="cf-card">
          <h2><Trophy :size="18" aria-hidden="true" />Bảng vàng tuần này</h2>
          <p class="cf-hint">Đồng nghiệp sôi nổi nhất 7 ngày qua, xếp theo điểm.</p>
          <ol class="cf-board">
            <li v-for="(a, i) in standings" :key="a.author" :data-rank="i + 1">
              <span class="cf-rank" aria-hidden="true">{{ i + 1 }}</span>
              <span class="cf-avatar cf-avatar--sm" :data-tone="v1Board ? authorTone(a.author) : undefined" aria-hidden="true">{{ initial(a.author) }}</span>
              <div><strong :title="a.author">{{ classifiedShortName(a.author) }}</strong>
                <span v-if="redesignedBoard" class="cf-tally">{{ a.posts }} bài<span><Heart :size="12" aria-hidden="true" />{{ a.hearts }}<span class="commerce27-sr-only"> thích</span></span><span><MessageCircle :size="12" aria-hidden="true" />{{ a.comments }}<span class="commerce27-sr-only"> bình luận</span></span></span>
                <span v-else>{{ a.posts }} bài · {{ a.hearts }} thích · {{ a.comments }} bình luận</span>
              </div>
              <b class="cf-points">{{ a.points }}<small>điểm</small></b>
            </li>
          </ol>
          <p class="cf-rules">Mỗi bài {{ BOARD_POINTS.post }} điểm, mỗi lượt thích {{ BOARD_POINTS.like }}, mỗi bình luận nhận được {{ BOARD_POINTS.comment }}.</p>
        </section>
        <section v-if="redesignedBoard" class="cf-card cf-guide">
          <h2><ShieldCheck :size="18" aria-hidden="true" />Quy tắc bảng tin</h2>
          <ul class="cf-rules">
            <li><strong>7 ngày</strong> mỗi tin hiển thị</li>
            <li><strong>10 bài</strong> đang hiển thị tối đa</li>
            <li>Giao dịch trực tiếp với đồng nghiệp, DOP Mart không giữ tiền.</li>
            <li>Bài không phù hợp: bấm Báo cáo.</li>
          </ul>
        </section>
        <p v-else class="cf-rules">Tin hiển thị 7 ngày, tối đa 10 bài cùng lúc. Giao dịch trực tiếp với đồng nghiệp, DOP Mart không giữ tiền. Bài không phù hợp: bấm Báo cáo.</p>
      </aside>
    </div>
    <dialog ref="lightboxEl" class="cf-lightbox" aria-label="Xem ảnh" @close="onLightboxClose" @click.self="closeShot"
      @keydown.left.prevent="stepShot(-1)" @keydown.right.prevent="stepShot(1)">
      <template v-if="lightbox">
        <img :src="classifiedImageSrc(lightbox.images[lightbox.index]!)" :alt="`Ảnh ${lightbox.index + 1} của bài ${lightbox.title}`" />
        <button ref="lightboxCloseBtn" type="button" class="cf-lb-btn cf-lb-close" aria-label="Đóng ảnh" @click="closeShot"><X :size="22" aria-hidden="true" /></button>
        <template v-if="lightbox.images.length > 1">
          <button type="button" class="cf-lb-btn cf-lb-prev" aria-label="Ảnh trước" @click="stepShot(-1)"><ChevronLeft :size="26" aria-hidden="true" /></button>
          <button type="button" class="cf-lb-btn cf-lb-next" aria-label="Ảnh sau" @click="stepShot(1)"><ChevronRight :size="26" aria-hidden="true" /></button>
          <p class="cf-lb-count" role="status">{{ lightbox.index + 1 }} / {{ lightbox.images.length }}</p>
        </template>
      </template>
    </dialog>
    <V1ConfirmationDialog v-if="v1Board" :open="leaveOpen" primary-action="cancel" title="Rời trang khi chưa lưu?"
      :message="leavePrompt" tone="danger" confirm-label="Rời trang" cancel-label="Ở lại chỉnh sửa"
      @confirm="answerLeave(true)" @cancel="answerLeave(false)" />
    <dialog v-else ref="leaveDialogEl" class="cf-leave-dialog" aria-labelledby="cf-leave-title" aria-describedby="cf-leave-desc"
      @cancel.prevent="answerLeave(false)" @click.self="answerLeave(false)">
      <div class="cf-leave-panel">
        <h2 id="cf-leave-title">Rời trang khi chưa lưu?</h2>
        <p id="cf-leave-desc">{{ leavePrompt }}</p>
        <div class="cf-leave-actions">
          <button type="button" class="cf-btn purchase-btn-danger" @click="answerLeave(true)">Rời trang</button>
          <button type="button" class="cf-btn cf-btn--solid" autofocus @click="answerLeave(false)">Ở lại chỉnh sửa</button>
        </div>
      </div>
    </dialog>
    </template>
  </section>
</template>
