<script setup lang="ts">
import SiteHeader from "../components/SiteHeader.vue"
import DrawerBackdrop from "../components/DrawerBackdrop.vue"
import MobileDrawer from "../components/MobileDrawer.vue"
import SiteFooter from "../components/SiteFooter.vue"
import MobileBnav from "../components/MobileBnav.vue"
import DetailModal from "../components/DetailModal.vue"
import CartModal from "../components/CartModal.vue"
import WishlistModal from "../components/WishlistModal.vue"
import CollectionModal from "../components/CollectionModal.vue"
import AccountModal from "../components/AccountModal.vue"
import Toast from "../components/Toast.vue"
import { RouterView, useRoute } from "vue-router";
import { computed, provide, onMounted, onUnmounted, ref, watch, nextTick } from "vue";
import { drawerOpen } from "../stores/mobileUi";
import { mobileKeyboardVisible, searchDropdownSpace } from "../utils/mobileViewport";
import { productToneKey, type ProductTone } from "../utils/productTone";
const route=useRoute();
const isHome=computed(()=>route.name==='storefront');
const isStudio=computed(()=>isHome.value||route.name==='catalog');
const isPurchaseFlow=computed(()=>route.name==='cart'||route.name==='checkout');
const isWorkspace=computed(()=>['login','account','orders','deals','group-order'].includes(String(route.name)));
const isAppViewport=computed(()=>isPurchaseFlow.value||route.name==='pdp'||isWorkspace.value);
const productTone=ref<ProductTone>('blue');
provide(productToneKey,productTone);
const theme=computed(()=>route.name==='pdp'?productTone.value:'blue');
const layout=ref<HTMLElement|null>(null);
const content=ref<HTMLElement|null>(null);
const keyboardOpen=ref(false);
let baselineHeight=0, lastViewportWidth=0, viewportFrame=0;
function isEditing(){
  const element=document.activeElement;
  return element instanceof HTMLTextAreaElement||
    (element instanceof HTMLInputElement&&['text','search','email','tel','url','password','number'].includes(element.type))||
    (element instanceof HTMLElement&&element.isContentEditable);
}
function measureViewport(){
  const viewport=window.visualViewport;
  const visibleHeight=viewport?.height??window.innerHeight;
  const width=window.innerWidth, scale=viewport?.scale??1;
  const editing=isEditing();
  // Rotation/viewport width changes reset the pre-keyboard height.
  if(width!==lastViewportWidth||!baselineHeight){
    baselineHeight=window.innerHeight;lastViewportWidth=width;
  }
  keyboardOpen.value=mobileKeyboardVisible({width,layoutHeight:window.innerHeight,visibleHeight,baselineHeight,editing,scale});
  if(!editing&&Math.abs(scale-1)<.05&&visibleHeight>=baselineHeight-100)baselineHeight=window.innerHeight;
  if(keyboardOpen.value && isAppViewport.value) layout.value?.style.setProperty('--studio-visible-viewport', Math.round(visibleHeight)+'px');
  else layout.value?.style.removeProperty('--studio-visible-viewport');
  const search=layout.value?.querySelector<HTMLElement>('.commerce-search');
  if(search&&width<=900){
    const visibleBottom=(viewport?.offsetTop??0)+visibleHeight;
    const space=searchDropdownSpace(visibleBottom,search.getBoundingClientRect().bottom)+'px';
    if(layout.value?.style.getPropertyValue('--commerce-search-space')!==space)
      layout.value?.style.setProperty('--commerce-search-space',space);
    const inset=Math.max(0,Math.round(window.innerHeight-visibleBottom))+'px';
    if(layout.value?.style.getPropertyValue('--commerce-keyboard-inset')!==inset)
      layout.value?.style.setProperty('--commerce-keyboard-inset',inset);
  }
}
function scheduleViewport(){
  cancelAnimationFrame(viewportFrame);
  viewportFrame=requestAnimationFrame(measureViewport);
}
watch(keyboardOpen,async()=>{await nextTick();refreshBottomControls();});

let bottomObserver:ResizeObserver|undefined;
let routeObserver:MutationObserver|undefined;
let bottomFrame=0;
function scheduleBottomControls(){
  if(bottomFrame)return;
  bottomFrame=requestAnimationFrame(()=>{bottomFrame=0;refreshBottomControls();});
}
let navElement:HTMLElement|null=null;
let railElement:HTMLElement|null=null;

