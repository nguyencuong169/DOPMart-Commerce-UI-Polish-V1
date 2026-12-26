<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosSelect from '../components/common/PosSelect.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { vietnamPeriod, isPeriodKey, type PeriodKey } from '../composables/periodFilter';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { useConfirmDialog } from '../composables/useConfirmDialog';
import { moduleActionTrigger, provideHeaderActions } from '../composables/useHeaderActions';
import { adminRequest, AdminRequestError, staff } from '../auth';
import { money } from '../domain';
import { receiptPricePreview } from '../utils/receiptPricePreview';
import { useAdmin } from '../store';
import PosPagination from '../components/common/PosPagination.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import { baseSaleUnit } from '../utils/baseSaleUnit';

const { confirmOpen, confirmTitle, confirmMessage, confirmTone, askConfirm, finishConfirm } = useConfirmDialog();
const catalog = useAdmin();
const route = useRoute();
const router = useRouter();
const searchQuery = useAdminHeaderSearch();
const quickPeriod = ref<PeriodKey | 'all'>('month');
const queryText = computed(() => searchQuery.value.trim().slice(0, 200));


type Line = { productId: string; quantity: number; unitCost: number; multiplier: number; unitName: string };
type EnteredPrice = number | '';
type DraftLine = Omit<Line, 'unitCost' | 'quantity'> & {
  key: number;
  unitCost: EnteredPrice;
  quantity: number | '';
  typedPrices: Map<string, EnteredPrice>;
};
type Receipt = {
  id: string;
  reference: string;
  supplierName: string;
  notes: string;
  status: string;
  createdAt: string;
  confirmedAt?: string | null;
  items: Array<Omit<Line, 'unitName'> & { unitName: string | null; product?: { name: string; unit: string } }>;
};

let nextLineKey = 0;
function newLine(): DraftLine {
  return {
    key: nextLineKey++,
    productId: '',
    quantity: 1,
    unitCost: '',
    multiplier: 1,
    unitName: '',
    typedPrices: new Map(),
  };
}

type ReceiptPage = { rows: Receipt[]; total: number; page: number; pageSize: number; totalPages: number };
const receiptPage = ref<ReceiptPage | null>(null);
const rows = computed(() => receiptPage.value?.rows ?? []);
const receiptListHeading = ref<HTMLHeadingElement | null>(null);
let listRequest = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
const pendingCheck = ref<{ id: string; reference: string } | null>(null);
const checking = ref(false);

const selectedReceipt = ref<Receipt | null>(null);
const editingDraft = ref<Receipt | null>(null);
const correcting = ref(false);
const correctionSupplier = ref('');
const correctionNotes = ref('');
const correctionReason = ref('');
const correctionPrices = ref<Record<string, EnteredPrice>>({});
const correctionError = ref('');
type CorrectionMode = 'CURRENT_ONLY' | 'INVOICE_CORRECTION';
type CorrectionImpact = {
  productId:string; oldUnitCost:number; newUnitCost:number; oldCost:number; newCost:number;
  oldRetail:number|null; newRetail:number|null; stockQuantity:number; reservedQuantity:number;
  invoiceDelta:string; inventoryDelta:string; soldQuantity:number|null; orderCount:number|null;
  potentialCogsAdjustment:string|null; blockedReason:string|null;
};
type CostPreview = {mode:CorrectionMode; token:string; eligible:boolean; items:CorrectionImpact[];
  cogsAdjustment:string|null; profitAdjustment:string|null};
type CorrectionPayload = {expected:Receipt; supplierName:string; notes:string; reason:string; mode:CorrectionMode; items:{productId:string;unitCost:EnteredPrice}[]};
const correctionMode = ref<CorrectionMode>('CURRENT_ONLY');
const correctionModes = [
  {value:'CURRENT_ONLY',label:'Cập nhật giá vốn hiện hành'},
  {value:'INVOICE_CORRECTION',label:'Hiệu chỉnh giá nhập sai'},
];
const review = ref<{preview:CostPreview;payload:CorrectionPayload}|null>(null);
const reviewBusy = ref(false);
const reviewOpen = computed(()=>!!review.value);
type Adjustment = {id:string; amount:string; previousCost:string; correctedCost:string; createdAt:string;
  orderItem:{orderId:string;productId:string;quantity:number;unitMultiplier:number};reason:string;staffName:string|null};
const history = ref<Adjustment[]>([]);
const historyError = ref('');
const historyBusy = ref(false);
let historyRequest = 0;
function signedAmount(value:string|null) {
  if(value===null)return 'Chưa đối soát';
  const amount=BigInt(value);
  return (amount>0n?'+':'')+receiptAmountFormat.format(amount);
}
function impactProduct(id:string) {
  return selectedReceipt.value?.items.find(line=>line.productId===id)?.product?.name || id;
}

