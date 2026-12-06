<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { Home, LayoutGrid, Gift, ShoppingCart, UserRound } from '@lucide/vue';
import { cartCount } from '../stores/commerce';
const route=useRoute();
const items=[{to:'/',label:'Trang chủ',icon:Home,names:['storefront']},{to:'/products',label:'Sản phẩm',icon:LayoutGrid,names:['catalog','pdp']},{to:'/deals',label:'Ưu đãi',icon:Gift,names:['deals']},{to:'/cart',label:'Giỏ hàng',icon:ShoppingCart,names:['cart','checkout']},{to:'/account',label:'Tài khoản',icon:UserRound,names:['account','orders','login']}];
</script>
<template><nav class="mobile-bnav" aria-label="Điều hướng di động"><RouterLink v-for="item in items" :key="item.to" :to="item.to" class="bnav-item" :class="{active:item.names.includes(String(route.name))}" :aria-current="item.names.includes(String(route.name))?'page':undefined" :aria-label="item.to==='/cart'?`Giỏ hàng, ${cartCount} sản phẩm`:undefined"><component :is="item.icon" :size="21" aria-hidden="true"/><span>{{item.label}}</span><span v-if="item.to==='/cart' && cartCount" class="bnav-badge show commerce233-count" :key="cartCount" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink></nav></template>