// Reserve the actual height of fixed mobile controls exactly once. A rail may
// appear/disappear after a cart update, an async product load or navigation.
function measureBottomControls(){
  const fixedRect=(element:HTMLElement|null)=>{
    if(!element)return null;
    const style=getComputedStyle(element);
    if(style.display==='none'||style.visibility==='hidden'||style.position!=='fixed')return null;
    const rect=element.getBoundingClientRect();
    return rect.height>0&&rect.width>0?rect:null;
  };
  const navSpace=(element:HTMLElement|null)=>{
    const rect=fixedRect(element);
    if(!rect||!element)return 0;
    const orb=element.querySelector<HTMLElement>('.bnav-active-orb')?.getBoundingClientRect();
    const badge=element.querySelector<HTMLElement>('.bnav-badge')?.getBoundingClientRect();
    const topEdge=Math.min(
      rect.top,
      orb&&orb.height>0&&orb.width>0?orb.top:rect.top,
      badge&&badge.height>0&&badge.width>0?badge.top:rect.top,
    );
    return Math.ceil(Math.max(0,window.innerHeight-topEdge)+8);
  };
  const railSpace=(element:HTMLElement|null)=>{
    const rect=fixedRect(element);
    return rect?Math.ceil(rect.height+8):0;
  };
  const root=document.documentElement.style;
  const nav=navSpace(navElement)+'px',rail=railSpace(railElement)+'px';
  if(root.getPropertyValue('--commerce-nav-measured')!==nav)root.setProperty('--commerce-nav-measured',nav);
  if(root.getPropertyValue('--commerce-rail-measured')!==rail)root.setProperty('--commerce-rail-measured',rail);
}
function refreshBottomControls(){
  const nav=layout.value?.querySelector<HTMLElement>('.mobile-bnav')??null;
  const rail=content.value?.querySelector<HTMLElement>('.purchase-mobile-rail')??null;
  if(nav!==navElement||rail!==railElement){
    bottomObserver?.disconnect();
    navElement=nav;railElement=rail;
    if(nav)bottomObserver?.observe(nav);
    if(rail)bottomObserver?.observe(rail);
  }
  measureBottomControls();
}
onMounted(()=>{
  if(typeof ResizeObserver!=='undefined')bottomObserver=new ResizeObserver(measureBottomControls);
  if(typeof MutationObserver!=='undefined'&&content.value){
    routeObserver=new MutationObserver(scheduleBottomControls);
    routeObserver.observe(content.value,{childList:true,subtree:true});
  }
  refreshBottomControls();
  measureViewport();
  window.visualViewport?.addEventListener('resize',scheduleViewport,{passive:true});
  window.visualViewport?.addEventListener('scroll',scheduleViewport,{passive:true});
  window.addEventListener('resize',scheduleViewport,{passive:true});
  window.addEventListener('scroll',scheduleViewport,{passive:true});
  document.addEventListener('focusin',scheduleViewport);
  document.addEventListener('focusout',scheduleViewport);
  window.addEventListener('resize',scheduleBottomControls,{passive:true});
});
onUnmounted(()=>{
  cancelAnimationFrame(viewportFrame);
  window.visualViewport?.removeEventListener('resize',scheduleViewport);
  window.visualViewport?.removeEventListener('scroll',scheduleViewport);
  window.removeEventListener('resize',scheduleViewport);
  window.removeEventListener('scroll',scheduleViewport);
  document.removeEventListener('focusin',scheduleViewport);
  document.removeEventListener('focusout',scheduleViewport);
  bottomObserver?.disconnect();
  routeObserver?.disconnect();
  document.documentElement.style.removeProperty('--commerce-nav-measured');
  document.documentElement.style.removeProperty('--commerce-rail-measured');
  window.removeEventListener('resize',scheduleBottomControls);
  cancelAnimationFrame(bottomFrame);bottomFrame=0;
});
watch(()=>route.name,()=>{scheduleBottomControls();scheduleViewport();},{flush:'post'});
watch([()=>route.name,()=>route.query.tab],()=>{
  if(isWorkspace.value && content.value) content.value.scrollTop=0;
},{flush:'post'});
</script>
<template>
<div ref="layout" class="storefront-layout dop-studio-shell" :class="{ 'dop-shop': isStudio, 'dop-studio-interior': !isStudio, 'dop-studio-product': route.name === 'pdp', 'dop-studio-purchase': isPurchaseFlow, 'dop-studio-viewport': isAppViewport }" :data-studio-page="isStudio ? (isHome ? 'home' : 'catalog') : undefined" :data-product-tone="theme" :data-keyboard-open="keyboardOpen" :data-drawer-open="drawerOpen">
<SiteHeader :inert="drawerOpen" />
<DrawerBackdrop />
<MobileDrawer />
<div ref="content" class="storefront-content" :class="{ 'studio-workspace studio-ink-surface': isWorkspace }"
  :inert="drawerOpen" :tabindex="isWorkspace ? 0 : undefined"
  :role="isWorkspace ? 'region' : undefined" :aria-label="isWorkspace ? 'Nội dung cửa hàng' : undefined">
  <RouterView />
</div>
<SiteFooter v-if="!isStudio && !isAppViewport" :inert="drawerOpen" />
<MobileBnav :inert="drawerOpen" />
<DetailModal :inert="drawerOpen" />
<CartModal :inert="drawerOpen" />
<WishlistModal :inert="drawerOpen" />
<CollectionModal :inert="drawerOpen" />
<AccountModal :inert="drawerOpen" />
<Toast :inert="drawerOpen" />
</div>
</template>
