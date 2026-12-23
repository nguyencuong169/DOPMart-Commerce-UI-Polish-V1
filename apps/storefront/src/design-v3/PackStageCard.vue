<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../types';
import type { StagePaint } from './packTone';
import { packCardMotif, packCardWord, packCardPaint } from './packCardDesign';

const props = defineProps<{
  product?: Product;
  items?: readonly Product[];
  tone?: StagePaint;
  loading?: boolean;
  unavailable?: boolean;
  featured?: boolean;
}>();
const combo = computed(() => props.product?.category === 'combo');
const visible = computed(() => (props.items ?? []).slice(0, 4));
const tone = computed(() => !props.loading && !combo.value ? packCardPaint(props.product, props.tone) : undefined);
const motif = computed(() => !props.loading && tone.value?.['--v3-tone-base'] ? packCardMotif(props.product) : undefined);
const word = computed(() => !props.loading && !props.unavailable && tone.value?.['--v3-tone-base'] ? packCardWord(props.product, motif.value) : undefined);
const surface = computed(() => props.loading ? undefined : combo.value ? 'combo' :
  tone.value?.['--v3-tone-base'] ? 'color' : 'neutral');
const columns = computed(() => visible.value.map(product => ({
  product, paint: packCardPaint(product), motif: packCardMotif(product),
})));
</script>

<template>
  <article
    :data-v2-tone="!loading && !combo ? 'pack' : undefined"
    :data-v3-pack-surface="surface"
    :data-v3-pack-motif="motif"
    :data-v3-pack-feature="featured || undefined"
    :data-combo-count="columns.length || undefined"
    :style="tone">
    <span v-if="columns.length" class="v2-combo-columns" aria-hidden="true">
      <i v-for="(column,i) in columns" :key="i+':'+column.product.id" data-v2-tone="pack" :data-v3-pack-motif="column.motif" :style="column.paint"/>
    </span>
    <span v-if="word" class="v3-pack-card-word" :data-long="word.length>6 || undefined" aria-hidden="true">{{word}}</span>
    <slot/>
  </article>
</template>
