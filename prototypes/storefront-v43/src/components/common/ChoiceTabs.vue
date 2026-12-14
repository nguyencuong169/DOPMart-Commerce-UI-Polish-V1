<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'

const props = defineProps<{ value: string; label: string; tabs: readonly { value: string; label: string }[] }>()
const emit = defineEmits<{ change: [value: string] }>()
function change(value: string | number) {
 if (String(value) !== props.value) emit('change', String(value))
}
</script>

<template>
  <TabsRoot :model-value="value" activation-mode="manual" @update:model-value="change">
    <TabsList class="tabs" :aria-label="label">
      <TabsTrigger v-for="tab in tabs" :key="tab.value" :value="tab.value">{{ tab.label }}</TabsTrigger>
    </TabsList>
    <slot />
  </TabsRoot>
</template>
