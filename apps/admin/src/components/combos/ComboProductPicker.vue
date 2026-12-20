<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import {
  ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxTrigger,
} from 'reka-ui';
import { comboProductCaption, comboProductPackage, comboProductSearchText, type ComboPickerProduct } from '../../utils/comboProductPicker';

const props = defineProps<{
  label: string;
  products: ComboPickerProduct[];
  disabledIds: string[];
}>();
const model = defineModel<string>({ required: true });
const id = useId();
const open = ref(false);
const selected = computed(() => props.products.find(product => product.id === model.value));
const selectedCaption = computed(() => selected.value ? comboProductCaption(selected.value) : model.value);
const input = ref('');
const selectedDetails = computed(() => {
  if (!selected.value) return model.value ? 'SKU hiện không còn chọn được' : '';
  return pickerDetails(selected.value);
});

function pickerDetails(product: ComboPickerProduct) {
  const conversion = (product.multiplier ?? 1) > 1 && product.stockUnit
    ? `1 đơn vị bán = ${product.multiplier} ${product.stockUnit}` : '';
  const stock = `Còn ${product.availableStock ?? product.stock}${product.stockUnit ? ' ' + product.stockUnit : ''}`;
  return [product.sku || product.id, comboProductPackage(product), conversion, stock].filter(Boolean).join(' · ');
}

function displayValue(value: unknown) {
  const product = props.products.find(product => product.id === value);
  return product ? comboProductCaption(product) : typeof value === 'string' ? value : '';
}

watch(selectedCaption, (value) => { if (!open.value) input.value = value; }, { immediate: true });

function closePickerOnEscape(event: KeyboardEvent) {
  if (!open.value || event.isComposing) return;
  event.preventDefault();
  event.stopPropagation(); // A second Escape can close the drawer.
  open.value = false;
  input.value = selectedCaption.value;
}
</script>

<template>
  <div class="combo-picker">
    <label :for="id">{{ label }}</label>
    <ComboboxRoot v-model="model" v-model:open="open" open-on-click @keydown.esc="closePickerOnEscape">
      <ComboboxAnchor class="combo-picker-anchor">
        <ComboboxInput
          :id="id"
          v-model="input"
          :display-value="displayValue"
          :aria-describedby="selectedDetails ? `${id}-details` : undefined"
          placeholder="Tên, SKU hoặc dung tích"
          class="combo-picker-input"
          @keydown.enter.prevent
        />
        <ComboboxTrigger type="button" class="combo-picker-trigger" :aria-label="`Mở danh sách: ${label}`">⌄</ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxContent class="combo-picker-results">
        <ComboboxEmpty class="combo-picker-empty">Không có SKU phù hợp.</ComboboxEmpty>
        <ComboboxItem
          v-for="p in products"
          :key="p.id"
          :value="p.id"
          :text-value="comboProductSearchText(p)"
          :disabled="disabledIds.includes(p.id)"
          class="combo-picker-option"
        >
          <strong>{{ comboProductCaption(p) }}</strong>
          <small>{{ pickerDetails(p) }}<template v-if="disabledIds.includes(p.id)"> · Đã chọn</template></small>
        </ComboboxItem>
      </ComboboxContent>
    </ComboboxRoot>
    <small v-if="selectedDetails" :id="`${id}-details`" class="combo-picker-details">{{ selectedDetails }}</small>
  </div>
</template>

<style scoped>
.combo-picker {
  display: grid;
  gap: 5px;
  min-width: 0;
  font-size: var(--fs-xs);
  color: var(--text-sub);
  align-self: start;
}
.combo-picker label { font-weight: 700; }
.combo-picker-anchor {
  display: flex;
  min-width: 0;
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-md);
  background: var(--bg-pos);
}
.combo-picker-anchor:focus-within {
  border-color: var(--amber);
  box-shadow: 0 0 0 2px var(--amber-soft);
}
.combo-picker-input {
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 8px 10px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text-ink);
  font: 600 var(--fs-sm)/1.35 var(--font-sans);
  text-overflow: ellipsis;
}
.combo-picker-input::placeholder { color: var(--text-dim); opacity: 1; }
.combo-picker-trigger {
  flex: 0 0 40px;
  border: 0;
  border-left: 1px solid var(--line-crisp);
  background: var(--surface-elev);
  color: var(--text-sub);
  font-size: var(--fs-sm);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
}
.combo-picker-results {
  margin-top: 4px;
  padding: 4px;
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-md);
  background: var(--surface-pos);
  max-height: 208px;
  overflow: auto;
  overscroll-behavior: contain;
}
.combo-picker-option {
  display: grid;
  align-content: center;
  gap: 2px;
  min-height: 44px;
  padding: 6px 8px;
  border-radius: 5px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.combo-picker-option[data-highlighted], .combo-picker-option[data-state='checked'] { background: var(--amber-soft); color: var(--text-ink); }
.combo-picker-option[data-disabled] { opacity: .5; cursor: not-allowed; }
.combo-picker-details, .combo-picker-option small, .combo-picker-empty { color: var(--text-dim); font-size: var(--fs-2xs); overflow-wrap: anywhere; }
.combo-picker-empty { padding: 8px; }
@media (max-width: 640px) {
  .combo-picker-input { min-height: 44px; font-size: 16px; }
  .combo-picker-trigger { flex-basis: 44px; }
}
</style>
