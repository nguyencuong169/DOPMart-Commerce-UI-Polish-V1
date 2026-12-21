<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { Store } from '@lucide/vue';
import PartnerMarket from '../components/PartnerMarket.vue';
</script>

<template>
  <main class="market-v1 container" aria-labelledby="market-v1-title">
    <nav aria-label="Đường dẫn" class="market-v1-crumbs"><RouterLink to="/">Trang chủ</RouterLink> / Gian hàng liên kết</nav>
    <header class="market-v1-hero">
      <span class="market-v1-hero-awning" aria-hidden="true"></span>
      <div class="market-v1-hero-copy">
        <h1 id="market-v1-title">Gian hàng liên kết</h1>
        <p>Món ngon từ các quầy của đồng nghiệp. Xem giờ nhận đơn, chọn món rồi thêm vào giỏ cá nhân hoặc giỏ nhóm.</p>
      </div>
      <Store class="market-v1-hero-mark" :size="72" :stroke-width="1.25" aria-hidden="true" />
    </header>
    <PartnerMarket />
  </main>
</template>
