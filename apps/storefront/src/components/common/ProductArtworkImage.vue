<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getProductArtwork } from '../../utils/productArtwork';
import type { Product } from '../../types';

const props = withDefaults(defineProps<{
  product?: Pick<Product, 'imagePath' | 'name'> | null;
  priority?: boolean;
  eager?: boolean;
  alt?: string;
}>(), { priority: false });
const source = computed(() => getProductArtwork(props.product));
const failed = ref(false);
watch(source, () => { failed.value = false; });
function onImageError() { failed.value = true; }
</script>

<template>
  <img
    v-if="source && !failed"
    :src="source"
    :alt="alt ?? product?.name ?? ''"
    width="240"
    height="240"
    :loading="priority || eager ? 'eager' : 'lazy'"
    decoding="async"
    :fetchpriority="priority ? 'high' : 'auto'"
    @error="onImageError"
  />
</template>
