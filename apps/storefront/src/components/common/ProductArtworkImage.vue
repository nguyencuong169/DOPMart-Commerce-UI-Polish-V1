<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getProductArtwork, NO_PRODUCT_ARTWORK } from '../../utils/productArtwork';
import type { Product } from '../../types';
const props=withDefaults(defineProps<{product?:Product|null;priority?:boolean;eager?:boolean;alt?:string}>(),{priority:false});
const source=computed(()=>getProductArtwork(props.product));
const failed=ref(false);
watch(source,()=>failed.value=false);
</script>
<template>
  <img :src="failed?NO_PRODUCT_ARTWORK:source" :alt="alt??product?.name??'Sản phẩm chưa có hình ảnh'" width="240" height="240" :loading="priority||eager?'eager':'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" @error="failed=true"/>
</template>
