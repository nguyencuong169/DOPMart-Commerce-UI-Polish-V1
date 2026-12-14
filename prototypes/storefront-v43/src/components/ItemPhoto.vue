<script setup lang="ts">
import { computed } from 'vue'
import { itemFor, type ItemId } from '../domain/catalog'
import ProductPack from './ProductPack.vue'

const props = defineProps<{ item: ItemId }>()
const parts = computed(() => itemFor(props.item).parts)
</script>

<template>
  <span v-if="parts" class="photo combo-photo" :style="{ '--parts': parts.length }">
    <span v-for="part in parts" :key="part"><ProductPack :sku="part" /></span>
  </span>
  <span v-else class="photo"><ProductPack :sku="Number(item)" /></span>
</template>
