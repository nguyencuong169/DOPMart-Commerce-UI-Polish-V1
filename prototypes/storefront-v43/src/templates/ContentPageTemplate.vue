<script setup lang="ts">
defineProps<{ title: string; description?: string; narrow?: boolean }>()
</script>

<template>
  <div class="content-page" :class="{ 'content-page-narrow': narrow }">
    <header class="content-heading">
      <h1 class="signature-title signature-display">{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </header>
    <slot />
  </div>
</template>
