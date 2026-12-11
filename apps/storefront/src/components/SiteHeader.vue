<script setup lang="ts">
import StudioWordmark from "./common/StudioWordmark.vue";
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, X, Clock3, ArrowRight, Check } from '@lucide/vue';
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
const route=useRoute(), router=useRouter();
const isSignedIn=computed(()=>remote?connected.value:auth.signedIn);
const wishlistActive=computed(()=>route.name==='account'&&(route.query.tab==='wishlist'||(!route.query.tab&&auth.tab==='wishlist')));
const accountActive=computed(()=>route.name==='login'||(route.name==='account'&&!wishlistActive.value)||route.name==='orders');
const cartActive=computed(()=>['cart','checkout','group-order'].includes(String(route.name)));
const accountLabel=computed(()=>isSignedIn.value?'Tài khoản của bạn':'Đăng nhập');
const query=ref(''), focused=ref(false);
const mobileSearchOpen=ref(false);
const headerEl=ref<HTMLElement|null>(null);
const searchForm=ref<HTMLFormElement|null>(null), searchInput=ref<HTMLInputElement|null>(null);
const primaryLinks = [
  { label: 'Trang chủ', to: '/', active: () => route.name === 'storefront' },
  { label: 'Sản phẩm', to: '/products', active: () => route.name === 'pdp' || (route.name === 'catalog' && route.query.category !== 'combo') },
  { label: 'Combo', to: '/products?category=combo', active: () => route.name === 'catalog' && route.query.category === 'combo' },
  { label: 'Ưu đãi', to: '/deals', active: () => route.name === 'deals' },
];
function closeMobileSearch() {
  mobileSearchOpen.value = false;
  focused.value = false;
  if (searchForm.value?.contains(document.activeElement)) {
    Array.from(headerEl.value?.querySelectorAll<HTMLButtonElement>('.mobile-search-toggle, .studio-search-desktop') ?? []).find(button=>button.getClientRects().length)?.focus();
  }
}
async function toggleMobileSearch() {
  if (mobileSearchOpen.value) {
    closeMobileSearch();
    return;
  }
  mobileSearchOpen.value = true;
  await nextTick();
  searchInput.value?.focus();
  focused.value = true;
}
function handleDocumentPointerDown(event: PointerEvent) {
  if (!mobileSearchOpen.value) return;
  const target = event.target as Node | null;
  if (target && headerEl.value && !headerEl.value.contains(target)) {
    closeMobileSearch();
  }
}
onMounted(() => document.addEventListener('pointerdown', handleDocumentPointerDown));
onBeforeUnmount(() => document.removeEventListener('pointerdown', handleDocumentPointerDown));
watch(()=>route.fullPath,()=>{
  const q=typeof route.query.q==='string'?route.query.q:'';
  query.value=q;
  focused.value=false;
  mobileSearchOpen.value=false;
},{immediate:true});
const hits=computed(()=>query.value.trim()?rankProducts(products,query.value,categories):[]);
const suggestions=computed(()=>hits.value.slice(0,5));
const showSuggestions=computed(()=>focused.value&&(!!query.value.trim()||discovery.queries.length>0));
async function search(value=query.value){
  const term=value.trim();
  query.value=term;recordSearch(term);
  const wasCatalog=route.name==='catalog';
  focused.value=false;
  mobileSearchOpen.value=false;
  // Dismiss the software keyboard on submit/select, not while navigating suggestions.
  if(searchForm.value?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
  await router.push({name:'catalog',query:term?{q:term}:{}});
  if(wasCatalog&&route.name==='catalog'){
    await nextTick();
    const heading=document.querySelector<HTMLElement>('#dop-shop-products h1');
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
function select(id:string){recordSearch(query.value);focused.value=false;mobileSearchOpen.value=false;if(searchForm.value?.contains(document.activeElement))(document.activeElement as HTMLElement)?.blur();actions.openDetail(id);}
function clearHistory(){clearSearchHistory();searchInput.value?.focus();}
async function navigateSuggestions(event:KeyboardEvent){
  if(event.key==='Escape'){if(showSuggestions.value){focused.value=false;searchInput.value?.focus();focused.value=false;event.preventDefault();}else if(mobileSearchOpen.value){closeMobileSearch();event.preventDefault();}else if(focused.value){focused.value=false;event.preventDefault();}return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||(!query.value.trim()&&!discovery.queries.length))return;
  event.preventDefault();focused.value=true;await nextTick();
  const buttons=Array.from(searchForm.value?.querySelectorAll<HTMLButtonElement>('.commerce-suggestions button')??[]);
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='ArrowDown')buttons[Math.min(index+1,buttons.length-1)]?.focus();
  else if(index>0)buttons[index-1]?.focus();else if(index===0)searchInput.value?.focus();else buttons[buttons.length-1]?.focus();
}
</script>
<template>
<header ref="headerEl" class="site-header commerce-header dop-shop-header" :class="{'mobile-search-active': mobileSearchOpen}">
  <div class="header-inner">
    <div class="studio-header-lead">
      <button type="button" class="mobile-menu-btn" aria-label="Mở menu" aria-controls="mobile-drawer" :aria-expanded="drawerOpen" aria-haspopup="dialog" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <StudioWordmark />
      <button type="button" class="mobile-search-toggle dop-shop-icon" :class="{active: mobileSearchOpen || Boolean(query.trim())}" :aria-label="mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm sản phẩm'" :aria-expanded="mobileSearchOpen" aria-controls="desktop-search" @click="toggleMobileSearch">
        <X v-if="mobileSearchOpen" :size="20" aria-hidden="true"/>
        <Search v-else :size="20" aria-hidden="true"/>
      </button>
    </div>
    <nav class="commerce-primary-nav dop-shop-desktop-nav" aria-label="Điều hướng chính">
      <RouterLink v-for="link in primaryLinks" :key="link.to" :to="link.to" custom v-slot="{ href, navigate }">
        <a :href="href" :aria-current="link.active() ? 'page' : undefined" @click="navigate">{{ link.label }}</a>
      </RouterLink>
    </nav>
    <form ref="searchForm" class="header-search commerce-search" :class="{'mobile-search-open': mobileSearchOpen}" role="search" @keydown="navigateSuggestions" @submit.prevent="search()" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" enterkeyhint="search" aria-label="Tìm sản phẩm" placeholder="Bạn muốn mua gì hôm nay?" autocomplete="off" @focus="focused=true" @input="focused=true" :aria-controls="showSuggestions?'commerce28-search-suggestions':undefined" maxlength="120"/>
      <button v-if="query" type="button" class="commerce-clear" aria-label="Xóa tìm kiếm" @click="clearQuery"><X :size="17"/></button>
      <button type="submit" class="commerce-search-submit">Tìm</button>
      <div v-if="showSuggestions" id="commerce28-search-suggestions" class="commerce-suggestions commerce28-search-results">
        <template v-if="!query.trim()">
          <div class="commerce28-search-head"><strong>Tìm kiếm gần đây</strong><button type="button" @click="clearHistory">Xóa</button></div>
          <button v-for="term in discovery.queries" :key="term" type="button" class="commerce28-history-row" @click="search(term)"><Clock3 :size="17" aria-hidden="true"/><span>{{term}}</span><ArrowRight :size="15" aria-hidden="true"/></button>
        </template>
        <template v-else>
          <div class="commerce28-search-head"><strong>{{catalogLoading&&!hasCatalogSnapshot?'Đang tải sản phẩm…':catalogError&&!hasCatalogSnapshot?'Chưa tải được sản phẩm':hits.length?'Sản phẩm phù hợp':'Chưa tìm thấy sản phẩm'}}</strong><small v-if="hits.length">{{hits.length}} kết quả</small></div>
          <button v-for="hit in suggestions" :key="hit.product.id" class="commerce28-search-product" type="button" @click="select(hit.product.id)"><ProductArtworkImage :product="hit.product" alt=""/><span><strong>{{hit.product.name}}</strong><small v-if="(hit.product.inventory?.availableQuantity??hit.product.inventory?.quantity??0)===0" class="commerce230-search-stock">Hết hàng</small><small v-else-if="hit.approximate">Kết quả gần đúng</small></span><b>{{formatMoney(hit.product.price)}}</b></button>
          <p v-if="!hits.length&&!catalogLoading&&!catalogError" class="commerce28-search-note">Thử tên thương hiệu hoặc danh mục như “bim bim”, “mì ly”.</p>
          <p v-if="catalogError&&!hasCatalogSnapshot" class="commerce28-search-note">Mở trang sản phẩm để thử tải lại danh mục.</p>
          <button type="submit" class="commerce28-search-all">Xem tất cả kết quả <ArrowRight :size="16" aria-hidden="true"/></button>
        </template>
      </div>
    </form>
    <div class="header-actions">
      <button type="button" class="studio-search-desktop dop-shop-icon" :aria-label="mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm sản phẩm'" :aria-expanded="mobileSearchOpen" aria-controls="desktop-search" @click="toggleMobileSearch"><Search :size="20" aria-hidden="true" /></button>
      <button class="dop-shop-icon commerce-wishlist-trigger" :aria-current="wishlistActive?'page':undefined" aria-label="Yêu thích" @click="actions.openWishlist()"><Heart :size="19"/><span class="dop-shop-badge" :key="wishlistCount" v-if="wishlistCount" aria-hidden="true">{{wishlistCount>99?'99+':wishlistCount}}</span></button>
      <button id="hdr-account-btn" class="dop-shop-icon commerce-account-trigger" :class="{'is-signed-in':isSignedIn}" :aria-label="accountLabel" :title="accountLabel" :aria-current="accountActive?'page':undefined" @click="actions.toggleAccountView()"><span class="commerce-account-icon"><UserRound :size="19"/><Check v-if="isSignedIn" :size="10" class="commerce-account-check" aria-hidden="true"/></span><span class="commerce-account-label">{{ isSignedIn ? "Tài khoản" : "Đăng nhập" }}</span></button>
      <RouterLink id="hdr-cart-btn" to="/cart" class="dop-shop-icon commerce-cart-link" :aria-current="cartActive?'page':undefined" :aria-label="`Giỏ hàng, ${cartCount} sản phẩm`"><ShoppingCart :size="19"/><span class="cart-link-label">Giỏ hàng</span><span class="dop-shop-badge" :key="cartCount" v-if="cartCount" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink>
    </div>
  </div>
</header>
</template>
