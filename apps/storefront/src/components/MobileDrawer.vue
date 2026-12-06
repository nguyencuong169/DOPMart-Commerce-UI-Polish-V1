<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { actions } from '../runtime/storefront';
const route=useRoute();
const links=[
  {to:'/',label:'Trang chủ',names:['storefront']},
  {to:'/products',label:'Sản phẩm',names:['catalog','pdp']},
  {to:'/deals',label:'Ưu đãi & Khuyến mãi',names:['deals']},
  {to:'/orders',label:'Đơn hàng của tôi',names:['orders']},
  {to:'/account',label:'Tài khoản của tôi',names:['account']},
  {to:'/login',label:'Đăng nhập tài khoản',names:['login']},
];
</script>
<template>
  <aside aria-label="Menu di động" class="mobile-drawer" id="mobile-drawer">
    <div class="drawer213-heading">
      <RouterLink class="brand-logo" to="/" @click="actions.toggleDrawer(false)"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <button type="button" aria-label="Đóng menu" class="modal-close" @click="actions.toggleDrawer(false)">×</button>
    </div>
    <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="drawer-link" :aria-current="link.names.includes(String(route.name))?'page':undefined" @click="actions.toggleDrawer(false);if(link.to==='/'&&route.name==='storefront')actions.scrollToSection('top')">{{link.label}} <span aria-hidden="true">→</span></RouterLink>
  </aside>
</template>
