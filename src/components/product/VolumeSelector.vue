<script setup lang="ts">
import { VOLUMES, type VolumeId } from '@/data/products'
import ContainerIcon from '@/assets/brand/ContainerIcon.vue'

/** Radio group of container silhouettes: 0,3 · 0,33 · 0,5 · 1 · 1,5 · 2 (litres). */
const model = defineModel<VolumeId>({ required: true })

const label = (id: VolumeId): string => id.replace('.', ',')
</script>

<template>
  <div
    role="radiogroup"
    aria-label="Container size in litres"
    class="flex items-end justify-between gap-1 sm:justify-start sm:gap-[clamp(0.75rem,3.4vw,3.4rem)]"
  >
    <button
      v-for="v in VOLUMES"
      :key="v.id"
      type="button"
      role="radio"
      :aria-checked="model === v.id"
      :aria-label="`${label(v.id)} litres`"
      class="group flex w-[clamp(2.4rem,3.6vw,3.8rem)] flex-col items-center gap-[clamp(0.35rem,0.9dvh,0.6rem)] rounded-md py-1 text-white outline-none transition-[opacity,transform] duration-300 ease-out-expo"
      :class="model === v.id ? 'opacity-100' : 'opacity-40 hover:opacity-80'"
      @click="model = v.id"
    >
      <ContainerIcon
        :kind="v.container"
        :liters="v.liters"
        class="h-[clamp(3rem,8dvh,4.75rem)] w-full transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5"
      />
      <span class="tabular text-[clamp(0.65rem,0.8vw,0.8rem)]" :class="model === v.id ? 'font-bold' : 'font-medium'">
        {{ label(v.id) }}
      </span>
    </button>
  </div>
</template>
