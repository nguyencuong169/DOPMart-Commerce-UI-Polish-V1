<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Product } from '../../types';
import { resolveProductImageUrl } from '../../utils/productArtwork';
const props=withDefaults(defineProps<{product?:Pick<Product,'id'|'name'|'unit'|'imagePath'>|null;priority?:boolean;eager?:boolean;alt?:string}>(),{priority:false});
const failed=ref(false);
const source = computed(() => resolveProductImageUrl(props.product?.imagePath));
watch(source,()=>{failed.value=false;});
</script>
<template>
  <img v-if="source && !failed" :src="source" :alt="alt??product?.name??'Sản phẩm'" width="240" height="240" :loading="priority || eager ? 'eager' : 'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" @error="failed=true"/>
</template>
