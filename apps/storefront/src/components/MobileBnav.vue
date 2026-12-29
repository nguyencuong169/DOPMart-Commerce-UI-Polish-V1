<script setup lang="ts">
import { RouterLink, useRoute, useRouter } from "vue-router";
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick, type Component } from "vue";
import {
  LayoutGrid,
  Gift,
  ShoppingCart,
  UsersRound,
  UserRound,
  Check,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Ticket,
  Store,
  Tag,
  X, Link, Copy, Clock3, UserRoundMinus, CircleX,
} from "@lucide/vue";
import { cartCount } from "../stores/commerce";
import {
  activeGroup,
  groupCount,
  groupMenuVisible,
  setShoppingMode,
} from "../stores/groupShopping";
import { remote, connected } from "../services/customer";
import { auth } from "../stores/auth";
import { availablePartnerVouchers, dealsState, loadPartnerVouchers } from "../stores/deals";
import { accountMenuOpen, setAccountMenuOpen, groupDock, type GroupDockAction } from "../stores/mobileUi";
import CustomerNav from "./common/CustomerNav.vue";

const route = useRoute();
const router = useRouter();
const isV1 = __STOREFRONT_DESIGN__ === "v1";
const isSignedIn = () => (remote ? connected.value : auth.signedIn);
const accountMenuAvailable = computed(() => isV1 && isSignedIn());
const authDock = computed(() => isV1 && ['login','register'].includes(String(route.name)));
const accountWorkspace = computed(() => ["account", "orders", "seller"].includes(String(route.name)));
const mobileViewport = ref(typeof window !== "undefined" && window.matchMedia("(max-width:767px)").matches);
const isAccountMenu = (item: NavigationItem) =>
  accountMenuAvailable.value && item.to === "/account";
const hasActiveGroup = computed(
  () => groupMenuVisible.value && !!activeGroup.value,
);

type NavigationItem = {
  to: string;
  label: string;
  icon: Component;
  names: string[];
  ariaLabel?: string;
  count?: number;
};

const items = computed<NavigationItem[]>(() => {
  const activeGroupVisible = hasActiveGroup.value;
  const navigation: NavigationItem[] = [
    {
      to: "/products",
      label: "Sản phẩm",
      icon: LayoutGrid,
      names: ["catalog", "pdp"],
    },
    {
      to: "/cart",
      label: activeGroupVisible ? "Cá nhân" : "Giỏ hàng",
      icon: ShoppingCart,
      names: ["cart", "checkout"],
      ariaLabel: `${activeGroupVisible ? "Giỏ cá nhân" : "Giỏ hàng"}, ${cartCount.value} sản phẩm`,
      count: cartCount.value,
    },
  ];

  if (activeGroupVisible && activeGroup.value) {
    navigation.push({
      to: `/group-order/${encodeURIComponent(activeGroup.value.inviteCode)}`,
      label: "Giỏ nhóm",
      icon: UsersRound,
      names: ["group-order", "group-orders"],
      ariaLabel: `Giỏ nhóm, ${groupCount.value} sản phẩm`,
      count: groupCount.value,
    });
  }

  navigation.push(
    { to: "/deals", label: "Ưu đãi", icon: Gift, names: ["deals"] },
    {
      to: "/account",
      label: "Tài khoản",
      icon: UserRound,
      names:
        __STOREFRONT_DESIGN__ === "v1"
          ? ["account", "orders", "seller", "prepaid", "login", "register"]
          : ["account", "orders", "login", "register"],
    },
  );
  return navigation;
});

