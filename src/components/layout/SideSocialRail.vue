<script setup lang="ts">
import SocialLinks from './SocialLinks.vue'

/** Desktop-only fixed social rail on the left edge. */
</script>

<template>
  <aside
    aria-label="Social links"
    class="fixed left-[clamp(1.25rem,4vw,4.5rem)] top-[43dvh] z-30 hidden text-theme-ink lg:block"
  >
    <SocialLinks vertical />
  </aside>
</template>
