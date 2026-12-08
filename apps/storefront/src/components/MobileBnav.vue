<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import { Home, LayoutGrid, Gift, ShoppingCart, UserRound } from '@lucide/vue';
import { computed } from 'vue';
import { activeGroup, groupMenuVisible, groupCount, setShoppingMode } from '../stores/groupShopping';
import { UsersRound } from '@lucide/vue';
import { cartCount } from '../stores/commerce';
import { remote, connected } from '../services/customer';
import { auth } from '../stores/auth';
import { Check } from '@lucide/vue';
const route=useRoute();
const isSignedIn=()=>remote?connected.value:auth.signedIn;
const items=computed(()=>[{to:'/',label:'Trang chủ',icon:Home,names:['storefront']},{to:'/products',label:'Sản phẩm',icon:LayoutGrid,names:['catalog','pdp']},{to:'/deals',label:'Ưu đãi',icon:Gift,names:['deals']},{to:'/cart',label:groupMenuVisible.value?'Cá nhân':'Giỏ hàng',icon:ShoppingCart,names:['cart','checkout']},...(groupMenuVisible.value?[{to:activeGroup.value?'/group-order/'+encodeURIComponent(activeGroup.value.inviteCode):'/group-orders',label:activeGroup.value?'Giỏ nhóm':'Đơn nhóm',icon:UsersRound,names:['group-order','group-orders']}]:[]),{to:'/account',label:'Tài khoản',icon:UserRound,names:['account','orders','login']}]);
</script>
<template><nav class="mobile-bnav" aria-label="Điều hướng di động"><RouterLink v-for="item in items" :key="item.to" :to="item.to" @click="item.to==='/cart'&&setShoppingMode('personal')" class="bnav-item" :class="{active:item.names.includes(String(route.name))}" :aria-current="item.names.includes(String(route.name))?'page':undefined" :aria-label="item.to==='/cart'?`Giỏ hàng, ${cartCount} sản phẩm`:undefined"><span v-if="item.to==='/account'" class="bnav-account-icon" :class="{'is-signed-in':isSignedIn()}"><component :is="item.icon" :size="21" aria-hidden="true"/><Check v-if="isSignedIn()" :size="10" class="bnav-account-check" aria-hidden="true"/></span><component v-else :is="item.icon" :size="21" aria-hidden="true"/><span>{{item.to==='/account'&&!isSignedIn()?'Đăng nhập':item.label}}</span><span v-if="(item.to==='/cart' && cartCount)||(item.names.includes('group-order')&&groupCount)" class="bnav-badge show commerce233-count" :key="item.names.includes('group-order')?groupCount:cartCount" aria-hidden="true">{{item.names.includes('group-order')?(groupCount>99?'99+':groupCount):(cartCount>99?'99+':cartCount)}}</span></RouterLink></nav></template>

<style scoped>
.bnav-account-icon{position:relative;display:inline-flex;align-items:center;justify-content:center}
.bnav-account-check{position:absolute;right:-5px;bottom:-3px;padding:1px;border-radius:50%;background:var(--commerce-action);color:var(--commerce-paper);box-sizing:content-box}
.bnav-account-icon.is-signed-in{color:var(--commerce-action)}
</style>
