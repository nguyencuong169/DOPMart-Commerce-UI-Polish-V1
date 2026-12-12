<script setup lang="ts">
import { RouterLink } from 'vue-router'

const LINKS = [
  { label: 'Terms', to: '/legal/terms' },
  { label: 'Privacy', to: '/legal/privacy' },
  { label: 'Community', to: '/legal/community' },
  { label: 'Help', to: '/contact' },
] as const
</script>

<template>
  <footer class="relative z-10 flex flex-col items-center justify-between gap-2 px-[5.5%] py-4 text-[10px] text-theme-ink/45 sm:flex-row">
    <p>2020 © Pepsi, Inc. All Rights Reserved.</p>
    <ul class="flex items-center gap-6">
      <li v-for="l in LINKS" :key="l.to">
        <RouterLink :to="l.to" class="transition-colors hover:text-theme-ink/90">{{ l.label }}</RouterLink>
      </li>
    </ul>
  </footer>
</template>