const canCorrect = computed(() => ['SUPER_ADMIN','STORE_MANAGER'].includes(staff.value?.role ?? ''));
const correctedTotal = computed(() => selectedReceipt.value?.items.reduce((sum, l) => {
  const price = correctionPrices.value[l.productId];
  return sum + (typeof price === 'number' && Number.isSafeInteger(price) && price >= 0 ? BigInt(price) * BigInt(l.quantity) : 0n);
}, 0n) ?? 0n);
async function closeReceipt() {
  if (saving.value || confirmOpen.value || reviewBusy.value || reviewOpen.value) return;
  if (correcting.value && !await askConfirm('Bỏ điều chỉnh chưa lưu?', 'Phiếu nhập và giá vốn đã lưu không thay đổi.', 'amber')) return;
  correcting.value = false;
  correctionError.value = '';
  selectedReceipt.value = null;
  if(route.query.receipt)void router.replace({query:{...route.query,receipt:undefined}});
}
async function cancelCorrection() {
  if (saving.value || reviewBusy.value || reviewOpen.value) return;
  correcting.value = false;
  correctionError.value = '';
  await nextTick();
  document.getElementById('receipt-correct-action')?.focus();
}
function startCorrection() {
  const r = selectedReceipt.value;
  if (!r || !canCorrect.value || saving.value) return;
  correctionSupplier.value = r.supplierName;
  correctionNotes.value = r.notes;
  correctionReason.value = '';
  correctionMode.value = 'CURRENT_ONLY';
  correctionPrices.value = Object.fromEntries(r.items.map(l => [l.productId, l.unitCost]));
  correctionError.value = '';
  correcting.value = true;
  void nextTick(() => document.getElementById('receipt-correction-supplier')?.focus());
}
async function previewCorrection() {
  const r = selectedReceipt.value;
  if (!r || saving.value || reviewBusy.value || reviewOpen.value || !correcting.value || !canCorrect.value) return;
  if (!correctionSupplier.value.trim() || !correctionReason.value.trim() || r.items.some(l => {
    const price = correctionPrices.value[l.productId];
    return typeof price !== 'number' || !Number.isSafeInteger(price) || price < 0 || price > 2147483647;
  })) {
    correctionError.value = 'Kiểm tra nhà cung cấp, lý do và giá nhập từng dòng.';
    return;
  }
  const payload:CorrectionPayload = {
    expected:JSON.parse(JSON.stringify(r)), supplierName:correctionSupplier.value, notes:correctionNotes.value,
    reason:correctionReason.value, mode:correctionMode.value,
    items:r.items.map(l=>({productId:l.productId,unitCost:correctionPrices.value[l.productId]})),
  };
  correctionError.value='';
  reviewBusy.value=true;
  try {
    const preview=await adminRequest<CostPreview>('/inventory/receipts/'+encodeURIComponent(r.id)+'/cost-preview','POST',payload);
    if (selectedReceipt.value?.id===r.id && correcting.value) review.value={preview,payload};
  } catch(e) {
    correctionError.value=e instanceof Error?e.message:'Không xem được tác động. Hãy thử lại.';
  } finally { reviewBusy.value=false; }
}
async function closeReview() {
  if(saving.value)return;
  review.value=null;
  await nextTick();
  document.getElementById('receipt-impact-action')?.focus();
}
async function saveCorrection() {
  const snapshot=review.value;
  if (!snapshot || saving.value || !correcting.value || !canCorrect.value) return;
  if(snapshot.preview.mode==='INVOICE_CORRECTION'&&!snapshot.preview.eligible)return;
  const r=snapshot.payload.expected;
  saving.value=true;
  correctionError.value='';
  message.value='';
  try {
    const updated=await adminRequest<Receipt>('/inventory/receipts/'+encodeURIComponent(r.id)+'/cost','PATCH',{
      ...snapshot.payload,previewToken:snapshot.preview.token,
    });
    review.value=null;
    selectedReceipt.value=updated;
    correcting.value=false;
    message.value='Đã điều chỉnh phiếu '+updated.reference+'. Số lượng tồn kho không đổi.';
    await Promise.all([load(),loadReceiptCatalog()]);
  } catch(e) {
    review.value=null;
    correctionError.value=(e instanceof Error?e.message:'Không lưu được điều chỉnh')+
      ' Nếu chưa rõ kết quả, đóng và mở lại phiếu để đối chiếu.';
  } finally {
    saving.value=false;
    await nextTick();
    document.getElementById(correcting.value?'receipt-impact-action':'receipt-correct-action')?.focus();
  }
}
async function loadAdjustmentHistory(id:string|null) {
  const request=++historyRequest;
  history.value=[]; historyError.value=''; historyBusy.value=false;
  if(!id||!canCorrect.value)return;
  historyBusy.value=true;
  try {
    const result=await adminRequest<Adjustment[]>('/inventory/receipts/'+encodeURIComponent(id)+'/cost-adjustments');
    if(request===historyRequest)history.value=result;
  } catch(e) {
    if(request===historyRequest)historyError.value=e instanceof Error?e.message:'Không tải được lịch sử điều chỉnh.';
  } finally {if(request===historyRequest)historyBusy.value=false;}
}
watch([()=>selectedReceipt.value?.id,()=>selectedReceipt.value?.status,correcting,canCorrect],
  ([id,status,editing])=>{void loadAdjustmentHistory(id&&status==='CONFIRMED'&&!editing?id:null)});

const busy = ref(true);
const saving = ref(false);
const loadError = ref('');
const catalogError = ref('');
const catalogBusy = ref(false);
const actionError = ref('');
const message = ref('');
const formOpen = ref(false);
const formHeading = ref<HTMLHeadingElement | null>(null);
const createButton = ref<HTMLButtonElement | null>(null);
const reference = ref('');
const supplierName = ref('');
const notes = ref('');
const lines = ref<DraftLine[]>([newLine()]);
const total = computed(() => lines.value.reduce((sum, l) => sum + (l.quantity || 0) * (l.unitCost || 0), 0));
const hasUnsavedDraft = computed(() => !!(
  reference.value || supplierName.value || notes.value || lines.value.length > 1 || lines.value.some(l => l.productId)
));
const dateLabel = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});
function receiptDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(+date) ? dateLabel.format(date) : '—';
}
const receiptAmountFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
function lineTotal(line: Receipt['items'][number]) {
  return BigInt(line.quantity) * BigInt(line.unitCost);
}
function persistedUnit(line: Receipt['items'][number]) {
  if (line.unitName?.trim()) return line.unitName;
  // Old receipts may not store the purchase unit; don't present today's catalog as a historical snapshot.
  return line.multiplier === 1 ? 'đơn vị cơ sở' : 'đơn vị nhập';
}
const selectedReceiptTotal = computed(() =>
  selectedReceipt.value?.items.reduce((sum, line) => sum + lineTotal(line), 0n) ?? 0n,
);
const emptyMessage = computed(() => {
  if (queryText.value) return 'Không có phiếu nhập khớp với từ khóa và thời gian đã chọn.';
  return quickPeriod.value === 'all' ? 'Chưa có phiếu nhập kho.' : 'Không có phiếu nhập trong thời gian đã chọn.';
});
const receiptRange = computed(() => {
  const result = receiptPage.value;
  if (!result?.rows.length) return '0 phiếu';
  const first = (result.page - 1) * result.pageSize + 1;
  const last = first + result.rows.length - 1;
  return `${first === last ? first : first + '–' + last} / ${result.total} phiếu`;
});

function getProductUnits(productId: string) {
  const p = catalog.products.find(x => x.id === productId);
  if (!p) return [];
  const base = baseSaleUnit(p);
  return p.units?.length ? p.units : base ? [base] : [];
}
function purchaseChoices(line: DraftLine) {
  const units = getProductUnits(line.productId);
  if (line.productId && !units.some(u => u.name === line.unitName && u.multiplier === line.multiplier)) {
    return [{name:line.unitName,multiplier:line.multiplier}, ...units.filter(u => u.name !== line.unitName)];
  }
  return units;
}
function preferredPurchaseUnit(productId: string) {
  const p = catalog.products.find(product => product.id === productId);
  if (!p) return undefined;
  return baseSaleUnit(p) ?? getProductUnits(productId)[0];
}

function priceKey(productId: string, unitName: string, multiplier: number) {
  return JSON.stringify([productId, unitName, multiplier]);
}

function rememberPrice(line: DraftLine, event: Event) {
  const input = event.target as HTMLInputElement;
  const price = input.value === '' ? '' : input.valueAsNumber;
  line.unitCost = price;
  if (line.productId) line.typedPrices.set(priceKey(line.productId, line.unitName, line.multiplier), price);
}

