<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Package } from '@lucide/vue';
import { productPhotoSize } from '../../../../product-photo-size';
import type { Product } from '../../types';
import { resolveProductImageUrl } from '../../utils/productArtwork';
const props=withDefaults(defineProps<{product?:Pick<Product,'id'|'name'|'unit'|'imagePath'>|null;priority?:boolean;eager?:boolean;alt?:string}>(),{priority:false});
const failed=ref(false);
const source = computed(() => resolveProductImageUrl(props.product?.imagePath));
const size = computed(() => {
  const photo = productPhotoSize(source.value);
  return photo && { '--photo-scale': photo.scale, '--photo-foot': photo.foot };
});
watch(source,()=>{failed.value=false;});
</script>
<template>
  <img v-if="source && !failed" :src="source" :style="size" :alt="alt??product?.name??'Sản phẩm'" width="240" height="240" :loading="priority || eager ? 'eager' : 'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" @error="failed=true"/>
  <span v-else-if="product?.id" class="artwork-empty" role="img" :aria-label="alt??product?.name??'Sản phẩm chưa có ảnh'"><Package :size="40" :stroke-width="1.5" aria-hidden="true"/></span>
</template>

<style scoped>
/* Keep full-resolution zoom and compact cart icons independent of shelf size. */
img.product-img, .pdp25-stage > img, .commerce223-combo-slot > img {
  scale: var(--photo-scale, 1);
}
/* Neutral on purpose: it inherits the surrounding text colour, so every storefront version reads it. */
.artwork-empty { display: grid; place-items: center; inline-size: 100%; block-size: 100%; min-block-size: 96px; aspect-ratio: 1; color: color-mix(in srgb, currentColor 30%, transparent); }
</style>
