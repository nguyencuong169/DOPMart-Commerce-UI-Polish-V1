<script setup lang="ts">
import { ref, computed, useId, watch } from 'vue';
import PosModalSheet from './PosModalSheet.vue';
import PosSelect from './PosSelect.vue';
import { AdminRequestError, adminRequest, staff } from '../../auth';
import { useAdmin } from '../../store';
import { money, type AdminProduct } from '../../domain';
import { baseSaleUnit, stockUnitName } from '../../utils/baseSaleUnit';
import { receiptPricePreview } from '../../utils/receiptPricePreview';
import { submitQuickStockReceipt, type QuickStockAttempt, type QuickStockReceipt } from '../../utils/quickStockReceipt';

interface Props {
  isOpen: boolean;
  preselectProductId?: string;
  preselectQuantity?: number;
}

interface Emits {
  (e: 'update:isOpen', val: boolean): void;
  (e: 'submitted'): void;
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: true,
  preselectProductId: '',
  preselectQuantity: 1,
});

const emit = defineEmits<Emits>();
const fieldId = useId();

const catalog = useAdmin();
const products = ref<AdminProduct[]>([]);
const loading = ref(false);
const pending = ref<QuickStockAttempt | null>(null);
const locked = computed(() => loading.value || pending.value !== null);
const storagePrefix = 'dopmart_quick_stock:';
const attemptKey = computed(() => staff.value ? storagePrefix + staff.value.id : '');
const receiptPath = '/inventory/receipts';
const receiptTransport = {
  create: (draft: QuickStockAttempt['draft']) => adminRequest<QuickStockReceipt>(receiptPath, 'POST', draft),
  find: async (reference: string) => (await adminRequest<QuickStockReceipt[]>(receiptPath)).find(r => r.reference === reference),
  read: (id: string) => adminRequest<QuickStockReceipt>(receiptPath + '/' + encodeURIComponent(id)),
  confirm: (id: string) => adminRequest<QuickStockReceipt>(receiptPath + '/' + encodeURIComponent(id) + '/confirm', 'POST', {}),
};

function rememberAttempt(attempt: QuickStockAttempt | null, key = attemptKey.value) {
  if (key === attemptKey.value) pending.value = attempt;
  if (!key) return;
  try {
    if (attempt) sessionStorage.setItem(key, JSON.stringify(attempt));
    else sessionStorage.removeItem(key);
  } catch { /* Same mounted dialog still retains the attempt if storage is unavailable. */ }
}

function restoreAttempt() {
  const key = attemptKey.value;
  if (!key) return;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) pending.value = JSON.parse(saved) as QuickStockAttempt;
  } catch { /* Storage may be disabled. */ }
}

const error = ref('');
const userEditedCost = ref(false);
const catalogState = ref<'loading' | 'ready' | 'error'>('loading');
let productsLoadGeneration = 0;

const emptyForm = () => ({
  productId: '',
  quantity: 1,
  unitCost: 0,
  supplierName: 'Nhập bổ sung',
  note: '',
});
const form = ref(emptyForm());
const productOptions = computed(() => [
  { label: 'Chọn sản phẩm...', value: '' },
  ...products.value.filter(p => p.active).map(p => ({
    label: [p.name, p.variantLabel, p.sku].filter(Boolean).join(' · '),
    value: p.id,
  })),
]);

const selectedProduct = computed(() =>
  products.value.find((p) => p.id === form.value.productId),
);

const waitingForCost = computed(() => !pending.value && (
  catalogState.value === 'loading' || (Boolean(selectedProduct.value) && !userEditedCost.value &&
    (catalogState.value === 'error' || !selectedProduct.value?.costKnown))
));
const costHint = computed(() => {
  if (pending.value) return '';
  if (catalogState.value === 'loading') return 'Đang cập nhật dữ liệu sản phẩm…';
  if (catalogState.value === 'error') return 'Chưa tải được giá vốn mới nhất. Nhập đơn giá trên phiếu giao hàng hoặc thử tải lại.';
  if (selectedProduct.value && !selectedProduct.value.costKnown && !userEditedCost.value) return 'Chưa có giá vốn gợi ý. Nhập đơn giá trên phiếu giao hàng, kể cả khi là 0 đ.';
  return '';
});

const preview = computed(() => {
  const p = selectedProduct.value;
  if (!p || !Number.isSafeInteger(form.value.quantity) || form.value.quantity <= 0 || !Number.isSafeInteger(form.value.unitCost) || form.value.unitCost < 0) return null;
  return receiptPricePreview({ ...p, hasBaseSalePrice: baseSaleUnit(p) !== null }, form.value.quantity, form.value.unitCost, 1);
});
const projectedCost = computed(() => preview.value?.nextCost ?? null);
const projectedRetailPrice = computed(() => preview.value?.nextPrice ?? null);

