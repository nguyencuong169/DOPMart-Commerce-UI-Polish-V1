<script setup lang="ts">
import TopStrip from "../components/TopStrip.vue"
import SiteHeader from "../components/SiteHeader.vue"
import GroupBrowseShortcut from "../components/common/GroupBrowseShortcut.vue"
import { browseGroup, restoreGroup, shoppingForGroup } from "../stores/groupShopping"
import DrawerBackdrop from "../components/DrawerBackdrop.vue"
import MobileDrawer from "../components/MobileDrawer.vue"
import SiteFooter from "../components/SiteFooter.vue"
import MobileBnav from "../components/MobileBnav.vue"
import Toast from "../components/Toast.vue"
import { RouterView, useRoute } from "vue-router";
import { computed, onMounted, onUnmounted, ref, watch, watchEffect, nextTick } from "vue";
import { resolveRouteTitle, customerOnlyRoute } from "../router";
import { connected, expiredSession } from "../services/customer";
import { activeHeroTheme } from "../stores/home";
import { auth } from "../stores/auth";
import { isGroupShoppingPage } from "../utils/groupLifecycle";
import { drawerOpen } from "../stores/mobileUi";
import { mobileKeyboardVisible, searchDropdownSpace } from "../utils/mobileViewport";
const route=useRoute();
const stageDesign=__STOREFRONT_DESIGN__;
const privateViewBlocked=computed(()=>stageDesign==='v1'&&!connected.value&&customerOnlyRoute(route.name));
const routeAnnouncement=ref('');
let routeAnnounceReady=false;
watchEffect(()=>{
  const title=resolveRouteTitle(route);
  if(typeof document!=='undefined')document.title=title;
});
watch(()=>[route.path,route.query.tab,route.query.category,route.query.id],()=>{
  if(!routeAnnounceReady){routeAnnounceReady=true;return;}
  routeAnnouncement.value=resolveRouteTitle(route);
});
// Once a shopper chooses personal mode on V1 Home, keep the existing
// active-room switch reachable without leaving Home. No extra dock slot.
const showBrowseGroup=computed(()=>route.name==='catalog'||route.name==='pdp'||(stageDesign==='v1'&&route.name==='storefront'));
const showGroupMode = computed(() => shoppingForGroup.value && isGroupShoppingPage(route.name, route.query.tab ?? auth.tab));
const groupSignalInDock=ref(false);
function resumeBrowseGroup(){if(document.visibilityState==='visible')void restoreGroup();}
const isHome=computed(()=>route.name==='storefront');
// Provide a first-tab skip link on every route while preserving tested Home & Catalog labels.
const skipLink=computed(()=>route.name==='storefront'
  ?{href:'#storefront-view',label:'Bỏ qua nội dung chính'}
  :route.name==='catalog'?{href:'#catalog-results',label:'Bỏ qua tới danh sách sản phẩm'}
  :route.name==='deals'?{href:'#deals-view',label:'Chuyển tới nội dung chính'}
  :{href:'#main-content',label:'Chuyển tới nội dung chính'});
function skipToTarget(event:MouseEvent){
  const selector=skipLink.value?.href??'';
  const target=(selector&&selector!=='#main-content'?document.querySelector<HTMLElement>(selector):null)
    ??content.value?.querySelector<HTMLElement>('main, [role="main"]')
    ??content.value;
  if(!target)return;
  event.preventDefault();
  if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'start',behavior:'instant'});
}
const scrolled=ref(false);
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
  groupSignalInDock.value=stageDesign==='v1' && !!fixedRect(navElement) && !!navElement?.classList.contains('mobile-bnav--accessory');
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

