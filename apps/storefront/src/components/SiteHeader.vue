<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, X } from '@lucide/vue';
import { cartCount, wishlistCount } from '../stores/commerce';
import { products } from '../stores/catalog';
import { actions } from '../runtime/storefront';
const route=useRoute(), router=useRouter();
const query=ref(''), focused=ref(false);
const searchForm=ref<HTMLFormElement|null>(null), searchInput=ref<HTMLInputElement|null>(null);
const primaryLinks = [
  { label: 'Sản phẩm', to: '/products', active: () => route.name === 'pdp' || (route.name === 'catalog' && route.query.category !== 'combo') },
  { label: 'Combo', to: '/products?category=combo', active: () => route.name === 'catalog' && route.query.category === 'combo' },
  { label: 'Ưu đãi', to: '/deals', active: () => route.name === 'deals' },
];
function openAbout(event: MouseEvent) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  void actions.openStorefrontSection('about-dop');
}
watch(()=>route.fullPath,()=>{query.value=typeof route.query.q==='string'?route.query.q:'';focused.value=false;},{immediate:true});
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const suggestions=computed(()=>query.value.trim()?products.filter(p=>normalize(p.name+' '+p.brand).includes(normalize(query.value.trim()))).slice(0,5):[]);
function search(){focused.value=false;void router.push({name:'catalog',query:query.value.trim()?{q:query.value.trim()}: {}});}
function select(id:string){focused.value=false;actions.openDetail(id);}
async function navigateSuggestions(event:KeyboardEvent){
  if(event.key==='Escape'){if(focused.value){focused.value=false;searchInput.value?.focus();focused.value=false;event.preventDefault();}return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||!suggestions.value.length)return;
  event.preventDefault();focused.value=true;await nextTick();
  const buttons=Array.from(searchForm.value?.querySelectorAll<HTMLButtonElement>('.commerce-suggestions button')??[]);
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='ArrowDown')buttons[Math.min(index+1,buttons.length-1)]?.focus();
  else if(index>0)buttons[index-1]?.focus();else if(index===0)searchInput.value?.focus();else buttons[buttons.length-1]?.focus();
}
</script>
<template>
<header class="site-header commerce-header">
  <div class="header-inner">
    <div class="header-left">
      <button class="mobile-menu-btn" aria-label="Mở menu" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></RouterLink>
    </div>
    <nav class="commerce-primary-nav" aria-label="Điều hướng chính">
      <RouterLink v-for="link in primaryLinks" :key="link.to" :to="link.to" custom v-slot="{ href, navigate }">
        <a :href="href" :aria-current="link.active() ? 'page' : undefined" @click="navigate">{{ link.label }}</a>
      </RouterLink>
      <a href="/#about-dop" @click="openAbout">Về DOP Mart</a>
    </nav>
    <form ref="searchForm" class="header-search commerce-search" role="search" @keydown="navigateSuggestions" @submit.prevent="search" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" aria-label="Tìm sản phẩm" placeholder="Tìm món ăn, đồ uống..." autocomplete="off" @focus="focused=true"/>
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
</header>
</template>
