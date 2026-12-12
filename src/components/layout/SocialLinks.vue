<script setup lang="ts">
import { Facebook, Instagram, Twitter, Youtube } from 'lucide-vue-next'

withDefaults(defineProps<{ vertical?: boolean }>(), { vertical: false })

const SOCIALS = [
  { label: 'Pepsi on Instagram', href: 'https://www.instagram.com/pepsi', icon: Instagram },
  { label: 'Pepsi on YouTube', href: 'https://www.youtube.com/pepsi', icon: Youtube },
  { label: 'Pepsi on X (Twitter)', href: 'https://x.com/pepsi', icon: Twitter },
  { label: 'Pepsi on Facebook', href: 'https://www.facebook.com/pepsi', icon: Facebook },
] as const
</script>

<template>
  <ul :class="vertical ? 'flex flex-col items-center gap-[clamp(0.5rem,3.2dvh,1.9rem)]' : ''">
    <li v-for="s in SOCIALS" :key="s.href">
      <a
        :href="s.href"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="s.label"
        class="icon-btn h-9 w-9 text-current opacity-80 hover:opacity-100"
      >
        <component :is="s.icon" class="h-4 w-4" :stroke-width="2" />
      </a>
    </li>
  </ul>
</template>