// V1 submenu triggers open on the first tap from any route.
const dealsMenu = ref<HTMLDialogElement|null>(null);
const dealsMenuOpen = ref(false);
const isDealsMenu = (item: NavigationItem) => isV1 && item.to === "/deals";
const groupMenu=ref<HTMLDialogElement|null>(null), groupMenuOpen=ref(false), showRemoveMembers=ref(false);
const groupContext=computed(()=>isV1&&route.name==='group-order'&&groupDock.value?.code===String(route.params.code||'')?groupDock.value:null);
const isGroupMenu=(item:NavigationItem)=>!!groupContext.value && item.names.includes('group-order');
const groupActions=computed(()=>groupContext.value?.actions.filter(a=>!a.id.startsWith('remove:'))??[]);
const removeActions=computed(()=>groupContext.value?.actions.filter(a=>a.id.startsWith('remove:'))??[]);
const groupActionIcons:Record<string,Component>={invite:Link,copy:Copy,extend:Clock3,exit:CircleX};
function closeGroupMenu(){if(groupMenu.value?.open)groupMenu.value.close();groupMenuOpen.value=false;showRemoveMembers.value=false;}
function toggleGroupMenu(){
  if(groupMenuOpen.value){closeGroupMenu();return;}
  if(!groupContext.value||!groupMenu.value||!mobileViewport.value)return;
  closeDealsMenu();setAccountMenuOpen(false);groupMenuOpen.value=true;groupMenu.value.showModal();
}
function groupBackdrop(event:MouseEvent){const d=groupMenu.value;if(!d||event.target!==d)return;const r=d.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeGroupMenu();}
function runGroupAction(action:GroupDockAction){
  const current=groupContext.value?.actions.find(a=>a.id===action.id);
  if(!current||current.disabled)return;closeGroupMenu();void nextTick(current.run);
}
watch(()=>groupContext.value?[groupContext.value.code,groupContext.value.roomId,groupContext.value.session].join(':'):'',closeGroupMenu);
const isContextMenu = (item: NavigationItem) => isAccountMenu(item) || isDealsMenu(item) || isGroupMenu(item);
const selectedIndex = computed(() => items.value.findIndex(item =>
  groupMenuOpen.value ? isGroupMenu(item) :
  dealsMenuOpen.value ? isDealsMenu(item) :
  accountMenuOpen.value ? isAccountMenu(item) :
  item.names.includes(String(route.name)) || (route.name === "storefront" && item.to === "/products")
));
const dealSections = computed(() => [
  {hash:'#deals-hot-shelf',label:'Món giảm giá',icon:Tag},
  {hash:'#deals-vouchers',label:'Voucher DOP Mart',icon:Ticket,issuer:'dop'},
  ...(availablePartnerVouchers().length||dealsState.partnerError ? [{hash:'#deals-partner-vouchers',label:'Voucher gian hàng liên kết',icon:Store,issuer:'partner'}] : []),
]);
function closeDealsMenu(){
  if(dealsMenu.value?.open)dealsMenu.value.close();
  dealsMenuOpen.value=false;
}
function toggleDealsMenu(){
  if(dealsMenuOpen.value){closeDealsMenu();return;}
  if(dealsMenu.value && window.matchMedia('(max-width:767px)').matches){
    closeGroupMenu();setAccountMenuOpen(false);
    dealsMenuOpen.value=true;dealsMenu.value.showModal();
    if(route.name !== "deals") void loadPartnerVouchers();
  }
}
function dealsBackdrop(event:MouseEvent){
  const dialog=dealsMenu.value;
  if(!dialog||event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDealsMenu();
}
async function jumpDeals(hash:string){
  closeDealsMenu();
  if(route.name!=='deals'){await router.push({name:'deals',hash});return;}
  if(route.hash!==hash)await router.push({path:route.path,query:route.query,hash});
  await nextTick();
  if(route.name!=='deals')return;
  if(!hash){window.scrollTo({top:0,behavior:'instant'});return;}
  const target=document.getElementById(hash.slice(1));
  target?.querySelector<HTMLElement>('h2,h3')?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start',behavior:'instant'});
}
let media:MediaQueryList|undefined;
const onResize=()=>{mobileViewport.value=!!media?.matches;if(!media?.matches){closeDealsMenu();closeGroupMenu();}};
onMounted(()=>{if(isV1){media=window.matchMedia('(max-width:767px)');media.addEventListener('change',onResize);}});
onBeforeUnmount(()=>{media?.removeEventListener('change',onResize);closeDealsMenu();closeGroupMenu();});
watch(()=>route.fullPath,()=>{closeDealsMenu();closeGroupMenu();});
watch(accountMenuAvailable, available => { if (!available) setAccountMenuOpen(false); });

function handleItemClick(item: NavigationItem) {
  if (isGroupMenu(item)) { toggleGroupMenu(); return; }
  if (isDealsMenu(item)) { toggleDealsMenu(); return; }
  if (isAccountMenu(item)) {
    closeDealsMenu();closeGroupMenu();
    setAccountMenuOpen(!accountMenuOpen.value);
    return;
  }
  if (item.to === "/cart") setShoppingMode("personal");
}
</script>

<template>
  <nav
    class="mobile-bnav mobile-bnav--flat"
    :class="{ 'mobile-bnav--group-active': hasActiveGroup, 'mobile-bnav--auth': authDock }"
    aria-label="Điều hướng di động"
  >
    <span v-if="isV1" class="bnav-active-track" :class="{ 'is-hidden': selectedIndex < 0 }"
      :style="{ '--bnav-index': Math.max(0, selectedIndex) }" aria-hidden="true"><span /></span>
    <component
      :is="isContextMenu(item) ? 'button' : RouterLink"
      v-for="(item, index) in items"
      :key="item.to"
      :to="isContextMenu(item) ? undefined : item.to"
      :type="isContextMenu(item) ? 'button' : undefined"
      :aria-haspopup="isContextMenu(item) ? 'dialog' : undefined"
      :aria-expanded="isGroupMenu(item) ? groupMenuOpen : isDealsMenu(item) ? dealsMenuOpen : isAccountMenu(item) ? accountMenuOpen : undefined"
      :aria-controls="isGroupMenu(item) ? 'mobile-group-menu' : isDealsMenu(item) ? 'mobile-deals-menu' : isAccountMenu(item) ? 'mobile-account-menu' : undefined"
      @click="handleItemClick(item)"
      class="bnav-item"
      :class="{
        active: item.names.includes(String(route.name)),
        'bnav-item--selected': isV1 && index === selectedIndex,
        'bnav-item--cart': item.to === '/cart',
      }"
      :aria-current="
        item.names.includes(String(route.name)) ? 'page' : undefined
      "
      :aria-label="isGroupMenu(item) ? 'Menu đặt hàng nhóm' : isDealsMenu(item) ? 'Menu ưu đãi' : isAccountMenu(item) ? 'Menu tài khoản' : item.ariaLabel || (isV1 ? (item.to === '/account' && !isSignedIn() ? 'Đăng nhập' : item.label) : undefined)"
    >
      <span
        class="bnav-icon-wrap"
        :class="{
          'bnav-account-icon': item.to === '/account',
          'is-signed-in': item.to === '/account' && isSignedIn(),
        }"
      >
        <component
          :is="item.icon"
          :size="isV1 ? 24 : 20"
          :stroke-width="isV1 ? 2.2 : 2"
          aria-hidden="true"
        />
        <span
          v-if="item.count"
          class="bnav-badge show commerce233-count"
          :key="`${item.to}:${item.count}`"
          aria-hidden="true"
          >{{ item.count > 99 ? "99+" : item.count }}</span
        >
        <Check
          v-if="item.to === '/account' && isSignedIn()"
          :size="9"
          class="bnav-account-check"
          aria-hidden="true"
        />
      </span>
      <span class="bnav-label"
        ><ChevronUp
          v-if="isContextMenu(item)"
          class="bnav-account-chevron"
          :size="12"
          aria-hidden="true"
        />{{
          item.to === "/account" && !isSignedIn() ? "Đăng nhập" : item.label
        }}</span
      >
    </component>
    <dialog v-if="isV1" ref="dealsMenu" id="mobile-deals-menu" class="mobile-context-sheet"
      aria-labelledby="mobile-deals-title" @close="dealsMenuOpen=false" @click="dealsBackdrop">
      <div class="account-sheet-head">
        <h2 id="mobile-deals-title">Ưu đãi</h2>
        <button type="button" aria-label="Đóng menu ưu đãi" autofocus @click="closeDealsMenu"><X :size="20" aria-hidden="true"/></button>
      </div>
      <div class="customer26-nav">
        <a :href="router.resolve({name:'deals'}).href" :aria-current="route.name === 'deals' && !route.hash ? 'page' : undefined" @click.prevent="jumpDeals('')"><Gift :size="19" aria-hidden="true"/><span>Tất cả ưu đãi</span><ChevronRight :size="15" aria-hidden="true"/></a>
        <a v-for="item in dealSections" :key="item.hash" :href="router.resolve({name:'deals',hash:item.hash}).href" :aria-current="route.name === 'deals' && route.hash === item.hash ? 'page' : undefined" :data-voucher-issuer="item.issuer" @click.prevent="jumpDeals(item.hash)">
          <component :is="item.icon" :size="19" aria-hidden="true"/><span>{{item.label}}</span><ChevronRight :size="15" aria-hidden="true"/>
        </a>
        <RouterLink to="/prepaid" @click="closeDealsMenu"><Gift :size="19" aria-hidden="true"/><span>DOP Gift</span><ChevronRight :size="15" aria-hidden="true"/></RouterLink>
      </div>
    </dialog>
    <dialog v-if="isV1" ref="groupMenu" id="mobile-group-menu" class="mobile-context-sheet" aria-labelledby="mobile-group-title" @close="groupMenuOpen=false;showRemoveMembers=false" @click="groupBackdrop">
      <div class="account-sheet-head"><h2 id="mobile-group-title">Đặt hàng nhóm</h2><button type="button" aria-label="Đóng menu đặt hàng nhóm" autofocus @click="closeGroupMenu"><X :size="20" aria-hidden="true"/></button></div>
      <div class="customer26-nav">
        <template v-for="action in groupActions" :key="action.id">
          <button v-if="action.id==='exit'&&removeActions.length" type="button" class="group-dock-action" :aria-expanded="showRemoveMembers" aria-controls="mobile-group-remove-members" @click="showRemoveMembers=!showRemoveMembers"><UserRoundMinus :size="19" aria-hidden="true"/><span>Xóa thành viên</span><ChevronDown :size="15" aria-hidden="true"/></button>
          <div v-if="action.id==='exit'&&removeActions.length" v-show="showRemoveMembers" id="mobile-group-remove-members" class="group-dock-members">
            <button v-for="member in removeActions" :key="member.id" type="button" class="group-dock-action" :disabled="member.disabled" @click="runGroupAction(member)"><UserRoundMinus :size="17" aria-hidden="true"/><span>{{member.label}}</span><ChevronRight :size="15" aria-hidden="true"/></button>
          </div>
          <button type="button" class="group-dock-action" :disabled="action.disabled" @click="runGroupAction(action)"><component :is="groupActionIcons[action.id]" :size="19" aria-hidden="true"/><span>{{action.label}}</span><ChevronRight :size="15" aria-hidden="true"/></button>
        </template>
      </div>
    </dialog>
    <CustomerNav v-if="isV1 && mobileViewport && accountMenuAvailable && !accountWorkspace"
      :current="route.name === 'prepaid' ? 'prepaid' : ''" />
  </nav>