// Position a single background behind the masthead and the entire hero.
// The lighting uses the original art-stage geometry at every viewport width.
function measureSurface(){
  const root=layout.value;
  const hero=root?.querySelector<HTMLElement>('#hero-section');
  const glow=hero?.querySelector<HTMLElement>('.campaign-glow');
  if(!isHome.value || !root || !hero || !glow){surface.value=null;return;}
  const origin=root.getBoundingClientRect(), end=hero.getBoundingClientRect(), light=glow.getBoundingClientRect();
  const masthead=Math.max(0,hero.getBoundingClientRect().top-origin.top);
  const offset=Math.ceil(masthead)+'px';
  if(root.style.getPropertyValue('--commerce-hero-offset')!==offset)root.style.setProperty('--commerce-hero-offset',offset);
  const height=end.bottom-origin.top;
  if(height<=0||light.width<=0||light.height<=0){surface.value=null;return;}
  surface.value={
    height,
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
  resumeBrowseGroup();
  window.addEventListener("pageshow",resumeBrowseGroup);
  window.addEventListener("online",resumeBrowseGroup);
  document.addEventListener("visibilitychange",resumeBrowseGroup);
  updateScroll();
  if(typeof ResizeObserver!=='undefined')observer=new ResizeObserver(measureSurface);
  refreshSurface();
  if(typeof ResizeObserver!=='undefined')bottomObserver=new ResizeObserver(measureBottomControls);
  if(typeof MutationObserver!=='undefined'&&content.value){
    routeObserver=new MutationObserver(()=>{scheduleBottomControls();if(isHome.value&&!surface.value)refreshSurface();});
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
  window.addEventListener('resize',measureSurface,{passive:true});
  window.addEventListener('scroll',updateScroll,{passive:true});
});
onUnmounted(()=>{
  window.removeEventListener("pageshow",resumeBrowseGroup);
  window.removeEventListener("online",resumeBrowseGroup);
  document.removeEventListener("visibilitychange",resumeBrowseGroup);
  cancelAnimationFrame(viewportFrame);
  window.visualViewport?.removeEventListener('resize',scheduleViewport);
  window.visualViewport?.removeEventListener('scroll',scheduleViewport);
  window.removeEventListener('resize',scheduleViewport);
  window.removeEventListener('scroll',scheduleViewport);
  document.removeEventListener('focusin',scheduleViewport);
  document.removeEventListener('focusout',scheduleViewport);
  observer?.disconnect();
  bottomObserver?.disconnect();
  routeObserver?.disconnect();
  document.documentElement.style.removeProperty('--commerce-nav-measured');
  document.documentElement.style.removeProperty('--commerce-rail-measured');
  window.removeEventListener('resize',scheduleBottomControls);
  cancelAnimationFrame(bottomFrame);bottomFrame=0;
  window.removeEventListener('resize',measureSurface);
  window.removeEventListener('scroll',updateScroll);
});
watch(()=>route.name,()=>{updateScroll();scheduleBottomControls();},{flush:'post'});
watch([isHome,activeHeroTheme],refreshSurface,{flush:'post'});
</script>
<template>
<div ref="layout" class="storefront-layout" :data-stage-page="stageDesign !== 'v1' ? String(route.name ?? '') : undefined" :data-group-signal="(showGroupMode && !groupSignalInDock) || undefined" :data-home-theme="isHome ? activeHeroTheme : undefined" :data-header-mode="isHome && !scrolled ? 'campaign' : 'standard'" :data-surface-ready="isHome && !!surface" :data-keyboard-open="keyboardOpen" :data-drawer-open="drawerOpen">
<div v-if="isHome" class="campaign-surface" aria-hidden="true" :style="surface ? {height: surface.height + 'px'} : undefined">
  <div v-if="surface" class="campaign-surface-glow" :style="surface.glow"></div>
</div>
<a v-if="skipLink" class="skip-link" :href="skipLink.href" @click="skipToTarget">{{ skipLink.label }}</a>
<span class="commerce27-sr-only" role="status" aria-live="polite">{{ routeAnnouncement }}</span>
<!-- V1 service details and design switch live in the footer, not a duplicate masthead row. -->
<TopStrip v-if="stageDesign !== 'v1' && isHome" :inert="drawerOpen" />
<SiteHeader :inert="drawerOpen" />
<DrawerBackdrop />
<MobileDrawer />
<div ref="content" class="storefront-content" :inert="drawerOpen">
  <GroupBrowseShortcut v-if="!groupSignalInDock && ((showBrowseGroup && browseGroup) || showGroupMode)" :room="browseGroup" />
  <RouterView v-if="!privateViewBlocked" :key="stageDesign==='v1'?expiredSession:0" />
</div>
<SiteFooter :inert="drawerOpen" />
<MobileBnav :inert="drawerOpen" :group-signal-in-dock="groupSignalInDock" />
<Toast :inert="drawerOpen" />
</div>
</template>

<style scoped>
.storefront-layout[data-group-signal] { --group-signal-height:49px; }
</style>
