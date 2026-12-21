<script setup lang="ts">
import { RouterLink } from 'vue-router';
import ClassifiedFeed from '../components/ClassifiedFeed.vue';
</script>

<template>
  <main class="cf-page container">
    <nav aria-label="Đường dẫn" class="cf-crumbs"><RouterLink to="/">Trang chủ</RouterLink> / Rao vặt</nav>
    <ClassifiedFeed />
  </main>
</template>
