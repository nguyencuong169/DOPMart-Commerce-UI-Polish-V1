<script setup lang="ts">
import SocialLinks from './SocialLinks.vue'

/** Desktop-only fixed social rail aligned on the 5.5% left axis. */
</script>

<template>
  <aside
    aria-label="Social links"
    class="fixed left-[5.5%] top-[55%] z-30 hidden -translate-y-1/2 text-theme-ink lg:block"
  >
    <SocialLinks vertical />
  </aside>
</template>
