import { createRouter, createWebHistory } from 'vue-router';
import {remote,connected} from '../services/customer';
const HomePage = () => import('../pages/HomePage.vue');
const AccountPage = () => import('../pages/AccountPage.vue');
const CartPage = () => import('../pages/CartPage.vue');
const CheckoutPage = () => import('../pages/CheckoutPage.vue');
const OrdersPage = () => import('../pages/OrdersPage.vue');
const LoginPage = () => import('../pages/LoginPage.vue');
const DealsPage = () => import('../pages/DealsPage.vue');
const CatalogPage = () => import('../pages/CatalogPage.vue');
const ProductDetailPage = () => import('../pages/ProductDetailPage.vue');
export const router = createRouter({ history: createWebHistory(), routes: [
  { name: 'storefront', path: '/', component: HomePage },
  { name: 'account', path: '/account', component: AccountPage },
  { name: 'cart', path: '/cart', component: CartPage },
  { name: 'checkout', path: '/checkout', component: CheckoutPage },
  { name: 'orders', path: '/orders', component: OrdersPage },
  { name: 'login', path: '/login', component: LoginPage },
  { name: 'deals', path: '/deals', component: DealsPage },
  { name: 'catalog', path: '/products', component: CatalogPage },
  { name: 'pdp', path: '/product', component: ProductDetailPage },
  { path: '/:pathMatch(.*)*', redirect: '/' },
] });

router.beforeEach(to=>remote&&['account','orders','checkout'].includes(String(to.name))&&!connected.value?{name:'login',query:{redirect:to.fullPath}}:true);
