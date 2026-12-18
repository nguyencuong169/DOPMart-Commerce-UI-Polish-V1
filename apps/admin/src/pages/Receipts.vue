<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosRightPanel from '../components/common/PosRightPanel.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { inPeriod, type PeriodKey } from '../composables/periodFilter';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { useConfirmDialog } from '../composables/useConfirmDialog';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { adminRequest } from '../auth';
import { money } from '../domain';
import { receiptPricePreview } from '../utils/receiptPricePreview';
import { useAdmin } from '../store';
import { matchesAdminSearch } from '../utils/adminSearch';
import { baseSaleUnit } from '../utils/baseSaleUnit';

const { confirmOpen, confirmTitle, confirmMessage, confirmTone, askConfirm, finishConfirm } = useConfirmDialog();
const catalog = useAdmin();
const route = useRoute();
const router = useRouter();
const searchQuery = useAdminHeaderSearch();
const quickPeriod = ref<PeriodKey>('month');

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

const rows = ref<Receipt[]>([]);
const selectedReceipt = ref<Receipt | null>(null);
const busy = ref(false);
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
const filteredRows = computed(() => rows.value.filter(r =>
  inPeriod(r.createdAt, quickPeriod.value) &&
  matchesAdminSearch(searchQuery.value, r.id, r.reference, r.supplierName, r.notes, r.status,
    r.items.map(item => `${item.productId} ${item.product?.name ?? ''}`), receiptDate(r.createdAt)),
));
const emptyMessage = computed(() => {
  if (!rows.value.length) return 'Chưa có phiếu nhập kho.';
  if (searchQuery.value.trim()) return 'Không có phiếu nhập khớp với từ khóa và thời gian đã chọn.';
  return 'Không có phiếu nhập trong thời gian đã chọn.';
});

function getProductUnits(productId: string) {
  const p = catalog.products.find(x => x.id === productId);
  if (!p) return [];
  const base = baseSaleUnit(p);
  return p.units?.length ? p.units : base ? [base] : [];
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

async function load() {
  if (busy.value) return;
  busy.value = true;
  loadError.value = '';
  try {
    rows.value = await adminRequest<Receipt[]>('/inventory/receipts');
  } catch {
    loadError.value = 'Không tải được dữ liệu phiếu nhập. Hãy thử làm mới.';
  } finally {
    busy.value = false;
  }
  await loadReceiptCatalog();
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

async function openForm() {
  formOpen.value = true;
  prefillLinkedSku();
  actionError.value = '';
  message.value = '';
  await nextTick();
  formHeading.value?.focus();
}

async function openList() {
  formOpen.value = false;
  actionError.value = '';
  if (route.query.create === '1') {
    await router.replace({ query: { ...route.query, create: undefined, sku: undefined } });
  }
  await nextTick();
  createButton.value?.focus();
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
    !l.productId || typeof l.quantity !== 'number' || !Number.isSafeInteger(l.quantity) || l.quantity < 1 ||
    typeof l.unitCost !== 'number' || !Number.isSafeInteger(l.unitCost) || l.unitCost < 0)) {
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
    await adminRequest('/inventory/receipts', 'POST', {
      reference: savedReference, supplierName: supplierName.value, notes: notes.value, items,
    });
    reference.value = '';
    supplierName.value = '';
    notes.value = '';
    lines.value = [newLine()];
    message.value = `Đã lưu phiếu nháp ${savedReference}. Tồn kho và giá bán chưa thay đổi.`;
    await openList();
    await load();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Không lưu được phiếu';
  } finally {
    saving.value = false;
  }
}

async function confirmReceipt(row: Receipt) {
  if (saving.value || !await askConfirm(
    'Xác nhận nhập kho',
    `Xác nhận phiếu ${row.reference}? Tồn kho sẽ tăng theo phiếu. Giá vốn và giá bán chỉ được tính lại khi đủ dữ liệu.`,
    'neon',
  ) || saving.value) return;
  saving.value = true;
  actionError.value = '';
  try {
    const receipt = await adminRequest<Receipt>('/inventory/receipts/' + encodeURIComponent(row.id) + '/confirm', 'POST', {});
    row.status = receipt.status;
    row.confirmedAt = receipt.confirmedAt;
    message.value = `Đã xác nhận phiếu ${row.reference} và ghi nhận vào tồn kho.`;
    await load();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Xác nhận phiếu thất bại';
  } finally {
    saving.value = false;
  }
}