async function changePurchaseChoice(line: DraftLine, event: Event, field: 'productId' | 'unitName') {
  const select = event.target as HTMLSelectElement;
  const requested = select.value;
  const previous = line[field];
  if (requested === previous) return;
  // Keep the native control, preview and draft on the old selection until the user confirms.
  select.value = previous;
  if (confirmOpen.value || saving.value) return;

  const productChanged = field === 'productId';
  const productId = productChanged ? requested : line.productId;
  const product = catalog.products.find(p => p.id === productId);
  const units = getProductUnits(productId);
  const unit = productChanged
    ? preferredPurchaseUnit(productId)
    : units.find(u => u.name === requested);
  if (productId && (!product || !unit)) return;

  const unitName = unit?.name || '';
  const multiplier = unit?.multiplier || 1;
  const oldKey = priceKey(line.productId, line.unitName, line.multiplier);
  const nextKey = priceKey(productId, unitName, multiplier);
  const previousPrice = line.typedPrices.get(nextKey);
  const suggestedPrice = product?.costKnown && (product.costPrice ?? 0) > 0
    ? (product.costPrice ?? 0) * multiplier
    : '';
  const nextPrice = previousPrice ?? suggestedPrice;

  if (line.typedPrices.has(oldKey)) {
    const price = line.unitCost === '' ? 'Ô giá đang để trống' : `Giá ${money(line.unitCost)}/${line.unitName}`;
    const newPrice = !productId ? 'Giá sẽ để trống khi bỏ chọn sản phẩm.'
      : nextPrice === '' ? `Nhập giá riêng cho ${unitName}.`
      : previousPrice !== undefined ? `Giá đã nhập cho ${unitName}: ${money(nextPrice)}.`
      : `Giá gợi ý cho ${unitName}: ${money(nextPrice)}.`;
    const accepted = await askConfirm(
      productChanged ? 'Đổi sản phẩm nhập?' : 'Đổi đơn vị nhập?',
      `${price} được giữ cho lựa chọn cũ. ${newPrice} Số lượng không đổi.`,
      'amber',
    );
    if (!accepted) return;
  }

  line.productId = productId;
  line.unitName = unitName;
  line.multiplier = multiplier;
  line.unitCost = nextPrice;
}

function linePricePreview(line: DraftLine) {
  const p = catalog.products.find(x => x.id === line.productId);
  if (!p || typeof line.quantity !== 'number' || !Number.isSafeInteger(line.quantity) || line.quantity < 1 ||
    typeof line.unitCost !== 'number' || !Number.isSafeInteger(line.unitCost) || line.unitCost < 0) return null;
  return receiptPricePreview({ ...p, hasBaseSalePrice: baseSaleUnit(p) !== null }, line.quantity, line.unitCost, line.multiplier);
}
const linePreviews = computed(() => lines.value.map(linePricePreview));

async function load(page = receiptPage.value?.page ?? 1) {
  clearTimeout(searchTimer);
  const request = ++listRequest;
  const params = new URLSearchParams({ q: queryText.value, page: String(page) });
  if (quickPeriod.value !== 'all') {
    const { from, to } = vietnamPeriod(quickPeriod.value);
    params.set('from', from);
    params.set('to', to);
  }
  busy.value = true;
  loadError.value = '';
  try {
    const result = await adminRequest<ReceiptPage>('/inventory/receipts/worklist?' + params);
    if (request === listRequest) receiptPage.value = result;
  } catch {
    if (request === listRequest) loadError.value = 'Không tải được dữ liệu phiếu nhập. Hãy thử làm mới.';
  } finally {
    if (request === listRequest) busy.value = false;
  }
}

watch([queryText, quickPeriod], ([q], [previous]) => {
  clearTimeout(searchTimer);
  listRequest++;
  receiptPage.value = null;
  loadError.value = '';
  busy.value = true;
  if (q !== previous) searchTimer = setTimeout(() => { void load(1); }, 180);
  else void load(1);
});

async function changeReceiptPage(page: number) {
  if (busy.value || saving.value || checking.value) return;
  await load(page);
  await nextTick();
  receiptListHeading.value?.focus({ preventScroll: true });
}
async function loadReceiptCatalog() {
  if (catalogBusy.value) return;
  catalogBusy.value = true;
  catalogError.value = '';
  try {
    await catalog.load();
    prefillLinkedSku();
  } catch {
    catalogError.value = 'Không tải được danh sách sản phẩm và quy cách. Hãy thử lại trước khi lập phiếu.';
  } finally {
    catalogBusy.value = false;
  }
}

async function editDraft(row: Receipt) {
  if (row.status !== 'DRAFT' || saving.value || hasUnsavedDraft.value || catalogBusy.value || catalogError.value) return;
  saving.value = true;
  actionError.value = '';
  try {
    const current = await adminRequest<Receipt>('/inventory/receipts/' + encodeURIComponent(row.id));
    if (current.status !== 'DRAFT') {
      selectedReceipt.value = current;
      await load();
      return;
    }
    editingDraft.value = current;
    reference.value = current.reference;
    supplierName.value = current.supplierName;
    notes.value = current.notes;
    lines.value = current.items.map(item => ({
      ...newLine(), productId: item.productId, quantity: item.quantity, unitCost: item.unitCost,
      multiplier: item.multiplier, unitName: item.unitName ?? '',
      typedPrices: new Map([[priceKey(item.productId, item.unitName ?? '', item.multiplier), item.unitCost]]),
    }));
    selectedReceipt.value = null;
    await openForm();
    await nextTick(); formHeading.value?.focus();
  } catch(e) { actionError.value = e instanceof Error ? e.message : 'Không tải được phiếu.'; }
  finally { saving.value = false; }
}

async function openForm() {
  formOpen.value = true;
  prefillLinkedSku();
  actionError.value = '';
  message.value = '';
  await nextTick();
  formHeading.value?.focus();
}

async function openList() {
  if (editingDraft.value && !saving.value) {
    if (!await askConfirm('Bỏ thay đổi phiếu nháp?', 'Phiếu đã lưu trước đó vẫn được giữ nguyên.', 'amber')) return;
    editingDraft.value = null;
    reference.value = ''; supplierName.value = ''; notes.value = ''; lines.value = [newLine()];
  }
  formOpen.value = false;
  actionError.value = '';
  if (route.query.create === '1') {
    await router.replace({ query: { ...route.query, create: undefined, sku: undefined } });
  }
  await nextTick();
  await nextTick();
  (createButton.value ??
    moduleActionTrigger('create-receipt') ??
    receiptListHeading.value)?.focus({ preventScroll: true });
}
function prefillLinkedSku() {
  const sku = route.query.sku;
  if (!formOpen.value || route.query.create !== '1' || typeof sku !== 'string' || hasUnsavedDraft.value) return;
  const product = catalog.products.find(p => p.active && p.id === sku);
  if (!product) return;
  const unit = preferredPurchaseUnit(product.id);
  if (!unit) return;
  const line = lines.value[0];
  if (!line) return;
  line.productId = product.id;
  line.unitName = unit.name;
  line.multiplier = unit.multiplier;
  line.unitCost = product.costKnown && (product.costPrice ?? 0) > 0
    ? (product.costPrice ?? 0) * unit.multiplier : '';
}

