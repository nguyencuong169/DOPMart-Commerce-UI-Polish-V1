<script setup lang="ts">
import { computed } from 'vue'
import { dailyPercent, scaleNutrition, type Flavor, type Nutrition, type VolumeOption } from '@/data/products'
import NutritionCard from './NutritionCard.vue'

const props = defineProps<{
  flavor: Flavor
  volume: VolumeOption
}>()

interface Fact {
  key: keyof Nutrition
  label: string
  unit: string
  decimals: number
}

const FACTS: readonly Fact[] = [
  { key: 'calories', label: 'Amount Per Serving', unit: 'cal', decimals: 0 },
  { key: 'fatG', label: 'Fat', unit: 'g', decimals: 0 },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg', decimals: 0 },
  { key: 'carbsG', label: 'Total Carbohydrate', unit: 'g', decimals: 0 },
  { key: 'proteinG', label: 'Protein', unit: 'g', decimals: 0 },
]

const scaled = computed(() => scaleNutrition(props.flavor.nutrition, props.volume.ml))
</script>

<template>
  <section aria-labelledby="nutrition-heading">
    <div class="mb-3 flex items-baseline justify-between gap-4">
      <h2 id="nutrition-heading" class="eyebrow text-theme-ink">Nutrition Facts</h2>
      <p class="tabular text-[11px] text-theme-ink/65">
        Per {{ volume.ml }} ml serving
        <span class="ml-1.5 text-theme-ink/45 sm:hidden">· Swipe →</span>
      </p>
    </div>
    <ul
      class="-mx-5 flex snap-x snap-mandatory gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0"
    >
      <li v-for="(fact, i) in FACTS" :key="fact.key" class="w-[30%] min-w-[104px] shrink-0 snap-start sm:w-auto sm:min-w-0">
        <NutritionCard
          :label="fact.label"
          :value="scaled[fact.key]"
          :unit="fact.unit"
          :percent="dailyPercent(fact.key, scaled[fact.key])"
          :highlight="i === 0"
        />
      </li>
    </ul>
    <p class="mt-3 max-w-[52ch] text-[11px] leading-relaxed text-theme-ink/55">
      * Percent Daily Values are based on a 2,000 calorie diet. Values update with the selected container size.
    </p>
  </section>
</template>
