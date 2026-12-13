<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, X, Clock3, ArrowRight, Check } from '@lucide/vue';
import { cartCount, wishlistCount } from '../stores/commerce';
import { drawerOpen } from '../stores/mobileUi';
import { products, categories, matchesCategory, loadProducts, loadCategories, loading as catalogLoading, error as catalogError, hasCatalogSnapshot } from '../stores/catalog';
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
const cartActive=computed(()=>route.name==='cart'||route.name==='checkout');
const accountLabel=computed(()=>isSignedIn.value?'Tài khoản của bạn':'Đăng nhập');
const query=ref(''), focused=ref(false);
const mobileSearchOpen=ref(false), mobileSearchTrigger=ref<HTMLButtonElement|null>(null);
const desktopSearchOpen=ref(false), desktopSearchTrigger=ref<HTMLButtonElement|null>(null);
const searchCategory=ref('all');
let desktopViewport:MediaQueryList|undefined;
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
  prepareSearch();
  await nextTick();
  searchInput.value?.focus();
  focused.value = true;
}
function closeDesktopSearch(restoreFocus=false) {
  desktopSearchOpen.value=false;
  focused.value=false;
  if(restoreFocus) desktopSearchTrigger.value?.focus();
}
async function toggleDesktopSearch() {
  if(desktopSearchOpen.value){closeDesktopSearch(true);return;}
  desktopSearchOpen.value=true;
  prepareSearch();
  await nextTick();
  searchInput.value?.focus();
}
function prepareSearch(){void Promise.all([loadProducts(),loadCategories()]);}
function onSearchFocus(){focused.value=true;prepareSearch();}
function syncSearchViewport(){closeDesktopSearch();closeMobileSearch();}
function handleDocumentPointerDown(event: PointerEvent) {
  if (!mobileSearchOpen.value && !desktopSearchOpen.value) return;
  const target = event.target as Node | null;
  if (target && headerEl.value && !searchForm.value?.contains(target) && !desktopSearchTrigger.value?.contains(target) && !mobileSearchTrigger.value?.contains(target)) {
    closeMobileSearch();
    closeDesktopSearch();
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown);
  desktopViewport=window.matchMedia('(min-width:960px)');
  desktopViewport.addEventListener('change',syncSearchViewport);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown);
  desktopViewport?.removeEventListener('change',syncSearchViewport);
});
watch(()=>route.fullPath,()=>{
  const q=typeof route.query.q==='string'?route.query.q:'';
  query.value=q;
  focused.value=false;
  mobileSearchOpen.value=false;
  desktopSearchOpen.value=false;
  // Global search starts unfiltered; only an explicit chip selection narrows it.
  searchCategory.value='all';
},{immediate:true});
const searchCategories=computed(()=>[{id:'all',name:'Tất cả'},...categories.filter(c=>c.id!=='all')]);
const hits=computed(()=>rankProducts(products,query.value,categories).filter(hit=>matchesCategory(hit.product,searchCategory.value)));
const suggestions=computed(()=>hits.value.slice(0,desktopSearchOpen.value?8:5));
const showSuggestions=computed(()=>desktopSearchOpen.value||mobileSearchOpen.value||(focused.value&&(!!query.value.trim()||discovery.queries.length>0||searchCategory.value!=='all')));
async function search(value=query.value){
  const term=value.trim();
  query.value=term;recordSearch(term);
  const wasCatalog=route.name==='catalog';
  focused.value=false;
  mobileSearchOpen.value=false;
  // Dismiss the software keyboard on submit/select, not while navigating suggestions.
  if(searchForm.value?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
  const category=searchCategory.value;
  closeDesktopSearch();
  await router.push({name:'catalog',query:{...(term?{q:term}:{}),...(category!=='all'?{category}:{})}});
  if(wasCatalog&&route.name==='catalog'){
    await nextTick();
    const heading=document.querySelector<HTMLElement>('#catalog-view .catalog-heading-group');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start',behavior:'instant'});
  }
}
async function clearQuery(){
  const restoreDesktop=desktopSearchOpen.value, restoreMobile=mobileSearchOpen.value;
  const category=searchCategory.value;
  query.value='';
  if(route.name==='catalog'&&typeof route.query.q==='string'&&route.query.q.trim()){
    await router.push({name:'catalog',query:clearCatalogSearch(route.query)});
    desktopSearchOpen.value=restoreDesktop;
    mobileSearchOpen.value=restoreMobile;
    searchCategory.value=category;
  }
  await nextTick();searchInput.value?.focus();
}
function select(id:string){recordSearch(query.value);focused.value=false;mobileSearchOpen.value=false;desktopSearchOpen.value=false;if(searchForm.value?.contains(document.activeElement))(document.activeElement as HTMLElement)?.blur();actions.openDetail(id);}
function clearHistory(){clearSearchHistory();searchInput.value?.focus();}
async function navigateSuggestions(event:KeyboardEvent){
  if(event.key==='Escape'&&desktopSearchOpen.value){event.preventDefault();closeDesktopSearch(true);return;}
  if(event.key==='Escape'&&mobileSearchOpen.value){event.preventDefault();closeMobileSearch();mobileSearchTrigger.value?.focus();return;}
  if(event.key==='Escape'){if(showSuggestions.value){focused.value=false;searchInput.value?.focus();focused.value=false;event.preventDefault();}else if(mobileSearchOpen.value){closeMobileSearch();event.preventDefault();}else if(focused.value){focused.value=false;event.preventDefault();}return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key)||(!showSuggestions.value&&!query.value.trim()&&!discovery.queries.length))return;
  event.preventDefault();focused.value=true;await nextTick();
  const buttons=Array.from(searchForm.value?.querySelectorAll<HTMLButtonElement>('.commerce28-search-product, .commerce28-history-row, .commerce28-search-all')??[]);
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='ArrowDown')buttons[Math.min(index+1,buttons.length-1)]?.focus();
  else if(index>0)buttons[index-1]?.focus();else if(index===0)searchInput.value?.focus();else buttons[buttons.length-1]?.focus();
}
</script>
<template>
<header ref="headerEl" class="site-header commerce-header" :class="{'mobile-search-active': mobileSearchOpen}">
  <div class="header-inner">
    <div class="header-left">
      <button type="button" class="mobile-menu-btn" aria-label="Mở menu" aria-controls="mobile-drawer" :aria-expanded="drawerOpen" aria-haspopup="dialog" @click="actions.toggleDrawer(true)"><Menu :size="22"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></RouterLink>
      <button ref="mobileSearchTrigger" type="button" class="mobile-search-toggle" :class="{active: mobileSearchOpen || Boolean(query.trim())}" :aria-label="mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm sản phẩm'" :aria-expanded="mobileSearchOpen" aria-controls="storefront-search-panel" @click="toggleMobileSearch">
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
    <form ref="searchForm" class="header-search commerce-search" :class="{'mobile-search-open': mobileSearchOpen,'desktop-search-open':desktopSearchOpen}" id="storefront-search-panel" role="search" @keydown="navigateSuggestions" @submit.prevent="search()" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node)) focused=false}">
      <div class="commerce-search-fields">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" enterkeyhint="search" aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm…" autocomplete="off" @focus="onSearchFocus" @input="focused=true" :aria-controls="showSuggestions?'commerce28-search-suggestions':undefined" maxlength="120"/>
      <button v-if="query" type="button" class="commerce-clear" aria-label="Xóa tìm kiếm" @click="clearQuery"><X :size="17"/></button>
      <button type="submit" class="commerce-search-submit">Tìm</button>
      </div>
      <div v-if="showSuggestions" id="commerce28-search-suggestions" class="commerce-suggestions commerce28-search-results">
        <div class="commerce-search-categories" role="group" aria-label="Danh mục tìm kiếm">
          <button v-for="cat in searchCategories" :key="cat.id" type="button" :aria-pressed="searchCategory===cat.id" @click="searchCategory=cat.id">{{cat.name}}</button>
        </div>
        <template v-if="!query.trim() && searchCategory==='all' && discovery.queries.length">
          <div class="commerce28-search-head"><strong>Tìm kiếm gần đây</strong><button type="button" @click="clearHistory">Xóa</button></div>
          <button v-for="term in discovery.queries" :key="term" type="button" class="commerce28-history-row" @click="search(term)"><Clock3 :size="17" aria-hidden="true"/><span>{{term}}</span><ArrowRight :size="15" aria-hidden="true"/></button>
        </template>
        <template v-else>
          <div class="commerce28-search-head"><strong>{{catalogLoading&&!hasCatalogSnapshot?'Đang tải sản phẩm…':catalogError&&!hasCatalogSnapshot?'Chưa tải được sản phẩm':hits.length?'Sản phẩm phù hợp':'Chưa tìm thấy sản phẩm'}}</strong><small v-if="hits.length">{{hits.length}} kết quả</small></div>
          <button v-for="hit in suggestions" :key="hit.product.id" class="commerce28-search-product" type="button" @click="select(hit.product.id)"><ProductArtworkImage :product="hit.product" alt="" eager/><span><strong>{{hit.product.name}}</strong><small v-if="(hit.product.inventory?.availableQuantity??hit.product.inventory?.quantity??0)===0" class="commerce230-search-stock">Hết hàng</small><small v-else-if="hit.approximate">Kết quả gần đúng</small></span><b>{{formatMoney(hit.product.price)}}</b></button>
          <p v-if="!hits.length&&!catalogLoading&&!catalogError" class="commerce28-search-note">Thử tên thương hiệu hoặc danh mục như “bim bim”, “mì ly”.</p>
          <p v-if="catalogError&&!hasCatalogSnapshot" class="commerce28-search-note">Mở trang sản phẩm để thử tải lại danh mục.</p>
          <button type="submit" class="commerce28-search-all">Xem tất cả kết quả <ArrowRight :size="16" aria-hidden="true"/></button>
        </template>
      </div>
    </form>
    <div class="header-actions">
      <button ref="desktopSearchTrigger" type="button" class="icon-btn commerce-desktop-search-toggle" :aria-label="desktopSearchOpen?'Đóng tìm kiếm':'Tìm kiếm'" aria-controls="storefront-search-panel" :aria-expanded="desktopSearchOpen" @click="toggleDesktopSearch"><X v-if="desktopSearchOpen" :size="20" aria-hidden="true"/><Search v-else :size="20" aria-hidden="true"/></button>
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