function addLine() { lines.value.push(newLine()); }
function removeLine(i: number) { if (lines.value.length > 1) lines.value.splice(i, 1); }

async function saveDraft() {
  if (saving.value || confirmOpen.value || catalogError.value || catalogBusy.value) return;
  message.value = '';
  if (!reference.value.trim() || !supplierName.value.trim() || lines.value.some(l =>
    !l.productId || typeof l.quantity !== 'number' || !Number.isSafeInteger(l.quantity) || l.quantity < 1 || l.quantity > 1000000 ||
    typeof l.unitCost !== 'number' || !Number.isSafeInteger(l.unitCost) || l.unitCost < 0 || l.unitCost > 2147483647)) {
    actionError.value = 'Kiểm tra mã phiếu, nhà cung cấp, số lượng và giá nhập.';
    return;
  }
  saving.value = true;
  actionError.value = '';
  try {
    const items = lines.value.map(({ productId, quantity, unitCost, multiplier, unitName }) => ({
      productId, quantity, unitCost, multiplier, unitName,
    }));
    const savedReference = reference.value.trim();
    const isEdit = editingDraft.value;
    await adminRequest(isEdit ? '/inventory/receipts/' + encodeURIComponent(isEdit.id) : '/inventory/receipts', isEdit ? 'PATCH' : 'POST', {
      ...(isEdit ? {expected:isEdit} : {}),
      reference: savedReference, supplierName: supplierName.value, notes: notes.value, items,
    });
    editingDraft.value = null;
    reference.value = '';
    supplierName.value = '';
    notes.value = '';
    lines.value = [newLine()];
    message.value = `Đã lưu phiếu nháp ${savedReference}. Tồn kho và giá bán chưa thay đổi.`;
    await openList();
    await load(1);
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Không lưu được phiếu';
  } finally {
    saving.value = false;
  }
}

function applyReceiptState(receipt: Pick<Receipt, 'id' | 'status' | 'confirmedAt'>) {
  const row = rows.value.find(r => r.id === receipt.id);
  if (row) {
    row.status = receipt.status;
    row.confirmedAt = receipt.confirmedAt;
  }
  if (selectedReceipt.value?.id === receipt.id) {
    selectedReceipt.value.status = receipt.status;
    selectedReceipt.value.confirmedAt = receipt.confirmedAt;
  }
}

async function checkReceiptState(target: { id: string; reference: string }, originalError?: unknown) {
  if (checking.value) return;
  checking.value = true;
  pendingCheck.value = target;
  actionError.value = '';
  try {
    const current = await adminRequest<Receipt>('/inventory/receipts/' + encodeURIComponent(target.id));
    if (current.id !== target.id || !['DRAFT', 'CONFIRMED'].includes(current.status)) throw new Error('Trạng thái phiếu không hợp lệ');
    const i = rows.value.findIndex(r => r.id === current.id);
    if (i >= 0 && receiptPage.value) receiptPage.value.rows[i] = current;
    if (selectedReceipt.value?.id === current.id) selectedReceipt.value = current;
    pendingCheck.value = null;
    if (current.status === 'CONFIRMED') {
      message.value = `Đã đối chiếu: phiếu ${current.reference} đã ghi kho. Không cần xác nhận lại.`;
      await Promise.all([load(), loadReceiptCatalog()]);
    } else {
      actionError.value = originalError instanceof AdminRequestError && originalError.status === 409
        ? originalError.message
        : `Máy chủ đang hiển thị phiếu ${current.reference} là Nháp. Hãy kiểm tra trước khi xác nhận lại.`;
    }
  } catch {
    // Leave confirmation disabled until a read establishes the actual state.
    // Never use the confirm endpoint just to check an unclear outcome.
    actionError.value = '';
  } finally {
    checking.value = false;
    await nextTick();
    if (!pendingCheck.value && document.activeElement === document.body) receiptListHeading.value?.focus({ preventScroll: true });
  }
}

async function confirmReceipt(row: Receipt) {
  if (saving.value || checking.value || pendingCheck.value || row.status !== 'DRAFT' || !await askConfirm(
    'Xác nhận nhập kho',
    `Xác nhận phiếu ${row.reference}? Tồn kho sẽ tăng theo phiếu. Giá vốn và giá bán chỉ được tính lại khi đủ dữ liệu.`,
    'neon',
  ) || saving.value) return;
  saving.value = true;
  actionError.value = '';
  message.value = '';
  try {
    const receipt = await adminRequest<Receipt>('/inventory/receipts/' + encodeURIComponent(row.id) + '/confirm', 'POST', { expected: row });
    applyReceiptState(receipt);
    message.value = `Đã xác nhận phiếu ${row.reference} và ghi nhận vào tồn kho.`;
    await Promise.all([load(), loadReceiptCatalog()]);
  } catch (e) {
    if (e instanceof AdminRequestError && [400,401,403,404].includes(e.status)) {
      actionError.value = e.message;
    } else {
      await checkReceiptState({ id: row.id, reference: row.reference }, e);
    }
  } finally {
    saving.value = false;
    await nextTick();
    if (document.activeElement === document.body) receiptListHeading.value?.focus({ preventScroll: true });
  }
}

