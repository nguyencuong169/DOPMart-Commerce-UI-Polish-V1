<script setup lang="ts" generic="T extends string | number">
import { computed } from 'vue';
import { Check, ChevronDown } from '@lucide/vue';
import {
  SelectRoot, SelectTrigger, SelectValue, SelectIcon, SelectPortal, SelectContent,
  SelectViewport, SelectItem, SelectItemText, SelectItemIndicator,
} from 'reka-ui';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  modelValue: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: T]; change: [value: T] }>();
// Reka reserves the empty string for clearing. Keep domain values (including 0 and '') intact.
const items = computed(() => props.options.map(item => ({ ...item, key: 'opt:' + item.value })));
function choose(key: unknown) {
  const item = items.value.find(option => option.key === key);
  if (!item || item.value === props.modelValue) return;
  emit('update:modelValue', item.value);
  emit('change', item.value);
}
</script>

<template>
  <SelectRoot :model-value="'opt:' + modelValue" :disabled="disabled" @update:model-value="choose">
    <SelectTrigger v-bind="$attrs" type="button" class="dop-select">
      <SelectValue class="dop-select-value" />
      <SelectIcon as-child><ChevronDown :size="16" aria-hidden="true" /></SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent class="dop-options" position="popper" :side-offset="5" :collision-padding="{top: 72, bottom: 80, left: 10, right: 10}">
        <SelectViewport class="dop-options-list">
          <SelectItem v-for="item in items" :key="item.key" :value="item.key" :text-value="item.label" class="dop-option">
            <SelectItemText>{{ item.label }}</SelectItemText>
            <SelectItemIndicator><Check :size="16" aria-hidden="true" /></SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
