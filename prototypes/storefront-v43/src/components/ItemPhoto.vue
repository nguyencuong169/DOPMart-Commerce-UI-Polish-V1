<script setup lang="ts">
import { computed } from 'vue'
import { comboDisplayParts, itemFor, type ItemId } from '../domain/catalog'
import ProductPack from './ProductPack.vue'

const props = defineProps<{ item: ItemId; detail?: boolean }>()
const parts = computed(() => {
 const item=itemFor(props.item)
 return item.parts?comboDisplayParts(item):undefined
})
</script>

<template>
  <span v-if="parts" class="photo combo-photo item-photo" :class="{ 'combo-photo-grid': parts.length > 2 }" :style="{ '--parts': parts.length }" aria-hidden="true">
    <span v-for="(part, i) in parts" :key="i">
      <i class="item-photo-slot"><ProductPack :sku="part" studio compact /></i>
    </span>
  </span>
  <span v-else-if="detail" class="photo"><ProductPack :sku="Number(item)" /></span>
  <span v-else class="photo item-photo" aria-hidden="true">
    <i class="item-photo-slot"><ProductPack :sku="Number(item)" studio compact /></i>
  </span>
</template>

<style scoped>
.item-photo{container-type:size}
.item-photo-slot{
  display:grid;place-items:center;
  inline-size:min(100%,100cqh);aspect-ratio:1;flex:none;
}
.item-photo-slot :deep(.pack){block-size:100%}
.item-photo-slot :deep(.api-pack){inline-size:100%}
.combo-photo .item-photo-slot{inline-size:min(var(--part-width),var(--part-height))}
.combo-photo-grid{grid-template:repeat(2,minmax(0,1fr))/repeat(2,minmax(0,1fr))}
.combo-photo-grid>span:nth-child(n){--part-width:100%;--part-height:49cqh;padding:0;align-items:center}
.combo-photo-grid>span:last-child:nth-child(3){grid-column:1/-1;width:50%;justify-self:center}
</style>
