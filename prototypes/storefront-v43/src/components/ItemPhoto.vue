<script setup lang="ts">
import { computed } from 'vue'
import { comboDisplayParts, itemFor, type ItemId } from '../domain/catalog'
import ProductPack from './ProductPack.vue'

const props = defineProps<{ item: ItemId }>()
const parts = computed(() => {
 const item=itemFor(props.item)
 return item.parts?comboDisplayParts(item):undefined
})
</script>

<template>
  <span v-if="parts" class="photo combo-photo" :style="{ '--parts': parts.length }">
    <span v-for="(part, i) in parts" :key="i"><ProductPack :sku="part" studio /></span>
  </span>
  <span v-else class="photo"><ProductPack :sku="Number(item)" /></span>
</template>
