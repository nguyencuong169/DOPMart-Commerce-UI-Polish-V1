<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { scrollToSection, switchView, toggleDrawer } = actions;
</script>
<template>
  <aside aria-label="Menu di động" class="mobile-drawer" id="mobile-drawer">
    <div
      style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--border-hairline);
      "
    >
      <span class="brand-logo">
        <span class="brand-dop">DOP</span>
        <span class="brand-mart">Mart</span>
      </span>
      <button class="modal-close" @click="toggleDrawer(false)">×</button>
    </div>
    <a
      class="drawer-link"
      href="#top"
      @click.prevent="
        toggleDrawer(false);
        switchView('storefront');
        scrollToSection('top');
      "
      >Trang chủ <span>→</span></a
    >
    <a
      class="drawer-link"
      href="#products"
      @click.prevent="
        toggleDrawer(false);
        switchView('catalog');
      "
      >Sản phẩm <span>→</span></a
    >
    <a
      class="drawer-link"
      href="#deals"
      @click.prevent="
        toggleDrawer(false);
        switchView('deals');
      "
      style="color: var(--primary)"
      >Ưu đãi &amp; Khuyến mãi <span>→</span></a
    >
    <a
      class="drawer-link"
      href="#orders"
      @click.prevent="
        toggleDrawer(false);
        switchView('orders');
      "
      >Đơn hàng của tôi <span>→</span></a
    >
    <a
      class="drawer-link"
      href="#account"
      @click.prevent="
        toggleDrawer(false);
        switchView('account', 'overview');
      "
      >Tài khoản của tôi <span>→</span></a
    >
    <a
      class="drawer-link"
      href="#login"
      @click.prevent="
        toggleDrawer(false);
        switchView('login');
      "
      style="color: var(--primary)"
      >Đăng nhập tài khoản <span>→</span></a
    >
  </aside>
</template>
