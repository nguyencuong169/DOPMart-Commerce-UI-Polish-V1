<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watchEffect } from 'vue';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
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

const { confirmOpen, confirmTitle, confirmMessage, confirmTone, askConfirm, finishConfirm } = useConfirmDialog();
const catalog = useAdmin();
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
  items: Array<Line & { product?: { name: string; unit: string } }>;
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
const busy = ref(false);
const saving = ref(false);
const loadError = ref('');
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
  return p.units?.length ? p.units : [{ name: p.unit || 'Đơn vị', multiplier: 1, price: p.price }];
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
    ? units.find(u => u.name === product?.unit) || units[0]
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
  return receiptPricePreview(p, line.quantity, line.unitCost, line.multiplier);
}
const linePreviews = computed(() => lines.value.map(linePricePreview));

async function load() {
  if (busy.value) return;
  busy.value = true;
  loadError.value = '';
  try {
    rows.value = await adminRequest<Receipt[]>('/inventory/receipts');
    await catalog.load();
  } catch {
    loadError.value = 'Không tải được dữ liệu phiếu nhập. Hãy thử làm mới.';
  } finally {
    busy.value = false;
  }
}

async function openForm() {
  formOpen.value = true;
  actionError.value = '';
  message.value = '';
  await nextTick();
  formHeading.value?.focus();
}

async function openList() {
  formOpen.value = false;
  actionError.value = '';
  await nextTick();
  createButton.value?.focus();
}

function addLine() { lines.value.push(newLine()); }
function removeLine(i: number) { if (lines.value.length > 1) lines.value.splice(i, 1); }

async function saveDraft() {
  if (saving.value || confirmOpen.value) return;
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
    await adminRequest('/inventory/receipts/' + encodeURIComponent(row.id) + '/confirm', 'POST', {});
    message.value = `Đã xác nhận phiếu ${row.reference} và ghi nhận vào tồn kho.`;
    await load();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Xác nhận phiếu thất bại';
  } finally {
    saving.value = false;
  }
}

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
                  <button v-if="r.status === 'DRAFT'" type="button" class="pos-btn pos-btn--neon" :disabled="saving" @click="confirmReceipt(r)">Xác nhận nhập</button>
                  <span v-else>Đã ghi kho</span>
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
            <div v-if="r.status === 'DRAFT'" class="pos-mobile-card-actions">
              <button type="button" class="pos-btn pos-btn--neon" :disabled="saving" @click="confirmReceipt(r)">Xác nhận nhập</button>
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
                  Giá bán dự kiến (115%): <b>{{ money(linePreviews[i]!.nextPrice!) }}</b>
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
          <button class="pos-btn pos-btn--neon" type="submit" :disabled="saving">{{ saving ? 'Đang lưu…' : 'Lưu phiếu nháp' }}</button>
        </div>
      </form>
    </section>
  </div>

  <PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone" @update:is-open="finishConfirm(false)" @confirm="finishConfirm(true)">
    <template #body><p class="pos-confirm-desc">{{ confirmMessage }}</p></template>
  </PosModalSheet>
</template>
<style scoped>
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