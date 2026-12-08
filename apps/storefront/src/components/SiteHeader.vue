<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, UsersRound, X, Clock3, ArrowRight } from '@lucide/vue';
import { activeGroup, groupMenuVisible, groupCount, setShoppingMode } from '../stores/groupShopping';
import { cartCount, wishlistCount } from '../stores/commerce';
import { drawerOpen } from '../stores/mobileUi';
import { products, categories, loading as catalogLoading, error as catalogError, hasCatalogSnapshot } from '../stores/catalog';
import { clearCatalogSearch } from '../utils/catalogNavigation';
import { rankProducts } from '../utils/smartSearch';
import { discovery, recordSearch, clearSearchHistory } from '../stores/discovery';
import { formatMoney } from '../utils/formatMoney';
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import { actions } from '../runtime/storefront';
import { remote, connected } from '../services/customer';
import { auth } from '../stores/auth';
import { Check } from '@lucide/vue';
const route=useRoute(), router=useRouter();
const isSignedIn=computed(()=>remote?connected.value:auth.signedIn);
const wishlistActive=computed(()=>route.name==='account'&&(route.query.tab==='wishlist'||(!route.query.tab&&auth.tab==='wishlist')));
const accountActive=computed(()=>route.name==='login'||(route.name==='account'&&!wishlistActive.value)||route.name==='orders');
const accountLabel=computed(()=>isSignedIn.value?'Tài khoản của bạn':'Đăng nhập');
async function openAccountMenu(tab:'overview'|'wishlist'){
  auth.tab=tab;
  await router.push({name:'account',query:tab==='wishlist'?{tab:'wishlist'}:{}});
}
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
const hits=computed(()=>query.value.trim()?rankProducts(products,query.value,categories):[]);
const suggestions=computed(()=>hits.value.slice(0,5));
const showSuggestions=computed(()=>focused.value&&(!!query.value.trim()||discovery.queries.length>0));
async function search(value=query.value){
  const term=value.trim();
  query.value=term;recordSearch(term);
  const wasCatalog=route.name==='catalog';
  focused.value=false;
  // Dismiss the software keyboard on submit/select, not while navigating suggestions.
  if(searchForm.value?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
  await router.push({name:'catalog',query:term?{q:term}:{}});
  if(wasCatalog&&route.name==='catalog'){
    await nextTick();
    const heading=document.querySelector<HTMLElement>('#catalog-view .catalog-heading-group');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start',behavior:'instant'});
  }
}
async function clearQuery(){
  query.value='';
  if(route.name==='catalog'&&typeof route.query.q==='string'&&route.query.q.trim()){
    await router.push({name:'catalog',query:clearCatalogSearch(route.query)});
  }
  await nextTick();searchInput.value?.focus();focused.value=false;
}
function select(id:string){recordSearch(query.value);focused.value=false;if(searchForm.value?.contains(document.activeElement))(document.activeElement as HTMLElement)?.blur();actions.openDetail(id);}
function clearHistory(){clearSearchHistory();searchInput.value?.focus();}
async function navigateSuggestions(event:KeyboardEvent){
  if(event.key==='Escape'){if(focused.value){focused.value=false;searchInput.value?.focus();focused.value=false;event.preventDefault();}return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||(!query.value.trim()&&!discovery.queries.length))return;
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
      <button type="button" class="mobile-menu-btn" aria-label="Mở menu" aria-controls="mobile-drawer" :aria-expanded="drawerOpen" aria-haspopup="dialog" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></RouterLink>
    </div>
    <nav class="commerce-primary-nav" aria-label="Điều hướng chính">
      <RouterLink v-for="link in primaryLinks" :key="link.to" :to="link.to" custom v-slot="{ href, navigate }">
        <a :href="href" :aria-current="link.active() ? 'page' : undefined" @click="navigate">{{ link.label }}</a>
      </RouterLink>
      <a href="/#about-dop" :aria-current="route.name==='home'&&route.hash==='#about-dop'?'page':undefined" @click="openAbout">Về DOP Mart</a>
    </nav>
    <form ref="searchForm" class="header-search commerce-search" role="search" @keydown="navigateSuggestions" @submit.prevent="search()" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" enterkeyhint="search" aria-label="Tìm sản phẩm" placeholder="Tìm món ăn, đồ uống..." autocomplete="off" @focus="focused=true" @input="focused=true" :aria-controls="showSuggestions?'commerce28-search-suggestions':undefined" maxlength="120"/>
      <button v-if="query" type="button" class="commerce-clear" aria-label="Xóa tìm kiếm" @click="clearQuery"><X :size="17"/></button>
      <button type="submit" class="commerce-search-submit">Tìm</button>
      <div v-if="showSuggestions" id="commerce28-search-suggestions" class="commerce-suggestions commerce28-search-results">
        <template v-if="!query.trim()">
          <div class="commerce28-search-head"><strong>Tìm kiếm gần đây</strong><button type="button" @click="clearHistory">Xóa</button></div>
          <button v-for="term in discovery.queries" :key="term" type="button" class="commerce28-history-row" @click="search(term)"><Clock3 :size="17" aria-hidden="true"/><span>{{term}}</span><ArrowRight :size="15" aria-hidden="true"/></button>
        </template>
        <template v-else>
          <div class="commerce28-search-head"><strong>{{catalogLoading&&!hasCatalogSnapshot?'Đang tải sản phẩm…':catalogError&&!hasCatalogSnapshot?'Chưa tải được sản phẩm':hits.length?'Sản phẩm phù hợp':'Chưa tìm thấy sản phẩm'}}</strong><small v-if="hits.length">{{hits.length}} kết quả</small></div>
          <button v-for="hit in suggestions" :key="hit.product.id" class="commerce28-search-product" type="button" @click="select(hit.product.id)"><ProductArtworkImage :product="hit.product" alt=""/><span><strong>{{hit.product.name}}</strong><small v-if="hit.product.inventory?.quantity===0" class="commerce230-search-stock">Hết hàng</small><small v-else-if="hit.approximate">Kết quả gần đúng</small></span><b>{{formatMoney(hit.product.price)}}</b></button>
          <p v-if="!hits.length&&!catalogLoading&&!catalogError" class="commerce28-search-note">Thử tên thương hiệu hoặc danh mục như “bim bim”, “mì ly”.</p>
          <p v-if="catalogError&&!hasCatalogSnapshot" class="commerce28-search-note">Mở trang sản phẩm để thử tải lại danh mục.</p>
          <button type="submit" class="commerce28-search-all">Xem tất cả kết quả <ArrowRight :size="16" aria-hidden="true"/></button>
        </template>
      </div>
    </form>
    <div class="header-actions">
      <button type="button" class="icon-btn desktop-only-icon commerce-wishlist-trigger" :aria-current="wishlistActive?'page':undefined" aria-label="Yêu thích" @click="openAccountMenu('wishlist')"><Heart :size="22"/><span class="badge-dot commerce233-count" :key="wishlistCount" :class="{show:wishlistCount>0}" aria-hidden="true">{{wishlistCount>99?'99+':wishlistCount}}</span></button>
      <button type="button" id="hdr-account-btn" class="icon-btn desktop-only-icon commerce-account-trigger" :class="{'is-signed-in':isSignedIn}" :aria-label="accountLabel" :title="accountLabel" :aria-current="accountActive?'page':undefined" @click="openAccountMenu('overview')"><span class="commerce-account-icon"><UserRound :size="22"/><Check v-if="isSignedIn" :size="11" class="commerce-account-check" aria-hidden="true"/></span><span class="commerce-account-label">{{ isSignedIn ? "Tài khoản" : "Đăng nhập" }}</span></button>
      <RouterLink id="hdr-cart-btn" :aria-current="route.name==='cart'||route.name==='checkout'?'page':undefined" to="/cart" @click="setShoppingMode('personal')" class="icon-btn commerce-cart-link" :aria-label="`Giỏ hàng cá nhân, ${cartCount} sản phẩm`"><ShoppingCart :size="22"/><span class="cart-link-label">{{groupMenuVisible?"Giỏ cá nhân":"Giỏ hàng"}}</span><span class="badge-dot commerce233-count" :key="cartCount" :class="{show:cartCount>0}" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink>
      <RouterLink v-if="groupMenuVisible" :to="activeGroup?{name:'group-order',params:{code:activeGroup.inviteCode}}:'/group-orders'" class="icon-btn commerce-cart-link group-header-link" :aria-current="route.name==='group-orders'||route.name==='group-order'?'page':undefined" :aria-label="activeGroup?'Giỏ nhóm, '+groupCount+' sản phẩm':'Lịch sử đơn nhóm'"><UsersRound :size="22"/><span class="cart-link-label">{{activeGroup?'Giỏ nhóm':'Đơn nhóm'}}</span><span v-if="activeGroup&&groupCount" class="badge-dot show" aria-hidden="true">{{groupCount>99?'99+':groupCount}}</span></RouterLink>
    </div>
  </div>
</header>
</template>

<style scoped>
.commerce-account-trigger{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-width:48px;min-height:var(--commerce-touch);position:relative;transition:background-color .18s ease,color .18s ease,box-shadow .18s ease}
.commerce-account-icon{position:relative;display:inline-flex;align-items:center;justify-content:center;transition:color .18s ease,transform .18s ease}
.commerce-account-check{position:absolute;right:-5px;bottom:-3px;padding:1px;border:1.5px solid var(--commerce-paper);border-radius:50%;background:var(--commerce-action-fill);color:var(--commerce-paper);box-sizing:content-box}
.commerce-account-label{font-size:10px;line-height:1.2;font-weight:600;white-space:nowrap;transition:color .18s ease}
.commerce-account-trigger.is-signed-in .commerce-account-icon{color:var(--commerce-action)}
.commerce-account-trigger:hover,.commerce-account-trigger:focus-visible{background-color:var(--commerce-action-soft);color:var(--commerce-action);box-shadow:0 3px 10px color-mix(in srgb,var(--commerce-action) 14%,transparent)}
.commerce-account-trigger:hover .commerce-account-icon,.commerce-account-trigger:focus-visible .commerce-account-icon{color:var(--commerce-action);transform:translateY(-1px)}
.commerce-account-trigger:hover .commerce-account-label,.commerce-account-trigger:focus-visible .commerce-account-label{color:var(--commerce-action-hover)}
.commerce-account-trigger:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
/* Keep account interactions within the shared commerce palette. */
.site-header.commerce-header .header-actions{gap:clamp(8px,1vw,16px);align-items:center}
.site-header .header-actions .icon-btn{flex-shrink:0}
.commerce-account-trigger.is-signed-in{color:var(--commerce-action)}
/* Account foreground and background must change together, including global header hover overrides. */
.site-header #hdr-account-btn.commerce-account-trigger:is(:hover,:active,:focus-visible){
 background:var(--commerce-action-fill) !important;
 color:var(--commerce-paper) !important;
 box-shadow:none;
}
.site-header #hdr-account-btn.commerce-account-trigger:is(:hover,:active,:focus-visible) :is(.commerce-account-icon,.commerce-account-label){
 color:var(--commerce-paper) !important;
 transform:none;
}
.site-header #hdr-account-btn.commerce-account-trigger:is(:hover,:active,:focus-visible) .commerce-account-check{
 background:var(--commerce-paper) !important;
 color:var(--commerce-action-hover) !important;
 border-color:var(--commerce-action-hover);
}
@media(max-width:767px){.site-header.commerce-header .header-actions{gap:8px}}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn)[aria-current="page"]{background:var(--commerce-action-fill)!important;color:var(--commerce-paper)!important}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn)[aria-current="page"]:hover{background:var(--commerce-action-fill-hover)!important}
.site-header #hdr-account-btn[aria-current="page"] :is(.commerce-account-icon,.commerce-account-label){color:var(--commerce-paper)!important}
.site-header #hdr-account-btn[aria-current="page"] .commerce-account-check{background:var(--commerce-paper)!important;color:var(--commerce-action)!important;border-color:var(--commerce-action)}
@media(min-width:768px){
.site-header #hdr-account-btn.commerce-account-trigger{box-sizing:border-box;width:84px;min-width:84px;max-width:none;height:52px;padding:5px 8px;gap:3px;overflow:visible;flex:0 0 84px}
.site-header #hdr-account-btn .commerce-account-label{display:block;max-width:none;line-height:1.25;font-size:11px;white-space:nowrap;overflow:visible}
.site-header #hdr-account-btn .commerce-account-icon{flex-shrink:0}
}
@media(prefers-reduced-motion:reduce){.commerce-account-trigger,.commerce-account-icon,.commerce-account-label{transition:none}}
.site-header .group-header-link{position:relative;white-space:nowrap;min-width:44px}.site-header .group-header-link[aria-current=page]{background:var(--commerce-action-fill);color:var(--commerce-paper)}@media(max-width:1100px){.site-header .group-header-link .cart-link-label{display:none}}
/* Shared navigation state: authentication is not selection. */
.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn){color:var(--header-menu-ink,var(--commerce-ink))!important;background:transparent!important;border-color:transparent!important;box-shadow:none!important;border-radius:10px;text-decoration:none;transition:background-color .18s ease,color .18s ease}
.site-header.commerce-header .commerce-primary-nav a{display:inline-flex;align-items:center;justify-content:center;padding:10px 12px;min-height:44px;white-space:nowrap}
.site-header.commerce-header .header-actions #hdr-account-btn :is(.commerce-account-icon,.commerce-account-label){color:inherit!important;transform:none}
.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn):hover{background:var(--primary)!important;color:var(--commerce-paper)!important}
.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn)[aria-current="page"],.site-header.commerce-header .header-actions #hdr-account-btn[aria-current="page"]{background:var(--commerce-action-fill)!important;color:var(--commerce-paper)!important}
.site-header.commerce-header .header-actions #hdr-account-btn:not([aria-current="page"]){background:transparent!important;color:var(--header-menu-ink,var(--commerce-ink))!important}
.site-header.commerce-header .header-actions #hdr-account-btn:not([aria-current="page"]):hover{background:var(--primary)!important;color:var(--commerce-paper)!important}
.site-header.commerce-header .header-actions .icon-btn[aria-current="page"] .badge-dot{background:var(--commerce-paper)!important;color:var(--commerce-action-hover)!important}
.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn):focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(prefers-reduced-motion:reduce){.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn){transition:none}}
.site-header.commerce-header .header-actions{position:relative;pointer-events:auto}.site-header.commerce-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn){pointer-events:auto;cursor:pointer}

