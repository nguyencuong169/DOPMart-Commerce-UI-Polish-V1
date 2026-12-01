<script setup lang="ts">
import { defineProps, PropType } from 'vue'
import EmptyState from "./common/EmptyState.vue";
import ProductCard from "./ProductCard.vue";
import type { Product } from "../types";
defineProps({
  items: { type: Array as PropType<Product[]>, default: () => [] as Product[] },
  loading: { type: Boolean, default: false }
});
const emit = defineEmits<{
  open: [id: string];
  wish: [id: string];
  add: [id: string, qty: number];
}>();
</script>
<template>
  <ProductCard
    v-for="product in items"
    :key="product.id"
    :product="product"
    :loading="loading"
    @open="emit('open', $event)"
    @wish="emit('wish', $event)"
    @add="(id, qty) => emit('add', id, qty)"
  /><EmptyState
    v-if="!items.length"
    class="product-grid-empty"
    message="Không có sản phẩm phù hợp."
  />
</template>
