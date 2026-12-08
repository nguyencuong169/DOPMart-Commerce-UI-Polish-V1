<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { actions } from '../runtime/storefront';
import { RouterLink } from 'vue-router';
import { ChevronDown, Clock3, ShoppingBag, Truck } from '@lucide/vue';
const desktop=ref(false);
let media:MediaQueryList|undefined;
function syncViewport(){desktop.value=media?.matches??false;}
onMounted(()=>{media=window.matchMedia('(min-width: 960px)');syncViewport();media.addEventListener('change',syncViewport);});
onBeforeUnmount(()=>media?.removeEventListener('change',syncViewport));
</script>
<template>
<footer class="site-footer commerce-footer">
  <div class="footer-inner">
    <div class="footer-brand-group">
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart – Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <strong class="footer-slogan">Small Money. Big Happy.</strong>
      <p>Ở nhà có vợ. Ở công ty có DOP.</p>
    </div>
    <details class="footer-group" :open="desktop"><summary>Mua sắm <ChevronDown :size="16" aria-hidden="true"/></summary>
      <nav aria-label="Mua sắm"><RouterLink to="/products">Tất cả sản phẩm</RouterLink><RouterLink to="/products?category=snacks">Snack</RouterLink><RouterLink to="/products?category=candy">Bánh kẹo</RouterLink><RouterLink to="/products?category=noodles">Mì &amp; ăn liền</RouterLink><RouterLink to="/products?category=drinks">Đồ uống</RouterLink><RouterLink to="/products?category=combo">Combo</RouterLink></nav>
    </details>
    <details class="footer-group" :open="desktop"><summary>Khách hàng <ChevronDown :size="16" aria-hidden="true"/></summary>
      <nav aria-label="Hỗ trợ"><RouterLink to="/account">Tài khoản của tôi</RouterLink><RouterLink to="/orders">Theo dõi đơn hàng</RouterLink><RouterLink to="/cart">Giỏ hàng</RouterLink><RouterLink to="/deals">Ưu đãi</RouterLink><button type="button" @click="actions.openStorefrontSection('about-dop')">Về DOP Mart</button></nav>
    </details>
    <details class="footer-group footer-service" :open="desktop"><summary>Thông tin cửa hàng <ChevronDown :size="16" aria-hidden="true"/></summary>
      <div class="footer-service-content"><p><Clock3/> 8:30 – 17:30</p><p><Truck/> Giao hàng tại văn phòng</p><p><ShoppingBag/> Phí giao hàng và ưu đãi được xác nhận tại bước thanh toán.</p></div>
    </details>
  </div>
  <div class="footer-bottom"><span>© 2026 DOP Mart Việt Nam</span><span>Siêu thị ăn vặt văn phòng</span></div>
</footer>
</template>
