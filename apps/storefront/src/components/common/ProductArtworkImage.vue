<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getProductArtwork, compactProductArtwork, NO_PRODUCT_ARTWORK } from '../../utils/productArtwork';
import type { Product } from '../../types';
const props=withDefaults(defineProps<{product?:Pick<Product,'name'|'unit'|'artType'|'imageData'|'imagePath'>|null;priority?:boolean;eager?:boolean;alt?:string}>(),{priority:false});
const source=computed(()=>getProductArtwork(props.product));
const compact=computed(()=>props.priority?source.value:compactProductArtwork(source.value));
const failureLevel=ref(0);
watch([source,compact],()=>failureLevel.value=0);
const displaySource=computed(()=>failureLevel.value===2?NO_PRODUCT_ARTWORK:failureLevel.value===1?source.value:compact.value);
function recover(){if(displaySource.value===NO_PRODUCT_ARTWORK)return;failureLevel.value=displaySource.value===source.value?2:1;}
</script>
<template>
  <img :src="displaySource" :alt="alt??product?.name??'Sản phẩm chưa có hình ảnh'" width="240" height="240" :loading="priority||eager?'eager':'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" @error="recover"/>
</template>
