<script setup lang="ts">
import { cartCount, wishlistCount } from "../stores/commerce";
import { actions } from "../runtime/storefront";
const delay = (fn: () => void, ms: number) => window.setTimeout(fn, ms);
const { clearSearch, handleSearch, openCart, openStorefrontSection, openWishlist, scrollToSection, switchView, toggleAccountView, toggleDrawer, toggleMobileSearch } = actions;
</script>
<template>
<header class="site-header">
<div class="header-inner">
<div class="header-left">
<button aria-label="Menu" class="mobile-menu-btn" @click="toggleDrawer(true)">
<svg fill="none" height="21" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" viewBox="0 0 24 24" width="21">
<line x1="3" x2="21" y1="6" y2="6"></line>
<line x1="3" x2="21" y1="12" y2="12"></line>
<line x1="3" x2="21" y1="18" y2="18"></line>
</svg>
</button>
<a class="brand-logo" href="#top" @click.prevent="switchView('storefront'); scrollToSection('top')">
<span class="brand-dop">DOP</span>
<span class="brand-mart">Mart</span>
<span aria-hidden="true" class="brand-sparks">
<svg fill="none" height="14" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" viewBox="0 0 18 18" width="14">
<line x1="3" x2="11" y1="5" y2="3"></line>
<line x1="4" x2="14" y1="9" y2="9"></line>
<line x1="3" x2="11" y1="13" y2="15"></line>
</svg>
</span>
</a>
<nav aria-label="Điều hướng chính" class="nav-links">
<a href="#products" id="nav-products-link" @click.prevent="switchView('catalog')">
            Sản phẩm
            <svg fill="none" height="12" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" width="12">
<polyline points="6 9 12 15 18 9"></polyline>
</svg>
</a>
<a href="#combo" @click.prevent="switchView('deals'); delay(() => scrollToSection('deals-combos-sec'), 40)">Combo</a>
<a href="#deals" id="nav-deals-link" @click.prevent="switchView('deals')">Ưu đãi</a>
<a href="#hero-section" @click.prevent="openStorefrontSection('hero-section')">Về DOP Mart</a>
<a href="#login" @click.prevent="switchView('login')" style="color: var(--primary); font-weight: 600;">Đăng nhập</a>
</nav>
</div>
<div class="header-search">
<span class="search-icon-pos">
<svg fill="none" height="15" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" width="15">
<circle cx="11" cy="11" r="7"></circle>
<line x1="21" x2="16.65" y1="21" y2="16.65"></line>
</svg>
</span>
<input class="search-field" id="desktop-search" @input="handleSearch(($event.target as HTMLInputElement).value)" placeholder="Tìm sản phẩm, danh mục, thương hiệu..." type="text"/>
<button class="search-clear" id="desktop-search-clear" @click="clearSearch()" title="Xóa">×</button>
</div>
<div class="header-actions">
<button aria-label="Tìm kiếm" class="icon-btn mobile-search-btn" @click="toggleMobileSearch()">
<svg fill="none" height="19" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24" width="19">
<circle cx="11" cy="11" r="7"></circle>
<line x1="21" x2="16.65" y1="21" y2="16.65"></line>
</svg>
</button>
<button aria-label="Yêu thích" class="icon-btn desktop-only-icon" @click="openWishlist()">
<svg fill="none" height="19" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="19">
<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
</svg>
<span class="badge-dot" id="hdr-fav-badge" :class="{show:wishlistCount>0}">{{wishlistCount}}</span>
</button>
<button aria-label="Tài khoản của tôi" class="icon-btn desktop-only-icon" id="hdr-account-btn" @click="toggleAccountView()" title="Tài khoản của tôi">
<svg fill="none" height="19" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="19">
<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
<circle cx="12" cy="7" r="4"></circle>
</svg>
</button>
<button aria-label="Giỏ hàng" class="icon-btn" id="hdr-cart-btn" @click="openCart()">
<svg fill="none" height="19" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" width="19">
<circle cx="9" cy="21" r="1"></circle>
<circle cx="20" cy="21" r="1"></circle>
<path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
</svg>
<span class="badge-dot" id="hdr-cart-badge" :class="{show:cartCount>0}">{{cartCount}}</span>
</button>
</div>
</div>
<div class="mobile-search-bar" id="mobile-search-bar">
<div style="position: relative;">
<span class="search-icon-pos">
<svg fill="none" height="15" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" width="15">
<circle cx="11" cy="11" r="7"></circle>
<line x1="21" x2="16.65" y1="21" y2="16.65"></line>
</svg>
</span>
<input class="search-field" id="mobile-search" @input="handleSearch(($event.target as HTMLInputElement).value)" placeholder="Tìm sản phẩm, danh mục..." type="text"/>
<button class="search-clear" id="mobile-search-clear" @click="clearSearch()" title="Xóa">×</button>
</div>
</div>
</header>
</template>