watch(() => route.query.create, create => {
  if (create === '1' && !formOpen.value) void openForm();
}, { immediate: true });
let linkedReceiptRequest=0;
watch(()=>route.query.receipt,async id=>{
  const request=++linkedReceiptRequest;
  if(typeof id!=='string'||!id||id.length>200||hasUnsavedDraft.value||correcting.value||saving.value)return;
  try {const receipt=await adminRequest<Receipt>('/inventory/receipts/'+encodeURIComponent(id));
    if(request!==linkedReceiptRequest||formOpen.value||correcting.value||saving.value)return;
    selectedReceipt.value=receipt;
  }catch{if(request===linkedReceiptRequest)actionError.value='Không tìm thấy phiếu nhập được liên kết.';}
},{immediate:true});
onMounted(() => { void Promise.all([load(), loadReceiptCatalog()]); });
onUnmounted(() => { listRequest++; linkedReceiptRequest++; clearTimeout(searchTimer); });
const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions(formOpen.value ? [] : [
  { type: 'period-group', periods: [
    { label: 'Hôm nay', value: 'today' }, { label: '7 ngày', value: 'week' }, { label: 'Tháng này', value: 'month' }, { label: 'Tất cả thời gian', value: 'all' },
  ], activeValue: quickPeriod.value, onChange: v => { if (v === 'all' || isPeriodKey(v)) quickPeriod.value = v; } },
  { type: 'button', label: busy.value ? 'Đang tải…' : '↻ Làm mới', variant: 'filter',
    disabled: busy.value || saving.value || checking.value, onClick: () => {
      if (pendingCheck.value) void checkReceiptState(pendingCheck.value);
      else void Promise.all([load(), loadReceiptCatalog()]);
    } },
  ...(!hasUnsavedDraft.value ? [{
    type: 'module' as const,
    id: 'create-receipt',
    label: 'Tạo phiếu',
    primary: true,
    onClick: () => { void openForm(); },
  }] : []),
]));
</script>
<template>
  <div class="pos-workspace pos-simple-page receipts-page">
    <PosError :message="loadError || actionError" tone="coral" />
    <p v-if="message" role="status" class="receipt-message">{{ message }}</p>
    <PosAlertBar v-if="pendingCheck" tone="amber" role="status"
      :message="checking ? `Đang đọc lại phiếu ${pendingCheck.reference}…` : `Chưa xác minh được phiếu ${pendingCheck.reference}. Chưa gửi lại lệnh xác nhận.`">
      <template #actions>
        <PosButton :loading="checking" :disabled="saving" @click="checkReceiptState(pendingCheck)">Đọc lại trạng thái</PosButton>
      </template>
    </PosAlertBar>

    <section v-if="!formOpen" class="receipt-ticket pos-data-panel" aria-labelledby="receipt-list-title">
      <div class="panel-head">
        <div>
          <h2 ref="receiptListHeading" tabindex="-1" id="receipt-list-title">Danh sách phiếu nhập</h2>
          <p aria-live="polite">{{ busy ? 'Đang tải…' : loadError && !receiptPage ? 'Chưa có dữ liệu' : receiptRange }} · Theo ngày tạo</p>
          <p v-if="hasUnsavedDraft" class="receipt-pending">Còn phiếu đang nhập, chưa lưu.</p>
        </div>
        <button v-if="hasUnsavedDraft" ref="createButton" type="button" class="pos-btn pos-btn--neon receipt-create-btn" @click="openForm">
          Tiếp tục lập phiếu
        </button>
      </div>

      <PosSkeleton v-if="busy && !rows.length" :lines="2" :blocks="1" />
      <template v-else-if="!loadError || rows.length">
        <PosPagination v-if="receiptPage && receiptPage.totalPages > 1" :page="receiptPage.page" :total-pages="receiptPage.totalPages"
          label="Phân trang phiếu nhập" @update:page="changeReceiptPage" />
        <div class="pos-table-wrap">
          <table class="pos-table">
            <thead>
              <tr>
                <th scope="col">Mã phiếu</th>
                <th scope="col">Nhà cung cấp</th>
                <th scope="col">Số dòng</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Ngày tạo</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.id">
                <td class="mono">{{ r.reference }}</td>
                <td>{{ r.supplierName }}</td>
                <td class="mono">{{ r.items.length }}</td>
                <td><span class="tag-pos" :class="r.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">{{ pendingCheck?.id === r.id ? 'Chờ đối chiếu' : r.status === 'CONFIRMED' ? 'Đã ghi kho' : 'Nháp' }}</span></td>
                <td class="mono"><time :datetime="r.createdAt">{{ receiptDate(r.createdAt) }}</time></td>
                <td>
                  <div class="receipt-row-actions">
                    <button type="button" class="act-btn act-btn--ghost" :aria-label="'Xem phiếu ' + r.reference" :data-admin-row-focus="`receipt:view:${r.id}`" @click="selectedReceipt = r">Xem phiếu</button>
                    <button v-if="r.status === 'DRAFT'" type="button" class="act-btn act-btn--go" :disabled="busy || saving || checking || !!pendingCheck || !!loadError" @click="confirmReceipt(r)">Xác nhận nhập</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!rows.length"><td colspan="6" class="pos-empty-cell">{{ emptyMessage }}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="pos-mobile-list" aria-label="Danh sách phiếu nhập kho">
          <div v-if="!rows.length" class="pos-mobile-empty">{{ emptyMessage }}</div>
          <article v-for="r in rows" :key="'m-' + r.id" class="pos-mobile-card" :class="r.status === 'CONFIRMED' ? '' : 'pos-mobile-card--amber'">
            <div class="pos-mobile-card-head">
              <div>
                <div class="pos-mobile-card-title mono">{{ r.reference }}</div>
                <div class="pos-mobile-card-sub">{{ r.supplierName }}</div>
              </div>
              <span class="tag-pos" :class="r.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">{{ pendingCheck?.id === r.id ? 'Chờ đối chiếu' : r.status === 'CONFIRMED' ? 'Đã ghi kho' : 'Nháp' }}</span>
            </div>
            <div class="pos-mobile-card-meta">
              <div class="pos-mobile-card-kv"><span>Số dòng SKU</span><b class="mono">{{ r.items.length }} dòng</b></div>
              <div class="pos-mobile-card-kv"><span>Ngày tạo</span><b class="mono"><time :datetime="r.createdAt">{{ receiptDate(r.createdAt) }}</time></b></div>
            </div>
            <div class="pos-mobile-card-actions">
              <PosButton :aria-label="'Xem phiếu ' + r.reference" :data-admin-row-focus="`receipt:view:${r.id}`" @click="selectedReceipt = r">Xem phiếu</PosButton>
              <PosButton v-if="r.status === 'DRAFT'" tone="primary" :disabled="busy || saving || checking || !!pendingCheck || !!loadError" @click="confirmReceipt(r)">Xác nhận nhập</PosButton>
            </div>
          </article>
        </div>
      </template>
    </section>

    <section v-else class="receipt-ticket pos-data-panel receipt-form-panel" aria-labelledby="receipt-form-title">
      <div class="panel-head">
        <div>
          <h2 id="receipt-form-title" ref="formHeading" tabindex="-1">{{ editingDraft ? 'Sửa phiếu nhập kho' : 'Tạo phiếu nhập kho' }}</h2>
          <p>Lưu nháp không thay đổi tồn kho. Chỉ xác nhận mới ghi nhận nhập kho.</p>
        </div>
        <button type="button" class="pos-btn pos-btn--ghost receipt-back-btn" :disabled="saving" @click="openList">← Danh sách phiếu</button>
      </div>
      <PosError :message="catalogError" tone="coral" />
      <p v-if="catalogBusy" class="receipt-detail-muted" role="status">Đang tải sản phẩm và quy cách…</p>
      <PosButton v-if="catalogError" @click="loadReceiptCatalog">Tải lại sản phẩm</PosButton>
      <form class="pos-admin-form" @submit.prevent="saveDraft">
        <label class="pos-admin-field">
          <span>Mã phiếu</span>
          <input v-model="reference" required maxlength="80" placeholder="PN-2026-001" :disabled="saving" />
        </label>
        <label class="pos-admin-field">
          <span>Nhà cung cấp</span>
          <input v-model="supplierName" required maxlength="160" placeholder="Tên nhà cung cấp" :disabled="saving" />
        </label>
        <div class="receipt-lines">
          <div v-for="(line, i) in lines" :key="line.key" class="receipt-line" :class="{ 'has-unit': purchaseChoices(line).length > 1 }">
            <label>
              <span>Sản phẩm</span>
              <select :value="line.productId" required :disabled="saving" @change="changePurchaseChoice(line, $event, 'productId')">
                <option value="">Chọn SKU</option>
                <option v-for="p in catalog.products" :key="p.id" :value="p.id">{{ p.id }} — {{ p.name }}</option>
              </select>
            </label>
            <label v-if="purchaseChoices(line).length > 1" class="receipt-unit">
              <span>Đơn vị nhập</span>
              <select :value="line.unitName" :disabled="saving" @change="changePurchaseChoice(line, $event, 'unitName')">
                <option v-for="u in purchaseChoices(line)" :key="u.name" :value="u.name">{{ u.name || 'Đơn vị trên phiếu' }} (x{{ u.multiplier }})</option>
              </select>
            </label>
            <label>
              <span>Số lượng{{ line.unitName ? ' (' + line.unitName + ')' : '' }}</span>
              <input v-model.number="line.quantity" type="number" min="1" max="1000000" step="1" required :disabled="saving" />
            </label>
            <label>
              <span>Giá nhập/{{ line.unitName || 'đơn vị' }}</span>
              <input :value="line.unitCost" type="number" min="0" max="2147483647" step="1" required placeholder="Nhập giá" :disabled="saving || !line.productId" @input="rememberPrice(line, $event)" />
            </label>
            <button type="button" class="pos-btn receipt-line-del" @click="removeLine(i)" :disabled="saving || lines.length === 1">Xóa</button>
            <div v-if="linePreviews[i]" class="receipt-line-preview mono">
              <span v-if="linePreviews[i]!.mult > 1">
                Quy đổi: <b>{{ line.quantity }} {{ line.unitName }} = {{ linePreviews[i]!.baseAddedQty }} đơn vị cơ sở</b> (~{{ money(linePreviews[i]!.baseAddedCost) }}/đơn vị cơ sở) ·
              </span>
              <template v-if="linePreviews[i]!.nextCost === null">
                Chưa xác định giá vốn tồn cũ. Giá vốn bình quân và giá bán giữ nguyên.
              </template>
              <template v-else>
                Giá vốn BQ dự kiến: <b>{{ money(linePreviews[i]!.nextCost!) }}</b> ·
                <template v-if="linePreviews[i]!.nextPrice !== null">
                  Giá bán cơ sở dự kiến (115%): <b>{{ money(linePreviews[i]!.nextPrice!) }}</b> · Không đổi giá quy cách lớn.
                </template>
                <template v-else>Giá bán giữ nguyên.</template>
              </template>
            </div>
          </div>
        </div>
        <button type="button" class="pos-btn receipt-add-btn" :disabled="saving" @click="addLine">+ Thêm sản phẩm</button>
        <label class="pos-admin-field pos-admin-field--wide">
          <span>Ghi chú</span>
          <input v-model="notes" maxlength="1000" placeholder="Số hóa đơn, ghi chú giao nhận..." :disabled="saving" />
        </label>
        <div class="pos-admin-form-actions receipt-form-actions">
          <div class="receipt-form-total">
            <span>Tạm tính</span>
            <strong class="receipt-total mono">{{ money(total) }}</strong>
          </div>
          <button class="pos-btn pos-btn--neon" type="submit" :disabled="saving || catalogBusy || !!catalogError">{{ saving ? 'Đang lưu…' : 'Lưu phiếu nháp' }}</button>
        </div>
      </form>
    </section>
  </div>


  <PosRightPanel
    :is-open="!!selectedReceipt"
    :title="selectedReceipt ? (correcting ? 'Điều chỉnh phiếu ' : 'Phiếu nhập ') + selectedReceipt.reference : 'Phiếu nhập kho'"
    tone="sky"
    width="620px"
    :busy="saving || confirmOpen || reviewBusy || reviewOpen"
    @update:is-open="!$event && closeReceipt()"
  >
    <template #body>
      <template v-if="selectedReceipt && correcting">
        <PosError :message="correctionError" tone="coral" />
        <p class="receipt-detail-muted">Chỉ sửa giá nhập và thông tin phiếu. Số lượng, quy cách và đơn hàng gốc được giữ nguyên.</p>
        <label class="pos-admin-field"><span>Nghiệp vụ điều chỉnh</span>
          <PosSelect :model-value="correctionMode" :options="correctionModes" aria-label="Nghiệp vụ điều chỉnh" :disabled="saving || reviewBusy" @update:model-value="correctionMode = $event as CorrectionMode" />
          <small class="receipt-detail-muted">{{ correctionMode==='CURRENT_ONLY' ? 'Đổi giá vốn tồn kho và giá bán cơ sở. Giữ nguyên lợi nhuận đã ghi nhận.' : 'Đối soát hàng đã giao và ghi thêm chênh lệch vào giá vốn theo kỳ bán. Đơn gốc không đổi.' }}</small>
        </label>
        <label class="pos-admin-field"><span>Nhà cung cấp</span><input id="receipt-correction-supplier" v-model="correctionSupplier" maxlength="160" :disabled="saving || reviewBusy" /></label>
        <ul class="receipt-detail-lines">
          <li v-for="line in selectedReceipt.items" :key="line.productId">
            <div class="receipt-detail-item"><strong>{{ line.product?.name || line.productId }}</strong><small class="mono">{{ line.quantity }} {{ persistedUnit(line) }} · {{ money(line.unitCost) }}/đơn vị</small></div>
            <label class="pos-admin-field"><span>Giá nhập mới/{{ persistedUnit(line) }}</span>
              <input v-model.number="correctionPrices[line.productId]" type="number" min="0" max="2147483647" step="1" required :disabled="saving || reviewBusy" />
            </label>
          </li>
        </ul>
        <dl class="receipt-detail-facts receipt-correction-total">
          <div><dt>Tổng giá nhập cũ</dt><dd class="mono">{{ receiptAmountFormat.format(selectedReceiptTotal) }}</dd></div>
          <div><dt>Tổng giá nhập mới</dt><dd class="mono">{{ receiptAmountFormat.format(correctedTotal) }}</dd></div>
        </dl>
        <label class="pos-admin-field"><span>Ghi chú phiếu</span><input v-model="correctionNotes" maxlength="1000" :disabled="saving || reviewBusy" /></label>
        <label class="pos-admin-field"><span>Lý do điều chỉnh (bắt buộc)</span><input v-model="correctionReason" maxlength="200" required placeholder="Ví dụ: nhập nhầm đơn giá trên hóa đơn" :disabled="saving || reviewBusy" /></label>
      </template>
      <template v-else-if="selectedReceipt">
        <div class="receipt-detail-state">
          <span class="tag-pos" :class="selectedReceipt.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">
            {{ pendingCheck?.id === selectedReceipt.id ? 'Chờ đối chiếu' : selectedReceipt.status === 'CONFIRMED' ? 'Đã ghi kho' : 'Phiếu nháp · Chưa ghi kho' }}
          </span>
          <span>{{ selectedReceipt.items.length }} dòng hàng</span>
        </div>
        <dl class="receipt-detail-facts">
          <div><dt>Nhà cung cấp</dt><dd>{{ selectedReceipt.supplierName }}</dd></div>
          <div><dt>Ngày tạo</dt><dd><time :datetime="selectedReceipt.createdAt">{{ receiptDate(selectedReceipt.createdAt) }}</time></dd></div>
          <div v-if="selectedReceipt.status === 'CONFIRMED'">
            <dt>Ngày ghi kho</dt>
            <dd>
              <time v-if="selectedReceipt.confirmedAt" :datetime="selectedReceipt.confirmedAt">{{ receiptDate(selectedReceipt.confirmedAt) }}</time>
              <span v-else>Không ghi nhận thời điểm</span>
            </dd>
          </div>
          <div v-if="selectedReceipt.notes" class="receipt-detail-note"><dt>Ghi chú</dt><dd>{{ selectedReceipt.notes }}</dd></div>
        </dl>
        <div v-if="selectedReceipt.items.length" class="receipt-detail-total">
          <span>Tổng giá nhập</span>
          <strong class="mono">{{ receiptAmountFormat.format(selectedReceiptTotal) }}</strong>
        </div>
        <h4 class="receipt-detail-heading">Chi tiết hàng nhập</h4>
        <p v-if="!selectedReceipt.items.length" class="receipt-detail-muted">Phiếu không có dòng hàng.</p>
        <ul v-else class="receipt-detail-lines">
          <li v-for="line in selectedReceipt.items" :key="line.productId">
            <div class="receipt-detail-item">
              <strong>{{ line.product?.name || line.productId }}</strong>
              <small class="mono">{{ line.productId }}</small>
            </div>
            <dl class="receipt-detail-facts receipt-line-facts">
              <div>
                <dt>Số lượng nhập</dt><dd>{{ line.quantity }} {{ persistedUnit(line) }}</dd>
                <small v-if="line.multiplier > 1">{{ line.quantity * line.multiplier }} đơn vị cơ sở (×{{ line.multiplier }})</small>
              </div>
              <div><dt>Giá nhập/đơn vị</dt><dd class="mono">{{ money(line.unitCost) }}</dd></div>
              <div><dt>Thành tiền</dt><dd class="mono">{{ receiptAmountFormat.format(lineTotal(line)) }}</dd></div>
            </dl>
          </li>
        </ul>
        <template v-if="selectedReceipt.status==='CONFIRMED' && canCorrect">
          <h3 class="receipt-detail-heading">Điều chỉnh giá vốn hàng bán</h3>
          <PosSkeleton v-if="historyBusy" />
          <PosError :message="historyError" tone="coral" />
          <p v-if="!historyBusy && !historyError && !history.length" class="receipt-detail-muted">Chưa có bút toán hiệu chỉnh hàng đã bán.</p>
          <ul v-if="history.length" class="receipt-detail-lines">
            <li v-for="entry in history" :key="entry.id">
              <div class="receipt-detail-item"><strong>{{ impactProduct(entry.orderItem.productId) }}</strong><b class="mono">{{ signedAmount(entry.amount) }}</b></div>
              <small class="receipt-detail-muted">Đơn {{ entry.orderItem.orderId }} · {{ receiptDate(entry.createdAt) }}</small>
              <p v-if="entry.reason" class="receipt-detail-muted">{{ entry.reason }}<span v-if="entry.staffName"> · {{ entry.staffName }}</span></p>
              <p class="receipt-detail-muted">{{ receiptAmountFormat.format(BigInt(entry.previousCost)) }} → {{ receiptAmountFormat.format(BigInt(entry.correctedCost)) }} · {{ entry.orderItem.quantity * entry.orderItem.unitMultiplier }} đơn vị cơ sở</p>
            </li>
          </ul>
          <p v-if="history.length===200" class="receipt-detail-muted">Hiển thị 200 dòng gần nhất.</p>
        </template>
      </template>
    </template>
    <template #foot>
      <template v-if="correcting">
        <PosButton :disabled="saving || reviewBusy" @click="cancelCorrection">Hủy điều chỉnh</PosButton>
        <PosButton tone="primary" id="receipt-impact-action" :loading="reviewBusy" :disabled="saving" @click="previewCorrection">Xem tác động</PosButton>
      </template>
      <template v-else>
        <PosButton :disabled="saving" @click="closeReceipt">Đóng phiếu</PosButton>
        <PosButton v-if="selectedReceipt?.status === 'DRAFT'" tone="primary" :disabled="saving || hasUnsavedDraft || catalogBusy || !!catalogError || !!pendingCheck" @click="editDraft(selectedReceipt)">Sửa phiếu</PosButton>
        <PosButton v-if="selectedReceipt?.status === 'CONFIRMED' && canCorrect" id="receipt-correct-action" tone="primary" :disabled="saving || !!pendingCheck" @click="startCorrection">Điều chỉnh giá nhập</PosButton>
      </template>
    </template>
  </PosRightPanel>

  <PosModalSheet :is-open="reviewOpen" :busy="saving" title="Xác nhận tác động điều chỉnh" tone="amber" width="620px" @update:is-open="!$event && closeReview()">
    <template #body>
      <template v-if="review">
        <p class="pos-confirm-desc">{{ review.preview.mode==='CURRENT_ONLY' ? 'Giữ nguyên giá vốn và lợi nhuận đơn cũ.' : 'Ghi chênh lệch giá vốn vào kỳ ghi nhận đơn đã giao. Không sửa hóa đơn bán hàng gốc.' }}</p>
        <dl class="receipt-detail-facts">
          <div><dt>Điều chỉnh giá vốn đã bán</dt><dd class="mono">{{ signedAmount(review.preview.cogsAdjustment) }}</dd></div>
          <div><dt>Tác động lợi nhuận gộp</dt><dd class="mono">{{ signedAmount(review.preview.profitAdjustment) }}</dd></div>
        </dl>
        <p v-if="!review.preview.items.length" class="receipt-detail-muted">Không đổi giá nhập, chỉ cập nhật thông tin phiếu.</p>
        <ul class="receipt-detail-lines">
          <li v-for="impact in review.preview.items" :key="impact.productId">
            <div class="receipt-detail-item"><strong>{{ impactProduct(impact.productId) }}</strong></div>
            <dl class="receipt-detail-facts receipt-line-facts">
              <div><dt>Giá nhập</dt><dd>{{ money(impact.oldUnitCost) }} → {{ money(impact.newUnitCost) }}</dd></div>
              <div><dt>Giá vốn cơ sở</dt><dd>{{ money(impact.oldCost) }} → {{ money(impact.newCost) }}</dd></div>
              <div><dt>Giá bán cơ sở</dt><dd>{{ impact.oldRetail===null ? 'Chưa có' : money(impact.oldRetail) }} → {{ impact.newRetail===null ? 'Chưa có' : money(impact.newRetail) }}</dd></div>
              <div><dt>Tồn / giữ hàng</dt><dd>{{ impact.stockQuantity }} / {{ impact.reservedQuantity }}</dd></div>
              <div><dt>Đã giao (đv cơ sở)</dt><dd>{{ impact.soldQuantity ?? 'Chưa đối soát' }}<small v-if="impact.orderCount!==null"> · {{ impact.orderCount }} đơn</small></dd></div>
              <div><dt>Chênh lệch hóa đơn</dt><dd>{{ signedAmount(impact.invoiceDelta) }}</dd></div>
              <div><dt>Giá trị tồn kho</dt><dd>{{ signedAmount(impact.inventoryDelta) }}</dd></div>
              <div><dt>Giá vốn đã bán nếu hiệu chỉnh</dt><dd>{{ signedAmount(impact.potentialCogsAdjustment) }}</dd></div>
            </dl>
            <p v-if="impact.blockedReason" class="receipt-detail-muted receipt-detail-warning">{{ impact.blockedReason }}</p>
          </li>
        </ul>
        <p class="receipt-detail-muted">Số lượng tồn kho và doanh thu không đổi. Chênh lệch có thể gồm làm tròn giá vốn bình quân.</p>
      </template>
    </template>
    <template #footer>
      <PosButton :disabled="saving" @click="closeReview">Quay lại</PosButton>
      <PosButton tone="amber" :loading="saving" :disabled="!review || (review.preview.mode==='INVOICE_CORRECTION' && !review.preview.eligible)" @click="saveCorrection">Xác nhận lưu</PosButton>
    </template>
  </PosModalSheet>
  <PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)">
    <template #body><p class="pos-confirm-desc">{{ confirmMessage }}</p></template>
  </PosModalSheet>
