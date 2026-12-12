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
  <ul :class="vertical ? 'flex flex-col items-center gap-[clamp(0.7rem,2.4dvh,1.35rem)]' : 'flex items-center gap-2'">
    <li v-for="s in SOCIALS" :key="s.href">
      <a
        :href="s.href"
        target="_blank"
        rel="noopener noreferrer"
        :aria-label="s.label"
        class="inline-flex h-7 w-7 items-center justify-center rounded-full text-current opacity-60 transition-opacity duration-200 hover:opacity-100"
      >
        <component :is="s.icon" class="h-[13.5px] w-[13.5px]" :stroke-width="1.8" />
      </a>
    </li>
  </ul>
</template>
