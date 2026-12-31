<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { LayoutDashboard, Package, Heart, MapPin, UserRound, Banknote, Settings, Bell, ChevronDown, ChevronRight, Ticket, UsersRound, Store, Gift, X } from '@lucide/vue';
import { remote } from '../../services/customer';
import { auth, showNotificationPreferences } from '../../stores/auth';
import { accountMenuOpen, setAccountMenuOpen } from '../../stores/mobileUi';
const v2=__STOREFRONT_DESIGN__ !== "v1";
const props=defineProps<{current:string;showNotificationPreferences?:boolean}>();
const nav=ref<HTMLElement|null>(null);
const shell=ref<HTMLElement|null>(null);
const mobile=ref(!v2 && typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
const route=useRoute();
let media:MediaQueryList|undefined;
function updateMobile(){
  if(!media)return;
  if(!media.matches)closeMenu();
  mobile.value=media.matches;
}
function closeMenu(){
  const dialog=shell.value;
  if(dialog instanceof HTMLDialogElement && dialog.open)dialog.close();
  setAccountMenuOpen(false);
}
function backdropClick(event:MouseEvent){
  if(!mobile.value || event.target!==shell.value || !shell.value)return;
  const r=shell.value.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeMenu();
}
watch(accountMenuOpen,async open=>{
  if(v2)return;
  await nextTick();
  const dialog=shell.value;
  if(mobile.value && dialog instanceof HTMLDialogElement){
    if(open && !dialog.open){dialog.showModal();dialog.scrollTop=0;}
    else if(!open && dialog.open)dialog.close();
  }
});
watch(()=>route.fullPath,closeMenu);
onMounted(()=>{
  if(v2)return;
  media=window.matchMedia('(max-width: 767px)');
  media.addEventListener('change',updateMobile);
  updateMobile();
});
onBeforeUnmount(()=>{media?.removeEventListener('change',updateMobile);if(!v2)closeMenu();});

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
 ...(__STOREFRONT_DESIGN__!=='v2'?[{key:'prepaid',label:'Thẻ trả trước',icon:Gift}]:[]),
 {key:'addresses',label:'Sổ địa chỉ',icon:MapPin},
 {key:'profile',label:'Thông tin cá nhân',icon:UserRound},
 {key:'payments',label:'Thanh toán',icon:Banknote},
 ...(!remote?[{key:'settings',label:'Cài đặt',icon:Settings}]:[])
]);
const settingsKeys=['profile','addresses','payments','notifications','settings'];
const activeKey=computed(()=>!v2&&settingsKeys.includes(props.current)?'profile':props.current);
const v1Links=computed(()=>links.value.filter(link=>!settingsKeys.includes(link.key)||link.key==='profile').map(link=>link.key==='profile'?{...link,label:'Hồ sơ & cài đặt',icon:Settings}:link));
const v1Groups = [
  {label:'Mua sắm',keys:['overview','orders','wishlist','vouchers','prepaid']},
  {label:'Tài khoản',keys:['profile']},
  {label:'Gian hàng',keys:['seller']},
];
const v1MobileGroups = [
  {label:'Mua sắm',keys:['orders','wishlist','vouchers','prepaid']},
  {label:'Tài khoản',keys:['overview','profile']},
  {label:'Tiện ích',keys:['seller']},
];
const navigation = computed(() => v2
  ? [{label:'',links:links.value}]
  : (mobile.value?v1MobileGroups:v1Groups).map(group=>({label:group.label,links:group.keys.flatMap(key=>v1Links.value.filter(link=>link.key===key))})).filter(group=>group.links.length));
</script>
<template>
  <component :is="mobile ? 'dialog' : 'aside'" ref="shell" class="customer26-sidebar"
    :id="mobile ? 'mobile-account-menu' : undefined"
    :aria-labelledby="mobile ? 'mobile-account-title' : undefined" @close="setAccountMenuOpen(false)" @click="backdropClick">
    <div v-if="mobile" class="account-sheet-head">
      <h2 id="mobile-account-title">Menu tài khoản</h2>
      <button type="button" aria-label="Đóng menu tài khoản" autofocus @click="closeMenu"><X :size="20" aria-hidden="true" /></button>
    </div>
    <div class="customer26-identity"><span class="customer26-avatar"><UserRound :size="24" aria-hidden="true"/></span><div><strong>{{auth.signedIn?(auth.profile.name||'Thành viên DOP Mart'):'Khách hàng DOP Mart'}}</strong><small>{{auth.signedIn?'Tài khoản của bạn':'Không gian mua sắm'}}</small></div></div>
    <button v-if="!v2 && !mobile" type="button" class="account-menu-toggle"
      aria-controls="account-sections" :aria-expanded="expanded" @click="expanded = !expanded">
      <UserRound :size="18" aria-hidden="true" /> Menu tài khoản
      <ChevronDown :size="18" aria-hidden="true" />
    </button>
    <section v-if="mobile && $slots.context" class="account-sheet-context" aria-label="Tác vụ màn hình">
      <h3>Tác vụ màn hình</h3>
      <div class="customer26-nav"><slot name="context" :close="closeMenu"/></div>
    </section>
    <nav id="account-sections" ref="nav" class="customer26-nav" aria-label="Điều hướng tài khoản">
      <template v-for="group in navigation" :key="group.label">
      <p v-if="group.label">{{ group.label }}</p>
      <RouterLink v-for="link in group.links" :key="link.key" :to="link.key==='orders'||link.key==='group-orders'||link.key==='seller'||link.key==='prepaid'?{name:link.key==='prepaid'&&!v2?'prepaid-wallet':link.key}:{name:'account',query:{tab:link.key}}" :aria-current="activeKey===link.key?'page':undefined" @click="mobile && closeMenu()"><component :is="link.icon" :size="19" aria-hidden="true"/><span>{{link.label}}</span><ChevronRight class="customer26-nav-arrow" :size="15" aria-hidden="true"/></RouterLink>
      </template>
    </nav>
    <div v-if="$slots.footer" class="customer26-sidebar-footer"><slot name="footer"/></div>
  </component>
</template>
