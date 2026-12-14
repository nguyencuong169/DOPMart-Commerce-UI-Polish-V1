<script setup lang="ts">
import { Primitive } from 'reka-ui'
import AppIcon from '../AppIcon.vue'
defineProps<{ icon: string; label: string; action?: string; disabled?: boolean; type?: 'button' | 'submit'; dialog?: boolean }>()
</script>

<template>
  <Primitive as="button" :type="type ?? 'button'" class="icon-btn" :data-act="action" :aria-label="label" :title="label"
    :aria-haspopup="dialog ? 'dialog' : undefined" :disabled="disabled">
    <AppIcon :name="icon" /><slot />
  </Primitive>
</template>
