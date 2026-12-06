<script setup lang="ts">
import TopStrip from "../components/TopStrip.vue"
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
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { activeHeroTheme } from "../stores/home";
const route=useRoute();
const isHome=computed(()=>route.name==='storefront');
const scrolled=ref(false);
const layout=ref<HTMLElement|null>(null);
const content=ref<HTMLElement|null>(null);
let bottomObserver:ResizeObserver|undefined;
let routeObserver:MutationObserver|undefined;
let navElement:HTMLElement|null=null;
let railElement:HTMLElement|null=null;

// Reserve the actual height of fixed mobile controls exactly once. A rail may
// appear/disappear after a cart update, an async product load or navigation.
function measureBottomControls(){
  const height=(element:HTMLElement|null)=>element&&getComputedStyle(element).position==='fixed'
    ? Math.ceil(element.getBoundingClientRect().height) : 0;
  const root=document.documentElement.style;
  const nav=height(navElement)+'px',rail=height(railElement)+'px';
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
const surface=ref<{height:number; glow:{left:string;top:string;width:string;height:string}}|null>(null);
let observer:ResizeObserver|undefined;
function updateScroll(){scrolled.value=window.scrollY>24;}

// Position a single background behind both masthead rows and the entire hero.
// The lighting uses the original art-stage geometry at every viewport width.
function measureSurface(){
  const root=layout.value;
  const hero=root?.querySelector<HTMLElement>('#hero-section');
  const glow=hero?.querySelector<HTMLElement>('.campaign-glow');
  if(!isHome.value || !root || !hero || !glow){surface.value=null;return;}
  const origin=root.getBoundingClientRect(), end=hero.getBoundingClientRect(), light=glow.getBoundingClientRect();
  surface.value={
    height:end.bottom-origin.top,
    glow:{left:(light.left-origin.left)+'px',top:(light.top-origin.top)+'px',width:light.width+'px',height:light.height+'px'},
  };
}
function refreshSurface(){
  observer?.disconnect();
  if(!isHome.value){surface.value=null;return;}
  const root=layout.value;
  root?.querySelectorAll('.top-strip,.commerce-header,#hero-section,.campaign-art').forEach(el=>observer?.observe(el));
  measureSurface();
}
onMounted(()=>{
  updateScroll();
  if(typeof ResizeObserver!=='undefined')observer=new ResizeObserver(measureSurface);
  refreshSurface();
  if(typeof ResizeObserver!=='undefined')bottomObserver=new ResizeObserver(measureBottomControls);
  if(typeof MutationObserver!=='undefined'&&content.value){
    routeObserver=new MutationObserver(refreshBottomControls);
    routeObserver.observe(content.value,{childList:true,subtree:true});
  }
  refreshBottomControls();
  window.addEventListener('resize',refreshBottomControls,{passive:true});
  window.addEventListener('resize',measureSurface,{passive:true});
  window.addEventListener('scroll',updateScroll,{passive:true});
});
onUnmounted(()=>{
  observer?.disconnect();
  bottomObserver?.disconnect();
  routeObserver?.disconnect();
  document.documentElement.style.removeProperty('--commerce-nav-measured');
  document.documentElement.style.removeProperty('--commerce-rail-measured');
  window.removeEventListener('resize',refreshBottomControls);
  window.removeEventListener('resize',measureSurface);
  window.removeEventListener('scroll',updateScroll);
});
watch(()=>route.name,()=>{updateScroll();refreshBottomControls();},{flush:'post'});
watch([isHome,activeHeroTheme],refreshSurface,{flush:'post'});
</script>
<template>
<div ref="layout" class="storefront-layout" :data-home-theme="isHome ? activeHeroTheme : undefined" :data-header-mode="isHome && !scrolled ? 'campaign' : 'standard'" :data-surface-ready="isHome && !!surface">
<div v-if="isHome" class="campaign-surface" aria-hidden="true" :style="surface ? {height: surface.height + 'px'} : undefined">
  <div v-if="surface" class="campaign-surface-glow" :style="surface.glow"></div>
</div>
<TopStrip />
<SiteHeader />
<DrawerBackdrop />
<MobileDrawer />
<div ref="content" class="storefront-content"><RouterView /></div>
<SiteFooter />
<MobileBnav />
<DetailModal />
<CartModal />
<WishlistModal />
<CollectionModal />
<AccountModal />
<Toast />
</div>
</template>
