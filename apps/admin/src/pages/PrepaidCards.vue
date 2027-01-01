<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watchEffect, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAdminEvents } from '../composables/useAdminEvents';
import { staff, AdminRequestError, adminRequest } from '../auth';
import { money } from '../domain';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { useToast } from '../composables/useToast';
import KpiTicketCard from '../components/common/KpiTicketCard.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import PosPagination from '../components/common/PosPagination.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosSelect from '../components/common/PosSelect.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import PosStatusTag from '../components/common/PosStatusTag.vue';
import type { KpiMetricItem } from '../types/admin';
import { matchesAdminSearch } from '../utils/adminSearch';

interface Plan { id: string; name: string; faceValue: number; price: number; active: boolean }
interface Purchase {
  id: string; planId: string; name: string; faceValue: number; price: number;
  mode: 'self' | 'gift'; status: string; expiresAt?:string; createdAt: string;
  confirmedAt?: string | null; buyerName?: string | null; buyerCustomerId?: string;
  paymentReference?: string | null;
}
interface Card {
  id: string; purchaseId: string; name: string; ownerCustomerId?: string | null;
  status:string; revision:number; faceValue: number; balance: number; claimedAt?: string | null;
}
interface Entry { id: string; cardId: string; orderId?: string | null; kind: string; amount: number; balanceAfter?: number; createdAt: string }
interface Overview {
  variance?:number;
  plans: Plan[]; purchases: Purchase[]; cards: Card[]; entries: Entry[];
  summary: { cashCollected: number; faceValueIssued: number; unspent: number };
  pagination?: { page: number; pageSize: number; purchaseCount: number; cardCount: number; entryCount: number };
}
type Section = 'purchases' | 'cards' | 'plans';
const controls = {freeze:'Tạm khóa',resume:'Mở khóa',reverse:'Đảo phát hành'}
const reason=ref('')
type Modal = {kind:'control';row:Card;operation:keyof typeof controls} | { kind: 'plan' } | { kind: 'payment'; row: Purchase } | { kind: 'toggle'; row: Plan };
const sections: { id: Section; label: string; description: string }[] = [
  { id: 'purchases', label: 'Yêu cầu mua', description: 'Chỉ phát hành thẻ sau khi đã nhận đúng số tiền.' },
  { id: 'cards', label: 'Thẻ đã cấp', description: 'Theo dõi số dư và lịch sử từng thẻ; không chỉnh trực tiếp số dư.' },
  { id: 'plans', label: 'Gói thẻ', description: 'Dừng bán gói không làm mất số dư của thẻ đã mua.' },
];
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const time = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : '—';
const message = (error: unknown, fallback: string) => error instanceof AdminRequestError && error.status < 500 ? error.message : fallback;
const endpoint = (kind: 'cards'|'purchases'|'plans', id: string) => '/prepaid/' + kind + '/' + encodeURIComponent(id);
const states:Record<string,string>={CANCELLED:'Đã hủy',EXPIRED:'Hết hạn',SUSPENDED:'Tạm khóa',REVERSED:'Đã đảo phát hành'}
const purchaseLabel = (row: Purchase) => states[row.status] || (row.status === 'CONFIRMED' ? 'Đã nhận tiền' : 'Chờ nhận tiền');
const purchaseTone = (row: Purchase) => row.status === 'PENDING' || row.status === 'SUSPENDED' ? 'amber' : row.status === 'CONFIRMED' ? 'neon' : row.status === 'REVERSED' ? 'coral' : 'sky';
const cardLabel = (row: Card) => states[row.status] || (row.status === 'UNCLAIMED' ? 'Chưa nhận' : row.status === 'USED' ? 'Đã dùng hết' : 'Đang dùng');
const entryLabel = (entry: Entry) => ({ REVERSAL:'Đảo phát hành', ISSUE: 'Phát hành', DEBIT: 'Dùng cho đơn', REFUND: 'Hoàn vào thẻ' })[entry.kind] ?? 'Giao dịch';
const { showToast } = useToast();
const search = useAdminHeaderSearch();
const route = useRoute();
const router = useRouter();
const subscribeEvents = useAdminEvents();
const { setActions } = provideHeaderActions();
const section = ref<Section>('purchases');
const page = ref(1);
const entryPage = ref(1);
const entryPages = ref(1);
const purchaseFilter = ref<'all' | 'pending' | 'confirmed' | 'cancelled' | 'expired'>('all');
const heading = ref<HTMLElement|null>(null);
const snapshot = ref<Overview|null>(null);
const readError = ref('');
const reading = ref(false);
let overviewRequest: AbortController | undefined;
let detailRequest: AbortController | undefined;
const busy = ref(false);
const modal = ref<Modal|null>(null);
const modalError = ref('');
const rebuildPending = ref(false);
const reconciling = ref(false);
const editing = reactive({ name: '', faceValue: '', price: '', paymentReference: '', verified: false });
const replacePlanIds=ref<string[]>([]);
const competingPlans=computed(()=> (snapshot.value?.plans??[]).filter(p=>p.active&&p.faceValue===Number(editing.faceValue)));
watch(()=>competingPlans.value.map(p=>p.id).sort().join(','),()=>{replacePlanIds.value=[];});
const nameField = ref<HTMLInputElement|null>(null);
const faceField = ref<HTMLInputElement|null>(null);
const priceField = ref<HTMLInputElement|null>(null);
const referenceField = ref<HTMLInputElement|null>(null);
const verifiedField = ref<HTMLInputElement|null>(null);
const detail = ref<Card|null>(null);
const detailEntries = ref<Entry[]>([]);
const detailLoading = ref(false);
const detailError = ref('');
const targetError = ref('');
let applyingTarget = false;
let queuedRefresh = false;
let stopEvents: (() => void) | undefined;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let alive = true;

