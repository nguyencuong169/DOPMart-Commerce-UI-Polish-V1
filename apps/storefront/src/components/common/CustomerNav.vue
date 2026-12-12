<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { LayoutDashboard, Package, Heart, MapPin, UserRound, Banknote, Settings, Bell, ChevronRight, Ticket } from '@lucide/vue';
import { remote } from '../../services/customer';
import { auth } from '../../stores/auth';
const props=defineProps<{current:string}>();
const expanded = ref(false);
watch(() => props.current, () => { expanded.value = false; });
const links=computed(()=>[
 {key:'overview',label:'Tổng quan',icon:LayoutDashboard},
 {key:'orders',label:'Đơn hàng',icon:Package},
 {key:'wishlist',label:'Yêu thích',icon:Heart},
 {key:'vouchers',label:'Mã ưu đãi',icon:Ticket},
 {key:'addresses',label:'Sổ địa chỉ',icon:MapPin},
 {key:'profile',label:'Thông tin cá nhân',icon:UserRound},
 {key:'payments',label:'Thanh toán',icon:Banknote},
 ...(!remote?[{key:'settings',label:'Cài đặt',icon:Settings},{key:'notifications',label:'Thông báo',icon:Bell}]:[])
]);
</script>
<template>
  <aside class="customer26-sidebar">
    <div class="customer26-identity"><span class="customer26-avatar"><UserRound :size="24" aria-hidden="true"/></span><div><strong>{{auth.signedIn?(auth.profile.name||'Thành viên DOP Mart'):'Khách hàng DOP Mart'}}</strong><small>{{auth.signedIn?'Tài khoản của bạn':'Không gian mua sắm'}}</small></div></div>
    <button type="button" class="account-switch" aria-controls="account-links" :aria-expanded="expanded" @click="expanded = !expanded">
      <LayoutDashboard :size="18" aria-hidden="true"/> Menu tài khoản
      <ChevronRight :size="16" aria-hidden="true"/>
    </button>
    <nav id="account-links" :class="{expanded}" class="customer26-nav" aria-label="Điều hướng tài khoản">
      <RouterLink v-for="link in links" :key="link.key" :to="link.key==='orders'?'/orders':{name:'account',query:{tab:link.key}}" :aria-current="props.current===link.key?'page':undefined"><component :is="link.icon" :size="19" aria-hidden="true"/><span>{{link.label}}</span><ChevronRight class="customer26-nav-arrow" :size="15" aria-hidden="true"/></RouterLink>
    </nav>
  </aside>
</template>
