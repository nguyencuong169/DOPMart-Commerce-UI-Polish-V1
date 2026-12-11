import { createRouter, createWebHistory } from 'vue-router';
import { ref } from 'vue';
import {remote,connected,restoreSession} from '../services/customer';
import {browseOrigin} from '../stores/shoppingJourney';
import {captureBrowseOrigin,resumeBrowseScroll} from '../utils/shoppingJourney';
const HomePage = () => import('../pages/HomePage.vue');
const ShopCatalogPage = () => import('../pages/ShopCatalogPage.vue');
const AccountPage = () => import('../pages/AccountPage.vue');
const CartPage = () => import('../pages/CartPage.vue');
const CheckoutPage = () => import('../pages/CheckoutPage.vue');
const OrdersPage = () => import('../pages/OrdersPage.vue');
const LoginPage = () => import('../pages/LoginPage.vue');
const DealsPage = () => import('../pages/DealsPage.vue');
const ProductDetailPage = () => import('../pages/ProductDetailPage.vue');
const GroupOrderPage = () => import('../pages/GroupOrderPage.vue');
export const router = createRouter({ history: createWebHistory(),
  scrollBehavior(to,from,savedPosition){
    if(savedPosition)return savedPosition;
    if(to.name==='cart'&&to.hash==='#cart-group-order'){
      document.getElementById('cart-group-order')?.scrollIntoView({block:'start'});
      return false;
    }
    if(to.name==='storefront'&&to.hash==='#about-dop')return {el:to.hash,top:16};
    const resumeTop=resumeBrowseScroll(browseOrigin.value,from,to);
    if(resumeTop!==null)return {top:resumeTop,left:0,behavior:'instant'};
    if(to.name!==from.name||(to.name==='pdp'&&to.query.id!==from.query.id))return {top:0,left:0};
    return false;
  },
  routes: [
  { name: 'storefront', path: '/', component: HomePage },
  { name: 'account', path: '/account', component: AccountPage },
  { name: 'cart', path: '/cart', component: CartPage },
  { name: 'group-order', path: '/group-order/:code', component: GroupOrderPage },
  { name: 'checkout', path: '/checkout', component: CheckoutPage },
  { name: 'orders', path: '/orders', component: OrdersPage },
  { name: 'login', path: '/login', component: LoginPage },
  { name: 'deals', path: '/deals', component: DealsPage },
  { name: 'catalog', path: '/products', component: ShopCatalogPage },
  { name: 'pdp', path: '/product', component: ProductDetailPage },
  { path: '/:pathMatch(.*)*', redirect: '/' },
] });

router.beforeEach(async to=>{
  if(to.name==='storefront'&&Object.keys(to.query).some(key=>['category','q','quick','brand','maxPrice','inStock','sort','page','gallery','galleryPage'].includes(key))){
    return {name:'catalog',query:to.query,replace:true};
  }
  if(remote)await restoreSession();
  return remote&&['account','orders','checkout','group-order'].includes(String(to.name))&&!connected.value?{name:'login',query:{redirect:to.fullPath}}:true;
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
router.afterEach((to,from,failure)=>{
  finishRoute(to.fullPath);
  if(!failure)browseOrigin.value=captureBrowseOrigin(browseOrigin.value,from,to,window.scrollY);
});
router.onError((_err,to)=>finishRoute(to.fullPath));