const sectionMeta = computed(() => sections.find(row => row.id === section.value)!);
const writable = computed(() => !!snapshot.value && !reading.value && !readError.value && !busy.value);
const metrics = computed<KpiMetricItem[]>(() => snapshot.value ? [
  { id: 'cash', code: 'THU TIỀN', tag: 'Đã đối soát', label: 'Tiền bán thẻ', value: money(snapshot.value.summary.cashCollected), delta: '', tone: 'neon' },
  { id: 'face', code: 'PHÁT HÀNH', tag: 'Mệnh giá', label: 'Mệnh giá đã cấp', value: money(snapshot.value.summary.faceValueIssued), delta: '', tone: 'sky' },
  { id: 'left', code: 'SỐ DƯ', tag: 'Còn lại', label: 'Giá trị chưa dùng', value: money(snapshot.value.summary.unspent), delta: '', tone: 'amber' },
] : []);
const purchases = computed(() => snapshot.value?.purchases ?? []);
const cards = computed(() => snapshot.value?.cards ?? []);
watch([search,purchaseFilter],(_,__,onCleanup)=>{
  if (applyingTarget) return;
  const timer=setTimeout(()=>{void reload(1)},250);
  onCleanup(()=>clearTimeout(timer));
});
const plans = computed(() => (snapshot.value?.plans ?? []).filter(row =>
  matchesAdminSearch(search.value, row.id, row.name, String(row.faceValue)),
));
const hasRows = computed(() => (section.value === 'plans' ? plans.value : section.value === 'cards' ? cards.value : purchases.value).length > 0);
const sectionCount = computed(() => {
  if (section.value === 'plans') return plans.value.length;
  return section.value === 'purchases' ? (snapshot.value?.pagination?.purchaseCount ?? purchases.value.length)
    : (snapshot.value?.pagination?.cardCount ?? cards.value.length);
});
const columnLabels = computed(() => section.value === 'purchases' ? ['Yêu cầu / khách hàng', 'Giá phải thu', 'Trạng thái / đối soát', 'Thao tác']
  : section.value === 'cards' ? ['Thông tin thẻ', 'Số dư', 'Trạng thái', 'Thao tác'] : ['Thông tin gói', 'Giá bán', 'Trạng thái', 'Thao tác']);
const totalPages = computed(() => {
  const paging = snapshot.value?.pagination;
  if (!paging || section.value === 'plans') return 1;
  return Math.max(1, Math.ceil((section.value === 'purchases' ? paging.purchaseCount : paging.cardCount) / paging.pageSize));
});
async function selectSection(value: Section, reset = false) {
  if (value === section.value && !reset) return;
  // Search belongs to the currently displayed list, not to an unrelated tab.
  // In particular a purchase notification's exact ID must never hide plans.
  section.value = value;
  applyingTarget = true;
  search.value = '';
  targetError.value = '';
  page.value = 1;
  try {
    if (route.query.purchase !== undefined) {
      const query = { ...route.query };
      delete query.purchase;
      await router.replace({ query });
    }
    await nextTick();
  } finally {
    applyingTarget = false;
  }
  await reload(1);
}
const modalTitle = computed(() => modal.value?.kind==='control'?controls[modal.value.operation]+' thẻ?' : modal.value?.kind === 'payment' ? 'Xác nhận đã nhận tiền'
  : modal.value?.kind === 'toggle' ? (modal.value.row.active ? 'Dừng bán gói thẻ?' : 'Mở bán gói thẻ?') : 'Tạo gói thẻ trả trước');

async function reload(nextPage = page.value) {
  overviewRequest?.abort();
  const request = new AbortController();
  overviewRequest = request;
  reading.value = true;
  readError.value = '';
  try {
    const data = await adminRequest<Overview>('/prepaid?page=' + nextPage + '&q='+encodeURIComponent(search.value.trim())+'&status='+purchaseFilter.value, 'GET', undefined, request.signal);
    if (overviewRequest === request) { snapshot.value = data; page.value = data.pagination?.page ?? nextPage; }
    return data;
  } catch (error) {
    if (overviewRequest === request && !request.signal.aborted) {
      readError.value = message(error, 'Không tải được sổ thẻ trả trước. Vui lòng thử lại.');
    }
    return null;
  } finally {
    if (overviewRequest === request) {
      reading.value = false;
      if (queuedRefresh) queueRefresh();
    }
  }
}

function openModal(value: Modal) {
  if (!writable.value || modal.value || detail.value) return;
  editing.name = ''; editing.faceValue = ''; editing.price = ''; replacePlanIds.value=[];
  editing.paymentReference = ''; editing.verified = false;
  modalError.value = ''; rebuildPending.value = false;
  reason.value=''; modal.value = value;
}

function closeModal() {
  if (!busy.value && !reconciling.value) modal.value = null;
}

function validation(text: string, field: HTMLInputElement | null) {
  modalError.value = text;
  void nextTick(() => field?.focus());
}

function completed(text: string) {
  busy.value = false;
  modal.value = null;
  showToast(text, 'neon');
}

// A successful HTTP status alone is not proof that this exact financial
// request was settled. Both the mutation and authoritative readback must
// identify the immutable purchase snapshot before releasing the payment lock.
function samePurchase(value: Purchase | null | undefined, row: Purchase) {
  return !!value && value.id === row.id && value.planId === row.planId &&
    value.faceValue === row.faceValue && value.price === row.price && value.mode === row.mode &&
    (!value.buyerCustomerId || !row.buyerCustomerId || value.buyerCustomerId === row.buyerCustomerId);
}
function confirmedPayment(value: Purchase, row: Purchase) {
  return samePurchase(value, row) && value.status === 'CONFIRMED' &&
    typeof value.confirmedAt === 'string' && Number.isFinite(Date.parse(value.confirmedAt)) &&
    typeof value.paymentReference === 'string' && /^[A-Z0-9][A-Z0-9/._-]{2,79}$/.test(value.paymentReference);
}
async function reconcilePurchase(row: Purchase) {
  if (reconciling.value) return;
  reconciling.value = true;
  rebuildPending.value = true;
  modalError.value = 'Chưa xác định được kết quả. Chỉ kiểm tra trạng thái, không gửi lại xác nhận.';
  try {
    const fresh = await adminRequest<Purchase>(endpoint('purchases', row.id));
    if (!samePurchase(fresh, row)) return;
    if (confirmedPayment(fresh, row)) {
      completed(fresh.paymentReference === editing.paymentReference.trim().toUpperCase()
        ? 'Đã xác nhận tiền và phát hành thẻ.' : 'Yêu cầu này đã được xác nhận. Kiểm tra lại tham chiếu trong sổ.');
      await reload();
    } else if (fresh.status === 'PENDING') {
      // Buyer and face/price do not change while the request is pending.
      rebuildPending.value = false;
      editing.verified = false;
      modalError.value = 'Yêu cầu vẫn chờ nhận tiền. Hãy đối soát lại giao dịch trước khi xác nhận.';
    }
  } catch { /* An unreadable purchase must not enable another confirmation. */ }
  finally { reconciling.value = false; }
}

