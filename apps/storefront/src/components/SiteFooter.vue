<script setup lang="ts">
import { groupStageEntry, groupCartEntry } from '../utils/groupLifecycle';
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ChevronDown, Clock3, ShoppingBag, Truck } from '@lucide/vue';
import { categories } from '../stores/catalog';
import { checkoutDraft } from '../stores/checkoutDraft';
import { groupCheckoutRoom } from '../stores/groupShopping';
import { commerce, checkoutState } from '../stores/commerce';
import { connected } from '../services/customer';
// Same names, order and ids as the header and drawer. "Ưu đãi" has its own link under Khách hàng.
const shopCategories=computed(()=>[...categories].filter(c=>c.id!=='sale').sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)));
const route = useRoute();
const canSwitch = document.querySelector('meta[name="dop-storefront-switch"][content="enabled"]') !== null;
const design = __STOREFRONT_DESIGN__;
// V2 remains available only by a legacy direct link. V43 runs separately.
const otherDesigns = (['v1', 'v3'] as const).filter(name => name !== design);
const switchBlock = computed(() => {
  if (route.name === 'group-order' && groupCheckoutRoom.value === route.params.code) {
    return 'Hoàn tất thanh toán nhóm trước khi đổi giao diện.';
  }
  if (route.name === 'checkout' || checkoutDraft.delivery || checkoutDraft.voucher || checkoutDraft.attempt || checkoutState.coupon) {
    return 'Hoàn tất thanh toán trước khi đổi giao diện.';
  }
  // Signed-in cart rows are saved, but their checkbox state lives in memory.
  if (connected.value && commerce.cart.some(item => !item.checked)) {
    return 'Giỏ đang chọn một phần. Chọn lại tất cả trước khi đổi giao diện.';
  }
  return '';
});
const switchLinks = computed(() => otherDesigns.map(name => {
  const stageOnly = route.name === 'stage-news';
  const target = new URL(window.location.origin + (name === 'v1' && stageOnly ? '/' : route.fullPath));
  target.searchParams.set('ui', name);
  return { name, href: target.href };
}));
const desktop=ref(false);
let media:MediaQueryList|undefined;
function syncViewport(){desktop.value=media?.matches??false;}
onMounted(()=>{media=window.matchMedia('(min-width: 960px)');syncViewport();media.addEventListener('change',syncViewport);});
onBeforeUnmount(()=>media?.removeEventListener('change',syncViewport));
</script>
<template>
<footer id="about-dop" class="site-footer commerce-footer" :class="{'v1-footer-compact': design === 'v1'}">
  <span v-if="design !== 'v1' && route.name === 'storefront'" class="v2-home-footer-word v2-motion-track" aria-hidden="true">
    <span v-for="copy in 4" :key="copy" class="v2-motion-track-lap">DOP MART</span>
  </span>
  <div class="footer-inner">
    <div class="footer-brand-group">
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart – Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <strong v-if="design !== 'v1'" class="v2-pdp-footer-line">Ở nhà có vợ,<br><span>ở công ty có DOP.</span></strong>
      <template v-else>
        <strong class="footer-slogan">Small Money. Big Happy.</strong>
        <p>Ở nhà có vợ. Ở công ty có DOP.</p>
      </template>
    </div>
    <template v-if="design !== 'v1'">
      <details class="footer-group" :open="desktop"><summary>Mua sắm <ChevronDown :size="16" aria-hidden="true"/></summary>
        <nav aria-label="Mua sắm"><RouterLink to="/products">Sản phẩm</RouterLink><RouterLink to="/deals">Khuyến mãi</RouterLink><RouterLink to="/products?category=combo">Combo</RouterLink></nav>
      </details>
      <details class="footer-group" :open="desktop"><summary>Cùng nhau <ChevronDown :size="16" aria-hidden="true"/></summary>
        <nav aria-label="Cùng nhau"><RouterLink :to="groupStageEntry">Đặt nhóm</RouterLink><RouterLink :to="design === 'v3' ? '/rao-vat' : '/community#v2-office-board'">Rao vặt</RouterLink><RouterLink to="/community#v2-office-shops">Gian hàng</RouterLink><RouterLink to="/news">DOP News</RouterLink></nav>
      </details>
      <details class="footer-group" :open="desktop"><summary>Hỗ trợ <ChevronDown :size="16" aria-hidden="true"/></summary>
        <nav aria-label="Hỗ trợ"><RouterLink to="/orders">Đơn hàng của tôi</RouterLink><RouterLink to="/account">Tài khoản</RouterLink><p>Giờ giao 8:30 – 17:30</p></nav>
      </details>
    </template>
    <template v-else>
    <details class="footer-group footer-shop" :open="desktop"><summary>Mua sắm <ChevronDown :size="16" aria-hidden="true"/></summary>
      <nav aria-label="Mua sắm"><RouterLink to="/products">Tất cả sản phẩm</RouterLink><RouterLink to="/partner-stores">Gian hàng liên kết</RouterLink><RouterLink to="/rao-vat">Rao vặt</RouterLink><RouterLink v-for="category in shopCategories" :key="category.id" :to="`/products?category=${encodeURIComponent(category.id)}`">{{ category.name }}</RouterLink></nav>
    </details>
    <details class="footer-group" :open="desktop"><summary>Khách hàng <ChevronDown :size="16" aria-hidden="true"/></summary>
      <nav aria-label="Hỗ trợ"><RouterLink  :to="groupCartEntry">Đặt nhóm</RouterLink><RouterLink to="/account">Tài khoản của tôi</RouterLink><RouterLink to="/orders">Theo dõi đơn hàng</RouterLink><RouterLink to="/cart">Giỏ hàng</RouterLink><RouterLink to="/deals">Ưu đãi</RouterLink></nav>
    </details>
    <details class="footer-group footer-service" :open="desktop"><summary>Thông tin cửa hàng <ChevronDown :size="16" aria-hidden="true"/></summary>
      <div class="footer-service-content"><p><Clock3/> 8:30 – 17:30</p><p><Truck/> Giao hàng tại văn phòng</p><p class="footer-perk"><ShoppingBag/><span><strong>Miễn phí giao hàng nội bộ</strong><small>Ưu đãi được xác nhận tại bước thanh toán.</small></span></p></div>
    </details>
    </template>
  </div>
  <div class="footer-bottom">
    <span>© 2026 DOP Mart Việt Nam</span><span>Siêu thị ăn vặt văn phòng</span>
    <div v-if="canSwitch" class="footer-design-switch">
      <span>Giao diện {{ design.toUpperCase() }}</span>
      <template v-if="!switchBlock">
        <a v-for="link in switchLinks" :key="link.name" class="footer-design-link" :href="link.href">Chuyển sang {{ link.name.toUpperCase() }}</a>
      </template>
      <span v-else>{{ switchBlock }}</span>
    </div>
  </div>
</footer>
</template>
