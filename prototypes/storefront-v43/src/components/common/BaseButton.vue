<script setup lang="ts">
import { Primitive } from 'reka-ui'
import AppIcon from '../AppIcon.vue'

defineProps<{
  href?: string
  action?: string
  type?: 'button' | 'submit'
  variant?: 'main' | 'light'
  icon?: string
  disabled?: boolean
}>()
</script>

<template>
  <Primitive :as="href ? 'a' : 'button'" class="btn" :class="variant ?? 'main'" :href="href"
    :data-act="action" :type="href ? undefined : type ?? 'button'" :disabled="href ? undefined : disabled">
    <AppIcon v-if="icon" :name="icon" /><slot />
  </Primitive>
</template>