/* Desktop icon actions and one shared search surface. */
.commerce-desktop-search-toggle { display:none; }
.commerce-search-fields { display:contents; }
.commerce-search-categories { display:flex; flex-wrap:nowrap; gap:8px; overflow-x:auto; padding:8px 2px; scrollbar-width:thin; }
.commerce-search-categories button { flex:0 0 auto; min-height:44px; padding:0 12px; border:1px solid var(--commerce-line); border-radius:var(--radius-pill); background:var(--commerce-paper); color:var(--commerce-ink); white-space:nowrap; cursor:pointer; }
.commerce-search-categories button[aria-pressed="true"] { background:var(--commerce-action); border-color:var(--commerce-action); color:var(--commerce-paper); }
.commerce-search-categories button:focus-visible { outline:2px solid var(--commerce-focus); outline-offset:-2px; }
@media(min-width:960px) {
  .site-header.commerce-header .header-inner { position:relative; justify-content:flex-start; gap:clamp(12px,1.8vw,28px); }
  .site-header.commerce-header .commerce-primary-nav { margin-inline-end:auto; }
  .site-header .header-actions .commerce-desktop-search-toggle { display:inline-flex; }
  .site-header .header-actions #hdr-account-btn.commerce-account-trigger,
  .site-header .header-actions #hdr-cart-btn { width:44px; height:44px; min-width:44px; padding:0; border-color:transparent; background:transparent; }
  .site-header .header-actions .commerce-wishlist-trigger,
  .site-header .header-actions .commerce-desktop-search-toggle { width:44px; height:44px; border-color:transparent; background:transparent; }
  .site-header .header-actions :is(.commerce-account-label,.cart-link-label) { display:none; }
  .site-header #hdr-cart-btn .badge-dot { position:absolute; top:0; right:0; min-width:18px; height:18px; padding:0 3px; }
  .site-header.commerce-header .header-search.commerce-search { display:none; }
  .site-header.commerce-header .header-search.commerce-search.desktop-search-open {
    position:absolute; top:calc(100% + 8px); right:var(--commerce-page-gutter); left:auto;
    display:flex; flex-direction:column; align-items:stretch; width:min(460px,calc(100vw - 32px)); min-width:0; max-width:none; max-height:calc(100dvh - 104px); overflow:auto;
    padding:16px; gap:12px; background:var(--commerce-paper); color:var(--commerce-ink);
    border:1px solid var(--commerce-line); border-radius:var(--commerce-panel-radius); box-shadow:var(--commerce-panel-shadow); z-index:calc(var(--z-sticky) + 6);
  }
  .desktop-search-open .commerce-search-fields { display:block; position:relative; width:100%; flex:none; }
  .storefront-layout[data-header-mode="campaign"] .desktop-search-open .commerce-search-fields .search-field,
  .desktop-search-open .commerce-search-fields .search-field { background:var(--commerce-neutral); border-color:var(--commerce-line); color:var(--commerce-ink); }
  .storefront-layout[data-header-mode="campaign"] .desktop-search-open .commerce-search-fields .search-field::placeholder { color:var(--commerce-muted); }
  .storefront-layout[data-header-mode="campaign"] .desktop-search-open .commerce-search-fields :is(.commerce-search-icon,.commerce-clear) { color:var(--commerce-muted); }
  .desktop-search-open .commerce-search-fields .commerce-search-icon { top:50%; transform:translateY(-50%); }
  .desktop-search-open .commerce-search-fields .commerce-clear { top:50%; transform:translateY(-50%); }
  .site-header .header-search.desktop-search-open .commerce-suggestions { position:static; width:100%; max-width:none; max-height:none; overflow:visible; margin:0; box-shadow:none; border:0; padding:0; }
}

@media(max-width:767px) {
  .site-header.commerce-header.mobile-search-active .brand-logo { display:none; }
  .site-header.commerce-header .header-search.commerce-search.mobile-search-open {
    left:var(--commerce-page-gutter); right:60px;
  }
  .site-header.commerce-header .commerce-search .search-field { font-size:16px; }
}
</style>
