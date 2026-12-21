<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../../types';
import ProductArtworkImage from './ProductArtworkImage.vue';
import { stageTones } from '@storefront-pack-tone';
const props=defineProps<{items:Product[];eager?:boolean;priority?:boolean;floor?:boolean;remaining?:number}>();
const visible=computed(()=>props.items.slice(0,4));
const repeated=computed(()=>new Set(visible.value.map(item=>item.id)).size < visible.value.length);
const remaining=computed(()=>props.remaining??Math.max(0,props.items.length-visible.value.length));
const tones=computed(()=>__STOREFRONT_DESIGN__ === 'v3' ? stageTones(visible.value) : []);
</script>
<template>
  <div class="commerce223-combo-art" :class="{ 'combo-has-floor': floor }" :data-count="visible.length" :data-repeated="repeated || undefined">
    <div v-for="(item,i) in visible" :key="i+':'+item.id" class="commerce223-combo-slot" :data-v2-tone="tones[i] && 'pack'" :style="tones[i]"><ProductArtworkImage :product="item" :eager="eager" :priority="priority"/></div>
    <span v-if="remaining" class="commerce223-combo-more">+{{remaining}} món</span>
  </div>
</template>
