<script setup lang="ts">
import { RouterLink } from 'vue-router';
</script>

<template>
  <RouterLink :to="{ name: 'storefront' }" class="dop-shop-mark" aria-label="DOP Mart, trang chủ">
    <strong>DOP<span>.</span>MART</strong>
    <small>Small money — Big Happy</small>
  </RouterLink>
</template>