</template>
<style scoped>
.receipt-row-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.receipt-detail-state{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;color:var(--text-sub);font-size:var(--fs-xs)}
.receipt-detail-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0;padding:10px 12px;background:var(--surface-elev);border:1px dashed var(--line-crisp);border-radius:8px}
.receipt-detail-facts dt,.receipt-detail-facts small,.receipt-detail-item small,.receipt-detail-muted{color:var(--text-sub);font-size:var(--fs-xs)}
.receipt-detail-facts dd{margin:2px 0 0;color:var(--text-ink);font-size:var(--fs-sm);font-weight:700;overflow-wrap:anywhere}
.receipt-detail-note{grid-column:1/-1}
.receipt-correction-total dd:last-child{overflow-wrap:anywhere}
.receipt-correction-total div:last-child dd{color:var(--neon)}
.receipt-detail-warning{color:var(--amber);margin-top:8px}
.receipt-detail-heading{margin:4px 0 0;font-size:var(--fs-sm)}
.receipt-detail-lines{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.receipt-detail-lines li{padding:10px 12px;border:1px dashed var(--line-crisp);border-radius:8px}
.receipt-detail-item{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;margin-bottom:8px;overflow-wrap:anywhere}
.receipt-line-facts{grid-template-columns:repeat(3,minmax(0,1fr));padding:0;background:transparent;border:0}
.receipt-detail-total{display:flex;justify-content:space-between;gap:8px;padding:9px 0;border-top:1px dashed var(--line-crisp)}
.receipt-detail-total strong{color:var(--neon);overflow-wrap:anywhere}
@media(max-width:480px){.receipt-line-facts{grid-template-columns:repeat(2,minmax(0,1fr))}}
.receipt-message{padding:10px 12px;border-left:3px solid var(--neon);background:var(--surface-elev);color:var(--text-ink);border-radius:8px;font-size:var(--fs-xs);font-weight:700}
.receipt-total{color:var(--neon);font-size:var(--fs-md);font-weight:800;white-space:nowrap;flex-shrink:0}
.receipt-lines{grid-column:1/-1;display:flex;flex-direction:column;gap:10px;width:100%;min-width:0}
.receipt-line{display:grid;grid-template-columns:minmax(180px,2fr) minmax(90px,.7fr) minmax(120px,1fr) auto;gap:10px;align-items:end;padding:10px;border-radius:8px;background:var(--surface-elev);border:1px dashed var(--line-crisp)}
.receipt-line.has-unit{grid-template-columns:minmax(180px,2fr) minmax(130px,1fr) minmax(90px,.7fr) minmax(120px,1fr) auto}
.receipt-line label{display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--text-sub);font-size:var(--fs-xs);font-weight:700}
.receipt-line label span{font-size:var(--fs-xs);color:var(--text-dim)}
.receipt-line input,.receipt-line select{width:100%;min-width:0;min-height:40px;box-sizing:border-box;border:1px solid var(--line-bright);border-radius:8px;padding:9px 11px;background:var(--surface-pos);color:var(--text-ink);font:inherit;outline:none}
.receipt-line input:focus,.receipt-line select:focus{border-color:var(--neon);box-shadow:0 0 0 2px var(--neon-soft)}
.receipt-line-del{min-height:40px}
.receipt-line-preview{grid-column:1/-1;font-size:var(--fs-2xs);color:var(--text-sub);padding-top:2px}
.receipt-line-preview b{color:var(--neon)}
.receipt-add-btn{grid-column:1/-1;justify-self:start}
.receipts-page .receipt-pending{color:var(--amber)}
.receipt-create-btn,.receipt-back-btn{flex-shrink:0}
.receipts-page .receipt-form-panel{overflow:visible}
.receipt-form-actions{
  position:sticky;
  z-index:1;
  bottom:0;
  padding:10px 0 0;
  justify-content:space-between;
  background:var(--surface-pos);
  border-top:1px solid var(--line-crisp);
}
.receipt-form-total{display:flex;align-items:baseline;gap:8px;color:var(--text-sub);font-size:var(--fs-xs)}
.receipt-form-panel h2:focus-visible{outline:2px solid var(--neon);outline-offset:3px}
@media(max-width:700px){
  .receipt-line,.receipt-line.has-unit{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .receipt-line label:first-child,.receipt-unit{grid-column:1/-1}
}
@media(max-width:860px){
  .receipt-line input,.receipt-line select{min-height:44px;font-size:16px}
  .receipt-line-del,.receipt-add-btn,.receipt-create-btn,.receipt-back-btn{min-height:44px}
  .receipt-form-actions{bottom:calc(var(--bottom-nav-h) + env(safe-area-inset-bottom,0px))}
}
@media(max-width:560px){
  .receipt-line-del{grid-column:1/-1;width:100%;justify-content:center}
  .receipt-add-btn{width:100%;justify-content:center}
  .receipt-form-actions .pos-btn{flex:0 1 auto;min-width:0}
}
</style>