<script setup lang="ts">
import { computed } from 'vue'
import { dailyPercent, scaleNutrition, type Flavor, type VolumeOption } from '@/data/products'
import NutritionCard from './NutritionCard.vue'

/** Five compact "Nutrition Facts" tiles matching the desktop reference proportions. */
const props = defineProps<{ flavor: Flavor; volume: VolumeOption; stacked?: boolean }>()

const n = computed(() => scaleNutrition(props.flavor.nutrition, props.volume.ml))

const cards = computed(() => [
  {
    key: 'calories',
    label: 'Amount\nPer Serving',
    value: n.value.calories,
    unit: 'cl',
    spaceUnit: true,
    percent: dailyPercent('calories', n.value.calories),
    decimals: 0,
  },
  {
    key: 'fatG',
    label: 'Total Fat',
    value: n.value.fatG,
    unit: 'g',
    spaceUnit: false,
    percent: dailyPercent('fatG', n.value.fatG),
    decimals: 0,
  },
  {
    key: 'sodiumMg',
    label: 'Sodium',
    value: n.value.sodiumMg,
    unit: 'mg',
    spaceUnit: false,
    percent: dailyPercent('sodiumMg', n.value.sodiumMg),
    decimals: 0,
  },
  {
    key: 'carbsG',
    label: 'Total Carbohydrate',
    value: n.value.carbsG,
    unit: 'g',
    spaceUnit: false,
    percent: dailyPercent('carbsG', n.value.carbsG),
    decimals: 0,
  },
  {
    key: 'proteinG',
    label: 'Protein',
    value: n.value.proteinG,
    unit: 'g',
    spaceUnit: false,
    percent: dailyPercent('proteinG', n.value.proteinG),
    decimals: 0,
  },
])
</script>

<template>
  <section aria-label="Nutrition facts" class="w-full max-w-[428px]">
    <h2 class="font-display text-[10.5px] font-bold uppercase tracking-[0.05em] text-white">
      Nutrition Facts
    </h2>
    <div
      class="mt-2.5 grid gap-[2px]"
      :class="stacked ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-5'"
    >
      <NutritionCard
        v-for="(c, i) in cards"
        :key="c.key"
        :label="c.label"
        :value="c.value"
        :unit="c.unit"
        :space-unit="c.spaceUnit"
        :percent="c.percent"
        :decimals="c.decimals"
        :highlight="i === 0"
        :class="stacked ? 'min-h-[76px]' : 'h-[78px]'"
      />
    </div>
    <p class="mt-2.5 text-[8.5px] leading-[1.45] text-white/55">
      Not a significant source of other nutrients.<br />
      *Percent Daily Values are based on a 2,000 calorie diet.
    </p>
  </section>
</template>
