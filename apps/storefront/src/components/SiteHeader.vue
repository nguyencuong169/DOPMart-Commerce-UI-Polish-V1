<script setup lang="ts">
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
defineProps<{ gallery?: boolean }>();
const route=useRoute(), router=useRouter();
const isSignedIn=computed(()=>remote?connected.value:auth.signedIn);
const wishlistActive=computed(()=>route.name==='account'&&(route.query.tab==='wishlist'||(!route.query.tab&&auth.tab==='wishlist')));
const accountActive=computed(()=>route.name==='login'||(route.name==='account'&&!wishlistActive.value)||route.name==='orders');
const cartActive=computed(()=>route.name==='cart'||route.name==='checkout');
const accountLabel=computed(()=>isSignedIn.value?'Tài khoản của bạn':'Đăng nhập');
const query=ref(''), focused=ref(false);
const mobileSearchOpen=ref(false);
const headerEl=ref<HTMLElement|null>(null);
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
function closeMobileSearch() {
  mobileSearchOpen.value = false;
  focused.value = false;
  if (searchForm.value?.contains(document.activeElement)) {
    (document.activeElement as HTMLElement)?.blur();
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
<header ref="headerEl" class="site-header commerce-header" :class="{'mobile-search-active': mobileSearchOpen, 'gallery-masthead bg-blue-950': gallery}">
  <div class="header-inner">
    <div class="header-left">
      <button type="button" class="mobile-menu-btn" aria-label="Mở menu" aria-controls="mobile-drawer" :aria-expanded="drawerOpen" aria-haspopup="dialog" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><template v-if="gallery">
          <span class="gallery-brand-wordmark">DOP<span>.</span>MART</span>
          <small class="gallery-brand-tag">Small money — Big Happy</small>
        </template><template v-else><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></template></RouterLink>
      <button type="button" class="mobile-search-toggle" :class="{active: mobileSearchOpen || Boolean(query.trim())}" :aria-label="mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm sản phẩm'" :aria-expanded="mobileSearchOpen" aria-controls="desktop-search" @click="toggleMobileSearch">
        <X v-if="mobileSearchOpen" :size="20" aria-hidden="true"/>
        <Search v-else :size="20" aria-hidden="true"/>
      </button>
    </div>
    <nav class="commerce-primary-nav" aria-label="Điều hướng chính">
      <RouterLink v-for="link in primaryLinks" :key="link.to" :to="link.to" custom v-slot="{ href, navigate }">
        <a :href="href" :aria-current="link.active() ? 'page' : undefined" @click="navigate">{{ link.label }}</a>
      </RouterLink>
      <a href="/#about-dop" @click="openAbout">Về DOP Mart</a>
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
      <button class="icon-btn desktop-only-icon commerce-wishlist-trigger" :aria-current="wishlistActive?'page':undefined" aria-label="Yêu thích" @click="actions.openWishlist()"><Heart :size="19"/><span class="badge-dot commerce233-count" :key="wishlistCount" :class="{show:wishlistCount>0}" aria-hidden="true">{{wishlistCount>99?'99+':wishlistCount}}</span></button>
      <button id="hdr-account-btn" class="icon-btn desktop-only-icon commerce-account-trigger" :class="{'is-signed-in':isSignedIn}" :aria-label="accountLabel" :title="accountLabel" :aria-current="accountActive?'page':undefined" @click="actions.toggleAccountView()"><span class="commerce-account-icon"><UserRound :size="19"/><Check v-if="isSignedIn" :size="10" class="commerce-account-check" aria-hidden="true"/></span><span class="commerce-account-label">{{ isSignedIn ? "Tài khoản" : "Đăng nhập" }}</span></button>
      <RouterLink id="hdr-cart-btn" to="/cart" class="icon-btn commerce-cart-link" :aria-current="cartActive?'page':undefined" :aria-label="`Giỏ hàng, ${cartCount} sản phẩm`"><ShoppingCart :size="19"/><span class="cart-link-label">Giỏ hàng</span><span class="badge-dot commerce233-count" :key="cartCount" :class="{show:cartCount>0}" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink>
    </div>
  </div>
</header>
</template>

<style scoped>
.site-header.commerce-header .header-actions{gap:8px;align-items:center}
.site-header .header-actions .icon-btn{flex-shrink:0}
.site-header .header-actions #hdr-account-btn.commerce-account-trigger{width:auto;min-width:0;height:40px;padding:0 13px;display:inline-flex;flex-direction:row;align-items:center;justify-content:center;gap:7px;position:relative;border-radius:var(--commerce-control-radius);transition:background-color .16s var(--ease-out),color .16s var(--ease-out),border-color .16s var(--ease-out)}
.commerce-account-icon{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;color:inherit;transition:color .16s var(--ease-out),transform .16s var(--ease-out)}
.commerce-account-check{position:absolute;right:-5px;bottom:-3px;padding:1px;border:1.5px solid var(--commerce-paper);border-radius:50%;background:var(--commerce-action);color:var(--commerce-paper);box-sizing:content-box;transition:background-color .16s var(--ease-out),color .16s var(--ease-out),border-color .16s var(--ease-out)}
.commerce-account-label{font-size:13.5px;line-height:1;font-weight:650;white-space:nowrap;color:inherit;transition:color .16s var(--ease-out)}
.commerce-account-trigger.is-signed-in{color:var(--commerce-action)}
.commerce-account-trigger.is-signed-in .commerce-account-icon{color:var(--commerce-action)}
.commerce-account-trigger:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(min-width:960px) and (max-width:1199px){
  .site-header .header-actions #hdr-account-btn.commerce-account-trigger{width:40px;padding:0}
  .commerce-account-label{display:none}
}
@media(max-width:767px){
  .site-header.commerce-header .header-actions{gap:6px}
  .site-header .header-actions .desktop-only-icon,
  .site-header .header-actions #hdr-account-btn.commerce-account-trigger{display:none!important}
}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn,#hdr-cart-btn)[aria-current="page"]{background:var(--commerce-action)!important;color:var(--commerce-paper)!important;border-color:var(--commerce-action)!important}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn,#hdr-cart-btn)[aria-current="page"]:hover{background:var(--commerce-action-hover)!important;border-color:var(--commerce-action-hover)!important}
.site-header #hdr-account-btn[aria-current="page"] :is(.commerce-account-icon,.commerce-account-label){color:var(--commerce-paper)!important}
.site-header #hdr-account-btn[aria-current="page"] .commerce-account-check{background:var(--commerce-paper)!important;color:var(--commerce-action)!important;border-color:var(--commerce-action)}
@media(min-width:1200px){
  .site-header #hdr-cart-btn .badge-dot{position:static;top:auto;right:auto;transform:none;min-width:20px;height:20px;padding:0 6px;border-radius:9999px;font-size:11px;font-weight:750;line-height:1;font-variant-numeric:tabular-nums;background:var(--commerce-action);color:var(--commerce-paper);border:0;align-items:center;justify-content:center;display:none}
  .site-header #hdr-cart-btn .badge-dot.show{display:inline-flex}
}
.site-header #hdr-cart-btn[aria-current="page"] .badge-dot{background:var(--commerce-paper)!important;color:var(--commerce-action)!important}

/* The gallery masthead reuses the existing search, drawer and commerce buttons. */
.site-header.commerce-header.gallery-masthead {
  --masthead-ink: var(--text-inverse);
  --masthead-line: color-mix(in srgb, var(--masthead-ink) 27%, transparent);
  color: var(--masthead-ink);
  background: var(--color-blue-950, var(--commerce-ink));
  border-color: var(--masthead-line);
  box-shadow: none;
}
.gallery-masthead .brand-logo {
  display: inline-flex; align-items: flex-start; flex-direction: column; gap: 3px;
  color: var(--masthead-ink); white-space: nowrap;
}
.gallery-brand-wordmark { font: 900 24px/.95 var(--font-heading); letter-spacing: -.075em; }
.gallery-brand-wordmark span { color: var(--accent); }
.gallery-brand-tag { font: 550 10px/1.2 var(--font-body); letter-spacing: .015em; }
.gallery-masthead :is(.commerce-primary-nav a, .commerce-search-icon, .mobile-search-toggle) { color: var(--masthead-ink); }
.gallery-masthead .commerce-primary-nav a:hover { text-decoration: underline; text-underline-offset: .3em; }
.gallery-masthead .header-search .search-field {
  color: var(--masthead-ink);
  background: color-mix(in srgb, var(--masthead-ink) 8%, transparent);
  border-color: var(--masthead-line);
}
.gallery-masthead .header-search .search-field::placeholder { color: color-mix(in srgb, var(--masthead-ink) 83%, transparent); }
.gallery-masthead .header-search .commerce-clear { color: var(--masthead-ink); }
.gallery-masthead .commerce-search-submit { color: var(--commerce-ink); background: var(--commerce-paper); }
.gallery-masthead .commerce-search-submit:hover { background: var(--commerce-neutral); }
.gallery-masthead .header-actions .icon-btn, .gallery-masthead .mobile-menu-btn {
  background: transparent;
  color: var(--masthead-ink);
  border: 1px solid var(--masthead-line);
}
.gallery-masthead .header-actions .icon-btn:hover, .gallery-masthead :is(.mobile-menu-btn, .mobile-search-toggle):hover {
  background: color-mix(in srgb, var(--masthead-ink) 14%, transparent);
}
.gallery-masthead :is(.brand-logo, .mobile-menu-btn, .mobile-search-toggle, .header-actions .icon-btn):focus-visible {
  outline: 2px solid var(--masthead-ink); outline-offset: 2px;
}
.gallery-masthead .commerce-account-trigger.is-signed-in .commerce-account-icon { color: var(--masthead-ink); }
@media (max-width: 767px) {
  .site-header.commerce-header.gallery-masthead .brand-logo { align-items: center; }
  .gallery-brand-wordmark { font-size: 21px; }
  .gallery-brand-tag { font-size: 9px; }
  .site-header.commerce-header.gallery-masthead .mobile-menu-btn {
    width: 44px; height: 44px; min-width: 44px; background: transparent; color: var(--masthead-ink);
  }
  .site-header.commerce-header.gallery-masthead .mobile-search-toggle {
    width: 44px; height: 44px; min-width: 44px;
  }
  .site-header.commerce-header.gallery-masthead .header-left { grid-template-columns: 44px minmax(0, 1fr) 44px; }
  .site-header.commerce-header.gallery-masthead.mobile-search-active .header-left { grid-template-columns: auto minmax(0, 1fr) 44px; }
  .site-header.commerce-header.gallery-masthead.mobile-search-active .mobile-search-toggle {
    background: transparent; color: var(--masthead-ink);
  }
}
</style>
