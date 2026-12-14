<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { House, LayoutGrid, Gift, ShoppingCart, UserRound, Check } from '@lucide/vue';
import { cartCount } from '../stores/commerce';
import { remote, connected } from '../services/customer';
import { auth } from '../stores/auth';

const route = useRoute();
const isSignedIn = () => (remote ? connected.value : auth.signedIn);

const items = [
  { to: '/', label: 'Trang chủ', icon: House, names: ['storefront'] },
  { to: '/products', label: 'Sản phẩm', icon: LayoutGrid, names: ['catalog', 'pdp'] },
  { to: '/cart', label: 'Giỏ hàng', icon: ShoppingCart, names: ['cart', 'checkout', 'group-order'] },
  { to: '/deals', label: 'Ưu đãi', icon: Gift, names: ['deals'] },
  { to: '/account', label: 'Tài khoản', icon: UserRound, names: ['account', 'orders', 'login'] },
];
</script>

<template>
  <nav class="mobile-bnav mobile-bnav--flat" aria-label="Điều hướng di động">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="bnav-item"
      :class="{
        active: item.names.includes(String(route.name)),
        'bnav-item--cart': item.to === '/cart',
      }"
      :aria-current="item.names.includes(String(route.name)) ? 'page' : undefined"
      :aria-label="item.to === '/cart' ? `Giỏ hàng, ${cartCount} sản phẩm` : undefined"
    >
      <span
        class="bnav-icon-wrap"
        :class="{
          'bnav-account-icon': item.to === '/account',
          'is-signed-in': item.to === '/account' && isSignedIn(),
        }"
      >
        <component :is="item.icon" :size="20" aria-hidden="true" />
        <span
          v-if="item.to === '/cart' && cartCount"
          class="bnav-badge show commerce233-count"
          :key="cartCount"
          aria-hidden="true"
        >{{ cartCount > 99 ? '99+' : cartCount }}</span>
        <Check
          v-if="item.to === '/account' && isSignedIn()"
          :size="9"
          class="bnav-account-check"
          aria-hidden="true"
        />
      </span>
      <span class="bnav-label">{{ item.to === '/account' && !isSignedIn() ? 'Đăng nhập' : item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
/* Flat, uniform 5-tab mobile bottom navigation (zero raised button or glow) */
.bnav-icon-wrap {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 28px;
  border-radius: 9999px;
  background: transparent;
  transition: background-color 160ms ease, color 160ms ease, transform 160ms ease;
}

.bnav-item.active .bnav-icon-wrap {
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
}

.bnav-account-check {
  position: absolute;
  right: 6px;
  bottom: -1px;
  padding: 1.5px;
  border-radius: 50%;
  border: 1.5px solid var(--commerce-paper);
  background: var(--commerce-action);
  color: var(--commerce-paper);
  box-sizing: content-box;
  transition: background-color 160ms ease, color 160ms ease;
}

.bnav-account-icon.is-signed-in {
  color: var(--commerce-action);
}

.bnav-label {
  position: relative;
  z-index: 2;
  display: block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
  transition: color 160ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .bnav-icon-wrap,
  .bnav-label,
  .bnav-account-check {
    transition: none;
  }
}
</style>
