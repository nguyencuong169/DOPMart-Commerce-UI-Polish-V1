<script setup lang="ts">
import { RouterLink } from 'vue-router'

const year = new Date().getFullYear()
const LINKS = [
  { label: 'TOU', to: '/legal/terms' },
  { label: 'Privacy', to: '/legal/privacy' },
  { label: 'Community', to: '/legal/community' },
  { label: 'Help', to: '/contact' },
] as const
</script>

<template>
  <footer class="relative z-10 flex flex-col items-center justify-between gap-3 px-[clamp(1.5rem,10vw,10rem)] py-6 text-[11px] text-theme-ink/70 sm:flex-row">
    <p>© {{ year }} Pepsi, Inc. All Rights Reserved.</p>
    <ul class="flex items-center gap-6">
      <li v-for="l in LINKS" :key="l.to">
        <RouterLink :to="l.to" class="font-medium transition-colors hover:text-theme-ink">{{ l.label }}</RouterLink>
      </li>
    </ul>
  </footer>
</template>
