<script setup lang="ts">
import { actions } from '../runtime/storefront';
import { RouterLink } from 'vue-router';
import { Clock3, ShoppingBag, Truck } from '@lucide/vue';
</script>
<template>
<footer class="site-footer commerce-footer">
  <div class="footer-inner">
    <div class="footer-brand-group">
      <RouterLink class="brand-logo" to="/"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <strong class="footer-slogan">Small Money. Big Happy.</strong>
      <p>Ở nhà có vợ. Ở công ty có DOP.<br/>Một chút ăn vặt, một ngày thêm vui.</p>
    </div>
    <nav aria-label="Mua sắm"><h2>Mua sắm</h2><RouterLink to="/products">Tất cả sản phẩm</RouterLink><RouterLink to="/products?category=snacks">Snack</RouterLink><RouterLink to="/products?category=candy">Bánh kẹo</RouterLink><RouterLink to="/products?category=noodles">Mì &amp; ăn liền</RouterLink><RouterLink to="/products?category=drinks">Đồ uống</RouterLink><RouterLink to="/products?category=combo">Combo</RouterLink></nav>
    <nav aria-label="Hỗ trợ"><h2>Khách hàng</h2><RouterLink to="/account">Tài khoản của tôi</RouterLink><RouterLink to="/orders">Theo dõi đơn hàng</RouterLink><RouterLink to="/cart">Giỏ hàng</RouterLink><RouterLink to="/deals">Ưu đãi</RouterLink><button @click="actions.openStorefrontSection('about-dop')">Về DOP Mart</button></nav>
    <div class="footer-service"><h2>Thông tin cửa hàng</h2><p><Clock3/> 8:30 – 17:30</p><p><Truck/> Giao hàng tại văn phòng</p><p><ShoppingBag/> Phí giao hàng và ưu đãi được xác nhận tại bước thanh toán.</p></div>
  </div>
  <div class="footer-bottom"><span>© 2026 DOP Mart Việt Nam</span><span>Siêu thị ăn vặt văn phòng</span></div>
</footer>
</template>
