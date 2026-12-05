<script setup lang="ts">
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
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { activeHeroTheme } from "../stores/home";
const route=useRoute();
const isHome=computed(()=>route.name==='storefront');
const scrolled=ref(false);
function updateScroll(){scrolled.value=window.scrollY>24;}
onMounted(()=>{updateScroll();window.addEventListener('scroll',updateScroll,{passive:true});});
onUnmounted(()=>window.removeEventListener('scroll',updateScroll));
watch(()=>route.name,updateScroll,{flush:'post'});

</script>
<template>
<div class="storefront-layout" :data-home-theme="isHome ? activeHeroTheme : undefined" :data-header-mode="isHome && !scrolled ? 'campaign' : 'standard'">
<TopStrip />
<SiteHeader />
<DrawerBackdrop />
<MobileDrawer />
<RouterView />
<SiteFooter />
<MobileBnav />
<DetailModal />
<CartModal />
<WishlistModal />
<CollectionModal />
<AccountModal />
<Toast />
</div>
</template>
