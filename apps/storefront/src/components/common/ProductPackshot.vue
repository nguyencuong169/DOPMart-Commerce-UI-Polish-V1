<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Product } from '../../types';
import { resolveProductImageUrl } from '../../utils/productArtwork';
import { measurePackshot, naturalPackshotFit } from '../../utils/packshotFrame';

const props = defineProps<{ product: Pick<Product,'name'|'imagePath'>; priority?: boolean; eager?: boolean; alt?: string }>();
const source = computed(() => resolveProductImageUrl(props.product.imagePath));
const cors = ref(true);
const failed = ref(false);
const fit = ref(naturalPackshotFit);
watch(source, () => { cors.value = true; failed.value = false; fit.value = naturalPackshotFit; });
function load(event: Event) {
  const img = event.currentTarget as HTMLImageElement;
  if (cors.value) fit.value = measurePackshot(img);
}
function fail() {
  if (cors.value && /^https?:\/\//i.test(source.value)) cors.value = false;
  else failed.value = true;
}
const size = computed(() => ({
  '--packshot-scale': fit.value.scale,
  '--packshot-x': `${fit.value.x}%`,
  '--packshot-y': `${fit.value.y}%`,
}));
</script>

<template>
  <span class="product-packshot">
    <img v-if="source && !failed" :key="source + ':' + cors" :style="size"
      :crossorigin="cors ? 'anonymous' : undefined" :src="source" :alt="alt ?? product.name"
      width="240" height="240" draggable="false" :loading="eager || priority ? 'eager' : 'lazy'"
      decoding="async" :fetchpriority="priority ? 'high' : 'auto'" @load="load" @error="fail" />
  </span>
</template>

<style scoped>
.product-packshot {
  display: grid;
  grid-template: minmax(0,1fr) / minmax(0,1fr);
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  min-width: 0;
}
.product-packshot > img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transform: translate(var(--packshot-x, 0%), var(--packshot-y, 0%)) scale(var(--packshot-scale, 1));
}
</style>
