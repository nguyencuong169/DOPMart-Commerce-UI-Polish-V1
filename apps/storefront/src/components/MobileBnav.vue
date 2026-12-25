<script setup lang="ts">
import { RouterLink, useRoute } from "vue-router";
import { computed, type Component } from "vue";
import {
  LayoutGrid,
  Gift,
  ShoppingCart,
  UsersRound,
  UserRound,
  Check,
  ChevronUp,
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
import { accountMenuOpen, setAccountMenuOpen } from "../stores/mobileUi";

const route = useRoute();
const isV1 = __STOREFRONT_DESIGN__ === "v1";
const isSignedIn = () => (remote ? connected.value : auth.signedIn);
const accountMenuAvailable = computed(
  () =>
    __STOREFRONT_DESIGN__ === "v1" &&
    ["account", "orders", "seller"].includes(String(route.name)),
);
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
          ? ["account", "orders", "seller", "login", "register"]
          : ["account", "orders", "login", "register"],
    },
  );
  return navigation;
});

function handleItemClick(item: NavigationItem) {
  if (isAccountMenu(item)) {
    setAccountMenuOpen(!accountMenuOpen.value);
    return;
  }
  if (item.to === "/cart") setShoppingMode("personal");
}
</script>

<template>
  <nav
    class="mobile-bnav mobile-bnav--flat"
    :class="{ 'mobile-bnav--group-active': hasActiveGroup }"
    aria-label="Điều hướng di động"
  >
    <component
      :is="isAccountMenu(item) ? 'button' : RouterLink"
      v-for="item in items"
      :key="item.to"
      :to="isAccountMenu(item) ? undefined : item.to"
      :type="isAccountMenu(item) ? 'button' : undefined"
      :aria-haspopup="isAccountMenu(item) ? 'dialog' : undefined"
      :aria-expanded="isAccountMenu(item) ? accountMenuOpen : undefined"
      :aria-controls="isAccountMenu(item) ? 'mobile-account-menu' : undefined"
      @click="handleItemClick(item)"
      class="bnav-item"
      :class="{
        active: item.names.includes(String(route.name)),
        'bnav-item--cart': item.to === '/cart',
      }"
      :aria-current="
        item.names.includes(String(route.name)) ? 'page' : undefined
      "
      :aria-label="isAccountMenu(item) ? 'Menu tài khoản' : item.ariaLabel"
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
          :size="20"
          :stroke-width="isV1 ? 2.4 : 2"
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
          v-if="isAccountMenu(item)"
          class="bnav-account-chevron"
          :size="12"
          aria-hidden="true"
        />{{
          item.to === "/account" && !isSignedIn() ? "Đăng nhập" : item.label
        }}</span
      >
    </component>
  </nav>
</template>

<style scoped>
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
