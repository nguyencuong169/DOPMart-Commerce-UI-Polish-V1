<script setup lang="ts">
import { groupStageEntry, groupCartEntry, groupCartEntryHash } from '../utils/groupLifecycle';
import { defineAsyncComponent, computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Search, Menu, Heart, UserRound, ShoppingCart, UsersRound, X, Clock3, ArrowRight, Check, ChevronDown, Package, Flame, Gift, Store } from '@lucide/vue';
import { cartCount, wishlistCount } from '../stores/commerce';
import { activeGroup, groupCount, groupMenuVisible, setShoppingMode } from '../stores/groupShopping';
import { drawerOpen } from '../stores/mobileUi';
import { dealsBrowsePurchaseReason } from '../stores/deals';
import { products, categories, loading as catalogLoading, error as catalogError, hasCatalogSnapshot, homeComboPurchaseReason, catalogBrowsePurchaseReason, catalogStorePurchaseReason, catalogObservedSellerClosed, catalogOffline, refreshProducts, loadCombos, combosLoading } from '../stores/catalog';
import { clearCatalogSearch } from '../utils/catalogNavigation';
import { stageSellerClosedLabel, stageSellerSearchText } from '../utils/stageSellerDiscovery';
import { matchesCatalogSource } from '../utils/v1SellerDisplay';
import { readCatalogQuery } from '../utils/catalogNavigation';
import { productSeller } from '../utils/v1SellerDisplay';
import { rankProducts } from '../utils/smartSearch';
import type { Product } from '../types';
import { discovery, recordSearch, clearSearchHistory } from '../stores/discovery';
import { formatMoney } from '../utils/formatMoney';
import { browseSaleUnit, smallestHomeUnit, homeUnitDisplay, catalogSearchOffer } from '../utils/homeSaleUnit';
import { belongsToProduct, canonicalCartUnit, quantityLimitLabel } from '../utils/productPurchase';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { useCheckoutConnectivity } from '../composables/useCheckoutConnectivity';
import { stockLimit } from '../utils/guestCart';
import { resolveCategoryImageUrl } from '../utils/productArtwork';
import QuantitySelector from "./common/QuantitySelector.vue";
import ProductArtworkImage from './common/ProductArtworkImage.vue';
import CatalogProductArtwork from './common/CatalogProductArtwork.vue';
import { COMPACT_PRODUCT_SIZES } from '../../../product-artwork-variants';
import NotificationInbox from './common/NotificationInbox.vue';
import { actions } from '../runtime/storefront';
import { remote, connected } from '../services/customer';
import { auth } from '../stores/auth';
import { communityNav, hasSaasHeader } from '../utils/storefrontCommunityNav';
const route=useRoute(), router=useRouter();
const isSignedIn=computed(()=>remote?connected.value:auth.signedIn);
const showNotifications=computed(()=>connected.value && import.meta.env.BASE_URL !== '/live/');
const wishlistActive=computed(()=>route.name==='account'&&(route.query.tab==='wishlist'||(!route.query.tab&&auth.tab==='wishlist')));
const giftWalletRoute=computed(()=>route.name==='prepaid-wallet'||(route.name==='prepaid'&&(route.query.view==='wallet'||typeof route.query.card==='string'||typeof route.query.purchase==='string')));
const accountActive=computed(()=>route.name==='login'||route.name==='register'||(route.name==='account'&&!wishlistActive.value)||route.name==='orders'||route.name==='seller'||giftWalletRoute.value||(__STOREFRONT_DESIGN__!=='v1'&&route.name==='prepaid'));
const cartActive=computed(()=>(route.name==='cart'&&route.hash!==groupCartEntryHash)||route.name==='checkout');
const personalCartLabel=computed(()=>groupMenuVisible.value?'Giỏ cá nhân':'Giỏ hàng');
const accountLabel=computed(()=>isSignedIn.value?'Tài khoản của bạn':'Đăng nhập');
const query=ref(''), focused=ref(false);
const mobileSearchOpen=ref(false);
const mobileSearchToggle=ref<HTMLButtonElement|null>(null);
const headerEl=ref<HTMLElement|null>(null);
const searchForm=ref<HTMLFormElement|null>(null), searchInput=ref<HTMLInputElement|null>(null);
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const reviewedSearch=()=>v1;
const genericSearch=()=>v1&&!['storefront','catalog','deals','pdp','cart'].includes(String(route.name));
const searchOnline=useCheckoutConnectivity(v1);
const searchRecovering=ref(false);
let searchEpoch=0;
let searchRead:Promise<void>|undefined;
const searchAvailable=()=>!v1 || searchOnline.value&&!searchRecovering.value;
function refreshSearchSnapshot(){
  if(!v1||!searchOnline.value||!remote)return;
  if(searchRead)return searchRead;
  const epoch=searchEpoch;
  searchRecovering.value=true;
  const reread=catalogLoading.value||combosLoading.value;
  searchRead=(async()=>{
    await Promise.all([refreshProducts(),loadCombos(true)]);
    if(reread&&epoch===searchEpoch&&searchOnline.value)await Promise.all([refreshProducts(),loadCombos(true)]);
  })().finally(()=>{
    searchRead=undefined;
    if(epoch===searchEpoch)searchRecovering.value=false;
    else if(searchOnline.value)void refreshSearchSnapshot();
  });
  return searchRead;
}
watch(searchOnline,online=>{
  ++searchEpoch;
  if(!online)searchRecovering.value=true;
  else if(remote)void refreshSearchSnapshot();
  else searchRecovering.value=false;
},{flush:'sync'});
const searchWarning=computed(()=>!searchOnline.value?(hasCatalogSnapshot.value?'Mất kết nối. Đang hiển thị dữ liệu gần nhất.':'Mất kết nối. Chưa tải được sản phẩm.'):searchRecovering.value?'Đang đối soát lại sản phẩm và tồn kho…':'');
const searchSaleUnit=(product:Product)=>v1&&route.name==='catalog'?smallestHomeUnit(product)??browseSaleUnit(product):browseSaleUnit(product);
const v2 = __STOREFRONT_DESIGN__ !== 'v1';
const v3 = __STOREFRONT_DESIGN__ === 'v3';
const {lines:browseLines,groupPlan:browsePlan,groupConflict:browseConflict,blocked:browseBlocked,blockedReason:browseBlockedReason,forGroup:browseForGroup,target:browseTarget,add:browseAdd,step:browseStep}=useBrowseBasket(v1?{available:searchAvailable,epoch:()=>searchEpoch}:undefined);
const isSticky = ref(false);
const v1FallbackHotTerms = ['Combo', 'Snack', 'Đồ uống'];
const v1PreferredShelfIds = ['snacks', 'drinks', 'instant', 'sweets', 'combo'];
const v1HotProducts = computed(() => {
  const inStock = products.flatMap(product=>{
    const unit=searchSaleUnit(product);
    const displayed=unit ? homeUnitDisplay(product,unit) : product;
    return !stageSellerClosedLabel(product) && stockLimit(product,unit?.multiplier)>0 && displayed.imagePath ? [product] : [];
  });
  const ranked = [...inStock].sort((a, b) => {
    const aRank = typeof a.salesRank === 'number' && a.salesRank > 0 ? a.salesRank : Number.POSITIVE_INFINITY;
    const bRank = typeof b.salesRank === 'number' && b.salesRank > 0 ? b.salesRank : Number.POSITIVE_INFINITY;
    if (aRank !== bRank) return aRank - bRank;
    return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
  });
  return ranked.slice(0, 3);
});
const v1HotTitle=computed(()=>v1HotProducts.value.length>0 && v1HotProducts.value.every(p=>typeof p.salesRank==='number' && p.salesRank>0)?'Đang hot giờ nghỉ':'Gợi ý giờ nghỉ');
const v1QuickShelves = computed(() => {
  const realCats = categories.filter(c => c.id !== 'all' && c.id !== 'sale');
  const ordered = [...realCats].sort((a, b) => {
    const ai = v1PreferredShelfIds.indexOf(a.id);
    const bi = v1PreferredShelfIds.indexOf(b.id);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  const picked = ordered.length ? ordered.slice(0, 3) : [
    { id: 'snacks', name: 'Snack', icon: '' },
    { id: 'drinks', name: 'Đồ uống', icon: '' },
    { id: 'instant', name: 'Mì & Ăn liền', icon: '' },
  ];
  return picked.map(cat => ({
    id: cat.id,
    label: cat.name,
    imageUrl: resolveCategoryImageUrl(cat.icon),
    fallbackProduct: products.find(p => p.category === cat.id && p.imagePath) ?? null,
  }));
});
const quickAddingId = ref<string | null>(null);
function searchCatalogReadReason(){
  if(!v1)return '';
  if(!searchOnline.value)return 'Mất kết nối mạng';
  if(searchRecovering.value)return 'Đang đối soát lại sản phẩm';
  if(route.name==='cart')return catalogOffline.value?'Mất kết nối mạng':catalogError.value?'Chưa cập nhật được sản phẩm':catalogLoading.value?'Đang cập nhật sản phẩm':'';
  if(route.name==='deals')return dealsBrowsePurchaseReason.value;
  if(route.name==='catalog'||route.name==='pdp')return catalogBrowsePurchaseReason.value;
  return reviewedSearch()?(catalogError.value?'Chưa cập nhật được sản phẩm':catalogLoading.value?'Đang cập nhật sản phẩm':''):'';
}
function homeSearchPurchaseReason(productId:string) {
  if(!reviewedSearch() && !(v1&&(route.name==='pdp'||route.name==='cart')))return '';
  const reason=searchCatalogReadReason();
  return reason || catalogStorePurchaseReason(products.find(p=>p.id===productId),route.name==='catalog') || homeComboPurchaseReason(products.find(p=>p.id===productId)) || (products.some(p=>p.id===productId && browseConflict(p))?'Thông tin món chưa xác nhận':'');
}
async function quickAddFromSearch(productId: string, unitId?:string, delta=1, event?:MouseEvent) {
  if (!searchAvailable() || quickAddingId.value || browseBlocked.value || (delta>0 && homeSearchPurchaseReason(productId))) return;
  const target=browseTarget.value;
  const row=(event?.currentTarget as HTMLElement|null)?.closest(".v1-search-result-row");
  const keepRowFocus=event?.detail===0 || row?.contains(document.activeElement);
  quickAddingId.value = productId;
  try {
    if(delta>0) await browseAdd(productId,delta,unitId,target);
    else {
      const product=products.find(p=>p.id===productId);
      const line=product && browseLines.value.find(row=>belongsToProduct(row,product) && canonicalCartUnit(row,product)===(unitId||''));
      if(line && target===browseTarget.value)await browseStep(line,delta);
    }
  } finally {
    if (quickAddingId.value === productId) quickAddingId.value = null;
    if(row && keepRowFocus && focused.value && target===browseTarget.value){
      await nextTick();
      if(document.activeElement===document.body || row.contains(document.activeElement)){
        const button=row.querySelector<HTMLButtonElement>('.card-qty-btn--plus:enabled,.v1-search-quick-add:enabled') ?? row.querySelector<HTMLButtonElement>('.card-qty-btn:enabled,.v1-search-result-main');
        button?.focus({preventScroll:true});
      }
    }
  }
}
async function openQuickShelf(categoryId: string) {
  focused.value = false;
  mobileSearchOpen.value = false;
  if (searchForm.value?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
  await router.push({ name: 'catalog', query: { category: categoryId } });
}
function updateSticky() {
  isSticky.value = window.scrollY > 44;
}
const StageSellerIdentity = __STOREFRONT_DESIGN__ === 'v3'
  ? defineAsyncComponent(() => import('../design-v3/StageSellerIdentity.vue'))
  : null;
const commerceLinks = [
  { label: 'Sản phẩm', to: '/products', active: () => route.name === 'pdp' || (route.name === 'catalog' && route.query.category !== 'combo') },
  { label: 'Combo', to: '/products?category=combo', active: () => route.name === 'catalog' && route.query.category === 'combo' },
  { label: 'Ưu đãi', to: '/deals', active: () => route.name === 'deals'||(v1&&route.name==='prepaid'&&!giftWalletRoute.value) },
  { label: 'Đặt nhóm', to: __STOREFRONT_DESIGN__ !== 'v1' ? groupStageEntry : groupCartEntry, active: () => (route.name === 'cart' && route.hash === groupCartEntryHash) || ['group-orders', 'group-order'].includes(String(route.name)) },
];
const primaryLinks = hasSaasHeader ? commerceLinks.slice(0, 3) : [
  commerceLinks[0]!, commerceLinks[2]!, commerceLinks[1]!, commerceLinks[3]!,
  { label: 'Cộng đồng', to: '/community', active: () => route.name === 'stage-community' },
  { label: 'DOP News', to: '/news', active: () => route.name === 'stage-news' },
];

type HeaderPanel = 'community' | 'account';
const panel = ref<HeaderPanel | null>(null);
const communityRoot = ref<HTMLElement | null>(null), accountRoot = ref<HTMLElement | null>(null);
const communityButton = ref<HTMLButtonElement | null>(null), accountButton = ref<HTMLButtonElement | null>(null);
const bell = ref<InstanceType<typeof NotificationInbox> | null>(null);
const desktopHeader = ref(false);
const signedInLinks = [
  { label: 'Thông tin cá nhân', to: '/account', icon: UserRound, active: () => route.name === 'account' && !route.query.tab },
  { label: 'Đơn hàng của tôi', to: '/orders', icon: Package, active: () => route.name === 'orders' },
  { label: 'Yêu thích', to: '/account?tab=wishlist', icon: Heart, count: true, active: () => wishlistActive.value },
  ...(__STOREFRONT_DESIGN__ !== 'v2' ? [
    { label: 'Thẻ trả trước', to: v1?'/account/prepaid':'/prepaid', icon: Gift, active: () => v1?giftWalletRoute.value:route.name==='prepaid' },
    { label: 'Gian hàng của tôi', to: '/my-store', icon: Store, active: () => route.name === 'seller' },
  ] : []),
];
const communityActive = computed(() => communityNav.some(link => link.active(route)));
function closePanel() { panel.value = null; }
function togglePanel(name: HeaderPanel) {
  bell.value?.dismiss();
  focused.value = false;
  panel.value = panel.value === name ? null : name;
}
function accountPress() {
  if (!isSignedIn.value || !desktopHeader.value) {
    actions.toggleAccountView();
    return;
  }
  togglePanel('account');
}
function onPanelFocusOut(event: FocusEvent, name: HeaderPanel) {
  if (panel.value === name && !((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null))) closePanel();
}
function onPanelEscape(event: KeyboardEvent, name: HeaderPanel) {
  if (panel.value !== name) return;
  event.preventDefault();
  event.stopPropagation();
  closePanel();
  (name === 'community' ? communityButton : accountButton).value?.focus();
}
function onSearchFocus() {
  if(genericSearch()&&!focused.value)void refreshSearchSnapshot();
  if (hasSaasHeader) {
    bell.value?.dismiss();
    closePanel();
  }
  focused.value = true;
}
let headerDesktop: MediaQueryList | undefined;
function syncHeaderViewport() {
  desktopHeader.value = headerDesktop?.matches ?? false;
  closePanel();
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
  const target = event.target as Node | null;
  if (panel.value && target) {
    const root = panel.value === 'community' ? communityRoot : accountRoot;
    if (!root.value?.contains(target)) closePanel();
  }
  if (!mobileSearchOpen.value) return;
  if (target && headerEl.value && !headerEl.value.contains(target)) {
    closeMobileSearch();
  }
}
onMounted(() => {
  if (v1) {
    updateSticky();
    window.addEventListener('scroll', updateSticky, { passive: true });
  }
  document.addEventListener('pointerdown', handleDocumentPointerDown);
  if (hasSaasHeader) {
    headerDesktop = matchMedia('(min-width: 960px)');
    syncHeaderViewport();
    headerDesktop.addEventListener('change', syncHeaderViewport);
  }
});
onBeforeUnmount(() => {
  if (v1) window.removeEventListener('scroll', updateSticky);
  document.removeEventListener('pointerdown', handleDocumentPointerDown);
  headerDesktop?.removeEventListener('change', syncHeaderViewport);
});
watch(isSignedIn, closePanel);
watch(()=>route.fullPath,()=>{
  const q=typeof route.query.q==='string'?route.query.q:'';
  query.value=q;
  focused.value=false;
  mobileSearchOpen.value=false;
  closePanel();
},{immediate:true});
const searchScope = computed(() => v3 && route.name === 'catalog' ? readCatalogQuery(route.query) : null);
const hits = computed(() => {
  if (!query.value.trim()) return [];
  const scope = searchScope.value;
  const searchable = scope ? products.filter(product =>
    matchesCatalogSource(product, scope.source) && (!scope.store || productSeller(product).storeId === scope.store),
  ) : products;
  return rankProducts(searchable, query.value, categories, v3 ? stageSellerSearchText : undefined, v1&&route.name==='catalog'?catalogSearchOffer:undefined);
});
const suggestions = computed(() => hits.value.slice(0, 5));
// The search card advertises the same sellable unit as ordinary browse and
// detail. Always add that exact unit to the currently selected basket.
const quickResults = computed(() => (query.value.trim() ? suggestions.value.map(({product})=>product) : v1HotProducts.value).map(product => {
  const unit = searchSaleUnit(product);
  const closed = stageSellerClosedLabel(product)||(v1&&route.name==='catalog'?(catalogObservedSellerClosed(product)||(catalogStorePurchaseReason(product)?'Chưa xác nhận':'')):'');
  const soldOut=stockLimit(product, unit?.multiplier) === 0;
  const plan=browsePlan(product,1,unit);
  const atLimit=!plan.canAdd;
  const purchaseReason=homeSearchPurchaseReason(product.id);
  const quantity=plan.inCart;
  const limitHint = atLimit && !soldOut && !browseForGroup.value && !purchaseReason
    ? quantityLimitLabel(quantity, false, plan.reason) : '';
  return {
    limitHint,
    product: unit ? homeUnitDisplay(product, unit) : product,
    unitId: unit?.id, quantity,
    soldOut, closed, groupTermsUnconfirmed:!!plan.conflict, groupAtLimit:browseForGroup.value && reviewedSearch() && atLimit,
    canAdd: !closed && !soldOut && !atLimit && !browseBlocked.value && !purchaseReason,
    reason: purchaseReason || closed || (soldOut ? 'Hết hàng' : limitHint || plan.reason) ||
      (atLimit ? 'Đã đạt số lượng tối đa' : browseBlocked.value?(reviewedSearch() ? browseBlockedReason.value : 'Kiểm tra trạng thái nhóm') : ''),
  };
}));
const homeStockUnconfirmed = computed(()=>!!searchCatalogReadReason());
const showSuggestions = computed(() => focused.value);
async function search(value=query.value){
  const term=value.trim();
  query.value=term;recordSearch(term);
  const wasCatalog=route.name==='catalog';
  focused.value=false;
  mobileSearchOpen.value=false;
  // Dismiss the software keyboard on submit/select, not while navigating suggestions.
  if(searchForm.value?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
  const scope = searchScope.value;
  await router.push({name:'catalog',query:{
    ...(term ? { q: term } : {}),
    ...(scope && scope.source !== 'all' ? { source: scope.source } : {}),
    ...(scope?.store ? { store: scope.store } : {}),
  }});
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
function select(id:string,unitId?:string){recordSearch(query.value);focused.value=false;mobileSearchOpen.value=false;if(searchForm.value?.contains(document.activeElement))(document.activeElement as HTMLElement)?.blur();actions.openDetail(id,v1&&route.name==='catalog'?unitId:undefined);}
function clearHistory(){clearSearchHistory();searchInput.value?.focus();}
async function navigateSuggestions(event:KeyboardEvent){
  if (event.key === 'Escape' && (focused.value || mobileSearchOpen.value)) {
    event.preventDefault();
    if (mobileSearchOpen.value) {
      closeMobileSearch();
      mobileSearchToggle.value?.focus();
    } else {
      searchInput.value?.focus();
      focused.value = false;
    }
    return;
  }
  if(!['ArrowDown','ArrowUp'].includes(event.key)||(!query.value.trim()&&!discovery.queries.length&&!v1))return;
  event.preventDefault();focused.value=true;await nextTick();
  const buttons=Array.from(searchForm.value?.querySelectorAll<HTMLButtonElement>('.commerce-suggestions button:not(:disabled)')??[]);
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  if(event.key==='ArrowDown')buttons[Math.min(index+1,buttons.length-1)]?.focus();
  else if(index>0)buttons[index-1]?.focus();else if(index===0)searchInput.value?.focus();else buttons[buttons.length-1]?.focus();
}
</script>
<template>
<header ref="headerEl" class="site-header commerce-header" :class="{'mobile-search-active': mobileSearchOpen, 'has-notifications': showNotifications, 'saas-header': hasSaasHeader, 'is-sticky': v1 && isSticky}">
  <div class="header-inner">
    <div class="header-left">
      <button type="button" class="mobile-menu-btn" aria-label="Mở menu" aria-controls="mobile-drawer" :aria-expanded="drawerOpen" aria-haspopup="dialog" @click="actions.toggleDrawer(true)"><Menu :size="22" aria-hidden="true"/></button>
      <RouterLink class="brand-logo" to="/" aria-label="DOP Mart — Trang chủ"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span><span class="brand-sparks" aria-hidden="true">✦</span></RouterLink>
      <button type="button" ref="mobileSearchToggle" class="mobile-search-toggle" :class="{active: mobileSearchOpen || Boolean(query.trim())}" :aria-label="mobileSearchOpen ? 'Đóng tìm kiếm' : 'Mở tìm kiếm sản phẩm'" :aria-expanded="mobileSearchOpen" aria-controls="desktop-search" @click="toggleMobileSearch">
        <X v-if="mobileSearchOpen" :size="20" aria-hidden="true"/>
        <Search v-else :size="20" aria-hidden="true"/>
      </button>
    </div>
    <nav class="commerce-primary-nav" aria-label="Điều hướng chính">
      <RouterLink v-for="link in primaryLinks" :key="link.to" :to="link.to" custom v-slot="{ href, navigate }">
        <a :href="href" :aria-current="link.active() ? 'page' : undefined" @click="navigate">{{ link.label }}</a>
      </RouterLink>
      <div v-if="hasSaasHeader" ref="communityRoot" class="saas-community"
        @focusout="onPanelFocusOut($event, 'community')" @keydown.esc="onPanelEscape($event, 'community')">
        <button ref="communityButton" class="saas-community-button" type="button" aria-controls="storefront-community-links"
          :aria-expanded="panel === 'community'" :data-active="communityActive || undefined" @click="togglePanel('community')">
          {{ v1 ? 'Cộng đồng' : 'Cộng đồng DOP' }} <ChevronDown :size="15" aria-hidden="true" />
        </button>
        <div id="storefront-community-links" v-show="panel === 'community'" class="saas-links">
          <RouterLink v-for="link in communityNav" :key="link.to" :to="link.to"
            :aria-current="link.active(route) ? 'page' : undefined" @click="closePanel">
            <span class="saas-link-icon"><component :is="link.icon" :size="18" aria-hidden="true" /></span>
            <span class="saas-link-copy"><strong>{{ link.label }}</strong><small>{{ link.description }}</small></span>
            <ArrowRight v-if="v1" :size="15" class="v1-link-arrow" aria-hidden="true" />
          </RouterLink>
        </div>
      </div>
    </nav>
    <form ref="searchForm" class="header-search commerce-search" :class="{'mobile-search-open': mobileSearchOpen}" role="search" @keydown="navigateSuggestions" @submit.prevent="search()" @focusout="(e)=>{if(!(e.currentTarget as HTMLElement)?.contains(e.relatedTarget as Node) && (e.relatedTarget || !quickAddingId)) focused=false}">
      <Search class="commerce-search-icon" :size="19" aria-hidden="true"/>
      <input ref="searchInput" id="desktop-search" v-model="query" class="search-field" type="search" enterkeyhint="search" aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm..." autocomplete="off" @focus="onSearchFocus" @click="onSearchFocus" @input="focused=true" :aria-controls="showSuggestions?'commerce28-search-suggestions':undefined" maxlength="120"/>
      <button v-if="query" type="button" class="commerce-clear" aria-label="Xóa tìm kiếm" @click="clearQuery"><X :size="17" aria-hidden="true"/></button>
      <button type="submit" class="commerce-search-submit" aria-label="Tìm">
        <span class="commerce-search-submit-label">Tìm</span>
        <Search v-if="hasSaasHeader" class="commerce-search-submit-icon" :size="17" aria-hidden="true"/>
      </button>
      <div v-if="showSuggestions" id="commerce28-search-suggestions" class="commerce-suggestions commerce28-search-results" :class="{ 'v1-awning-popup': v1 }">
        <template v-if="v1">
          <div class="v1-search-discovery">
            <p v-if="searchWarning" class="dop-offline-banner v1-search-connectivity" role="status" :data-tone="searchOnline ? 'info' : 'warning'">{{searchWarning}}</p>
            <div v-if="!query.trim() && discovery.queries.length" class="v1-search-section">
              <div class="v1-search-section-head">
                <span class="v1-search-section-title">Tìm gần đây</span>
                <button type="button" class="v1-search-clear-history" aria-label="Xóa lịch sử tìm kiếm" @mousedown.prevent @click="clearHistory">Xóa</button>
              </div>
              <div class="v1-recent-chips">
                <button v-for="term in discovery.queries.slice(0, 5)" :key="term" type="button" class="v1-recent-chip" @click="search(term)">
                  <Clock3 :size="13" aria-hidden="true"/><span>{{ term }}</span>
                </button>
              </div>
            </div>
            <div class="v1-search-section">
              <div class="v1-search-results-head" :role="query.trim() ? 'status' : undefined" :aria-live="query.trim() ? 'polite' : undefined">
                <span class="v1-search-section-title">{{ !query.trim() ? v1HotTitle : !searchOnline && !hasCatalogSnapshot ? 'Chưa tải được sản phẩm' : catalogLoading && !hasCatalogSnapshot ? 'Đang tải sản phẩm…' : catalogError && !hasCatalogSnapshot ? 'Chưa tải được sản phẩm' : hits.length ? `Gợi ý sản phẩm (${hits.length})` : 'Chưa tìm thấy sản phẩm' }}</span>
              </div>
              <div v-if="quickResults.length" class="v1-search-results-list">
                <div v-for="{ product, soldOut, closed, unitId, quantity, canAdd, reason, groupTermsUnconfirmed, groupAtLimit, limitHint } in quickResults" :key="product.id" class="v1-search-result-row">
                  <button type="button" class="v1-search-result-main" @click="select(product.id,unitId)">
                    <span class="v1-search-thumb"><CatalogProductArtwork v-if="product.category==='combo'" :product="product" alt="" eager/><ProductArtworkImage v-else :product="product" alt="" :responsive-sizes="COMPACT_PRODUCT_SIZES"/></span>
                    <span class="v1-search-info">
                      <strong class="v1-search-name">{{ product.name }}</strong>
                      <span v-if="product.unit" class="v1-search-unit">{{ product.unit }}</span>
                      <span class="v1-search-meta">
                        <b class="v1-search-price">{{ groupTermsUnconfirmed ? "Chưa xác nhận" : formatMoney(product.price) }}</b>
                        <span v-if="homeStockUnconfirmed || groupTermsUnconfirmed" class="v1-search-badge is-out">{{ !searchOnline || catalogError || groupTermsUnconfirmed || ((route.name==='catalog'||route.name==='pdp'||route.name==='cart')&&searchCatalogReadReason()&&!catalogLoading) ? 'Chưa xác nhận' : 'Đang cập nhật' }}</span>
                        <span v-else-if="closed" class="v1-search-badge is-out">{{ closed }}</span>
                        <span v-else-if="soldOut" class="v1-search-badge is-out">Hết hàng</span>
                        <span v-else-if="groupAtLimit" class="v1-search-badge is-out">{{ reason === 'Giỏ nhóm đã đủ' ? reason : 'Kiểm tra giỏ nhóm' }}</span>
                        <span v-else-if="limitHint" class="v1-search-badge is-out">{{ limitHint }}</span>
                        <span v-else-if="product.oldPrice != null && product.oldPrice > product.price" class="v1-search-badge is-save">Tiết kiệm</span>
                        <span v-else class="v1-search-badge is-in">Còn hàng</span>
                      </span>
                    </span>
                  </button>
                  <QuantitySelector v-if="quantity>0" card class="v1-search-quantity"
                    :model-value="quantity" :min="0" :label="'Số lượng '+product.name+' '+product.unit"
                    :disabled="!searchAvailable() || browseBlocked || quickAddingId !== null" :increase-disabled="!canAdd" :increase-title="reason"
                    @mousedown.prevent @step="(delta,event)=>quickAddFromSearch(product.id,unitId,delta,event)"/>
                  <button v-else
                    type="button"
                    class="v1-search-quick-add"
                    :aria-label="`+ Thêm ${product.name} ${product.unit}${browseForGroup ? ' vào giỏ nhóm' : ''}`"
                    :title="reason || (browseForGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ')"
                    :aria-busy="quickAddingId === product.id || undefined"
                    :disabled="!canAdd || quickAddingId !== null"
                    @mousedown.prevent
                    @click.stop="quickAddFromSearch(product.id, unitId, 1, $event)"
                  ><ShoppingCart :size="19" aria-hidden="true"/></button>
                </div>
              </div>
              <div v-else-if="!query.trim()" class="v1-hot-chips">
                <button v-for="term in v1FallbackHotTerms" :key="term" type="button" class="v1-hot-chip" @click="search(term)">
                  <Flame :size="13" aria-hidden="true"/><span>{{ term }}</span>
                </button>
              </div>
              <template v-if="query.trim()">
                <p v-if="!hits.length && searchOnline && !searchRecovering && !catalogLoading && !catalogError" class="commerce28-search-note">Thử tên thương hiệu hoặc danh mục như “bim bim”, “mì ly”.</p>
                <p v-if="catalogError && !hasCatalogSnapshot" class="commerce28-search-note">Mở trang sản phẩm để thử tải lại danh mục.</p>
                <button v-if="hits.length" type="submit" class="v1-search-all-bar">
                  <span>Xem tất cả kết quả cho “{{ query.trim() }}”</span>
                  <ArrowRight :size="15" aria-hidden="true"/>
                </button>
              </template>
            </div>
            <div v-if="!query.trim()" class="v1-search-section">
              <div class="v1-search-section-head">
                <span class="v1-search-section-title">Chọn nhanh kệ hàng</span>
              </div>
              <div class="v1-shelf-grid">
                <button v-for="shelf in v1QuickShelves" :key="shelf.id" type="button" class="v1-shelf-tile" @click="openQuickShelf(shelf.id)">
                  <span class="v1-shelf-media" :class="{ 'is-packshot': !shelf.imageUrl && shelf.fallbackProduct }">
                    <img v-if="shelf.imageUrl" :src="shelf.imageUrl" alt="" loading="eager" decoding="async"/>
                    <ProductArtworkImage v-else-if="shelf.fallbackProduct" :product="shelf.fallbackProduct" alt="" :responsive-sizes="COMPACT_PRODUCT_SIZES"/>
                    <Package v-else :size="22" aria-hidden="true"/>
                  </span>
                  <span class="v1-shelf-label">{{ shelf.label }}</span>
                </button>
              </div>
            </div>
          </div>
        </template>
        <template v-else>
          <template v-if="!query.trim()">
            <div class="commerce28-search-head">
              <strong>{{ discovery.queries.length ? 'Tìm kiếm gần đây' : 'Tìm nhanh sản phẩm' }}</strong>
              <button v-if="discovery.queries.length" type="button" aria-label="Xóa lịch sử tìm kiếm" @click="clearHistory">Xóa</button>
            </div>
            <p v-if="!discovery.queries.length" class="commerce28-search-note">{{ v3 ? 'Nhập tên món, thương hiệu hoặc gian hàng.' : 'Nhập tên món hoặc thương hiệu bạn muốn tìm.' }}</p>
            <button v-for="term in discovery.queries" :key="term" type="button" class="commerce28-history-row" @click="search(term)"><Clock3 :size="17" aria-hidden="true"/><span>{{term}}</span><ArrowRight :size="15" aria-hidden="true"/></button>
          </template>
          <template v-else>
            <div class="commerce28-search-head"><strong>{{catalogLoading&&!hasCatalogSnapshot?'Đang tải sản phẩm…':catalogError&&!hasCatalogSnapshot?'Chưa tải được sản phẩm':hits.length?'Sản phẩm phù hợp':'Chưa tìm thấy sản phẩm'}}</strong><small v-if="hits.length">{{hits.length}} kết quả</small></div>
            <button v-for="hit in suggestions" :key="hit.product.id" class="commerce28-search-product" type="button" @click="select(hit.product.id)"><ProductArtworkImage :product="hit.product" alt="" :responsive-sizes="COMPACT_PRODUCT_SIZES"/><span><strong>{{hit.product.name}}</strong><StageSellerIdentity v-if="v3" :product="hit.product"/><small v-if="v3 && stageSellerClosedLabel(hit.product)" class="commerce230-search-stock">{{ stageSellerClosedLabel(hit.product) }}</small><small v-else-if="(hit.product.inventory?.availableQuantity??hit.product.inventory?.quantity??0)===0" class="commerce230-search-stock">Hết hàng</small><small v-else-if="hit.approximate">Kết quả gần đúng</small></span><b>{{formatMoney(hit.product.price)}}</b></button>
            <p v-if="!hits.length&&!catalogLoading&&!catalogError" class="commerce28-search-note">Thử tên thương hiệu hoặc danh mục như “bim bim”, “mì ly”.</p>
            <p v-if="catalogError&&!hasCatalogSnapshot" class="commerce28-search-note">Mở trang sản phẩm để thử tải lại danh mục.</p>
            <button v-if="hits.length" type="submit" class="commerce28-search-all">Xem tất cả kết quả <ArrowRight :size="16" aria-hidden="true"/></button>
          </template>
        </template>
      </div>
    </form>
    <div class="header-actions">
      <NotificationInbox v-if="showNotifications" ref="bell" />
      <button v-if="!hasSaasHeader" class="icon-btn desktop-only-icon commerce-wishlist-trigger" :aria-current="wishlistActive?'page':undefined" :aria-label="wishlistCount ? `Yêu thích, ${wishlistCount} sản phẩm` : 'Yêu thích'" data-action-label="Yêu thích" @click="actions.openWishlist()"><Heart :size="19"/><span class="badge-dot commerce233-count" :key="wishlistCount" :class="{show:wishlistCount>0}" aria-hidden="true">{{wishlistCount>99?'99+':wishlistCount}}</span></button>
      <div v-if="hasSaasHeader" ref="accountRoot" class="saas-account"
        @focusout="onPanelFocusOut($event, 'account')" @keydown.esc="onPanelEscape($event, 'account')">
        <button id="hdr-account-btn" ref="accountButton" type="button" class="icon-btn desktop-only-icon commerce-account-trigger"
          :class="{ 'is-signed-in': isSignedIn }" :aria-label="accountLabel" :data-action-label="accountLabel"
          :aria-expanded="isSignedIn && desktopHeader ? panel === 'account' : undefined" :aria-controls="isSignedIn && desktopHeader ? 'storefront-account-links' : undefined"
          :data-active="accountActive || wishlistActive || undefined" @click="accountPress">
          <span class="commerce-account-icon"><UserRound :size="19" aria-hidden="true" /><Check v-if="isSignedIn" :size="10" class="commerce-account-check" aria-hidden="true" /></span>
          <span class="commerce-account-label">{{ isSignedIn ? 'Tài khoản' : 'Đăng nhập' }}</span>
        </button>
        <div v-if="isSignedIn && desktopHeader" id="storefront-account-links" v-show="panel === 'account'" class="saas-links saas-account-links">
          <p>Tài khoản</p>
          <RouterLink v-for="link in signedInLinks" :key="link.to" :to="link.to"
            :aria-current="link.active() ? 'page' : undefined"
            @click="closePanel">
            <component :is="link.icon" :size="18" aria-hidden="true" /><strong>{{ link.label }}</strong>
            <span v-if="link.count && wishlistCount" class="saas-wishlist-count">{{ wishlistCount > 99 ? '99+' : wishlistCount }}</span>
          </RouterLink>
        </div>
      </div>
      <button v-else id="hdr-account-btn" class="icon-btn desktop-only-icon commerce-account-trigger" :class="{'is-signed-in':isSignedIn}" :aria-label="accountLabel" :data-action-label="accountLabel" :aria-current="accountActive?'page':undefined" @click="actions.toggleAccountView()"><span class="commerce-account-icon"><UserRound :size="19"/><Check v-if="isSignedIn" :size="10" class="commerce-account-check" aria-hidden="true"/></span><span class="commerce-account-label">{{ isSignedIn ? "Tài khoản" : "Đăng nhập" }}</span></button>
      <span v-if="hasSaasHeader && !v1" class="saas-cart-divider" aria-hidden="true"></span>
      <RouterLink id="hdr-cart-btn" to="/cart" @click="setShoppingMode('personal')" class="icon-btn commerce-cart-link" :data-action-label="v1 || !hasSaasHeader || groupMenuVisible ? personalCartLabel : undefined" :aria-current="cartActive?'page':undefined" :aria-label="`${personalCartLabel}, ${cartCount} sản phẩm`"><ShoppingCart :size="19" aria-hidden="true"/><span v-if="!v1" class="cart-link-label">{{personalCartLabel}}</span><span class="badge-dot commerce233-count" :key="cartCount" :class="{show:cartCount>0}" aria-hidden="true">{{cartCount>99?'99+':cartCount}}</span></RouterLink>
      <RouterLink v-if="groupMenuVisible&&activeGroup" id="hdr-group-cart-btn" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}" class="icon-btn desktop-only-icon commerce-cart-link group-header-link" :aria-current="route.name==='group-order'?'page':undefined" :aria-label="`Giỏ nhóm, ${groupCount} sản phẩm`" data-action-label="Giỏ nhóm"><UsersRound :size="19" aria-hidden="true"/><span v-if="!v1" class="cart-link-label">Giỏ nhóm</span><span v-if="groupCount" class="badge-dot show" aria-hidden="true">{{groupCount>99?'99+':groupCount}}</span></RouterLink>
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
.commerce-account-trigger:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
@media(max-width:767px){
  .site-header.commerce-header .header-actions{gap:6px}
  .site-header .header-actions .desktop-only-icon,
  .site-header .header-actions #hdr-account-btn.commerce-account-trigger{display:none!important}
  .site-header.commerce-header.has-notifications:not(.mobile-search-active) .header-left {
    grid-template-columns: 44px minmax(0, 1fr) 44px 44px;
  }
  .site-header.commerce-header.has-notifications:not(.mobile-search-active) .mobile-search-toggle { grid-column: 4; }
  .site-header.commerce-header.has-notifications .header-actions { display: contents; }
  .site-header.commerce-header.has-notifications .header-actions #hdr-cart-btn { display: none !important; }
  .site-header.commerce-header.has-notifications :deep(.commerce-notification-trigger) {
    position: absolute;
    inset-inline-end: calc(var(--commerce-page-gutter) + 50px);
    top: 3px;
    z-index: 3;
  }
  .site-header.commerce-header.mobile-search-active.has-notifications :deep(.commerce-notification-trigger) { visibility: hidden; }
}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn)[aria-current="page"]{background:var(--commerce-action)!important;color:var(--commerce-paper)!important;border-color:var(--commerce-action)!important}
.site-header .header-actions :is(.commerce-wishlist-trigger,#hdr-account-btn)[aria-current="page"]:hover{background:var(--commerce-action-hover)!important;border-color:var(--commerce-action-hover)!important}
.site-header #hdr-account-btn[aria-current="page"] :is(.commerce-account-icon,.commerce-account-label){color:var(--commerce-paper)!important}
.site-header #hdr-account-btn[aria-current="page"] .commerce-account-check{background:var(--commerce-paper)!important;color:var(--commerce-action)!important;border-color:var(--commerce-action)}
.site-header .group-header-link{position:relative;min-width:44px;white-space:nowrap}
@media (min-width: 768px) and (max-width: 959px) {
  .site-header.has-notifications .header-actions .icon-btn[data-action-label],
  .site-header.has-notifications .header-actions #hdr-account-btn.commerce-account-trigger {
    width: 44px;
    min-width: 44px;
    height: 44px;
    padding: 0;
  }
  .site-header.has-notifications .header-actions :is(.commerce-account-label,.cart-link-label) { display: none; }
}
@media(max-width:1100px){.site-header .group-header-link .cart-link-label{display:none}}
@media(min-width:960px){
  .site-header .header-actions .icon-btn[data-action-label],
  .site-header .header-actions #hdr-account-btn.commerce-account-trigger{
    width:44px;min-width:44px;height:44px;padding:0;
  }
  .site-header .header-actions :is(.commerce-account-label,.cart-link-label){display:none}
  .site-header .header-actions .icon-btn[data-action-label]::after{
    content:attr(data-action-label);
    position:absolute;inset-block-start:100%;inset-inline-end:0;
    padding:5px 8px;border-radius:var(--commerce-control-radius);
    background:var(--commerce-ink);color:var(--commerce-paper);
    font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;
    opacity:0;visibility:hidden;z-index:1;
  }
  .site-header .header-actions .icon-btn[data-action-label]:is(:hover,:focus-visible)::after{
    opacity:1;visibility:visible;
  }
}
</style>
