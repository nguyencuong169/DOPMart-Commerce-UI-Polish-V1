<script setup lang="ts">
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import AppIcon from '../AppIcon.vue'

const props = defineProps<{
  value: number
  label: string
  options: readonly { value: number; label: string; icon?: string; text?: string; detail?:string; note?:string; disabled?:boolean }[]
  controls?: string
  vertical?: boolean
  showLabels?: boolean
}>()
const emit = defineEmits<{ change: [value: number] }>()
function change(value: unknown) {
 if (typeof value !== 'string' || value === '') return
 const next = Number(value)
 if (next !== props.value && props.options.some(option => option.value === next && !option.disabled)) emit('change', next)
}
</script>

<template>
  <ToggleGroupRoot type="single" :orientation="vertical ? 'vertical' : 'horizontal'" :aria-label="label" :model-value="String(value)" @update:model-value="change">
    <ToggleGroupItem v-for="option in options" :key="option.value" :value="String(option.value)" :disabled="option.disabled"
      :aria-label="[option.label,option.note].filter(Boolean).join(', ')" :title="option.icon && !showLabels ? option.label : undefined" :aria-controls="controls" :aria-pressed="option.value === value">
      <AppIcon v-if="option.icon" :name="option.icon" />
      <span v-if="!option.icon || showLabels">{{ option.text ?? option.label }}</span>
      <small v-if="option.detail" aria-hidden="true">{{ option.detail }}</small>
      <small v-if="option.note" aria-hidden="true">{{ option.note }}</small>
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>
