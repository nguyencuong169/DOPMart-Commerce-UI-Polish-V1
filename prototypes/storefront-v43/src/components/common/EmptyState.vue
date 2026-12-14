<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
defineProps<{ title: string; description: string; icon: string }>()
</script>

<template>
  <div class="empty">
    <AppIcon :name="icon" /><h3>{{ title }}</h3><p>{{ description }}</p>
    <slot />
  </div>
</template>
