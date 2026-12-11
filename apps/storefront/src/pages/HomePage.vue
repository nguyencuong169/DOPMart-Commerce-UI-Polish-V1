<script setup lang="ts">
import { onMounted } from 'vue';
import ProductGallery from '../components/home/ProductGallery.vue';
import { loadCategories, loadCombos, loadProducts } from '../stores/catalog';

function refreshCatalog() {
  void Promise.all([loadProducts(), loadCategories(), loadCombos()]);
}
onMounted(refreshCatalog);
</script>

<template>
  <ProductGallery @retry="refreshCatalog" />
</template>
