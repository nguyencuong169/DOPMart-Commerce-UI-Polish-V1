<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

const route = useRoute()

const SECTIONS = {
  terms: {
    title: 'Terms of Use',
    tabLabel: 'Terms',
    eyebrow: 'Concept Notice · Terms',
    paragraphs: [
      'This web application is a non-commercial UI/UX design & frontend engineering concept demonstrating a cohesive Pepsi digital rebranding system.',
      'All product names, trademarks, flavor descriptions, and brand marks remain the property of their respective owners. Prices, nutrition figures, and checkout flows are simulated for interactive demonstration only — no real orders or payments are processed.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    tabLabel: 'Privacy',
    eyebrow: 'Concept Notice · Privacy',
    paragraphs: [
      'This interactive prototype runs locally in your browser. Cart items are persisted only in your browser localStorage under the key pepsi-concept:cart:v1 so you can test the shopping flow across refreshes.',
      'Newsletter and Contact Us submissions are validated client-side for demonstration purposes and are never transmitted to an external server.',
    ],
  },
  community: {
    title: 'Community Guidelines',
    tabLabel: 'Community',
    eyebrow: 'Concept Notice · Community',
    paragraphs: [
      'Designed around accessibility, responsive craft, and reduced-motion support so every fan can explore flavors, nutrition facts, and capsule drops comfortably across desktop and mobile devices.',
      'Have feedback on the design system or interactive prototype? Reach out via the Contact Us page.',
    ],
  },
} as const

type SectionKey = keyof typeof SECTIONS

const currentKey = computed<SectionKey>(() => {
  const raw = String(route.params.section)
  return raw in SECTIONS ? (raw as SectionKey) : 'terms'
})

const current = computed(() => SECTIONS[currentKey.value])
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-[1440px] justify-center px-5 pb-16 pt-24 sm:px-10 lg:pt-32">
    <div class="w-full max-w-2xl">
      <nav aria-label="Legal sections" class="rise grid grid-cols-3 gap-1.5 sm:gap-2" style="--i: 0">
        <RouterLink
          v-for="(item, key) in SECTIONS"
          :key="key"
          :to="`/legal/${key}`"
          class="grid min-h-11 place-items-center px-1 py-2 text-center font-display text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm"
          :class="
            key === currentKey
              ? 'bg-white text-[#004B93]'
              : 'bg-white/[0.1] text-white/90 hover:bg-white/[0.18] hover:text-white'
          "
        >
          {{ item.tabLabel }}
        </RouterLink>
      </nav>

      <article class="rise mt-8 bg-white/[0.08] p-5 text-white sm:p-10" style="--i: 1">
        <p class="eyebrow text-white/55">{{ current.eyebrow }}</p>
        <h1 class="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{{ current.title }}</h1>
        <div class="mt-5 max-w-[62ch] space-y-4 text-sm leading-relaxed text-white/90 sm:text-base">
          <p v-for="(p, idx) in current.paragraphs" :key="idx">{{ p }}</p>
        </div>
        <div class="mt-8">
          <RouterLink to="/" class="pill-outline pill-sm px-6 py-2.5">Back to Home</RouterLink>
        </div>
      </article>
    </div>
  </div>
</template>
