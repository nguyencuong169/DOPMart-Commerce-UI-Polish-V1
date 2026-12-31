import { createRouter, createWebHistory, type RouteLocationNormalizedLoaded, type RouterScrollBehavior } from 'vue-router';
import { nextTick, ref, watch } from 'vue';
import {loadProducts, products} from '../stores/catalog';
import {loadPartnerVouchers} from '../stores/deals';
import {remote,connected,restoreSession,expiredSession} from '../services/customer';
import {browseOrigin} from '../stores/shoppingJourney';
import {captureBrowseOrigin,resumeBrowseScroll} from '../utils/shoppingJourney';
import {groupCartEntryHash} from '../utils/groupLifecycle';
import {parsePrepaidGiftFragment,prepaidGiftPath} from '../utils/prepaidCards';
const HomePage = () => import('@storefront-home.vue');
const AccountPage = () => import('../pages/AccountPage.vue');
const CartPage = () => import('../pages/CartPage.vue');
const CheckoutPage = () => import('../pages/CheckoutEntryPage.vue');
const OrdersPage = () => import('../pages/OrdersPage.vue');
const LoginPage = () => import('../pages/LoginPage.vue');
const DealsPage = () => import('../pages/DealsPage.vue');
const CatalogPage = () => import('../pages/CatalogPage.vue');
const ProductDetailPage = () => import('../pages/ProductDetailPage.vue');
const GroupOrderPage = () => import('../pages/GroupOrderPage.vue');