/* Campaign overlay follows the existing layout scroll state, including every hero slide. */
.storefront-layout[data-header-mode="campaign"] .site-header.commerce-header{
  --header-menu-ink:var(--commerce-paper);
  --header-menu-hover-ink:var(--commerce-paper);
  --header-menu-hover-bg:color-mix(in srgb,var(--commerce-paper) 18%,transparent);
}
.storefront-layout[data-header-mode="campaign"] .site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn):focus-visible{outline-color:var(--commerce-paper)}
.storefront-layout[data-header-mode="campaign"] .site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn)[aria-current="page"]{background:var(--commerce-action-fill)!important;color:var(--commerce-paper)!important}
.site-header.commerce-header :is(.commerce-primary-nav a,.header-actions .icon-btn):is(:hover,:focus-visible) :is(svg,.commerce-account-label,.commerce-account-icon,.cart-link-label){color:inherit!important}
/* Search focus uses the same brand red as the submit action, without a pink halo. */
.site-header.commerce-header .commerce-search:focus-within{box-shadow:none!important;outline:none}
.site-header.commerce-header .commerce-search .search-field:focus{border-color:var(--primary)!important;box-shadow:none!important;outline:none}
.site-header.commerce-header .commerce-search .search-field:focus-visible{outline:2px solid var(--primary)!important;outline-offset:1px}
</style>
