<script setup lang="ts">
import EmptyState from './common/EmptyState.vue';
import ProductSkeleton from './common/ProductSkeleton.vue';
import ProductCard from './ProductCard.vue';
import SmartComboCard from './combo/SmartComboCard.vue';
import { computed } from 'vue';
import type { Product } from '../types';
import { comboCardArtwork, combosError, combosLoading } from '../stores/catalog';
import { fillComboRows } from '../utils/comboRows';
import { useComboColumns } from '../composables/useComboColumns';
import type { SearchCardTitle } from '../utils/searchCardTitle';
import type { ShelfBadgeContext } from '../utils/productCardDisplay';
const props=withDefaults(defineProps<{items:Product[];keepOrder?:boolean;loading?:boolean;skeletonCount?:number;eagerCount?:number;stageAdd?:boolean;smallestUnit?:boolean;error?:boolean|string|null;emptyActionLabel?:string;emptyMessage?:string;shelfContext?:ShelfBadgeContext;searchCardTitles?:ReadonlyMap<string,SearchCardTitle>;allUnits?:boolean}>(),{loading:false,skeletonCount:4,eagerCount:0,emptyMessage:'Không có sản phẩm phù hợp.',shelfContext:'default'});
const v1 = __STOREFRONT_DESIGN__ === 'v1';
// Only mixed V3 shelves have variable-width combo tracks; dedicated combo shelves preserve the source order.
const columns=useComboColumns();
const size=(p:Product)=>Math.min(4,Math.max(2,comboCardArtwork.value.get(p.id)?.items.length??2));
const shown=computed(()=>{
  const combos=props.items.filter(p=>p.category==='combo').length;
  if (__STOREFRONT_DESIGN__ !== 'v3' || props.keepOrder || props.items.length<2 || !combos) return props.items;
  if (combos===props.items.length) return props.items;
  // A mixed shelf has twelve tracks on a wide screen: a single pack takes three, a combo two per product.
  const wide=columns.value===6;
  return fillComboRows(props.items,p=>p.category==='combo'?(wide?size(p)*2:size(p)):(wide?3:2),wide?12:4);
});
const emit=defineEmits<{wish:[id:string];emptyAction:[];retry:[]}>();
</script>
<template>
  <template v-if="loading && !items.length">
    <span class="commerce27-sr-only" role="status">Đang tải sản phẩm…</span>
    <ProductSkeleton v-for="n in skeletonCount" :key="n"/>
  </template>
  <EmptyState v-else-if="error" class="product-grid-empty" variant="error" title="Chưa tải được sản phẩm" message="Kiểm tra kết nối và thử lại." action-label="Thử lại" @action="emit('retry')"/>
  <template v-else-if="items.length">
    <template v-for="(product,index) in shown" :key="product.id">
      <SmartComboCard
        v-if="v1 && product.category === 'combo'"
        :combo="product"
        :meta="{ loadingContents: combosLoading, contentsError: Boolean(combosError) }"
        :loading="loading"
        :eager="index < eagerCount"
        :shelf-context="shelfContext"
        @wish="emit('wish', $event)"
        @retry-contents="emit('retry')"
      />
      <ProductCard
        v-else
        :product="product"
        :stage-add="stageAdd"
        :smallest-unit="smallestUnit"
        :search-title="searchCardTitles?.get(product.id)"
        :all-units="allUnits"
        :eager="index<eagerCount"
        :shelf-context="shelfContext"
        @wish="emit('wish',$event)"
      />
    </template>
  </template>
  <EmptyState v-else class="product-grid-empty" variant="search" title="Chưa tìm thấy sản phẩm" :message="emptyMessage" :action-label="emptyActionLabel" @action="emit('emptyAction')"/>
</template>
