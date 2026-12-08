<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import PosModalSheet from './PosModalSheet.vue';
import PosSelect from './PosSelect.vue';
import { adminRequest } from '../../auth';
import { useAdmin } from '../../store';
import type { AdminProduct } from '../../domain';

interface Props {
  isOpen: boolean;
  preselectProductId?: string;
}

interface Emits {
  (e: 'update:isOpen', val: boolean): void;
  (e: 'submitted'): void;
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: true,
  preselectProductId: '',
});

const emit = defineEmits<Emits>();

const catalog = useAdmin();
const products = ref<AdminProduct[]>([]);
const loading = ref(false);
const error = ref('');

const form = ref({
  productId: '',
  quantity: 1,
  note: '',
});

const selectedProduct = computed(() =>
  products.value.find((p) => p.id === form.value.productId),
);

async function loadProducts() {
  try {
    const p = await adminRequest<any[]>('/products');
    products.value = p.map((x) => ({
      ...x,
      stock: x.inventory?.quantity ?? x.stock,
    }));
  } catch {
    error.value = 'Không tải được danh sách sản phẩm';
  }
}

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      loadProducts();
      if (props.preselectProductId) {
        form.value.productId = props.preselectProductId;
      }
      error.value = '';
    }
  },
);

async function handleConfirm() {
  if (loading.value) return;
  if (!form.value.productId || !Number.isSafeInteger(form.value.quantity) || form.value.quantity <= 0) {
    error.value = 'Chọn sản phẩm và nhập số lượng > 0';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    await catalog.adjust(form.value.productId, form.value.quantity, form.value.note || 'Nhập kho');
    emit('submitted');
    emit('update:isOpen', false);
    form.value = { productId: '', quantity: 1, note: '' };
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
  form.value = { productId: '', quantity: 1, note: '' };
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
            :options="products.map(p => ({ label: p.name, value: p.id }))"
            placeholder="Chọn sản phẩm..."
          />
        </div>

        <div class="stock-in-field">
          <label class="pos-label mono">SỐ LƯỢNG</label>
          <input
            type="number"
            v-model.number="form.quantity"
            min="1"
            inputmode="numeric"
            class="pos-input stock-in-qty"
          />
        </div>

        <div v-if="selectedProduct" class="stock-preview-box">
          <div>Tồn kho hiện tại: <b class="mono">{{ selectedProduct.stock }} {{ selectedProduct.unit }}</b></div>
          <div>Sau nhập: <b class="mono">{{ selectedProduct.stock + form.quantity }} {{ selectedProduct.unit }}</b></div>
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