async function loadProducts() {
  const gen = ++productsLoadGeneration;
  const key = attemptKey.value;
  catalogState.value = 'loading';
  if (catalog.products.length && !products.value.length) {
    products.value = catalog.products.map((x) => ({ ...x }));
  }
  try {
    const p = await adminRequest<any[]>('/products');
    if (gen !== productsLoadGeneration || !props.isOpen || attemptKey.value !== key) return;
    products.value = p.map((x) => ({
      ...x,
      stock: x.inventory?.quantity ?? x.stock ?? 0,
      costPrice: x.costPrice ?? 0,
      costKnown: x.costKnown ?? false,
    }));
    const current = products.value.find((x) => x.id === form.value.productId);
    if (!locked.value && !userEditedCost.value) {
      form.value.unitCost = current?.costKnown ? current.costPrice ?? 0 : 0;
    }
    catalogState.value = 'ready';
  } catch {
    if (gen !== productsLoadGeneration || !props.isOpen || attemptKey.value !== key) return;
    catalogState.value = 'error';
  }
}

watch(
  () => form.value.productId,
  (nextId) => {
    userEditedCost.value = false;
    const current = products.value.find((x) => x.id === nextId);
    if (!locked.value) form.value.unitCost = current?.costKnown ? current.costPrice ?? 0 : 0;
  },
);

watch(
  () => props.isOpen,
  (open) => {
    if (!open) {
      productsLoadGeneration++;
      return;
    }
    userEditedCost.value = false;
    restoreAttempt();
    const draft = pending.value?.draft;
    if (draft) {
      const item = draft.items[0];
      form.value = {
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost,
        supplierName: draft.supplierName,
        note: draft.notes,
      };
      error.value = 'Phiếu nhập đang chờ đối chiếu. Hãy kiểm tra lại phiếu hiện tại.';
    } else {
      form.value = {
        ...emptyForm(),
        productId: props.preselectProductId,
        quantity: Math.max(1, props.preselectQuantity || 1),
      };
      error.value = '';
    }
    void loadProducts();
  },
  { immediate: true },
);

watch(attemptKey, () => {
  productsLoadGeneration++;
  products.value = [];
  pending.value = null;
  restoreAttempt();
  if (props.isOpen) emit('update:isOpen', false);
}, { flush: 'sync' });