async function handleConfirm() {
  const action = modal.value;
  if (!action || !writable.value || busy.value || rebuildPending.value || reconciling.value) return;
  modalError.value = '';
  let requestPath: string, method = 'POST', payload: object, success: string;
  if (action.kind==='control'){
    if(reason.value.trim().length<5){modalError.value='Nhập lý do tối thiểu 5 ký tự.';return;}
    requestPath=endpoint('cards',action.row.id)+'/control';
    payload={operation:action.operation,revision:action.row.revision,reason:reason.value.trim()};
    success='Đã cập nhật trạng thái thẻ.';
  } else if (action.kind === 'plan') {
    const name = editing.name.trim();
    const faceValue = Number(editing.faceValue);
    const price = Number(editing.price);
    if (!name) return validation('Vui lòng nhập tên gói thẻ.', nameField.value);
    if (!Number.isInteger(faceValue) || faceValue < 1 || faceValue > 10_000_000) {
      return validation('Nhập mệnh giá nguyên từ 1 đến 10.000.000 đ.', faceField.value);
    }
    if (!Number.isInteger(price) || price < 1 || price > faceValue) {
      return validation('Nhập giá bán nguyên dương không vượt mệnh giá.', priceField.value);
    }
    const currentIds=competingPlans.value.map(p=>p.id).sort();
    if(currentIds.length&&JSON.stringify(currentIds)!==JSON.stringify([...replacePlanIds.value].sort())){
      modalError.value='Xác nhận thay thế các gói cùng mệnh giá trước khi tạo.';return;
    }
    requestPath = '/prepaid/plans'; payload = { name, faceValue, price, replacePlanIds:currentIds }; success = 'Đã tạo gói thẻ.';
  } else if (action.kind === 'toggle') {
    requestPath = endpoint('plans', action.row.id); method = 'PATCH'; payload = { active: !action.row.active };
    success = action.row.active ? 'Đã dừng bán gói thẻ.' : 'Đã mở bán gói thẻ.';
  } else {
    const paymentReference = editing.paymentReference.trim().toUpperCase();
    if (!editing.verified) return validation('Xác nhận đã đối soát giao dịch trước khi phát hành thẻ.', verifiedField.value);
    if (!/^[A-Z0-9][A-Z0-9/._-]{2,79}$/.test(paymentReference)) return validation('Nhập mã tham chiếu (3–80 ký tự: chữ, số, dấu . / _ -).', referenceField.value);
    requestPath = endpoint('purchases', action.row.id) + '/confirm';
    payload = { paymentReference }; success = 'Đã xác nhận tiền và phát hành thẻ.';
  }
  busy.value = true;
  try {
    const result = await adminRequest<Purchase>(requestPath, method, payload);
    if (action.kind === 'payment' && (!confirmedPayment(result, action.row) ||
      result.paymentReference !== editing.paymentReference.trim().toUpperCase())) {
      await reconcilePurchase(action.row);
      return;
    }
    completed(success);
    if (action.kind === 'plan') await selectSection('plans', true);
    else await reload();
  } catch (error) {
    if (action.kind === 'payment' && (!(error instanceof AdminRequestError) || error.status >= 500 || error.status === 409)) {
      await reconcilePurchase(action.row);
      if (modal.value && error instanceof AdminRequestError && error.status === 409) modalError.value += ' ' + error.message;
    } else if (!(error instanceof AdminRequestError) || error.status >= 500) {
      rebuildPending.value = true;
      modalError.value = 'Không xác định được kết quả. Đóng và làm mới danh sách trước khi thử lại.';
    } else {
      modalError.value = message(error, 'Không lưu được thay đổi.');
    }
  } finally {
    busy.value = false;
  }
}

