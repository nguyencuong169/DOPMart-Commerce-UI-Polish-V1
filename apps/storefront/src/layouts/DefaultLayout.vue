<script setup lang="ts">
import { activeGroup, shoppingMode, groupCount, groupFresh, groupRestoring, setShoppingMode, canAddGroup, refreshGroup, restoreGroup } from "../stores/groupShopping";
import { UsersRound, ChevronRight } from '@lucide/vue';
import { cartCount } from '../stores/commerce';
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
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from "vue";
import { activeHeroTheme } from "../stores/home";
import { drawerOpen } from "../stores/mobileUi";
import { mobileKeyboardVisible, searchDropdownSpace } from "../utils/mobileViewport";
const route=useRoute();
const isHome=computed(()=>route.name==='storefront');
const scrolled=ref(false);
const groupExpanded=ref(false);
watch(scrolled,()=>{groupExpanded.value=false;});
const layout=ref<HTMLElement|null>(null);
const content=ref<HTMLElement|null>(null);
const keyboardOpen=ref(false);
let groupPoll:number|undefined, groupClock:number|undefined;
const groupNow=ref(Date.now());
const groupRemaining=computed(()=>Math.max(0,Math.ceil((Date.parse(activeGroup.value?.expiresAt??'')-groupNow.value)/1000)||0));
const groupTime=computed(()=>Math.floor(groupRemaining.value/60)+':'+String(groupRemaining.value%60).padStart(2,'0'));
const groupStatus=computed(()=>groupRestoring.value?'Đang khôi phục nhóm':!groupFresh.value?'Đang kết nối lại':activeGroup.value?.status==='OPEN'?(groupRemaining.value?'Còn '+groupTime.value:'Đã hết thời gian'):activeGroup.value?.status==='LOCKED'?'Nhóm đã khóa':activeGroup.value?.status==='ORDERED'?'Đã đặt hàng':'Nhóm đã kết thúc');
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
  root?.querySelectorAll('.top-strip,.commerce-header,.group-shopping-bar,#hero-section,.campaign-art').forEach(el=>observer?.observe(el));
  measureSurface();
}
onMounted(()=>{
  void restoreGroup();groupClock=window.setInterval(()=>{groupNow.value=Date.now();},1000);groupPoll=window.setInterval(()=>{if(document.visibilityState==="visible")void refreshGroup();},2500);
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
  if(groupPoll!==undefined)clearInterval(groupPoll);
  if(groupClock!==undefined)clearInterval(groupClock);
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
watch([isHome,activeHeroTheme,()=>!!activeGroup.value],refreshSurface,{flush:'post'});
</script>
<template>
<div ref="layout" class="storefront-layout" :data-home-theme="isHome ? activeHeroTheme : undefined" :data-header-mode="isHome && !scrolled ? 'campaign' : 'standard'" :data-surface-ready="isHome && !!surface" :data-keyboard-open="keyboardOpen" :data-drawer-open="drawerOpen">
<div v-if="isHome" class="campaign-surface" aria-hidden="true" :style="surface ? {height: surface.height + 'px'} : undefined">
  <div v-if="surface" class="campaign-surface-glow" :style="surface.glow"></div>
</div>
<TopStrip :inert="drawerOpen" />
<SiteHeader :inert="drawerOpen" />
<div v-if="activeGroup" class="group-shopping-bar" :data-compact="scrolled&&!groupExpanded" :data-unavailable="!groupFresh||!groupRemaining||activeGroup.status!=='OPEN'" :inert="drawerOpen">
  <div class="container group-shopping-inner">
    <button v-if="scrolled" class="group-compact-toggle" type="button" :aria-expanded="groupExpanded" @click="groupExpanded=!groupExpanded"><UsersRound :size="16" aria-hidden="true"/><span>{{shoppingMode==='group'?'Mua nhóm':'Mua cá nhân'}} · {{groupStatus}}</span><ChevronRight :size="16" aria-hidden="true"/></button>
    <RouterLink class="group-shopping-link" :to="{name:'group-order',params:{code:activeGroup.inviteCode}}">
      <UsersRound :size="20" aria-hidden="true"/><span class="group-shopping-name"><strong>{{ activeGroup.name }}</strong><small>{{ groupStatus }}</small></span><ChevronRight :size="16" aria-hidden="true"/>
    </RouterLink>
    <div class="group-shopping-switch" role="group" aria-label="Chế độ mua hàng"><button type="button" :aria-pressed="shoppingMode==='personal'" @click="setShoppingMode('personal')">Cá nhân · {{cartCount}}</button><button type="button" :aria-pressed="shoppingMode==='group'" :disabled="groupRestoring||!groupRemaining||!canAddGroup()" @click="setShoppingMode('group')">Nhóm · {{groupCount}}</button></div>
  </div>
  <p v-if="shoppingMode==='group'&&(!groupFresh||!groupRemaining||activeGroup.status!=='OPEN')" class="container group-shopping-notice" role="status">Chưa thể thêm món vào nhóm. Bạn vẫn có thể chuyển sang mua cá nhân.</p>
</div>
<DrawerBackdrop />
<MobileDrawer />
<div ref="content" class="storefront-content" :inert="drawerOpen"><RouterView /></div>
<SiteFooter :inert="drawerOpen" />
<MobileBnav :inert="drawerOpen" />
<DetailModal :inert="drawerOpen" />
<CartModal :inert="drawerOpen" />
<WishlistModal :inert="drawerOpen" />
<CollectionModal :inert="drawerOpen" />
<AccountModal :inert="drawerOpen" />
<Toast :inert="drawerOpen" />
</div>
</template>

<style scoped>
.group-shopping-bar{position:sticky;top:var(--commerce-sticky-height);z-index:var(--z-sticky);background:var(--commerce-paper);color:var(--commerce-ink);border-bottom:1px solid var(--commerce-line)}
.group-shopping-inner{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-block:8px;min-width:0}
.group-shopping-link{display:flex;align-items:center;gap:8px;min-width:0;color:var(--commerce-action);text-decoration:none}
.group-shopping-link:focus-visible{outline:2px solid var(--commerce-action);outline-offset:3px;border-radius:6px}.group-shopping-link>svg{flex-shrink:0}.group-shopping-name{display:grid;min-width:0;gap:2px}.group-shopping-name strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.group-shopping-name small{font-size:12px;font-variant-numeric:tabular-nums;color:var(--commerce-muted)}
.group-shopping-switch{display:flex;flex-shrink:0;gap:3px;padding:3px;border:1px solid var(--commerce-line);border-radius:12px}
.group-shopping-switch button{min-height:36px;padding:6px 12px;border:0;border-radius:9px;background:transparent;color:var(--commerce-ink);font-size:12px;font-weight:650;white-space:nowrap;transition:background-color var(--motion-enter) var(--ease-out),color var(--motion-enter) var(--ease-out)}
.group-shopping-switch button[aria-pressed=true]{background:var(--commerce-action);color:white}.group-shopping-switch button:disabled{opacity:.5}.group-shopping-switch button:focus-visible{outline:2px solid var(--commerce-action);outline-offset:2px}
@media(max-width:480px){.group-shopping-inner{gap:6px;flex-wrap:wrap}.group-shopping-link{flex:1 1 100%}.group-shopping-switch{width:100%}.group-shopping-switch button{flex:1;min-width:0;min-height:44px;padding-inline:6px}}
.group-shopping-notice{margin-block:0;padding-bottom:8px;font-size:12px;color:var(--commerce-muted);line-height:1.4}
.group-shopping-switch button[aria-pressed=true]:disabled{opacity:1;outline:1px dashed currentColor;outline-offset:-3px}
.group-compact-toggle{display:flex;align-items:center;gap:8px;min-height:44px;width:100%;border:0;background:transparent;color:var(--commerce-ink);text-align:left;font-size:12px}.group-compact-toggle span{flex:1;min-width:0}.group-shopping-bar[data-compact=true] .group-shopping-inner{padding-block:0}.group-shopping-bar[data-compact=true] :is(.group-shopping-link,.group-shopping-switch,.group-shopping-notice){display:none}.group-shopping-bar:has(.group-compact-toggle) .group-shopping-inner{flex-wrap:wrap}.group-shopping-bar:has(.group-compact-toggle) .group-compact-toggle{flex-basis:100%}.group-shopping-bar[data-compact=true] .group-compact-toggle{flex-basis:100%}.group-shopping-bar[data-compact=false] .group-compact-toggle>svg:last-child{transform:rotate(90deg)}
@media(prefers-reduced-motion:reduce){.group-shopping-switch button{transition:none}}
</style>
