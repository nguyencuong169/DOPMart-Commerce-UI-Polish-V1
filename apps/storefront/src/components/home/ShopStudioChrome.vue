<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Gift, House, LayoutGrid, Menu, Search, ShoppingCart, UserRound, X } from '@lucide/vue';
import { categories } from '../../stores/catalog';
import { cartCount } from '../../stores/commerce';
import { recordSearch } from '../../stores/discovery';
import { connected } from '../../services/customer';

const props = defineProps<{ home: boolean }>();
const route = useRoute();
const router = useRouter();
const dialog = ref<HTMLDialogElement>();
const searchInput = ref<HTMLInputElement>();
const view = ref<'menu'|'search'>('menu');
const term = ref('');
async function open(mode: typeof view.value) {
  view.value = mode;
  if (mode === 'search') term.value = typeof route.query.q === 'string' ? route.query.q : '';
  await nextTick();
  dialog.value?.showModal();
  if (mode === 'search') searchInput.value?.focus();
}
function close() { dialog.value?.close(); }
watch(() => route.fullPath, close);
function submitSearch() {
  const query = term.value.trim().slice(0, 120);
  if (query) recordSearch(query);
  close();
  void router.push({ name: 'catalog', query: query ? { q: query } : {} });
}
</script>

<template>
  <div class="dop-shop bg-blue-950" :data-studio-page="props.home ? 'home' : 'catalog'">
    <div class="dop-shop-light bg-radial-[ellipse_at_56%_38%] from-blue-800 via-blue-950 to-slate-950" aria-hidden="true"></div>
    <header class="dop-shop-header">
      <button type="button" class="dop-shop-icon dop-shop-menu" aria-label="Mở menu" @click="open('menu')"><Menu :size="21" aria-hidden="true" /></button>
      <RouterLink :to="{ name: 'storefront' }" class="dop-shop-mark" aria-label="DOP Mart, trang chủ">
        <strong>DOP<span>.</span>MART</strong><small>Small money — Big Happy</small>
      </RouterLink>
      <nav class="dop-shop-desktop-nav" aria-label="Điều hướng cửa hàng">
        <RouterLink :to="{ name: 'storefront' }" :aria-current="home ? 'page' : undefined">Trang chủ</RouterLink>
        <RouterLink :to="{ name: 'catalog' }" :aria-current="!home && route.query.category !== 'combo' ? 'page' : undefined">Sản phẩm</RouterLink>
        <RouterLink :to="{ name: 'catalog', query: { category: 'combo' } }" :aria-current="!home && route.query.category === 'combo' ? 'page' : undefined">Combo</RouterLink>
        <RouterLink :to="{ name: 'deals' }">Ưu đãi</RouterLink>
      </nav>
      <div class="dop-shop-head-actions">
        <button type="button" class="dop-shop-icon" aria-label="Tìm sản phẩm" @click="open('search')"><Search :size="21" aria-hidden="true" /></button>
        <RouterLink class="dop-shop-icon dop-shop-account" :to="{ name: 'account' }" :aria-label="connected ? 'Tài khoản' : 'Đăng nhập'"><UserRound :size="21" aria-hidden="true" /></RouterLink>
        <RouterLink class="dop-shop-icon dop-shop-head-cart" :to="{ name: 'cart' }" :aria-label="'Giỏ hàng, ' + cartCount + ' sản phẩm'">
          <ShoppingCart :size="21" aria-hidden="true" /><span v-if="cartCount" class="dop-shop-badge">{{ cartCount }}</span>
        </RouterLink>
      </div>
    </header>

    <slot />

    <nav class="dop-shop-bottom" aria-label="Điều hướng di động">
      <RouterLink :to="{ name: 'storefront' }" :aria-current="home ? 'page' : undefined"><House :size="19" aria-hidden="true" />Trang chủ</RouterLink>
      <RouterLink :to="{ name: 'catalog' }" :aria-current="!home ? 'page' : undefined"><LayoutGrid :size="19" aria-hidden="true" />Sản phẩm</RouterLink>
      <RouterLink :to="{ name: 'deals' }"><Gift :size="19" aria-hidden="true" />Ưu đãi</RouterLink>
      <RouterLink :to="{ name: 'cart' }"><ShoppingCart :size="19" aria-hidden="true" />Giỏ hàng<span v-if="cartCount" class="dop-shop-badge">{{ cartCount }}</span></RouterLink>
      <RouterLink :to="{ name: 'account' }"><UserRound :size="19" aria-hidden="true" />{{ connected ? 'Tài khoản' : 'Đăng nhập' }}</RouterLink>
    </nav>

    <dialog ref="dialog" class="dop-shop-dialog" aria-labelledby="dop-studio-dialog-title" @click.self="close">
      <div class="dop-shop-dialog-inner">
        <header><h2 id="dop-studio-dialog-title">{{ view === 'search' ? 'Tìm sản phẩm' : 'DOP Mart' }}</h2>
          <button type="button" class="dop-shop-icon" aria-label="Đóng" @click="close"><X :size="21" aria-hidden="true" /></button></header>
        <form v-if="view === 'search'" class="dop-shop-form" @submit.prevent="submitSearch">
          <label>Tên sản phẩm<input ref="searchInput" v-model="term" type="search" placeholder="Snack, Red Bull, mì ly…" maxlength="120" enterkeyhint="search" /></label>
          <button type="submit" class="dop-shop-pill">Tìm kiếm</button>
        </form>
        <nav v-else class="dop-shop-menu-links" aria-label="Danh mục và tài khoản">
          <RouterLink :to="{ name: 'storefront' }" @click="close">Trang chủ</RouterLink>
          <RouterLink :to="{ name: 'catalog' }" @click="close">Tất cả sản phẩm</RouterLink>
          <RouterLink v-for="category in categories" :key="category.id" :to="{ name: 'catalog', query: { category: category.id } }" @click="close">{{ category.name }}</RouterLink>
          <RouterLink :to="{ name: 'cart', hash: '#cart-group-order' }" @click="close">Đặt nhóm</RouterLink>
          <RouterLink :to="{ name: 'account' }" @click="close">Tài khoản</RouterLink>
          <RouterLink :to="{ name: 'orders' }" @click="close">Đơn hàng</RouterLink>
          <RouterLink :to="{ name: 'storefront', hash: '#about-dop' }" @click="close">Về DOP Mart</RouterLink>
        </nav>
      </div>
    </dialog>
  </div>
</template>

<style src="./shopfront.css"></style>