const GroupOrdersPage = () => import('../pages/GroupOrdersPage.vue');
const groupStage = __STOREFRONT_DESIGN__ !== 'v1';
const fromV43 = import.meta.env.BASE_URL === '/live/';
const scrollBehavior:RouterScrollBehavior=async(to,from,savedPosition)=>{
  if(savedPosition){
    // The restored list can render before its async data/geometry settles
    // (desktop too); mobile also swaps the purchase rail for the fixed dock.
    // Wait for scrollable space without leaving Back stuck on a shorter list.
    if(!groupStage&&from.name==='pdp'&&['catalog','deals','account'].includes(String(to.name))&&savedPosition.top>0){
      await nextTick();
      const targetId=to.name==='account'?'account-view':to.name==='catalog'?'catalog-view':'deals-view';
      let stableFrames=0,lastHeight=0;
      for(let frame=0;frame<64;frame++){
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        if(router.currentRoute.value.fullPath!==to.fullPath)return false;
        const height=document.documentElement.scrollHeight;
        const ready=!!document.getElementById(targetId)&&height-window.innerHeight>=savedPosition.top-1
          &&document.fonts.status==='loaded';
        stableFrames=ready&&height===lastHeight?stableFrames+1:0;
        lastHeight=height;
        // Font metrics, responsive rail reservation and async account data can
        // move the anchor after the first usable height. Restore only after
        // the destination geometry has settled for several consecutive frames.
        if(stableFrames>=8)break;
      }
      return {...savedPosition,behavior:'instant'};
    }
    return savedPosition;
  }
  const resumeTop=resumeBrowseScroll(browseOrigin.value,from,to);
  if(resumeTop!==null)return {top:resumeTop,left:0,behavior:'instant'};
  if(to.name==='cart'&&to.hash===groupCartEntryHash){
    await nextTick();
    if(router.currentRoute.value.fullPath!==to.fullPath)return false;
    const target=document.getElementById(groupCartEntryHash.slice(1));
    if(target)return {el:target,top:Number.parseFloat(getComputedStyle(target).scrollMarginTop)||0,behavior:'instant'};
  }
  if(groupStage&&to.name==='group-orders'&&['#v2-group-create','#v2-group-join'].includes(to.hash)){
    await nextTick();
    if(router.currentRoute.value.fullPath!==to.fullPath)return false;
    const target=document.getElementById(to.hash.slice(1));
    if(target)return {el:target,top:Number.parseFloat(getComputedStyle(target).scrollMarginTop)||0,behavior:'instant'};
  }
  if((to.name==='stage-community'||to.name==='partner-market')&&['#v2-office-shops','#v2-office-board','#rao-vat'].includes(to.hash)){
    await nextTick();
    const target=document.getElementById(to.hash.slice(1));
    if(target && router.currentRoute.value.fullPath===to.fullPath) return {el:target,top:to.hash==='#rao-vat'?90:130,behavior:'instant'};
  }
  if(to.name==='deals'&&(to.hash==='#deals-vouchers'||(!groupStage&&['#deals-hot-shelf','#deals-partner-vouchers'].includes(to.hash)))){
    // Only V1 has the asynchronous deals grid above the voucher shelf.
    if(!groupStage){await loadProducts();if(to.hash==='#deals-partner-vouchers')await loadPartnerVouchers();}
    await nextTick();
    if(router.currentRoute.value.fullPath!==to.fullPath)return false;
    const target=document.getElementById(to.hash.slice(1))??document.getElementById('deals-vouchers');
    if(target){
      // The V1 mobile dock can jump here from any page; put keyboard and
      // assistive-technology focus on the destination after async data loads.
      if(!groupStage&&window.matchMedia('(max-width: 767px)').matches)
        target.querySelector<HTMLElement>('h2,h3')?.focus({preventScroll:true});
      return {el:target,top:Number.parseFloat(getComputedStyle(target).scrollMarginTop)||0,behavior:'instant'};
    }
  }
  // Legacy direct links keep addressing their original settings section.
  // The combined V1 workspace must not make the inbox/address shortcut
  // leave its target below the fold. Browser Back is handled above.
  if(__STOREFRONT_DESIGN__==='v1' && to.name==='account' &&
    typeof to.query.tab==='string' && ['addresses','payments','notifications'].includes(to.query.tab)){
    await nextTick();
    // Wait for the grouped workspace and the loading panels above the
    // linked target. Scrolling sooner clamps to the shorter loading page.
    // Bound the wait so a slow/offline read never blocks navigation.
    let linkedTarget:HTMLElement|null=null;
    for(let frame=0;frame<64;frame++){
      if(router.currentRoute.value.fullPath!==to.fullPath)return false;
      const target=document.getElementById('account-settings-'+to.query.tab);
      if(target?.getBoundingClientRect().height){
        linkedTarget=target;
        const pendingAbove=Array.from(target.parentElement?.querySelectorAll('.v1-settings-item[aria-busy="true"]')??[])
          .some(panel=>panel!==target&&Boolean(panel.compareDocumentPosition(target)&Node.DOCUMENT_POSITION_FOLLOWING));
        if(!pendingAbove&&document.fonts.status!=='loading'){
          await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
          if(router.currentRoute.value.fullPath!==to.fullPath)return false;
          return {el:target,top:Number.parseFloat(getComputedStyle(target).scrollMarginTop)||0,behavior:'instant'};
        }
      }
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
    if(linkedTarget?.isConnected && router.currentRoute.value.fullPath===to.fullPath)
      return {el:linkedTarget,top:Number.parseFloat(getComputedStyle(linkedTarget).scrollMarginTop)||0,behavior:'instant'};
  }
  if(to.name!==from.name||(to.name==='pdp'&&to.query.id!==from.query.id)||(__STOREFRONT_DESIGN__==='v1'&&to.name==='account'&&to.query.tab!==from.query.tab&&window.matchMedia('(max-width: 767px)').matches))return {top:0,left:0};
  return false;
};
const routeBase = import.meta.env.BASE_URL.startsWith("/__storefront/") ? "/" : import.meta.env.BASE_URL;
export const router = createRouter({ history: createWebHistory(routeBase),
  scrollBehavior,
  routes: [
  { name: 'storefront', path: '/', component: HomePage },
  { name: 'account', path: '/account', component: AccountPage },
  { name: 'cart', path: '/cart', component: CartPage },
  { name: 'group-order', path: '/group-order/:code', component: GroupOrderPage },
  { path: '/group-start', redirect: groupStage ? { name: 'group-orders' } : { name: 'cart', hash: groupCartEntryHash } },
  { name: 'group-orders', path: '/group-orders', component: GroupOrdersPage },
  { name: 'checkout', path: '/checkout', component: CheckoutPage },
  { name: 'orders', path: '/orders', component: OrdersPage },
  { name: 'login', path: '/login', component: LoginPage },
  { name: 'register', path: '/register', component: LoginPage },
  { name: 'deals', path: '/deals', component: DealsPage },
  ...((__STOREFRONT_DESIGN__ !== 'v2' || import.meta.env.VITE_PREVIEW_PREPAID_V2 === '1') ? [{
    name: 'prepaid', path: '/prepaid', component: () => import('../pages/PrepaidCardsPage.vue'),
  }] : []),
  ...(__STOREFRONT_DESIGN__ === 'v1' ? [{name:'prepaid-wallet',path:'/account/prepaid',component:()=>import('../pages/PrepaidCardsPage.vue')}] : []),
  { name: 'combos', path: '/combos', redirect: to => ({
    name: 'catalog', query: { ...to.query, category: 'combo' },
  }) },
  { name: 'catalog', path: '/products', component: CatalogPage },
  { name: 'pdp', path: '/product', component: ProductDetailPage },
  ...(__STOREFRONT_DESIGN__ !== 'v2' ? [{
    name: 'seller', path: '/my-store',
    component: __STOREFRONT_DESIGN__ === 'v3' ? () => import('../design-v3/StageSellerConsole.vue')
      : () => import('../pages/SellerConsolePage.vue'),
  }] : []),
  ...(__STOREFRONT_DESIGN__ === 'v3' ? [
    { name: 'stage-classifieds', path: '/rao-vat', component: () => import('../design-v3/ClassifiedsStage.vue') },
  ] : []),
  ...(__STOREFRONT_DESIGN__ !== 'v1' ? [
    { name: 'stage-community', path: '/community', alias: '/partner-stores', component: () => import('@storefront-stage/OfficeStage.vue') },
    { name: 'stage-news', path: '/news', component: () => import('@storefront-stage/OfficeStage.vue') },
    { name: 'stage-not-found', path: '/:pathMatch(.*)*', component: () => import('@storefront-stage/NotFoundStage.vue') },
  ] : [
    { name: 'partner-market', path: '/partner-stores', alias: '/community', component: () => import('../pages/PartnerMarketPage.vue') },
    { name: 'classifieds', path: '/rao-vat', component: () => import('../pages/ClassifiedsPage.vue') },
    { name: 'not-found', path: '/:pathMatch(.*)*', component: () => import('../pages/NotFoundPage.vue') },
  ]),
] });

export function customerOnlyRoute(name: unknown) {
  return ['account','orders','group-order','seller','prepaid-wallet'].includes(String(name))
    || (__STOREFRONT_DESIGN__ === 'v2' && name==='checkout')
    || (!groupStage && name==='group-orders');
}
router.beforeEach(async to=>{
  if((__STOREFRONT_DESIGN__ !== 'v2' || import.meta.env.VITE_PREVIEW_PREPAID_V2 === '1') && to.name === 'storefront' && to.hash.startsWith('#nhan-the?')){
    const code = parsePrepaidGiftFragment(to.hash);
    if(code) return prepaidGiftPath(code)!;
  }
  if(fromV43 && (to.name==='storefront'||(to.name==='catalog'&&!Object.keys(to.query).length))){
    window.location.replace(to.name==='storefront'?'/':'/#san-pham');
    return false;
  }
  if(remote)await restoreSession();
  return remote&&customerOnlyRoute(to.name)&&!connected.value?{name:'login',query:{redirect:to.fullPath}}:true;
});

// The navigation guard alone does not run when an already-open page loses
// its server session. The layout also unmounts private views immediately.
if(!groupStage)watch(expiredSession,()=>{
  if(connected.value)return;
  const route=router.currentRoute.value;
  if(customerOnlyRoute(route.name)||route.name==='checkout')
    void router.replace({name:'login',query:{redirect:route.fullPath}});
});

// Display a lightweight progress line only when loading a route actually takes time.
export const routePending=ref(false);
let pendingRoute:string|undefined;
let progressTimer:ReturnType<typeof setTimeout>|undefined;
function finishRoute(path:string){if(pendingRoute!==path)return;clearTimeout(progressTimer);pendingRoute=undefined;routePending.value=false;}
router.beforeEach(to=>{
  clearTimeout(progressTimer);routePending.value=false;pendingRoute=to.fullPath;
  progressTimer=setTimeout(()=>{if(pendingRoute===to.fullPath)routePending.value=true;},160);
});
const accountTabTitles: Record<string, string> = {
  wishlist: 'Yêu thích',
  vouchers: 'Mã ưu đãi',
  addresses: 'Sổ địa chỉ',
  profile: 'Thông tin cá nhân',
  payments: 'Thanh toán',
  notifications: 'Thông báo',
  settings: 'Cài đặt',
};
export function resolveRouteTitle(to: Pick<RouteLocationNormalizedLoaded, 'name' | 'query'>): string {
  const name = String(to.name ?? '');
  if (name === 'storefront') return 'DOP Mart — Siêu thị ăn vặt văn phòng';
  if (name === 'catalog') return `${to.query.category === 'combo' ? 'Combo' : 'Sản phẩm'} — DOP Mart`;
  if (name === 'pdp') {
    const item = typeof to.query.id === 'string' ? products.find(p => p.id === to.query.id) : undefined;
    return `${item?.name || 'Chi tiết sản phẩm'} — DOP Mart`;
  }
  if (name === 'account') {
    const tabLabel = typeof to.query.tab === 'string' ? accountTabTitles[to.query.tab] : undefined;
    return `${tabLabel || 'Tài khoản'} — DOP Mart`;
  }
  if (name === 'login') return `${to.query.mode === 'register' ? 'Đăng ký' : 'Đăng nhập'} — DOP Mart`;
  const staticTitles: Record<string, string> = {
    deals: 'Ưu đãi',
    cart: 'Giỏ hàng',
    checkout: 'Thanh toán',
    'group-orders': 'Đặt hàng nhóm',
    'group-order': 'Phòng đặt nhóm',
    orders: 'Đơn hàng của tôi',
    register: 'Đăng ký',
    prepaid: 'Thẻ trả trước',
    'prepaid-wallet': 'Quản lý thẻ trả trước',
    'partner-market': 'Gian hàng liên kết',
    'stage-community': 'Gian hàng liên kết',
    seller: 'Gian hàng của tôi',
    classifieds: 'Rao vặt',
    'stage-classifieds': 'Rao vặt',
    'stage-news': 'DOP News',
    'not-found': 'Không tìm thấy trang',
    'stage-not-found': 'Không tìm thấy trang',
  };
  return `${staticTitles[name] || 'Siêu thị ăn vặt văn phòng'} — DOP Mart`;
}
router.afterEach((to,from,failure)=>{
  finishRoute(to.fullPath);
  if(!failure){
    browseOrigin.value=captureBrowseOrigin(browseOrigin.value,from,to,window.scrollY);
    if(typeof document!=='undefined')document.title=resolveRouteTitle(to);
  }
});
router.onError((_err,to)=>finishRoute(to.fullPath));