async function loadCard(row: Card, nextPage = entryPage.value) {
  detailRequest?.abort();
  const request = new AbortController();
  detailRequest = request;
  detailLoading.value = true;
  detailError.value = '';
  detailEntries.value = [];
  try {
    const response = await adminRequest<{ card: Card; entries: Entry[]; pagination?: { page: number; pageSize: number; entryCount: number } }>(endpoint('cards', row.id) + '?page=' + nextPage, 'GET', undefined, request.signal);
    if (detailRequest === request && detail.value?.id === row.id) {
      detail.value = response.card;
      detailEntries.value = response.entries;
      entryPage.value = response.pagination?.page ?? nextPage;
      entryPages.value = response.pagination ? Math.max(1, Math.ceil(response.pagination.entryCount / response.pagination.pageSize)) : 1;
    }
  } catch (error) {
    if (detailRequest === request && !request.signal.aborted) detailError.value = message(error, 'Không tải được lịch sử thẻ.');
  } finally {
    if (detailRequest === request) detailLoading.value = false;
  }
}
function showCard(row: Card) {
  detail.value = row;
  entryPage.value = 1; entryPages.value = 1;
  void loadCard(row, 1);
}
function closeCard() {
  detailRequest?.abort();
  detail.value = null;
}
watchEffect(() => {
  setActions([{ type: 'module', id: 'prepaid-plan', label: 'Tạo gói thẻ', primary: true,
    disabled: !writable.value || !!modal.value, onClick: () => openModal({ kind: 'plan' }) }]);
});
function queueRefresh() {
  if (!alive || document.visibilityState === 'hidden') return;
  queuedRefresh = true;
  if (busy.value || modal.value || reading.value || reconciling.value) return;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (!alive || busy.value || modal.value || reading.value || reconciling.value) return;
    queuedRefresh = false;
    void reload();
    if (detail.value && !detailLoading.value) void loadCard(detail.value);
  }, 150);
}
watch([busy, modal, reading, reconciling], () => { if (queuedRefresh) queueRefresh(); });
async function openTarget() {
  const id = route.query.purchase;
  targetError.value = '';
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) { void reload(); return; }
  if (modal.value || busy.value) return; // Never replace an in-progress reconciliation.
  closeCard();
  applyingTarget = true;
  section.value = 'purchases';
  purchaseFilter.value = 'all';
  search.value = id;
  await nextTick();
  applyingTarget = false;
  const data = await reload(1);
  if (!alive || route.query.purchase !== id || !data) return;
  if (!data.purchases.some(row => row.id === id)) {
    targetError.value = 'Không tìm thấy yêu cầu mua thẻ.';
    return;
  }
  await nextTick();
  const row = document.getElementById('prepaid-admin-purchase-' + id);
  row?.focus({ preventScroll: true }); row?.scrollIntoView({ block: 'nearest' });
}
watch(() => route.query.purchase, () => { if (alive && !applyingTarget) void openTarget(); });
const followTarget = () => { void openTarget(); };
onMounted(() => {
  void openTarget();
  stopEvents = subscribeEvents(event => { if (event === 'sync' || event === 'dashboard-prepaid' || event === 'dashboard-resync') queueRefresh(); });
  pollTimer = setInterval(queueRefresh, 30_000);
  document.addEventListener('visibilitychange', queueRefresh);
  window.addEventListener('focus', queueRefresh);
  window.addEventListener('dop:admin-prepaid-notification-open', followTarget);
});
onBeforeUnmount(() => {
  alive = false;
  overviewRequest?.abort(); detailRequest?.abort(); stopEvents?.();
  clearInterval(pollTimer); clearTimeout(refreshTimer);
  document.removeEventListener('visibilitychange', queueRefresh);
  window.removeEventListener('focus', queueRefresh);
  window.removeEventListener('dop:admin-prepaid-notification-open', followTarget);
});
</script>

