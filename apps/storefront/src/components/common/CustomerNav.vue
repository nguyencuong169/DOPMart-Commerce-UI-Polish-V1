<script setup lang="ts">
import { computed, ref, watch, onMounted, nextTick } from 'vue';
import { RouterLink } from 'vue-router';
import { LayoutDashboard, Package, Heart, MapPin, UserRound, Banknote, Settings, Bell, ChevronDown, ChevronRight, Ticket, UsersRound, Store } from '@lucide/vue';
import { remote } from '../../services/customer';
import { auth, showNotificationPreferences } from '../../stores/auth';
const v2=__STOREFRONT_DESIGN__ !== "v1";
const props=defineProps<{current:string;showNotificationPreferences?:boolean}>();
const nav=ref<HTMLElement|null>(null);
async function revealCurrent(){
  await nextTick();
  const box=nav.value, active=box?.querySelector<HTMLElement>('[aria-current="page"]');
  if(box&&active&&box.scrollWidth>box.clientWidth){
    const left=active.getBoundingClientRect().left-box.getBoundingClientRect().left+box.scrollLeft;
    if(left<box.scrollLeft||left+active.offsetWidth>box.scrollLeft+box.clientWidth)box.scrollLeft=Math.max(0,left-(box.clientWidth-active.offsetWidth)/2);
  }
}
const expanded = ref(false);
watch(() => props.current, () => { expanded.value = false; });
onMounted(revealCurrent);
watch(()=>props.current,revealCurrent);
const links=computed(()=>[
 {key:'overview',label:'Tổng quan',icon:LayoutDashboard},
 {key:'orders',label:'Đơn hàng',icon:Package},
 ...(v2?[{key:'group-orders',label:'Đơn nhóm',icon:UsersRound}]:[]),
 ...(__STOREFRONT_DESIGN__!=='v2'?[{key:'seller',label:'Gian hàng của tôi',icon:Store}]:[]),
 ...((v2 ? props.showNotificationPreferences : showNotificationPreferences.value) ? [{key:'notifications',label:'Thông báo',icon:Bell}]:[]),
 {key:'wishlist',label:'Yêu thích',icon:Heart},
 {key:'vouchers',label:'Mã ưu đãi',icon:Ticket},
 {key:'addresses',label:'Sổ địa chỉ',icon:MapPin},
 {key:'profile',label:'Thông tin cá nhân',icon:UserRound},
 {key:'payments',label:'Thanh toán',icon:Banknote},
 ...(!remote?[{key:'settings',label:'Cài đặt',icon:Settings}]:[])
]);
</script>
<template>
  <aside class="customer26-sidebar">
    <div class="customer26-identity"><span class="customer26-avatar"><UserRound :size="24" aria-hidden="true"/></span><div><strong>{{auth.signedIn?(auth.profile.name||'Thành viên DOP Mart'):'Khách hàng DOP Mart'}}</strong><small>{{auth.signedIn?'Tài khoản của bạn':'Không gian mua sắm'}}</small></div></div>
    <button v-if="!v2" type="button" class="account-menu-toggle"
      aria-controls="account-sections" :aria-expanded="expanded" @click="expanded = !expanded">
      <UserRound :size="18" aria-hidden="true" /> Menu tài khoản
      <ChevronDown :size="18" aria-hidden="true" />
    </button>
    <nav id="account-sections" ref="nav" class="customer26-nav" aria-label="Điều hướng tài khoản">
      <RouterLink v-for="link in links" :key="link.key" :to="link.key==='orders'||link.key==='group-orders'||link.key==='seller'?{name:link.key}:{name:'account',query:{tab:link.key}}" :aria-current="props.current===link.key?'page':undefined"><component :is="link.icon" :size="19" aria-hidden="true"/><span>{{link.label}}</span><ChevronRight class="customer26-nav-arrow" :size="15" aria-hidden="true"/></RouterLink>
    </nav>
    <div v-if="$slots.footer" class="customer26-sidebar-footer"><slot name="footer"/></div>
  </aside>
</template>
