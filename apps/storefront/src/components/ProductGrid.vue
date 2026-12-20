<script setup lang="ts">
import EmptyState from './common/EmptyState.vue';
import ProductSkeleton from './common/ProductSkeleton.vue';
import ProductCard from './ProductCard.vue';
import type { Product } from '../types';
import type { SearchCardTitle } from '../utils/searchCardTitle';
import type { ShelfBadgeContext } from '../utils/productCardDisplay';
withDefaults(defineProps<{items:Product[];loading?:boolean;skeletonCount?:number;eagerCount?:number;stageAdd?:boolean;error?:boolean|string|null;emptyActionLabel?:string;emptyMessage?:string;shelfContext?:ShelfBadgeContext;searchCardTitles?:ReadonlyMap<string,SearchCardTitle>}>(),{loading:false,skeletonCount:4,eagerCount:0,emptyMessage:'Không có sản phẩm phù hợp.',shelfContext:'default'});
const emit=defineEmits<{wish:[id:string];emptyAction:[];retry:[]}>();
</script>
<template>
  <template v-if="loading && !items.length">
    <span class="commerce27-sr-only" role="status">Đang tải sản phẩm…</span>
    <ProductSkeleton v-for="n in skeletonCount" :key="n"/>
  </template>
  <EmptyState v-else-if="error" class="product-grid-empty" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="emit('retry')"/>
  <template v-else-if="items.length">
    <ProductCard v-for="(product,index) in items" :key="product.id" :product="product" :stage-add="stageAdd" :search-title="searchCardTitles?.get(product.id)" :eager="index<eagerCount" :shelf-context="shelfContext" @wish="emit('wish',$event)"/>
  </template>
  <EmptyState v-else class="product-grid-empty" variant="search" title="Chưa tìm thấy sản phẩm" :message="emptyMessage" :action-label="emptyActionLabel" @action="emit('emptyAction')"/>
</template>
