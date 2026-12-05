<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, ChevronDown, X } from '@lucide/vue';
import { cartCount, wishlistCount } from '../stores/commerce';
import { categories, products } from '../stores/catalog';
import { CATEGORIES } from '../data/mockData';
import { actions } from '../runtime/storefront';
const route=useRoute(), router=useRouter();
const query=ref(''), focused=ref(false), menu=ref(false);
watch(()=>route.fullPath,()=>{query.value=typeof route.query.q==='string'?route.query.q:'';menu.value=false;focused.value=false;},{immediate:true});
const list=computed(()=>categories.length?categories:CATEGORIES);
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const suggestions=computed(()=>query.value.trim()?products.filter(p=>normalize(p.name+' '+p.brand).includes(normalize(query.value.trim()))).slice(0,5):[]);
function search(){focused.value=false;void router.push({name:'catalog',query:query.value.trim()?{q:query.value.trim()}: {}});}
function select(id:string){focused.value=false;actions.openDetail(id);}
</script>
<template>
<header class="site-header commerce-header" @keydown.esc="menu=false;focused=false">
  <div class="header-inner">
    <div class="header-left">
      <button class="mobile-menu-btn" aria-label="Mở menu" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></RouterLink>
    </div>
    <form class="header-search commerce-search" role="search" @submit.prevent="search" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input id="desktop-search" v-model="query" class="search-field" type="search" aria-label="Tìm sản phẩm" placeholder="Tìm món ăn, đồ uống..." autocomplete="off" @focus="focused=true"/>
      <button v-if="query" type="button" class="commerce-clear" aria-label="Xóa tìm kiếm" @click="query='';search()"><X :size="17"/></button>
      <button type="submit" class="commerce-search-submit">Tìm</button>
      <div v-if="focused && suggestions.length" class="commerce-suggestions"><button v-for="p in suggestions" :key="p.id" type="button" @click="select(p.id)">{{p.name}}</button><button type="submit">Xem tất cả kết quả →</button></div>
    </form>
    <div class="header-actions">
      <button class="icon-btn desktop-only-icon" aria-label="Yêu thích" @click="actions.openWishlist()"><Heart :size="22"/><span class="badge-dot" :class="{show:wishlistCount>0}">{{wishlistCount}}</span></button>
      <button id="hdr-account-btn" class="icon-btn desktop-only-icon" aria-label="Tài khoản" @click="actions.toggleAccountView()"><UserRound :size="22"/></button>
      <RouterLink id="hdr-cart-btn" to="/cart" class="icon-btn commerce-cart-link" :aria-label="`Giỏ hàng, ${cartCount} sản phẩm`"><ShoppingCart :size="22"/><span class="cart-link-label">Giỏ hàng</span><span class="badge-dot" :class="{show:cartCount>0}">{{cartCount}}</span></RouterLink>
    </div>
  </div>
  <nav class="commerce-menu container" aria-label="Điều hướng chính">
    <div class="commerce-category-menu">
      <button class="commerce-menu-trigger" :aria-expanded="menu" aria-controls="commerce-category-panel" @click="menu=!menu"><Menu :size="18"/> Tất cả sản phẩm <ChevronDown :size="15"/></button>
      <div v-if="menu" id="commerce-category-panel" class="commerce-category-panel"><RouterLink to="/products">Tất cả sản phẩm</RouterLink><RouterLink v-for="c in list" :key="c.id" :to="{name:'catalog',query:{category:c.id}}">{{c.name}}</RouterLink></div>
    </div>
    <RouterLink v-for="c in list.filter(x=>['snacks','noodles','drinks','candy','combo'].includes(x.id))" :key="c.id" :to="{name:'catalog',query:{category:c.id}}" :class="{active:route.name==='catalog' && route.query.category===c.id}">{{c.name}}</RouterLink>
    <RouterLink class="menu-deals" to="/deals">Ưu đãi</RouterLink>
    <button class="menu-about" @click="actions.openStorefrontSection('about-dop')">Về DOP Mart</button>
  </nav>
</header>
</template>
