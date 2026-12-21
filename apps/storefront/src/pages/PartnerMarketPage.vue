<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import ClassifiedBoard from '../components/ClassifiedBoard.vue';
import PartnerMarket from '../components/PartnerMarket.vue';
import { holdAnchor } from '../utils/holdAnchor';

const route = useRoute();
let releaseAnchor = () => {};
onMounted(() => {
  // Shop cards above the board load late; keep the board in view until the layout settles.
  if (route.hash === '#rao-vat') releaseAnchor = holdAnchor('rao-vat', 90, document.querySelector('.market-v1'));
});
onBeforeUnmount(() => releaseAnchor());
</script>

<template>
  <main class="market-v1 container" aria-labelledby="market-v1-title">
    <nav aria-label="Đường dẫn"><RouterLink to="/">Trang chủ</RouterLink> / Gian hàng liên kết</nav>
    <header class="market-v1-intro">
      <h1 id="market-v1-title">Gian hàng liên kết</h1>
      <p>Xem món của đồng nghiệp, giờ nhận đơn và kệ riêng của từng gian hàng.</p>
    </header>
    <nav class="market-v1-tabs" aria-label="Trong trang">
      <a href="#v2-office-shops">Gian hàng</a>
      <a href="#rao-vat">Rao vặt</a>
    </nav>
    <PartnerMarket />
    <div id="rao-vat"><ClassifiedBoard /></div>
  </main>
</template>
