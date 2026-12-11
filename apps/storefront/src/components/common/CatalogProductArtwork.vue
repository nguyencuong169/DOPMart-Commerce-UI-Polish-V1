<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import type { Product } from '../../types';
import { comboComponents, loadCombos, loadProducts } from '../../stores/catalog';
import ComboArtwork from './ComboArtwork.vue';
import ProductArtworkImage from './ProductArtworkImage.vue';
import ProductPackshot from './ProductPackshot.vue';

type ArtworkProduct = Pick<Product, 'id' | 'name' | 'unit'> & {
  category?: string;
  imagePath?: string | null;
};

const props = withDefaults(defineProps<{
  product?: ArtworkProduct | null;
  priority?: boolean;
  eager?: boolean;
  alt?: string;
  framed?: boolean;
}>(), { priority: false, eager: false });

const isCombo = computed(() => props.product?.category === 'combo' || !!props.product?.id.startsWith('combo:'));
const components = computed(() => props.product ? comboComponents.value.get(props.product.id) ?? [] : []);

watchEffect(() => {
  if (isCombo.value) {
    void loadProducts();
    void loadCombos();
  }
});
</script>

<template>
  <ComboArtwork
    v-if="isCombo && components.length"
    :items="components"
    :eager="eager"
    :priority="priority"
  />
  <ProductPackshot
    v-else-if="!isCombo && product && framed"
    :product="product" :eager="eager" :priority="priority" :alt="alt"
  />
  <ProductArtworkImage
    v-else-if="!isCombo"
    :product="product"
    :eager="eager"
    :priority="priority"
    :alt="alt"
  />
</template>
