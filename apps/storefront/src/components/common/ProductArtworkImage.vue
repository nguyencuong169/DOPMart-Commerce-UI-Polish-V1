<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { Package } from '@lucide/vue';
import { packshotMatte } from '../../../../packshot-white-matte';
import { productPhotoSize } from '../../../../product-photo-size';
import type { Product } from '../../types';
import { resolveProductImageUrl } from '../../utils/productArtwork';
import { productThumbnailSrcset } from '../../../../product-artwork-variants';
const props=withDefaults(defineProps<{product?:Pick<Product,'id'|'name'|'unit'|'imagePath'>|null;priority?:boolean;eager?:boolean;alt?:string;combo?:boolean;responsiveSizes?:string}>(),{priority:false});
const failed=ref(false);
const thumbnailFailed=ref(false);
// Marks a decoded photo so a stage can show its wait state and floor only around a real pack.
const loaded=ref(false);
const matte=ref<string>();
const photo=ref<HTMLImageElement|null>(null);
const source = computed(() => resolveProductImageUrl(props.product?.imagePath));
const srcset=computed(()=>props.responsiveSizes && !props.priority && !thumbnailFailed.value ? productThumbnailSrcset(source.value):undefined);
const calibration = computed(() => productPhotoSize(source.value));
const size = computed(() => {
  const photo = calibration.value;
  return photo && { '--photo-scale': photo.scale, '--photo-foot': photo.foot, '--photo-width': photo.width, '--photo-edge': photo.edge };
});
watch(source,()=>{failed.value=false;thumbnailFailed.value=false;loaded.value=false;matte.value=undefined;});
async function decoded(){
  loaded.value=true;const current=photo.value;if(!props.combo||!current)return;
  const url=current.currentSrc||current.src;const mask=await packshotMatte(current);
  if(photo.value===current&&(current.currentSrc||current.src)===url)matte.value=mask;
}
function handleImageError(){
 if(srcset.value&&!thumbnailFailed.value){thumbnailFailed.value=true;loaded.value=false;matte.value=undefined;}else failed.value=true;
}
// A cached photo can finish before the load listener matters.
onMounted(()=>{ if (photo.value?.complete && photo.value.naturalWidth) void decoded(); });
</script>
<template>
  <img v-if="source && !failed" ref="photo" :src="source" :srcset="srcset" :sizes="srcset ? responsiveSizes : undefined" :style="[size, matte ? { maskImage: 'url('+matte+')', maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' } : undefined]" :data-combo-matte="!!matte || undefined" :alt="alt??product?.name??'Sản phẩm'" width="240" height="240" :loading="priority || eager ? 'eager' : 'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" :data-loaded="loaded || undefined" :data-photo-calibrated="!!calibration || undefined" :data-photo-bag="calibration?.bag || undefined" @load="decoded" @error="handleImageError"/>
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
