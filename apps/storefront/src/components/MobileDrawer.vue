<script setup lang="ts">
import { nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { Home, LayoutGrid, Boxes, Gift, ShoppingCart, Heart, Package, UserRound, LogIn, Info, X, ChevronRight } from '@lucide/vue';
import { actions } from '../runtime/storefront';
import { drawerOpen, setDrawerOpen } from '../stores/mobileUi';
import { cartCount } from '../stores/commerce';
import { auth } from '../stores/auth';
import { remote, connected } from '../services/customer';
const route=useRoute();
const drawer=ref<HTMLElement|null>(null),closeButton=ref<HTMLButtonElement|null>(null);
let desktop:MediaQueryList|undefined;
let returnFocus:HTMLElement|null=null;
let focusRevision=0;
const links=[
  {to:'/',label:'Trang chủ',icon:Home,active:()=>route.name==='storefront'},
  {to:'/products',label:'Sản phẩm',icon:LayoutGrid,active:()=>route.name==='pdp'||(route.name==='catalog'&&route.query.category!=='combo')},
  {to:'/products?category=combo',label:'Combo',icon:Boxes,active:()=>route.name==='catalog'&&route.query.category==='combo'},
  {to:'/deals',label:'Ưu đãi & Khuyến mãi',icon:Gift,active:()=>route.name==='deals'},
  {to:'/cart',label:'Giỏ hàng',icon:ShoppingCart,active:()=>route.name==='cart'||route.name==='checkout'},
  {to:'/account?tab=wishlist',label:'Yêu thích',icon:Heart,active:()=>route.name==='account'&&route.query.tab==='wishlist'},
  {to:'/orders',label:'Đơn hàng của tôi',icon:Package,active:()=>route.name==='orders'},
  {to:'/account',label:'Tài khoản của tôi',icon:UserRound,active:()=>route.name==='account'&&route.query.tab!=='wishlist'},
];
watch(drawerOpen,async open=>{
  const revision=++focusRevision;
  if(open){
    returnFocus=document.activeElement instanceof HTMLElement&&document.activeElement!==document.body?document.activeElement:document.querySelector<HTMLElement>('.mobile-menu-btn');
    await nextTick();
    if(revision===focusRevision&&drawerOpen.value)closeButton.value?.focus({preventScroll:true});
  }else{
    const saved=returnFocus;returnFocus=null;
    await nextTick();
    if(revision===focusRevision&&!drawerOpen.value&&saved?.isConnected&&saved.getClientRects().length)
      saved.focus({preventScroll:true});
  }
});
watch(()=>route.fullPath,()=>setDrawerOpen(false));
function syncViewport(){if(desktop?.matches)setDrawerOpen(false);}
onMounted(()=>{desktop=window.matchMedia('(min-width:960px)');desktop.addEventListener('change',syncViewport);syncViewport();});
onBeforeUnmount(()=>{desktop?.removeEventListener('change',syncViewport);setDrawerOpen(false);});
function onKeydown(event:KeyboardEvent){
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setDrawerOpen(false);return;}
  if(event.key!=='Tab')return;
  const focusable=Array.from(drawer.value?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')??[]).filter(el=>el.getClientRects().length);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
}
function openAbout(){setDrawerOpen(false);void actions.openStorefrontSection('about-dop');}
</script>
<template>
  <aside ref="drawer" aria-label="Menu di động" role="dialog" :aria-modal="drawerOpen||undefined" :aria-hidden="!drawerOpen" :inert="!drawerOpen" class="mobile-drawer" :class="{open:drawerOpen}" id="mobile-drawer" @keydown="onKeydown">
    <div class="drawer213-heading">
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ" @click="setDrawerOpen(false)"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></RouterLink>
      <button ref="closeButton" type="button" aria-label="Đóng menu" class="modal-close" @click="setDrawerOpen(false)"><X :size="22" aria-hidden="true"/></button>
    </div>
    <nav class="commerce231-drawer-links" aria-label="Danh mục điều hướng">
      <RouterLink v-if="remote?connected:auth.signedIn" to="/community" class="drawer-link" :aria-current="route.name==='community'||route.name==='community-detail'?'page':undefined" @click="setDrawerOpen(false)"><Info :size="20" aria-hidden="true"/><span>Bảng rao vặt</span><ChevronRight :size="16" aria-hidden="true"/></RouterLink>
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="drawer-link" :aria-current="link.active()?'page':undefined" @click="setDrawerOpen(false);if(link.to==='/'&&route.name==='storefront')actions.scrollToSection('top')">
        <component :is="link.icon" :size="20" aria-hidden="true"/><span>{{link.label}}</span><span v-if="link.to==='/cart'&&cartCount" class="commerce231-drawer-count">{{cartCount>99?'99+':cartCount}}</span><ChevronRight :size="16" aria-hidden="true"/>
      </RouterLink>
      <RouterLink v-if="!(remote?connected:auth.signedIn)" to="/login" class="drawer-link" :aria-current="route.name==='login'?'page':undefined" @click="setDrawerOpen(false)"><LogIn :size="20" aria-hidden="true"/><span>Đăng nhập tài khoản</span><ChevronRight :size="16" aria-hidden="true"/></RouterLink>
      <button type="button" class="drawer-link" @click="openAbout"><Info :size="20" aria-hidden="true"/><span>Về DOP Mart</span><ChevronRight :size="16" aria-hidden="true"/></button>
    </nav>
  </aside>
</template>
