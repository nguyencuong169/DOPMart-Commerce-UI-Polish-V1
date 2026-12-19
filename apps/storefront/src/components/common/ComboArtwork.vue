<script setup lang="ts">
import { computed } from 'vue';
import type { Product } from '../../types';
import ProductArtworkImage from './ProductArtworkImage.vue';
const props=defineProps<{items:Product[];eager?:boolean;priority?:boolean;floor?:boolean}>();
const visible=computed(()=>props.items.slice(0,4));
</script>
<template>
  <div class="commerce223-combo-art" :class="{ 'combo-has-floor': floor }" :data-count="visible.length">
    <div v-for="item in visible" :key="item.id" class="commerce223-combo-slot"><ProductArtworkImage :product="item" :eager="eager" :priority="priority"/></div>
    <span v-if="items.length>4" class="commerce223-combo-more">+{{items.length-4}} món</span>
  </div>
</template>