watch(() => route.query.create, create => {
  if (create === '1' && !formOpen.value) void openForm();
}, { immediate: true });
onMounted(load);
const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions(formOpen.value ? [] : [
  { type: 'period-group', periods: [
    { label: 'Hôm nay', value: 'today' }, { label: '7 ngày', value: 'week' }, { label: 'Tháng này', value: 'month' },
  ], activeValue: quickPeriod.value, onChange: v => { quickPeriod.value = v as PeriodKey; } },
  { type: 'button', label: busy.value ? 'Đang tải…' : '↻ Làm mới', variant: 'filter',
    disabled: busy.value || saving.value, onClick: () => { void load(); } },
]));
</script>
<template>
  <div class="pos-workspace pos-simple-page receipts-page">
    <PosError :message="loadError || actionError" tone="coral" />
    <p v-if="message" role="status" class="receipt-message">{{ message }}</p>

    <section v-if="!formOpen" class="receipt-ticket pos-data-panel" aria-labelledby="receipt-list-title">
      <div class="panel-head">
        <div>
          <h2 id="receipt-list-title">Danh sách phiếu nhập</h2>
          <p aria-live="polite">{{ filteredRows.length }} / {{ rows.length }} phiếu · Lọc theo ngày tạo</p>
          <p v-if="hasUnsavedDraft" class="receipt-pending">Còn phiếu đang nhập, chưa lưu.</p>
        </div>
        <button ref="createButton" type="button" class="pos-btn pos-btn--neon receipt-create-btn" @click="openForm">
          {{ hasUnsavedDraft ? 'Tiếp tục lập phiếu' : '+ Tạo phiếu' }}
        </button>
      </div>

      <PosSkeleton v-if="busy && !rows.length" :lines="2" :blocks="1" />
      <template v-else-if="!loadError || rows.length">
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
              <tr v-for="r in filteredRows" :key="r.id">
                <td class="mono">{{ r.reference }}</td>
                <td>{{ r.supplierName }}</td>
                <td class="mono">{{ r.items.length }}</td>
                <td><span class="tag-pos" :class="r.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">{{ r.status === 'CONFIRMED' ? 'Đã xác nhận' : 'Nháp' }}</span></td>
                <td class="mono"><time :datetime="r.createdAt">{{ receiptDate(r.createdAt) }}</time></td>
                <td>
                  <div class="receipt-row-actions">
                    <button type="button" class="act-btn act-btn--ghost" :aria-label="'Xem phiếu ' + r.reference" @click="selectedReceipt = r">Xem phiếu</button>
                    <button v-if="r.status === 'DRAFT'" type="button" class="act-btn act-btn--go" :disabled="busy || saving || !!loadError" @click="confirmReceipt(r)">Xác nhận nhập</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredRows.length"><td colspan="6" class="pos-empty-cell">{{ emptyMessage }}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="pos-mobile-list" aria-label="Danh sách phiếu nhập kho">
          <div v-if="!filteredRows.length" class="pos-mobile-empty">{{ emptyMessage }}</div>
          <article v-for="r in filteredRows" :key="'m-' + r.id" class="pos-mobile-card" :class="r.status === 'CONFIRMED' ? '' : 'pos-mobile-card--amber'">
            <div class="pos-mobile-card-head">
              <div>
                <div class="pos-mobile-card-title mono">{{ r.reference }}</div>
                <div class="pos-mobile-card-sub">{{ r.supplierName }}</div>
              </div>
              <span class="tag-pos" :class="r.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">{{ r.status === 'CONFIRMED' ? 'Đã xác nhận' : 'Nháp' }}</span>
            </div>
            <div class="pos-mobile-card-meta">
              <div class="pos-mobile-card-kv"><span>Số dòng SKU</span><b class="mono">{{ r.items.length }} dòng</b></div>
              <div class="pos-mobile-card-kv"><span>Ngày tạo</span><b class="mono"><time :datetime="r.createdAt">{{ receiptDate(r.createdAt) }}</time></b></div>
            </div>
            <div class="pos-mobile-card-actions">
              <PosButton :aria-label="'Xem phiếu ' + r.reference" @click="selectedReceipt = r">Xem phiếu</PosButton>
              <PosButton v-if="r.status === 'DRAFT'" tone="primary" :disabled="busy || saving || !!loadError" @click="confirmReceipt(r)">Xác nhận nhập</PosButton>
            </div>
          </article>
        </div>
      </template>
    </section>

    <section v-else class="receipt-ticket pos-data-panel receipt-form-panel" aria-labelledby="receipt-form-title">
      <div class="panel-head">
        <div>
          <h2 id="receipt-form-title" ref="formHeading" tabindex="-1">Tạo phiếu nhập kho</h2>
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
          <div v-for="(line, i) in lines" :key="line.key" class="receipt-line" :class="{ 'has-unit': getProductUnits(line.productId).length > 1 }">
            <label>
              <span>Sản phẩm</span>
              <select :value="line.productId" required :disabled="saving" @change="changePurchaseChoice(line, $event, 'productId')">
                <option value="">Chọn SKU</option>
                <option v-for="p in catalog.products" :key="p.id" :value="p.id">{{ p.id }} — {{ p.name }}</option>
              </select>
            </label>
            <label v-if="getProductUnits(line.productId).length > 1" class="receipt-unit">
              <span>Đơn vị nhập</span>
              <select :value="line.unitName" :disabled="saving" @change="changePurchaseChoice(line, $event, 'unitName')">
                <option v-for="u in getProductUnits(line.productId)" :key="u.name" :value="u.name">{{ u.name }} (x{{ u.multiplier }})</option>
              </select>
            </label>
            <label>
              <span>Số lượng{{ line.unitName ? ' (' + line.unitName + ')' : '' }}</span>
              <input v-model.number="line.quantity" type="number" min="1" step="1" required :disabled="saving" />
            </label>
            <label>
              <span>Giá nhập/{{ line.unitName || 'đơn vị' }}</span>
              <input :value="line.unitCost" type="number" min="0" step="1" required placeholder="Nhập giá" :disabled="saving || !line.productId" @input="rememberPrice(line, $event)" />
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
    :title="selectedReceipt ? 'Phiếu nhập ' + selectedReceipt.reference : 'Phiếu nhập kho'"
    tone="sky"
    width="620px"
    @update:is-open="!$event && (selectedReceipt = null)"
  >
    <template #body>
      <template v-if="selectedReceipt">
        <div class="receipt-detail-state">
          <span class="tag-pos" :class="selectedReceipt.status === 'CONFIRMED' ? 'tag-pos--neon' : 'tag-pos--amber'">
            {{ selectedReceipt.status === 'CONFIRMED' ? 'Đã ghi kho' : 'Phiếu nháp · Chưa ghi kho' }}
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
      </template>
    </template>
    <template #foot>
      <PosButton @click="selectedReceipt = null">Đóng phiếu</PosButton>
    </template>
  </PosRightPanel>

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