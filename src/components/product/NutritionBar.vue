<script setup lang="ts">
import { computed } from 'vue'
import { dailyPercent, scaleNutrition, type Flavor, type VolumeOption } from '@/data/products'
import NutritionCard from './NutritionCard.vue'

/** Five "Nutrition Facts" tiles that follow the selected flavor + volume. */
const props = defineProps<{ flavor: Flavor; volume: VolumeOption; stacked?: boolean }>()

const n = computed(() => scaleNutrition(props.flavor.nutrition, props.volume.ml))

const cards = computed(() => [
  { key: 'calories', label: 'Amount Per Serving', value: n.value.calories, unit: 'cl', percent: dailyPercent('calories', n.value.calories), decimals: 0 },
  { key: 'fatG', label: 'Total Fat', value: n.value.fatG, unit: 'g', percent: dailyPercent('fatG', n.value.fatG), decimals: 0 },
  { key: 'sodiumMg', label: 'Sodium', value: n.value.sodiumMg, unit: 'mg', percent: dailyPercent('sodiumMg', n.value.sodiumMg), decimals: 0 },
  { key: 'carbsG', label: 'Total Carbohydrate', value: n.value.carbsG, unit: 'g', percent: dailyPercent('carbsG', n.value.carbsG), decimals: 0 },
  { key: 'proteinG', label: 'Protein', value: n.value.proteinG, unit: 'g', percent: dailyPercent('proteinG', n.value.proteinG), decimals: 0 },
])
</script>

<template>
  <section aria-label="Nutrition facts">
    <h2 class="font-display text-[clamp(0.8rem,0.95vw,1rem)] font-bold uppercase tracking-[0.04em]">Nutrition Facts</h2>
    <div
      class="mt-[clamp(0.6rem,1.4dvh,1rem)] grid gap-[3px]"
      :class="stacked ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-5'"
    >
      <NutritionCard
        v-for="(c, i) in cards"
        :key="c.key"
        :label="c.label"
        :value="c.value"
        :unit="c.unit"
        :percent="c.percent"
        :decimals="c.decimals"
        :highlight="i === 0"
        :class="stacked ? 'min-h-[5.5rem]' : 'min-h-[clamp(5.5rem,13dvh,8rem)]'"
      />
    </div>
    <p class="mt-[clamp(0.5rem,1.2dvh,0.9rem)] text-[clamp(0.58rem,0.66vw,0.72rem)] leading-relaxed text-white/60">
      Not a significant source of other nutrients.<br />
      *Percent Daily Values are based on a 2,000 calorie diet.
    </p>
  </section>
</template>
