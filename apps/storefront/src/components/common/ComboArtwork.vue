<script setup lang="ts">
import { computed } from 'vue';
import { vPackRetail } from '../../../../pack-retail-directive';
import type { PackRetailPrice } from '../../../../combo-retail-comparison';
import type { Product } from '../../types';
import { productPhotoSize } from '../../../../product-photo-size';
import { resolveProductImageUrl } from '../../utils/productArtwork';
import ProductArtworkImage from './ProductArtworkImage.vue';
import { packCardMotif, packCardPaint } from '@storefront-pack-design';
const props=defineProps<{items:Product[];eager?:boolean;priority?:boolean;responsiveSizes?:string;floor?:boolean;remaining?:number;retail?:ReadonlyMap<string, PackRetailPrice>}>();
const visible=computed(()=>props.items.slice(0,4));
// Fit the entire set to one optical unit, not each photo independently.
// Unknown/opaque uploads count as a full canvas; their artwork must never clip.
const artworkFit=computed(()=>{
  const count=visible.value.length;
  if(count!==2 && (__STOREFRONT_DESIGN__!=='v1' || count<3)) return undefined;
  const photos=visible.value.map(p=>productPhotoSize(resolveProductImageUrl(p.imagePath)));
  return {
    '--combo-fit-width': Math.max(...photos.map(p=>p?.width??1)),
    '--combo-fit-edge': Math.max(...photos.map(p=>p?.edge??1)),
    // A scaled image stays centred. Its upper/lower transparent margins may
    // differ, so fit to the larger distance from the centre, not just its edge.
    ...(count>2 ? { '--combo-fit-height': Math.max(...photos.map(p=>{
      if(!p) return 1;
      const bottom=p.scale/2-p.foot;
      return 2*Math.max(bottom,p.edge-bottom);
    })) } : {}),
  };
});
const repeated=computed(()=>new Set(visible.value.map(item=>item.id)).size < visible.value.length);
const remaining=computed(()=>props.remaining??Math.max(0,props.items.length-visible.value.length));
const tones=computed(()=>__STOREFRONT_DESIGN__ === 'v3' ? visible.value.map(p => packCardPaint(p)) : []);
</script>
<template>
  <div class="commerce223-combo-art" :class="{ 'combo-has-floor': floor }" :data-count="visible.length" :style="artworkFit" :data-repeated="repeated || undefined">
    <div v-for="(item,i) in visible" :key="i+':'+item.id" class="commerce223-combo-slot" v-pack-retail="retail?.get(item.id)" :data-v2-tone="tones[i] && 'pack'" :data-v3-pack-motif="packCardMotif(item)" :style="tones[i]"><ProductArtworkImage :product="item" combo :eager="eager" :priority="priority" :responsive-sizes="responsiveSizes"/></div>
    <span v-if="remaining" class="commerce223-combo-more">+{{remaining}} món</span>
  </div>
</template>
