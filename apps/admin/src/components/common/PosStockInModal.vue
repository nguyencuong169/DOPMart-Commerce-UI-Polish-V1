<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import PosModalSheet from './PosModalSheet.vue';
import PosSelect from './PosSelect.vue';
import { adminRequest } from '../../auth';
import { useAdmin } from '../../store';
import { money, type AdminProduct } from '../../domain';
import { baseSaleUnit, stockUnitName } from '../../utils/baseSaleUnit';
import { receiptPricePreview } from '../../utils/receiptPricePreview';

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

const catalog = useAdmin();
const products = ref<AdminProduct[]>([]);
const loading = ref(false);
const error = ref('');

const form = ref({
  productId: '',
  quantity: 1,
  unitCost: 0,
  supplierName: 'Nhập bổ sung',
  note: '',
});

const selectedProduct = computed(() =>
  products.value.find((p) => p.id === form.value.productId),
);

const preview = computed(() => {
  const p = selectedProduct.value;
  if (!p || !Number.isSafeInteger(form.value.quantity) || form.value.quantity <= 0 || !Number.isSafeInteger(form.value.unitCost) || form.value.unitCost < 0) return null;
  return receiptPricePreview({ ...p, hasBaseSalePrice: baseSaleUnit(p) !== null }, form.value.quantity, form.value.unitCost, 1);
});
const projectedCost = computed(() => preview.value?.nextCost ?? null);
const projectedRetailPrice = computed(() => preview.value?.nextPrice ?? null);

async function loadProducts() {
  try {
    const p = await adminRequest<any[]>('/products');
    products.value = p.map((x) => ({
      ...x,
      stock: x.inventory?.quantity ?? x.stock ?? 0,
      costPrice: x.costPrice ?? 0,
      costKnown: x.costKnown ?? false,
    }));
    const current = products.value.find((x) => x.id === form.value.productId);
    if (current?.costKnown && (current.costPrice ?? 0) > 0) {
      form.value.unitCost = current.costPrice ?? 0;
    }
  } catch {
    error.value = 'Không tải được danh sách sản phẩm';
  }
}

watch(
  () => form.value.productId,
  (nextId) => {
    const current = products.value.find((x) => x.id === nextId);
    if (current?.costKnown && (current.costPrice ?? 0) > 0) {
      form.value.unitCost = current.costPrice ?? 0;
    }
  },
);

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      loadProducts();
      if (props.preselectProductId) {
        form.value.productId = props.preselectProductId;
      }
      form.value.quantity = Math.max(1, props.preselectQuantity || 1);
      error.value = '';
    }
  },
);

async function handleConfirm() {
  if (loading.value) return;
  const qty = form.value.quantity;
  const unitCost = form.value.unitCost;
  const supplier = form.value.supplierName.trim();
  if (!form.value.productId || !Number.isSafeInteger(qty) || qty <= 0) {
    error.value = 'Chọn sản phẩm và nhập số lượng > 0';
    return;
  }
  if (!Number.isSafeInteger(unitCost) || unitCost < 0) {
    error.value = 'Đơn giá nhập phải là số nguyên không âm (VNĐ)';
    return;
  }
  if (!supplier) {
    error.value = 'Nhập tên nhà cung cấp';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const reference = `PN-NHANH-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const receipt = await adminRequest<{ id: string }>('/inventory/receipts', 'POST', {
      reference,
      supplierName: supplier,
      notes: form.value.note.trim() || 'Nhập bổ sung nhanh từ màn hình quản trị',
      items: [{ productId: form.value.productId, quantity: qty, unitCost, unitName: selectedProduct.value ? stockUnitName(selectedProduct.value) : undefined }],
    });
    await adminRequest(`/inventory/receipts/${encodeURIComponent(receipt.id)}/confirm`, 'POST', {});
    await catalog.load().catch(() => undefined);
    emit('submitted');
    emit('update:isOpen', false);
    form.value = { productId: '', quantity: 1, unitCost: 0, supplierName: 'Nhập bổ sung', note: '' };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Nhập kho thất bại';
    error.value = msg;
  } finally {
    loading.value = false;
  }
}

function handleCancel() {
  if (loading.value) return;
  emit('update:isOpen', false);
  form.value = { productId: '', quantity: 1, unitCost: 0, supplierName: 'Nhập bổ sung', note: '' };
  error.value = '';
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
      <div v-if="error" class="pos-error stock-in-error">
        {{ error }}
      </div>

      <div class="stock-in-form">
        <div class="stock-in-field">
          <label class="pos-label mono">SẢN PHẨM</label>
          <PosSelect
            v-model="form.productId"
            :options="products.filter(p => p.active).map(p => ({ label: p.name, value: p.id }))"
            placeholder="Chọn sản phẩm..."
          />
        </div>

        <div class="stock-in-row">
          <div class="stock-in-field">
            <label class="pos-label mono">SỐ LƯỢNG NHẬP</label>
            <input
              type="number"
              v-model.number="form.quantity"
              min="1"
              step="1"
              inputmode="numeric"
              class="pos-input stock-in-qty"
            />
          </div>

          <div class="stock-in-field">
            <label class="pos-label mono">ĐƠN GIÁ NHẬP (VNĐ)<template v-if="selectedProduct"> / {{ stockUnitName(selectedProduct) }}</template></label>
            <input
              type="number"
              v-model.number="form.unitCost"
              min="0"
              step="1"
              inputmode="numeric"
              class="pos-input stock-in-qty"
            />
          </div>
        </div>

        <div class="stock-in-field">
          <label class="pos-label mono">NHÀ CUNG CẤP</label>
          <input
            type="text"
            v-model="form.supplierName"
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
          <label class="pos-label mono">GHI CHÚ</label>
          <textarea
            v-model="form.note"
            rows="2"
            class="pos-input stock-in-note"
            placeholder="Ghi chú thêm..."
          />
        </div>
      </div>
    </template>

    <template #footer>
      <button type="button" class="pos-btn" :disabled="loading" @click="handleCancel">Hủy</button>
      <button type="button" class="pos-btn pos-btn--neon" :disabled="loading" @click="handleConfirm">{{ loading ? 'Đang lưu...' : 'Xác nhận nhập' }}</button>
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