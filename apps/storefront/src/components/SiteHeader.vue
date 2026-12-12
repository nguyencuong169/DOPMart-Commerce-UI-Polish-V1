<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, X, Clock3, ArrowRight } from '@lucide/vue';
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
const query=ref(''), focused=ref(false);
const searchForm=ref<HTMLFormElement|null>(null), searchInput=ref<HTMLInputElement|null>(null);
const mobileSearch = ref(false);
const searchToggle = ref<HTMLButtonElement>();
async function toggleSearch() {
  mobileSearch.value = !mobileSearch.value;
  focused.value = false;
  await nextTick();
  if (mobileSearch.value) searchInput.value?.focus({ preventScroll: true });
  else searchToggle.value?.focus();
}
function dismissSearch(event: Event) {
  if (!mobileSearch.value || !(event.target instanceof Node)) return;
  if (searchForm.value?.contains(event.target) || searchToggle.value?.contains(event.target)) return;
  mobileSearch.value = focused.value = false;
}
onMounted(() => {
  document.addEventListener('pointerdown', dismissSearch);
  document.addEventListener('focusin', dismissSearch);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', dismissSearch);
  document.removeEventListener('focusin', dismissSearch);
});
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
watch(()=>route.fullPath,()=>{mobileSearch.value=false;query.value=typeof route.query.q==='string'?route.query.q:'';focused.value=false;},{immediate:true});
const hits=computed(()=>query.value.trim()?rankProducts(products,query.value,categories):[]);
const suggestions=computed(()=>hits.value.slice(0,5));
const showSuggestions=computed(()=>focused.value&&(!!query.value.trim()||discovery.queries.length>0));
async function search(value=query.value){
  const term=value.trim();
  mobileSearch.value=false;query.value=term;recordSearch(term);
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
  if(event.key==='Escape' && mobileSearch.value && !showSuggestions.value){event.preventDefault();void toggleSearch();return;}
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
      <a href="/#about-dop" @click="openAbout">Về DOP Mart</a>
    </nav>
    <form id="header-search-form" :class="{ 'mobile-search-open': mobileSearch }" ref="searchForm" class="header-search commerce-search" role="search" @keydown="navigateSuggestions" @submit.prevent="search()" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" enterkeyhint="search" aria-label="Tìm sản phẩm" :placeholder="mobileSearch ? 'Tìm sản phẩm' : 'Tìm món ăn, đồ uống...'" autocomplete="off" @focus="focused=true" @input="focused=true" :aria-controls="showSuggestions?'commerce28-search-suggestions':undefined" maxlength="120"/>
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
      <button class="icon-btn desktop-only-icon commerce-wishlist-trigger" :aria-current="wishlistActive?'page':undefined" title="Yêu thích" aria-label="Yêu thích" @click="actions.openWishlist()"><Heart :size="22"/><span class="badge-dot commerce233-count" :key="wishlistCount" :class="{show:wishlistCount>0}" aria-hidden="true">{{wishlistCount>99?'99+':wishlistCount}}</span></button>
      <button id="hdr-account-btn" class="icon-btn desktop-only-icon commerce-account-trigger" :class="{'is-signed-in':isSignedIn}" :aria-label="accountLabel" :title="accountLabel" :aria-current="accountActive?'page':undefined" @click="actions.toggleAccountView()"><span class="commerce-account-icon"><UserRound :size="22"/><Check v-if="isSignedIn" :size="11" class="commerce-account-check" aria-hidden="true"/></span></button>
      <button type="button" ref="searchToggle" class="mobile-search-toggle" :aria-label="mobileSearch ? 'Đóng tìm kiếm' : 'Mở tìm kiếm'"
        aria-controls="header-search-form" :aria-expanded="mobileSearch" @click="toggleSearch">
        <component :is="mobileSearch ? X : Search" :size="21" aria-hidden="true"/>
      </button>
      <RouterLink id="hdr-cart-btn" title="Giỏ hàng" to="/cart" class="icon-btn commerce-cart-link" :aria-label="`Giỏ hàng, ${cartCount} sản phẩm`"><ShoppingCart :size="22"/><span class="badge-dot commerce233-count" :key="cartCount" :class="{show:cartCount>0}" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink>
    </div>
  </div>
</header>
</template>

<style scoped>
.site-header.commerce-header .header-actions{gap:8px;align-items:center}
.site-header .header-actions .icon-btn{flex-shrink:0}
.commerce-account-trigger{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-width:48px;position:relative;transition:background-color .18s ease,color .18s ease,box-shadow .18s ease}
.commerce-account-icon{position:relative;display:inline-flex;align-items:center;justify-content:center;transition:color .18s ease,transform .18s ease}
.commerce-account-check{position:absolute;right:-5px;bottom:-3px;padding:1px;border:1.5px solid var(--commerce-paper);border-radius:50%;background:var(--commerce-action);color:var(--commerce-paper);box-sizing:content-box}
@media (min-width: 768px) {
  .site-header.commerce-header .header-actions .icon-btn {
    width: 44px;
    min-width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--commerce-ink);
    box-shadow: none;
  }
  .site-header.commerce-header .header-actions .icon-btn:is(:hover,:focus-visible) {
    color: var(--commerce-action);
    background: transparent;
  }
  .storefront-layout[data-header-mode=campaign] .site-header .header-actions .icon-btn {
    color: var(--commerce-paper);
  }
  .storefront-layout[data-header-mode=campaign] .site-header .header-actions .icon-btn:hover::after {
    content: '';
    position: absolute;
    inset: auto 12px 5px;
    height: 2px;
    background: currentColor;
  }
  .storefront-layout .site-header.commerce-header .header-actions .icon-btn:is(:active,[aria-current=page]) {
    background: var(--commerce-action);
    color: var(--commerce-paper);
  }
  .header-actions .icon-btn[aria-current=page] .commerce-account-check {
    color: var(--commerce-action);
    background: var(--commerce-paper);
  }
}
</style>
