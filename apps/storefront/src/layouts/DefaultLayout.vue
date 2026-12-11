<script setup lang="ts">
import TopStrip from "../components/TopStrip.vue"
import SiteHeader from "../components/SiteHeader.vue"
import ShopStudioChrome from "../components/home/ShopStudioChrome.vue"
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
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from "vue";
import { drawerOpen } from "../stores/mobileUi";
import { mobileKeyboardVisible, searchDropdownSpace } from "../utils/mobileViewport";
const route=useRoute();
const isHome=computed(()=>route.name==='storefront');
const isStudio=computed(()=>isHome.value||route.name==='catalog');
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
  const search=layout.value?.querySelector<HTMLElement>('.commerce-search');
  if(search&&width<960){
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
watch(()=>route.name,scheduleBottomControls,{flush:'post'});
</script>
<template>
<div ref="layout" :class="isStudio ? 'dop-shop-shell' : 'storefront-layout dop-studio-interior'" :data-header-mode="isStudio ? undefined : 'standard'" :data-keyboard-open="keyboardOpen" :data-drawer-open="drawerOpen">
<TopStrip v-if="!isStudio" :inert="drawerOpen" />
<SiteHeader v-if="!isStudio" :inert="drawerOpen" />
<DrawerBackdrop v-if="!isStudio" />
<MobileDrawer v-if="!isStudio" />
<div ref="content" :class="isStudio ? 'dop-shop-content' : 'storefront-content'" :inert="!isStudio && drawerOpen">
  <ShopStudioChrome v-if="isStudio" :home="isHome"><RouterView /></ShopStudioChrome>
  <RouterView v-else />
</div>
<SiteFooter v-if="!isStudio" :inert="drawerOpen" />
<MobileBnav v-if="!isStudio" :inert="drawerOpen" />
<DetailModal :inert="drawerOpen" />
<CartModal :inert="drawerOpen" />
<WishlistModal :inert="drawerOpen" />
<CollectionModal :inert="drawerOpen" />
<AccountModal :inert="drawerOpen" />
<Toast :inert="drawerOpen" />
</div>
</template>
