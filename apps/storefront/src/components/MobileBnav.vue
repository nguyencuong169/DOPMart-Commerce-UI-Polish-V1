<script setup lang="ts">
import { cartCount, wishlistCount } from "../stores/commerce";
import { actions } from "../runtime/storefront";
const { handleMobileNav } = actions;
</script>
<template>
<nav aria-label="Thanh điều hướng di động" class="mobile-bnav">
<button class="bnav-item active" id="mnav-home" @click="handleMobileNav('home')">
<svg fill="none" height="20" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="20">
<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
<polyline points="9 22 9 12 15 12 15 22"></polyline>
</svg>
<span>Trang chủ</span>
</button>
<button class="bnav-item" id="mnav-products" @click="handleMobileNav('products')">
<svg fill="none" height="20" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="20">
<rect height="7" rx="1.5" width="7" x="3" y="3"></rect>
<rect height="7" rx="1.5" width="7" x="14" y="3"></rect>
<rect height="7" rx="1.5" width="7" x="3" y="14"></rect>
<rect height="7" rx="1.5" width="7" x="14" y="14"></rect>
</svg>
<span>Sản phẩm</span>
</button>
<button class="bnav-item" id="mnav-wishlist" @click="handleMobileNav('wishlist')">
<svg fill="none" height="20" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="20">
<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
</svg>
<span>Yêu thích</span>
<span class="bnav-badge" id="mnav-fav-badge" :class="{show:wishlistCount>0}">{{wishlistCount}}</span>
</button>
<button class="bnav-item" id="mnav-orders" @click="handleMobileNav('orders')">
<svg fill="none" height="20" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="20">
<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
<polyline points="14 2 14 8 20 8"></polyline>
<line x1="16" x2="8" y1="13" y2="13"></line>
<line x1="16" x2="8" y1="17" y2="17"></line>
</svg>
<span>Đơn hàng</span>
</button>
<button class="bnav-item" id="mnav-account" @click="handleMobileNav('account')">
<svg fill="none" height="20" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="20">
<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
<circle cx="12" cy="7" r="4"></circle>
</svg>
<span>Tài khoản</span>
</button>
</nav>
</template>