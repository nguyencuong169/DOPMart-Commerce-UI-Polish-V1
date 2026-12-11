<script setup lang="ts">
import { ref } from 'vue'
import ContainerIcon from '@/assets/brand/ContainerIcon.vue'
import { VOLUMES, type VolumeId } from '@/data/products'

/**
 * Size ladder (0.3 L can → 2 L bottle) implemented as an accessible
 * radiogroup with roving tabindex and arrow-key navigation.
 */
const model = defineModel<VolumeId>({ required: true })
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const buttons = ref<HTMLButtonElement[]>([])

function onKeydown(e: KeyboardEvent, index: number): void {
  const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!delta) return
  e.preventDefault()
  const next = (index + delta + VOLUMES.length) % VOLUMES.length
  model.value = VOLUMES[next]!.id
  buttons.value[next]?.focus()
}
</script>

<template>
  <div role="radiogroup" aria-label="Container size" class="flex items-end" :class="compact ? 'justify-between gap-1' : 'gap-5 xl:gap-7'">
    <button
      v-for="(v, i) in VOLUMES"
      :key="v.id"
      ref="buttons"
      type="button"
      role="radio"
      :aria-checked="model === v.id"
      :aria-label="`${v.liters} litre ${v.container === 'bottle' ? 'bottle' : 'can'}, $${v.price.toFixed(2)}`"
      :tabindex="model === v.id ? 0 : -1"
      class="group flex flex-col items-center gap-2 rounded-md px-1 pb-1 pt-2 transition-[color,opacity,transform] duration-300 ease-out-expo"
      :class="model === v.id ? 'text-theme-ink' : 'text-theme-ink/45 hover:text-theme-ink/80'"
      @click="model = v.id"
      @keydown="onKeydown($event, i)"
    >
      <ContainerIcon
        :kind="v.container"
        :liters="v.liters"
        class="w-5 transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5"
        :class="[compact ? 'h-9' : 'h-12', model === v.id ? 'scale-110 drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)]' : '']"
      />
      <span class="tabular text-[11px]" :class="model === v.id ? 'font-bold' : 'font-medium'">{{ v.id }}</span>
    </button>
  </div>
</template>
