<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import type { Product } from '../../types';
import { comboComponents, loadCombos, loadProducts } from '../../stores/catalog';
import ComboArtwork from './ComboArtwork.vue';
import ProductArtworkImage from './ProductArtworkImage.vue';
import { COMPACT_PRODUCT_SIZES } from '../../../../product-artwork-variants';

type ArtworkProduct = Pick<Product, 'id' | 'name' | 'unit'> & {
  category?: string;
  imagePath?: string | null;
};

const props = withDefaults(defineProps<{
  product?: ArtworkProduct | null;
  priority?: boolean;
  floor?: boolean;
  eager?: boolean;
  alt?: string;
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
    :floor="floor"
    :eager="eager"
    :priority="priority"
    :responsive-sizes="COMPACT_PRODUCT_SIZES"
  />
  <ProductArtworkImage
    v-else
    :product="isCombo && product ? { ...product, imagePath: null } : product"
    :eager="eager"
    :priority="priority"
    :responsive-sizes="COMPACT_PRODUCT_SIZES"
    :alt="alt"
  />
</template>