<template>
  <div class="pos-workspace prepaid-workspace">
    <PosSkeleton v-if="reading && !snapshot" :blocks="3" aria-label="Đang tải thẻ trả trước" />
    <PosAlertBar v-if="readError" :message="snapshot ? 'Dữ liệu hiển thị là lần tải gần nhất. ' + readError : readError" tone="coral" role="alert">
      <template #actions><PosButton :disabled="reading || busy" @click="reload">Tải lại</PosButton></template>
    </PosAlertBar>
    <PosAlertBar v-if="targetError" :message="targetError" tone="coral" role="alert" />
    <template v-if="snapshot">
      <section class="prepaid-summary" aria-labelledby="prepaid-summary-title">
        <div class="prepaid-summary-head">
          <h2 id="prepaid-summary-title">Tổng quan sổ thẻ</h2>
          <span v-if="snapshot.variance != null" class="prepaid-variance" :class="{ 'prepaid-variance--warning': snapshot.variance !== 0 }">
            <span class="prepaid-variance-dot" aria-hidden="true"></span>{{ snapshot.variance ? 'Chênh lệch: ' + money(snapshot.variance) : 'Sổ số dư khớp' }}
          </span>
        </div>
        <div class="prepaid-kpis" aria-label="Sổ tổng hợp thẻ trả trước">
          <KpiTicketCard v-for="item in metrics" :key="item.id" :item="item" :interactive="false" />
        </div>
      </section>
      <section class="prepaid-panel" :aria-busy="reading || undefined" aria-labelledby="prepaid-section-title">
        <div class="prepaid-tabbar">
          <div class="prepaid-tabs" role="group" aria-label="Mục quản lý thẻ">
            <PosButton v-for="tab in sections" :key="tab.id" :aria-pressed="tab.id === section"
              :tone="tab.id === section ? 'primary' : 'ghost'" @click="selectSection(tab.id)">{{ tab.label }}</PosButton>
          </div>
          <PosButton class="prepaid-reload" :loading="reading" :disabled="busy" @click="reload">Làm mới</PosButton>
        </div>
        <div class="prepaid-panel-head">
          <div class="prepaid-panel-copy">
            <div class="prepaid-heading-line">
              <h2 id="prepaid-section-title" ref="heading" tabindex="-1">{{ sectionMeta.label }}</h2>
              <span class="prepaid-count mono">{{ sectionCount }}</span>
            </div>
            <p class="prepaid-subtitle">{{ sectionMeta.description }}</p>
          </div>
          <div v-if="section === 'purchases'" class="prepaid-filter">
            <label for="prepaid-status-filter">Trạng thái</label>
            <PosSelect id="prepaid-status-filter" v-model="purchaseFilter" :options="[
              { label: 'Tất cả', value: 'all' }, { label: 'Chờ nhận tiền', value: 'pending' }, { label: 'Đã nhận tiền', value: 'confirmed' },{label:'Đã hủy',value:'cancelled'},{label:'Hết hạn',value:'expired'},
            ]" />
          </div>
        </div>
        <PosAlertBar v-if="snapshot.variance" tone="coral" message="Sổ giao dịch lệch số dư. Cần đối soát trước khi tiếp tục."/>
        <div v-if="hasRows" class="prepaid-column-head prepaid-record" :data-columns="section" aria-hidden="true">
          <span v-for="label in columnLabels" :key="label">{{ label }}</span>
        </div>
        <p v-if="!hasRows" class="prepaid-empty">{{ search.trim() ? 'Không tìm thấy mục khớp trong danh sách.' : 'Chưa có dữ liệu trong mục này.' }}</p>
        <ul v-else-if="section === 'purchases'" class="prepaid-list">
          <li v-for="row in purchases" :id="'prepaid-admin-purchase-' + row.id" :key="row.id" class="prepaid-record" data-kind="purchase" tabindex="-1">
            <div class="prepaid-identity"><strong>{{ row.name }}</strong>
              <small>{{ row.buyerName || 'Khách hàng' }} · {{ row.mode === 'gift' ? 'Gửi tặng' : 'Mua cho mình' }}</small>
              <small class="mono prepaid-id">{{ row.id }}</small></div>
            <div class="prepaid-value"><span class="prepaid-cell-label">Giá phải thu</span><strong class="mono">{{ money(row.price) }}</strong><small>Mệnh giá {{ money(row.faceValue) }}</small></div>
            <div class="prepaid-state"><PosStatusTag :label="purchaseLabel(row)" :tone="purchaseTone(row)" /><small>{{ time(row.confirmedAt || row.createdAt) }}</small><small v-if="row.status==='PENDING' && row.expiresAt">Hạn: {{time(row.expiresAt)}}</small>
              <small v-if="row.paymentReference">Đối soát: <b class="mono prepaid-id">{{ row.paymentReference }}</b></small></div>
            <div v-if="row.status === 'PENDING'" class="prepaid-actions"><PosButton tone="amber" :disabled="!writable" :data-admin-row-focus="'prepaid-pay:' + row.id" @click="openModal({ kind: 'payment', row })">Đối soát</PosButton></div>
          </li>
        </ul>
        <ul v-else-if="section === 'cards'" class="prepaid-list">
          <li v-for="row in cards" :key="row.id" class="prepaid-record" data-kind="card">
            <div class="prepaid-identity"><strong>{{ row.name }}</strong><small class="mono prepaid-id">{{ row.id }}</small></div>
            <div class="prepaid-value"><span class="prepaid-cell-label">Số dư</span><strong class="mono">{{ money(row.balance) }}</strong><small>Mệnh giá {{ money(row.faceValue) }}</small></div>
            <div class="prepaid-state"><PosStatusTag :label="cardLabel(row)" :tone="row.status === 'ACTIVE' ? 'neon' : row.status === 'UNCLAIMED' ? 'amber' : 'sky'" /></div>
            <div class="prepaid-actions"><PosButton :data-admin-row-focus="'prepaid-card:' + row.id" @click="showCard(row)">Lịch sử</PosButton>
              <template v-if="staff?.role==='SUPER_ADMIN' && row.status!=='REVERSED'">
                <PosButton :disabled="!writable" @click="openModal({kind:'control',operation:row.status==='SUSPENDED'?'resume':'freeze',row})">{{row.status==='SUSPENDED'?'Mở khóa':'Tạm khóa'}}</PosButton>
                <PosButton v-if="row.status==='SUSPENDED' && row.balance===row.faceValue" tone="coral" :disabled="!writable" @click="openModal({kind:'control',operation:'reverse',row})">Đảo phát hành</PosButton>
              </template></div>
          </li>
        </ul>
        <ul v-else class="prepaid-list">
          <li v-for="row in plans" :key="row.id" class="prepaid-record" data-kind="plan">
            <div class="prepaid-identity"><strong>{{ row.name }}</strong><small>Mệnh giá {{ money(row.faceValue) }}</small></div>
            <div class="prepaid-value"><span class="prepaid-cell-label">Giá bán</span><strong class="mono">{{ money(row.price) }}</strong></div>
            <div class="prepaid-state"><PosStatusTag :label="row.active ? 'Đang bán' : 'Đã dừng bán'" :tone="row.active ? 'neon' : 'sky'" /></div>
            <div class="prepaid-actions"><PosButton :tone="row.active ? 'amber' : 'ghost'" :disabled="!writable" :data-admin-row-focus="'prepaid-plan:' + row.id"
              @click="openModal({ kind: 'toggle', row })">{{ row.active ? 'Dừng bán' : 'Mở bán' }}</PosButton></div>
          </li>
        </ul>
        <footer v-if="totalPages > 1" class="prepaid-pagination">
          <small>Tra cứu trên toàn bộ dữ liệu.</small>
          <PosPagination :page="page" :total-pages="totalPages" label="Phân trang thẻ trả trước"
            @update:page="next => { if (!reading && !busy) reload(next); }" />
        </footer>
      </section>
    </template>

    <PosModalSheet :is-open="!!modal" :title="modalTitle" :tone="modal?.kind === 'plan' ? 'neon' : 'amber'" :busy="busy || reconciling" width="560px" :dismiss-on-backdrop="false" compact-footer
      :fallback-focus="() => heading" @update:is-open="open => { if (!open) closeModal(); }">
      <form id="prepaid-edit-form" class="prepaid-form" novalidate @submit.prevent="handleConfirm">
        <template v-if="modal?.kind==='control'">
          <p>{{modal.row.name}} · {{modal.row.id}} · {{money(modal.row.balance)}}</p>
          <p v-if="modal.operation==='reverse'">Xóa số dư bằng bút toán đảo, không thể hoàn tác. Không tự hoàn tiền mặt. Chỉ xác nhận sau khi đối soát.</p>
          <p v-else>{{modal.operation==='freeze'?'Ngừng nhận và chi tiêu. Liên kết cũ sẽ mất hiệu lực.':'Cho phép nhận và chi tiêu trở lại.'}}</p>
          <label for="control-reason">Lý do đối soát</label>
          <input id="control-reason" class="pos-input" maxlength="250" v-model="reason" :disabled="busy"/>
        </template>
        <template v-else-if="modal?.kind === 'plan'">
          <label for="prepaid-plan-name">Tên gói</label>
          <input id="prepaid-plan-name" ref="nameField" v-model="editing.name" class="pos-input" maxlength="120" :disabled="busy" />
          <label for="prepaid-plan-face">Mệnh giá (đ)</label>
          <input id="prepaid-plan-face" ref="faceField" v-model="editing.faceValue" class="pos-input" type="number" min="1" step="1" :disabled="busy" />
          <label for="prepaid-plan-price">Giá bán (đ)</label>
          <input id="prepaid-plan-price" ref="priceField" v-model="editing.price" class="pos-input" type="number" min="1" step="1" :disabled="busy" />
          <div v-if="competingPlans.length" class="prepaid-payment-summary">
            <p>Mệnh giá này đang có gói mở bán:</p>
            <ul><li v-for="p in competingPlans" :key="p.id">{{p.name}} · {{money(p.price)}}</li></ul>
            <label><input type="checkbox" :checked="replacePlanIds.length===competingPlans.length" :disabled="busy" @change="replacePlanIds=($event.target as HTMLInputElement).checked?competingPlans.map(p=>p.id):[]"/> Dừng các gói trên và mở bán gói mới. Không thay đổi thẻ và yêu cầu đã mua.</label>
          </div>
        </template>
        <template v-else-if="modal?.kind === 'payment'">
          <section class="prepaid-payment-summary" aria-label="Thông tin yêu cầu">
            <div class="prepaid-payment-identity"><div><strong>{{ modal.row.name }}</strong><small>{{ modal.row.buyerName || 'Khách hàng' }} · {{ modal.row.mode === 'gift' ? 'Gửi tặng' : 'Mua cho mình' }}</small></div><PosStatusTag label="Chờ nhận tiền" tone="amber" /></div>
            <dl class="prepaid-payment-amounts">
              <div><dt>Thực thu tại quầy</dt><dd class="mono">{{ money(modal.row.price) }}</dd></div>
              <div><dt>Mệnh giá phát hành</dt><dd class="mono">{{ money(modal.row.faceValue) }}</dd></div>
            </dl>
            <p class="prepaid-payment-id">Mã yêu cầu <b class="mono prepaid-id">{{ modal.row.id }}</b></p>
          </section>
          <section class="prepaid-form-section" aria-labelledby="prepaid-payment-section-title">
            <h4 id="prepaid-payment-section-title">Đối soát giao dịch</h4>
            <label for="prepaid-payment-ref">Mã tham chiếu giao dịch</label>
            <input id="prepaid-payment-ref" ref="referenceField" v-model="editing.paymentReference" class="pos-input" maxlength="80" autocomplete="off" :disabled="busy" aria-describedby="prepaid-payment-hint" placeholder="Nhập mã đối soát đã nhận tiền" />
            <p id="prepaid-payment-hint" class="prepaid-hint">Mỗi giao dịch chỉ được dùng cho một yêu cầu. Mã đối soát chỉ dùng trong sổ thu tiền, không phải mã nhận quà.</p>
            <label class="prepaid-verify"><input ref="verifiedField" v-model="editing.verified" type="checkbox" :disabled="busy" /> Tôi đã đối soát đúng yêu cầu và số tiền thực nhận.</label>
          </section>
          <div v-if="modal.row.mode === 'gift'" class="prepaid-gift-hint"><b>Sau khi phát hành</b><p>Người mua nhận mã hoặc liên kết nhận quà trong ví thẻ của mình để gửi đồng nghiệp. Admin không gửi mã đối soát để nhận quà.</p></div>
        </template>
        <template v-else-if="modal?.kind === 'toggle'">
          <p><b>{{ modal.row.name }}</b> · {{ money(modal.row.faceValue) }}</p>
          <p v-if="modal.row.active">Khách không mua được gói này nữa. Các thẻ đã mua và số dư hiện có không đổi.</p>
          <p v-else>Khách có thể mua lại gói này với giá {{ money(modal.row.price) }}.</p>
        </template>
        <PosError v-if="modalError" :message="modalError" />
        <PosButton class="prepaid-reconcile-retry" v-if="rebuildPending && modal?.kind === 'payment'" :disabled="reading || busy || reconciling" @click="reconcilePurchase(modal.row)">Kiểm tra lại trạng thái</PosButton>
      </form>
      <template #footer>
        <PosButton :disabled="busy || reconciling" @click="closeModal">Hủy</PosButton>
        <PosButton type="submit" form="prepaid-edit-form" :tone="modal?.kind === 'plan' ? 'primary' : 'amber'" :loading="busy"
          :disabled="!writable || rebuildPending">{{ modal?.kind === 'payment' ? 'Xác nhận và phát hành' : modal?.kind === 'plan' ? 'Tạo gói' : 'Xác nhận' }}</PosButton>
      </template>
    </PosModalSheet>

    <PosRightPanel :is-open="!!detail" title="Lịch sử thẻ" width="520px" tone="sky" @update:is-open="open => { if (!open) closeCard(); }">
      <template #body>
        <div v-if="detail" class="prepaid-detail">
          <PosPanelHead :title="detail.name" :subtitle="detail.id" :tag-label="cardLabel(detail)" tag-tone="sky" />
          <dl class="prepaid-amounts">
            <div><dt>Mệnh giá</dt><dd>{{ money(detail.faceValue) }}</dd></div>
            <div><dt>Số dư khả dụng</dt><dd>{{ detail.status === 'UNCLAIMED' ? 'Chưa nhận thẻ' : money(detail.balance) }}</dd></div>
            <div><dt>Ngày nhận</dt><dd>{{ time(detail.claimedAt) }}</dd></div>
          </dl>
          <PosSkeleton v-if="detailLoading" aria-label="Đang tải giao dịch" />
          <template v-else-if="detailError">
            <PosError :message="detailError" /><PosButton class="prepaid-reconcile-retry" @click="loadCard(detail)">Tải lại lịch sử</PosButton>
          </template>
          <ul v-else-if="detailEntries.length" class="prepaid-ledger" aria-label="Giao dịch đã ghi">
            <li v-for="entry in detailEntries" :key="entry.id">
              <div class="prepaid-ledger-copy"><strong>{{ entryLabel(entry) }}</strong><small><RouterLink v-if="entry.orderId" :to="{ path: '/orders', query: { order: entry.orderId } }" :aria-label="'Mở đơn ' + entry.orderId" class="prepaid-order-link">#{{ entry.orderId.slice(-8) }}</RouterLink><span v-if="entry.orderId"> · </span>{{ time(entry.createdAt) }}</small></div>
              <div class="prepaid-ledger-amount"><b class="mono">{{ entry.amount > 0 ? '+' : '' }}{{ money(entry.amount) }}</b><small v-if="entry.balanceAfter != null">Còn {{ money(entry.balanceAfter) }}</small></div>
            </li>
          </ul>
          <p v-else class="prepaid-empty">Chưa có giao dịch.</p>
          <PosPagination v-if="entryPages > 1 && !detailLoading && !detailError" class="prepaid-pagination"
            :page="entryPage" :total-pages="entryPages" label="Phân trang lịch sử thẻ"
            @update:page="next => { if (detail) loadCard(detail, next); }" />
        </div>
      </template>
    </PosRightPanel>
  </div>
