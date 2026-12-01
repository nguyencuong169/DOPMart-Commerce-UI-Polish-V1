<script setup lang="ts">
import EmptyState from "./common/EmptyState.vue";
import ProductCard from "./ProductCard.vue";
defineProps({
  items: { type: Array, default: () => [] },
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
