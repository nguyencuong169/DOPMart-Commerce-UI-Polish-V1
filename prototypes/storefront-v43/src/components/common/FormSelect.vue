<script setup lang="ts">
import { SelectContent, SelectIcon, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal,
  SelectRoot, SelectTrigger, SelectValue, SelectViewport } from 'reka-ui'
import AppIcon from '../AppIcon.vue'

defineProps<{
  id: string
  name: string
  options: readonly string[]
  optionLabels?: Readonly<Record<string,string>>
  required?: boolean
  error?: string
  describedBy?: string
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <SelectRoot v-model="model" :name="name" :required="required">
    <SelectTrigger :id="id" class="common-select" :aria-labelledby="id+'-label'"
      :aria-describedby="describedBy" :aria-invalid="error ? 'true' : undefined">
      <SelectValue placeholder="Chọn một mục" />
      <SelectIcon as-child><AppIcon name="select-team" /></SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent class="common-select-list" position="popper" :side-offset="6" :collision-padding="10">
        <SelectViewport>
          <SelectItem v-for="option in options" :key="option" :value="option" class="common-select-option">
            <SelectItemText>{{ optionLabels?.[option] ?? option }}</SelectItemText>
            <SelectItemIndicator as-child><AppIcon name="tick" /></SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