</template>

<style scoped>
.prepaid-workspace { display: grid; align-content: start; gap: 16px; min-width: 0; width:100%; }
.prepaid-summary { display:grid; gap:9px; min-width:0; }
.prepaid-summary-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 12px; }
.prepaid-summary-head h2 { margin:0; font-size:var(--fs-sm); font-weight:800; color:var(--text-sub); }
.prepaid-variance { display:inline-flex; align-items:center; gap:6px; color:var(--neon); font-size:var(--fs-xs); }
.prepaid-variance--warning { color:var(--coral); }
.prepaid-variance-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex:none; }
.prepaid-kpis { display: grid; gap: 12px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.prepaid-kpis :deep(.receipt-ticket) { padding:14px 16px; min-height:0; }
.prepaid-kpis :deep(.kpi-foot) { display:none; }
.prepaid-kpis :deep(.kpi-val) { margin:6px 0 0; }
.prepaid-panel { min-width: 0; border: 1px solid var(--line-crisp); border-radius: 12px; background: var(--surface-pos); overflow:clip; }
.prepaid-tabbar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px 16px; padding:12px 18px; border-bottom:1px solid var(--line-crisp); }
.prepaid-tabs { display:flex; min-width:0; align-items:center; flex-wrap:wrap; gap:6px; }
.prepaid-tabs .pos-btn { border-style:solid; }
.prepaid-tabs .pos-btn--ghost { border-color:transparent; }
.prepaid-reload { margin-inline-start:auto; }
.prepaid-panel-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding:18px 18px 16px; }
.prepaid-panel-copy { min-width:0; flex:1 1 260px; }
.prepaid-heading-line { display:flex; align-items:center; gap:8px; }
.prepaid-panel h2 { margin: 0 0 3px; font-size: var(--fs-lg); color: var(--text-ink); font-weight:800; }
.prepaid-count { display:inline-flex; align-items:center; flex:none; border-radius:6px; background:var(--surface-elev); border:1px solid var(--line-crisp); padding:2px 7px; font-weight:700; color:var(--text-sub); font-size:var(--fs-xs); }
.prepaid-subtitle, .prepaid-empty { margin: 0; color: var(--text-sub); font-size: var(--fs-xs); line-height:1.55; }
.prepaid-subtitle { max-width:64ch; }
.prepaid-empty { padding:24px 18px; text-align:center; border-top:1px solid var(--line-crisp); }
.prepaid-panel > :deep(.pos-alert) { margin: 0 18px 12px; }
.prepaid-filter { display:flex; align-items:center; gap:8px; color:var(--text-sub); font-size:var(--fs-xs); }
.prepaid-filter select { min-width:0; }
.prepaid-list, .prepaid-ledger { margin:0; padding:0; list-style:none; }
.prepaid-record { display:grid; grid-template-columns: minmax(0,1.2fr) minmax(0,.72fr) minmax(0,1fr) minmax(112px,.47fr); align-items:center; gap:16px; padding:14px 18px; border-top:1px solid var(--line-crisp); color:var(--text-ink); font-size:var(--fs-sm); min-width:0; }
.prepaid-record[data-kind="card"], .prepaid-column-head[data-columns="cards"] { grid-template-columns:minmax(0,1.1fr) minmax(0,.75fr) minmax(0,.72fr) minmax(210px,1fr); }
.prepaid-column-head { border-top:none; background:var(--surface-elev); font-size:var(--fs-2xs); color:var(--text-sub); font-weight:800; letter-spacing:.045em; text-transform:uppercase; padding-block:10px; }
.prepaid-column-head > :last-child { text-align:end; }
.prepaid-record > div { min-width:0; overflow-wrap:anywhere; }
.prepaid-identity > strong { font-size:var(--fs-sm); font-weight:800; }
.prepaid-value > strong { color:var(--text-ink); font-size:var(--fs-md); font-weight:800; line-height:1.3; display:block; }
.prepaid-record small, .prepaid-ledger small, .prepaid-cell-label { display:block; margin-top:4px; font-size:var(--fs-xs); color:var(--text-sub); line-height:1.35; }
.prepaid-cell-label { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap; margin-top:0; }
.prepaid-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:6px; }
.prepaid-actions .pos-btn { flex:0 1 auto; max-width:100%; white-space:normal; }
.prepaid-record:focus-visible { outline:2px solid var(--sky); outline-offset:-2px; }
.prepaid-list .prepaid-record:hover { background:color-mix(in srgb, var(--surface-elev) 38%, transparent); }
.prepaid-pagination { display:flex; gap:8px; justify-content:space-between; align-items:center; flex-wrap:wrap; margin:0; padding:12px 18px; border-top:1px solid var(--line-crisp); color:var(--text-sub); }
.prepaid-id, .prepaid-order-link { overflow-wrap:anywhere; }
.prepaid-form { display:grid; gap:12px; color:var(--text-sub); font-size:var(--fs-sm); }
.prepaid-form p { margin:0; line-height:1.5; }
.prepaid-form label { font-weight:700; }
.prepaid-form .pos-input {
  width:100%; min-width:0; min-height:40px; box-sizing:border-box; padding:9px 11px;
  border:1px solid var(--line-bright); border-radius:var(--radius-md);
  background:var(--bg-pos); color:var(--text-ink); color-scheme:dark;
  font:600 var(--fs-sm)/1.35 var(--font-sans);
}
.prepaid-form .pos-input:focus-visible { outline:2px solid var(--amber); outline-offset:2px; }
.prepaid-payment-summary { background:var(--surface-elev); border:1px solid var(--line-crisp); border-radius:10px; padding:14px; display:grid; gap:12px; }
.prepaid-payment-identity { display:flex; align-items:flex-start; justify-content:space-between; gap:8px; flex-wrap:wrap; }
.prepaid-payment-identity > div { min-width:0; }
.prepaid-payment-identity strong { display:block; color:var(--text-ink); font-size:var(--fs-lg); }
.prepaid-payment-identity small { display:block; color:var(--text-sub); margin-top:3px; }
.prepaid-payment-amounts { display:grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap:12px; margin:0; }
.prepaid-payment-amounts > div { min-width:0; }
.prepaid-payment-amounts > :last-child { border-left:1px solid var(--line-crisp); padding-inline-start:12px; }
.prepaid-payment-amounts dt { font-size:var(--fs-xs); font-weight:600; color:var(--text-sub); }
.prepaid-payment-amounts dd { margin:4px 0 0; font-weight:800; font-size:clamp(18px, 4.8vw, 25px); color:var(--amber); line-height:1.2; overflow-wrap:anywhere; }
.prepaid-payment-amounts > :last-child dd { color:var(--text-ink); font-size:clamp(17px,4.3vw,22px); }
.prepaid-payment-id { border-top:1px solid var(--line-crisp); padding-top:8px; font-size:var(--fs-xs); }
.prepaid-payment-id b { color:var(--text-ink); }
.prepaid-form-section { display:grid; gap:8px; min-width:0; }
.prepaid-form-section h4 { margin:0; color:var(--text-ink); font-size:var(--fs-md); }
.prepaid-hint, .prepaid-gift-hint p { font-size:var(--fs-xs); }
.prepaid-verify { display:flex; align-items:flex-start; gap:9px; min-height:36px; border:1px solid var(--line-crisp); padding:10px; border-radius:8px; color:var(--text-ink); font-size:var(--fs-sm); cursor:pointer; }
.prepaid-verify input { width:18px; height:18px; flex:none; margin:1px 0; accent-color:var(--neon); }
.prepaid-gift-hint { padding:10px 12px; border-left:3px solid var(--sky); border-radius:6px; background:var(--sky-soft); }
.prepaid-gift-hint b { color:var(--sky); display:block; margin-bottom:3px; font-size:var(--fs-xs); }
.prepaid-reconcile-retry { justify-self:start; width:auto; max-width:100%; }
.prepaid-detail, .prepaid-amounts, .prepaid-ledger { min-width:0; }
.prepaid-detail { display:grid; gap:12px; padding:12px; }
.prepaid-amounts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:0; background:var(--surface-elev); border:1px solid var(--line-crisp); border-radius:10px; padding:12px; }
.prepaid-amounts dt { color:var(--text-sub); font-size:var(--fs-xs); }
.prepaid-amounts dd { margin:3px 0 0; color:var(--text-ink); font-weight:700; overflow-wrap:anywhere; }
.prepaid-ledger li { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:12px; border-top:1px solid var(--line-crisp); padding:12px 0; color:var(--text-ink); font-size:var(--fs-sm); }
.prepaid-ledger-amount { text-align:end; flex:none; }
.prepaid-ledger-copy { min-width:0; overflow-wrap:anywhere; }
.prepaid-order-link { color:var(--sky); font-size:var(--fs-xs); display:inline-block; padding-block:3px; white-space:nowrap; }
@media (max-width:1100px) {
  .prepaid-column-head { display:none; }
  .prepaid-list .prepaid-record { grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:10px 14px; }
  .prepaid-value { text-align:end; }
  .prepaid-cell-label { position:static; width:auto; height:auto; clip-path:none; overflow:visible; white-space:normal; }
  .prepaid-state { align-self:start; }
  .prepaid-actions { align-self:end; }
}
@media (max-width:860px) {
  .prepaid-workspace { gap:12px; }
  .prepaid-kpis { gap:8px; }
  .prepaid-kpis :deep(.kpi-code) { font-size:var(--fs-2xs); }
  .prepaid-tabbar, .prepaid-panel-head, .prepaid-record, .prepaid-pagination { padding-inline:12px; }
  .prepaid-record .pos-btn, .prepaid-tabbar .pos-btn, .prepaid-filter select, .prepaid-verify { min-height:44px; }
  .prepaid-form .pos-input { min-height:44px; font-size:16px; }
  .prepaid-filter select { font-size:var(--fs-sm); }
}
@media (max-width:540px) {
  .prepaid-summary-head h2 { font-size:var(--fs-sm); }
  .prepaid-kpis { grid-template-columns:minmax(0,1fr); gap:0; border:1px solid var(--line-crisp); border-radius:10px; overflow:hidden; }
  .prepaid-kpis :deep(.receipt-ticket) { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:3px 12px; align-items:center; padding:10px 12px; border:0; border-radius:0; min-width:0; }
  .prepaid-kpis :deep(.receipt-ticket + .receipt-ticket) { border-top:1px solid var(--line-crisp); }
  .prepaid-kpis :deep(.kpi-code) { grid-column:1; grid-row:2; margin:0; }
  .prepaid-kpis :deep(.kpi-code > :first-child) { display:none; }
  .prepaid-kpis :deep(.kpi-label) { grid-column:1; grid-row:1; font-size:var(--fs-xs); }
  .prepaid-kpis :deep(.kpi-val) { grid-column:2; grid-row:1 / span 2; margin:0; text-align:right; font-size:var(--fs-lg); }
  .prepaid-tabbar { padding-block:8px; gap:6px; }
  .prepaid-tabs { gap:4px; }
  .prepaid-tabs .pos-btn, .prepaid-reload { padding-inline:9px; }
  .prepaid-panel-head { padding-block:12px; gap:8px; }
  .prepaid-panel-copy { flex-basis:100%; }
  .prepaid-filter { flex-wrap:wrap; }
  .prepaid-record { padding-block:12px; }
  .prepaid-actions { gap:5px; }
  .prepaid-actions .pos-btn { padding-inline:10px; }
  .prepaid-payment-summary { padding:10px; gap:9px; }
  .prepaid-payment-id { overflow-wrap:anywhere; }
}
</style>
