<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Product } from '../../types';
const props=withDefaults(defineProps<{product?:Pick<Product,'id'|'name'|'unit'|'imagePath'>|null;priority?:boolean;eager?:boolean;alt?:string}>(),{priority:false});
const failed=ref(false);
const source=computed(()=>{
  const path=props.product?.imagePath?.trim();
  if(!path)return '';
  if(/^https?:\/\//i.test(path))return path;
  const apiBase=(import.meta.env.VITE_API_BASE_URL||'http://localhost:3000/api').replace(/\/+$/,'');
  const origin=apiBase.replace(/\/api$/i,'');
  return `${origin}/${path.replace(/^\/+/, '')}`;
});
watch(source,()=>{failed.value=false;});
</script>
<template>
  <img v-if="source && !failed" :src="source" :alt="alt??product?.name??'Sản phẩm'" width="240" height="240" :loading="priority||eager?'eager':'lazy'" decoding="async" :fetchpriority="priority?'high':'auto'" @error="failed=true"/>
</template>