</template>

<style scoped>
.group-dock-action { display:flex; align-items:center; width:100%; min-height:48px; gap:8px; text-align:start; background:var(--commerce-paper); color:var(--commerce-ink); cursor:pointer; font:inherit; font-weight:600; }
.group-dock-action > span { flex:1; }
.group-dock-action:disabled { color:var(--commerce-muted); cursor:not-allowed; }
.group-dock-members { display:grid; gap:4px; padding-inline-start:12px; }

/* Flat, uniform 5-tab mobile bottom navigation (zero raised button or glow) */
.mobile-bnav.mobile-bnav--group-active {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.bnav-icon-wrap {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 28px;
  border-radius: 9999px;
  background: transparent;
  transition:
    background-color 160ms ease,
    color 160ms ease,
    transform 160ms ease;
}

.bnav-item.active .bnav-icon-wrap {
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
}

.bnav-account-check {
  position: absolute;
  right: 6px;
  bottom: -1px;
  padding: 1.5px;
  border-radius: 50%;
  border: 1.5px solid var(--commerce-paper);
  background: var(--commerce-action);
  color: var(--commerce-paper);
  box-sizing: content-box;
  transition:
    background-color 160ms ease,
    color 160ms ease;
}

.bnav-account-icon.is-signed-in {
  color: var(--commerce-action);
}

.bnav-label {
  position: relative;
  z-index: 2;
  display: block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
  transition: color 160ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .bnav-icon-wrap,
  .bnav-label,
  .bnav-account-check {
    transition: none;
  }
}
</style>