async function handleConfirm() {
  if (loading.value || waitingForCost.value) return;
  const key = attemptKey.value;
  let attempt = pending.value;
  const firstAttempt = !attempt;
  if (!attempt) {
    const { quantity, unitCost, productId, note } = form.value;
    const supplierName = form.value.supplierName.trim();
    const product = selectedProduct.value;
    if (!product?.active || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1_000_000) {
      error.value = 'Chọn sản phẩm và nhập số lượng từ 1 đến 1.000.000.';
      return;
    }
    if (!Number.isSafeInteger(unitCost) || unitCost < 0 || unitCost > 2_147_483_647) {
      error.value = 'Đơn giá nhập phải là số nguyên từ 0 đến 2.147.483.647 VNĐ.';
      return;
    }
    if (!supplierName) {
      error.value = 'Nhập tên nhà cung cấp.';
      return;
    }
    attempt = {
      draft: {
        reference: `PN-NHANH-${Date.now()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
        supplierName,
        notes: note.trim() || 'Nhập bổ sung nhanh từ màn hình quản trị',
        items: [{ productId, quantity, unitCost, unitName: stockUnitName(product) }],
      },
    };
    rememberAttempt(attempt, key);
  }
  const current = attempt;
  loading.value = true;
  error.value = '';
  try {
    await submitQuickStockReceipt(
      current,
      receiptTransport,
      id => rememberAttempt({ ...current, id }, key),
      cause => firstAttempt && cause instanceof AdminRequestError && cause.status === 400,
      () => rememberAttempt(null, key),
    );
    rememberAttempt(null, key);
    if (attemptKey.value !== key) return;
    await catalog.load().catch(() => undefined);
    emit('submitted');
    emit('update:isOpen', false);
    form.value = emptyForm();
  } catch (e: unknown) {
    if (attemptKey.value !== key) return;
    const message = e instanceof Error ? e.message : 'Nhập kho thất bại.';
    error.value = pending.value
      ? `${message} Mã phiếu: ${current.draft.reference}. Hãy kiểm tra lại cùng phiếu này.`
      : message;
  } finally {
    loading.value = false;
  }
}

function handleCancel() {
  if (loading.value) return;
  emit('update:isOpen', false);
  if (!pending.value) {
    form.value = emptyForm();
    error.value = '';
  }
}
</script>

<template>
  <PosModalSheet
    :is-open="props.isOpen"
    title="NHẬP KHO"
    width="480px"
    tone="neon"
    :footer-actions="false" :busy="loading"
    @update:is-open="handleCancel"
  >
    <template #body>
      <div v-if="error" class="pos-error stock-in-error" role="alert">
        {{ error }}
      </div>

      <div class="stock-in-form">
        <div class="stock-in-field">
          <label :for="`${fieldId}-product`" class="pos-label mono">SẢN PHẨM</label>
          <PosSelect
            :id="`${fieldId}-product`"
            v-model="form.productId"
            :options="productOptions"
            :disabled="locked"
            aria-label="Sản phẩm"
          />
        </div>

        <div class="stock-in-row">
          <div class="stock-in-field">
            <label :for="`${fieldId}-quantity`" class="pos-label mono">SỐ LƯỢNG NHẬP</label>
            <input
              :id="`${fieldId}-quantity`"
              type="number"
              v-model.number="form.quantity"
              :disabled="locked"
              min="1"
              step="1"
              inputmode="numeric"
              class="pos-input stock-in-qty"
            />
          </div>

          <div class="stock-in-field">
            <label :for="`${fieldId}-unit-cost`" class="pos-label mono">ĐƠN GIÁ NHẬP (VNĐ)<template v-if="selectedProduct"> / {{ stockUnitName(selectedProduct) }}</template></label>
            <input
              type="number"
              :id="`${fieldId}-unit-cost`"
              v-model.number="form.unitCost"
              @input="userEditedCost = true"
              :aria-describedby="costHint ? `${fieldId}-cost-hint` : undefined"
              :disabled="locked"
              min="0"
              step="1"
              inputmode="numeric"
              class="pos-input stock-in-qty"
            />
          </div>
        </div>

        <div v-if="costHint">
          <p :id="`${fieldId}-cost-hint`" role="status">{{ costHint }}</p>
          <button v-if="catalogState === 'error'" type="button" class="pos-btn" @click="loadProducts">Tải lại dữ liệu sản phẩm</button>
        </div>

        <div class="stock-in-field">
          <label :for="`${fieldId}-supplier`" class="pos-label mono">NHÀ CUNG CẤP</label>
          <input
            :id="`${fieldId}-supplier`"
            type="text"
            v-model="form.supplierName"
            :disabled="locked"
            maxlength="160"
            class="pos-input"
            placeholder="Tên nhà cung cấp..."
          />
        </div>

        <div v-if="selectedProduct" class="stock-preview-box">
          <div>Tồn kho hiện tại: <b class="mono">{{ selectedProduct.stock }} {{ stockUnitName(selectedProduct) }}</b> → Sau nhập: <b class="mono">{{ selectedProduct.stock + Math.max(0, form.quantity || 0) }} {{ stockUnitName(selectedProduct) }}</b></div>
          <div v-if="projectedCost !== null">Giá vốn bình quân mới: <b class="mono">{{ money(projectedCost) }}</b></div>
          <div v-else>Giá vốn bình quân: <b class="mono">Chưa đủ dữ liệu giá vốn tồn cũ</b></div>
          <div v-if="projectedRetailPrice !== null">Giá bán cơ sở tự động (115%): <b class="mono">{{ money(projectedRetailPrice) }}</b></div>
        </div>

        <div class="stock-in-field">
          <label :for="`${fieldId}-note`" class="pos-label mono">GHI CHÚ</label>
          <textarea
            :id="`${fieldId}-note`"
            v-model="form.note"
            :disabled="locked"
            rows="2"
            class="pos-input stock-in-note"
            placeholder="Ghi chú thêm..."
          />
        </div>
      </div>
    </template>

    <template #footer>
      <button type="button" class="pos-btn" :disabled="loading" @click="handleCancel">{{ pending ? 'Đóng' : 'Hủy' }}</button>
      <button type="button" class="pos-btn pos-btn--neon" :disabled="loading || waitingForCost" @click="handleConfirm">{{ loading ? 'Đang xử lý…' : pending ? 'Kiểm tra và thử lại' : 'Xác nhận nhập' }}</button>
    </template>
  </PosModalSheet>
</template>

<style scoped>
.stock-in-error {
  margin-bottom: 12px;
}
.stock-in-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.stock-in-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.stock-in-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 520px) {
  .stock-in-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
.pos-label {
  display: block;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.stock-in-form :deep(.pos-select) {
  width: 100%;
  min-width: 0;
}
.pos-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1.5px dashed var(--line-crisp);
  background: var(--surface-pos);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  outline: none;
}
.pos-input:focus {
  border-color: var(--neon);
}
.stock-in-qty {
  font-weight: 700;
}
.stock-in-note {
  resize: vertical;
  min-height: 68px;
}
.stock-preview-box {
  padding: 10px 12px;
  background: var(--surface-elev);
  border-radius: 8px;
  border: 1px dashed var(--line-bright);
  font-size: var(--fs-xs);
  color: var(--text-sub);
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-wrap: anywhere;
}
@media (max-width: 640px) {
  .pos-input {
    min-height: 44px;
    font-size: 16px;
  }
  .stock-in-note {
    min-height: 76px;
  }
}
</style>