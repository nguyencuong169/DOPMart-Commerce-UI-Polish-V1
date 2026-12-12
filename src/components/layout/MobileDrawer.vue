<script setup lang="ts">
import { ref, toRef } from 'vue'
import { RouterLink } from 'vue-router'
import { X, ArrowRight } from 'lucide-vue-next'
import PepsiLogo from '@/assets/brand/PepsiLogo.vue'
import { NAV_LINKS } from '@/router'
import { useOverlay } from '@/composables/useOverlay'
import SocialLinks from './SocialLinks.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
useOverlay(toRef(props, 'open'), () => emit('close'), panel)

const links = [{ label: 'Home', to: '/' }, ...NAV_LINKS, { label: 'Pepsi Shop', to: '/shop' }]
const year = new Date().getFullYear()
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm lg:hidden" aria-hidden="true" @click="emit('close')" />
    </Transition>
    <Transition
      enter-active-class="transition-transform duration-500 ease-out-expo"
      enter-from-class="-translate-x-full"
      leave-active-class="transition-transform duration-300 ease-in"
      leave-to-class="-translate-x-full"
    >
      <aside
        v-if="open"
        ref="panel"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        class="fixed inset-y-0 left-0 z-50 flex w-[86%] max-w-sm flex-col bg-[#00306B] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-white shadow-2xl outline-none [--theme-ink:#fff] [--theme-bg:#00306B] lg:hidden"
      >
        <div class="flex items-center justify-between">
          <PepsiLogo size="sm" />
          <button type="button" class="icon-btn h-11 w-11" aria-label="Close menu" @click="emit('close')">
            <X class="h-6 w-6" />
          </button>
        </div>

        <nav aria-label="Mobile" class="mt-12 flex-1">
          <ul class="space-y-1">
            <li
              v-for="(link, i) in links"
              :key="link.to"
              class="animate-[drawer-in_500ms_cubic-bezier(0.16,1,0.3,1)_both]"
              :style="{ animationDelay: `${80 + i * 50}ms` }"
            >
              <RouterLink
                :to="link.to"
                class="group flex items-center justify-between rounded-lg py-3 font-display text-3xl font-semibold tracking-tight text-white/70 transition-colors hover:text-white [&.router-link-exact-active]:text-white"
                @click="emit('close')"
              >
                {{ link.label }}
                <ArrowRight class="h-5 w-5 -translate-x-2 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
              </RouterLink>
            </li>
          </ul>
        </nav>

        <div class="border-t border-white/15 pt-6">
          <p class="eyebrow mb-3 text-white/50">Follow Pepsi</p>
          <SocialLinks class="flex gap-2" />
          <p class="mt-6 text-[11px] text-white/40">© {{ year }} Pepsi concept. All rights reserved.</p>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style>
@keyframes drawer-in {
  from {
    opacity: 0;
    transform: translateX(-16px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
