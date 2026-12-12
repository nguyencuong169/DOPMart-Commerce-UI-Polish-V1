<script setup lang="ts">
import { VOLUMES, type VolumeId } from '@/data/products'
import ContainerIcon from '@/assets/brand/ContainerIcon.vue'

/**
 * Radio group of 6 container silhouettes (`0,3` .. `2` L) sized to match the
 * exact width of the 5-card Nutrition Facts bar on desktop (~428px) and slim
 * miniature proportions on mobile.
 */
const model = defineModel<VolumeId>({ required: true })

const label = (id: VolumeId): string => id.replace('.', ',')
</script>

<template>
  <div
    role="radiogroup"
    aria-label="Container size in litres"
    class="flex w-full max-w-[310px] items-end justify-between lg:max-w-[428px]"
  >
    <button
      v-for="v in VOLUMES"
      :key="v.id"
      type="button"
      role="radio"
      :aria-checked="model === v.id"
      :aria-label="`${label(v.id)} litres`"
      class="group flex w-11 min-h-11 flex-col items-center gap-1.5 rounded py-0.5 focus-visible:ring-2 focus-visible:ring-white text-white outline-none transition-opacity duration-200"
      :class="model === v.id ? 'opacity-100' : 'opacity-40 hover:opacity-80'"
      @click="model = v.id"
    >
      <ContainerIcon
        :kind="v.container"
        :liters="v.liters"
        class="h-[33px] w-full transition-transform duration-200 ease-out group-hover:-translate-y-0.5 lg:h-[38px]"
      />
      <span
        class="tabular text-[11px] tracking-[0.02em] "
        :class="model === v.id ? 'font-bold text-white' : 'font-normal text-white/80'"
      >
        {{ label(v.id) }}
      </span>
    </button>
  </div>
</template>
