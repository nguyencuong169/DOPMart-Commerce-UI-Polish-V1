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
import { RouterView } from "vue-router";
</script>
<template>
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
</template>
