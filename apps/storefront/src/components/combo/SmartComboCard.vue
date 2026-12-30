<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Product } from '../../types';
import type { ShelfBadgeContext } from '../../utils/productCardDisplay';
import { comboComposition, loadCombos, refreshProducts } from '../../stores/catalog';
import { stockLimit } from '../../utils/guestCart';
import ProductCard from '../ProductCard.vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
export interface ComboStateMeta { loadingContents?:boolean; contentsError?:boolean; missingCount?:number; savingsAmount?:number }
const props=withDefaults(defineProps<{combo:Product;meta?:ComboStateMeta;loading?:boolean;eager?:boolean;previewOnly?:boolean;shelfContext?:ShelfBadgeContext}>(),{shelfContext:'default'});
const emit=defineEmits<{wish:[id:string];retryContents:[]}>();
defineOptions({inheritAttrs:false});
const waiting=ref(false);
const attempted=ref(false);
let generation=0;
const contents=computed(()=>comboComposition.value.get(props.combo.id)??[]);
const missing=computed(()=>props.meta?.missingCount??contents.value.filter(line=>line.product.inventory!=null&&stockLimit(line.product)<line.quantity).length);
const state=computed(()=>props.loading||props.meta?.loadingContents||waiting.value&&!contents.value.length?'loading-art':
  stockLimit(props.combo)<=0?'sold-out':props.meta?.contentsError||attempted.value&&!contents.value.length?'content-error':missing.value>0?'partial-out':'ready');
async function read(retry=false){
  const current=++generation;
  waiting.value=true;
  if(retry){emit('retryContents');await refreshProducts();}
  await loadCombos();
  if(generation===current){waiting.value=false;attempted.value=true;}
}
watch(()=>props.combo.id,()=>{attempted.value=false;if(!contents.value.length)void read();else generation++;},{immediate:true});
</script>
<template>
  <ProductCard v-bind="$attrs" :product="combo" :loading="loading" :eager="eager" :preview-only="previewOnly" :shelf-context="shelfContext"
    class="smart-combo-card" :data-combo-state="state" @wish="emit('wish',$event)">
    <template #combo-status>
      <DopAsyncButton v-if="state==='content-error'" class="smart-combo-retry purchase-text-link" variant="ghost" icon="none" label="Thử lại ảnh combo" @click="read(true)"/>
      <small v-else-if="state==='partial-out'" class="smart-combo-warning">Có món sắp hết</small>
    </template>
  </ProductCard>
</template>
