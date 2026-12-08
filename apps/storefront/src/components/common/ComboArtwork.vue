<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../../types';
import ProductArtworkImage from './ProductArtworkImage.vue';
import { getProductArtwork } from '../../utils/productArtwork';
const props=defineProps<{items:Product[];eager?:boolean;priority?:boolean}>();
const imageItems=computed(()=>props.items.filter(item=>!!getProductArtwork(item)));
const visible=computed(()=>imageItems.value.slice(0,4));
const remaining=computed(()=>Math.max(0,imageItems.value.length-visible.value.length));
</script>
<template>
  <div class="commerce223-combo-art" :data-count="visible.length">
    <ProductArtworkImage v-for="item in visible" :key="item.id" :product="item" :eager="eager" :priority="priority"/>
    <span v-if="remaining>0" class="commerce223-combo-more">+{{remaining}} món</span>
  </div>
</template>
