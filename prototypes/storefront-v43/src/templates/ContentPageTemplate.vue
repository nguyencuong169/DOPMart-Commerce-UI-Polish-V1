<script setup lang="ts">
defineProps<{ title?: string; description?: string; narrow?: boolean; embedded?: boolean }>()
</script>

<template>
  <div class="content-page" :class="{ 'content-page-narrow': narrow, 'content-page-embedded': embedded }">
    <header v-if="title && !embedded" class="content-heading">
      <h1 class="signature-title signature-display">{{ title }}</h1>
      <slot name="heading-actions" />
      <p v-if="description">{{ description }}</p>
    </header>
    <slot />
  </div>
</template>
