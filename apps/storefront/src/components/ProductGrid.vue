<script setup lang="ts">
import EmptyState from './common/EmptyState.vue';
import ProductSkeleton from './common/ProductSkeleton.vue';
import ProductCard from './ProductCard.vue';
import type { Product } from '../types';
withDefaults(defineProps<{items:Product[];loading?:boolean;skeletonCount?:number;error?:boolean|string|null;emptyActionLabel?:string;emptyMessage?:string}>(),{loading:false,skeletonCount:4,emptyMessage:'Không có sản phẩm phù hợp.'});
const emit=defineEmits<{open:[id:string];wish:[id:string];add:[id:string,qty:number];emptyAction:[];retry:[]}>();
</script>
<template>
  <template v-if="loading && !items.length">
    <span class="commerce27-sr-only" role="status">Đang tải sản phẩm…</span>
    <ProductSkeleton v-for="n in skeletonCount" :key="n"/>
  </template>
  <EmptyState v-else-if="error" class="product-grid-empty" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="emit('retry')"/>
  <template v-else-if="items.length">
    <ProductCard v-for="product in items" :key="product.id" :product="product" @open="emit('open',$event)" @wish="emit('wish',$event)" @add="(id,qty)=>emit('add',id,qty)"/>
  </template>
  <EmptyState v-else class="product-grid-empty" variant="search" title="Chưa tìm thấy sản phẩm" :message="emptyMessage" :action-label="emptyActionLabel" @action="emit('emptyAction')"/>
</template>
