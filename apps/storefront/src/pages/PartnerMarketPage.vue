<script setup lang="ts">
import { RouterLink } from 'vue-router';
import PartnerMarket from '../components/PartnerMarket.vue';
</script>

<template>
  <main class="market-v1 container" aria-labelledby="market-v1-title">
    <nav aria-label="Đường dẫn"><RouterLink to="/">Trang chủ</RouterLink> / Gian hàng liên kết</nav>
    <header class="market-v1-intro">
      <h1 id="market-v1-title">Gian hàng liên kết</h1>
      <p>Xem món của đồng nghiệp, giờ nhận đơn và kệ riêng của từng gian hàng.</p>
    </header>
    <PartnerMarket />
  </main>
</template>
