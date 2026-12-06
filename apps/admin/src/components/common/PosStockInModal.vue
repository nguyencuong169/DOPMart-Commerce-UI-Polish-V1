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
  if (!form.value.productId || form.value.quantity <= 0) {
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
    :footer-actions="false"
    @update:is-open="handleCancel"
  >
    <template #body>
      <div v-if="error" class="pos-error" style="margin-bottom: 12px">
        {{ error }}
      </div>

      <div class="stock-in-form" style="display: flex; flex-direction: column; gap: 14px">
        <div>
          <label class="pos-label mono" style="display: block; margin-bottom: 6px; font-size: var(--fs-xs); color: var(--text-dim)">
            SẢN PHẨM
          </label>
          <PosSelect
            v-model="form.productId"
            :options="products.map(p => ({ label: p.name, value: p.id }))"
            placeholder="Chọn sản phẩm..."
          />
        </div>

        <div>
          <label class="pos-label mono" style="display: block; margin-bottom: 6px; font-size: var(--fs-xs); color: var(--text-dim)">
            SỐ LƯỢNG
          </label>
          <input
            type="number"
            v-model.number="form.quantity"
            min="1"
            class="pos-input"
            style="width: 100%; padding: 10px 12px; border-radius: 8px; border: 1.5px dashed var(--line-crisp); background: var(--surface-pos); color: var(--text-ink); font-family: var(--font-mono); font-size: var(--fs-sm); font-weight: 700"
          />
        </div>

        <div v-if="selectedProduct" style="padding: 10px; background: var(--surface-elev); border-radius: 8px; border: 1px dashed var(--line-bright); font-size: var(--fs-xs); color: var(--text-sub)">
          <div>Tồn kho hiện tại: <b class="mono">{{ selectedProduct.stock }} {{ selectedProduct.unit }}</b></div>
          <div>Sau nhập: <b class="mono">{{ selectedProduct.stock + form.quantity }} {{ selectedProduct.unit }}</b></div>
        </div>

        <div>
          <label class="pos-label mono" style="display: block; margin-bottom: 6px; font-size: var(--fs-xs); color: var(--text-dim)">
            GHI CHÚ
          </label>
          <textarea
            v-model="form.note"
            rows="2"
            class="pos-input"
            style="width: 100%; padding: 10px 12px; border-radius: 8px; border: 1.5px dashed var(--line-crisp); background: var(--surface-pos); color: var(--text-ink); font-family: var(--font-mono); font-size: var(--fs-sm); resize: vertical"
            placeholder="Ghi chú thêm..."
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="pos-modal-foot" style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px">
        <button type="button" class="pos-btn" style="height: 36px; padding: 0 13px; border-radius: 8px; border: 1.5px solid var(--line-bright); border-top-style: dashed; border-right-style: dashed; border-bottom-style: dashed; background: var(--surface-elev); color: var(--text-ink); font-family: var(--font-sans); font-size: var(--fs-xs); font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; transition: transform 0.12s ease;" @click="handleCancel">
          Hủy
        </button>
        <button type="button" class="pos-btn pos-btn--primary" style="height: 36px; padding: 0 13px; border-radius: 8px; border: 1.5px solid var(--neon); background: var(--neon); color: #07110A; font-family: var(--font-sans); font-size: var(--fs-xs); font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;" :disabled="loading" @click="handleConfirm">
          {{ loading ? 'Đang lưu...' : 'Xác nhận nhập' }}
        </button>
      </div>
    </template>
  </PosModalSheet>
</template>

<style scoped>
/* Uses PosModalSheet styles */
</style>