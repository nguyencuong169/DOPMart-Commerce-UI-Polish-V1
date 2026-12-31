<script setup lang="ts">
import { groupStageEntry, groupCartEntry } from "../utils/groupLifecycle";
import { computed, onMounted, onBeforeUnmount, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import {
  ChevronDown,
  ChevronUp,
  Clock3,
  Truck,
} from "@lucide/vue";
import { categories } from "../stores/catalog";
import { useStorefrontSwitch } from "../composables/useStorefrontSwitch";

// Same names, order and ids as the header and drawer. "Ưu đãi" has its own link under Mua sắm.
const shopCategories = computed(() =>
  [...categories]
    .filter((c) => c.id !== "sale")
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
);
// Keep the same routes and category order in the desktop columns and tablet disclosure.
const footerMenus = computed(() => [
  { key: "categories", label: "Danh mục", links: shopCategories.value.map(category => ({
    label: category.name, to: `/products?category=${encodeURIComponent(category.id)}`,
  })) },
  { key: "shop", label: "Mua sắm", links: [
    { label: "Tất cả sản phẩm", to: "/products" },
    { label: "Ưu đãi", to: "/deals" },
    { label: "Thẻ trả trước", to: "/prepaid" },
    { label: "Giỏ hàng", to: "/cart" },
  ] },
  { key: "community", label: "Cộng đồng", links: [
    { label: "Đặt nhóm", to: groupCartEntry },
    { label: "Gian hàng liên kết", to: "/partner-stores" },
    { label: "Rao vặt", to: "/rao-vat" },
  ] },
  { key: "account", label: "Khách hàng", links: [
    { label: "Tài khoản của tôi", to: "/account" },
    { label: "Theo dõi đơn hàng", to: "/orders" },
  ] },
]);
const route = useRoute();
const { canSwitch, design, switchBlock, switchLinks } = useStorefrontSwitch();
const v1 = design === "v1";

const desktop = ref(false);
const mobileFooterOpen = ref(false);
watch(() => route.name, () => { mobileFooterOpen.value = false; });
let media: MediaQueryList | undefined;
function syncViewport() {
  desktop.value = media?.matches ?? false;
  if (desktop.value) mobileFooterOpen.value = false;
}
onMounted(() => {
  media = window.matchMedia("(min-width: 960px)");
  syncViewport();
  media.addEventListener("change", syncViewport);
});
onBeforeUnmount(() => media?.removeEventListener("change", syncViewport));
</script>
<template>
  <footer
    id="about-dop"
    class="site-footer commerce-footer"
    :class="{ 'v1-footer-compact v1-footer-disclosure': v1, 'v1-footer-home': v1 && route.name === 'storefront' }"
  >
    <template v-if="v1">
      <!-- Mobile collapsible drawer (collapsed by default) -->
      <div
        class="v1-mobile-footer-drawer"
        :class="{ 'is-open': mobileFooterOpen }"
      >
        <button
          type="button"
          class="v1-mobile-footer-toggle"
          :aria-expanded="mobileFooterOpen"
          aria-controls="v1-mobile-footer-panel"
          @click="mobileFooterOpen = !mobileFooterOpen"
        >
          <span class="v1-mobile-footer-summary">
            <span class="v1-live-dot" aria-hidden="true"></span>
            <strong>Quầy DOP Mart</strong>
            <span class="v1-mobile-footer-hours">· 8:30–17:30</span>
          </span>
          <span class="v1-mobile-footer-pill">
            {{ mobileFooterOpen ? "Thu gọn" : "Thông tin" }}
            <ChevronDown
              v-if="mobileFooterOpen"
              :size="14"
              aria-hidden="true"
            />
            <ChevronUp v-else :size="14" aria-hidden="true" />
          </span>
        </button>

        <div
          id="v1-mobile-footer-panel"
          v-show="mobileFooterOpen"
          class="v1-mobile-footer-panel"
        >
          <div class="v1-footer-tablet-brand">
            <div class="v1-footer-brand-card v1-footer-brand-card--mobile">
              <RouterLink class="brand-logo v1-footer-logo" to="/" aria-label="DOP Mart – Trang chủ">
                <span class="brand-dop">DOP</span><span class="brand-mart">Mart</span>
                <span class="brand-sparks" aria-hidden="true">✦</span>
              </RouterLink>
              <strong class="v1-brand-card-slogan">Small Money. Big Happiness.</strong>
              <p class="v1-brand-card-sub">Ở nhà có vợ. Ở công ty có DOP.</p>
            </div>
            <p class="v1-mobile-footer-service">
              <Truck :size="16" aria-hidden="true" />
              <span><strong>Miễn phí giao hàng nội bộ</strong><small>Giao tận bàn văn phòng</small></span>
            </p>
          </div>

          <div class="v1-footer-menu-grid">
            <section v-for="menu in footerMenus" :key="menu.key" class="footer-group" :class="'footer-'+menu.key">
              <h2 class="v1-footer-heading">{{ menu.label }}</h2>
              <nav :aria-label="menu.label">
                <RouterLink v-for="link in menu.links" :key="link.to" :to="link.to" @click="mobileFooterOpen = false">{{ link.label }}</RouterLink>
              </nav>
            </section>
          </div>
          <div class="v1-footer-meta">
            <small class="v1-footer-copyright">© 2026 DOP Mart Việt Nam</small>
            <div
              v-if="canSwitch"
              class="v1-mobile-footer-switch footer-design-switch"
            >
              <span class="v1-mobile-switch-label">Giao diện</span>
              <div class="v1-switch-pills">
                <span class="v1-switch-pill is-active" aria-current="true">{{
                  design.toUpperCase()
                }}</span>
                <template v-if="!switchBlock">
                  <a
                    v-for="link in switchLinks"
                    :key="link.name"
                    class="v1-switch-pill footer-design-link"
                    :aria-label="'Chuyển sang ' + link.name.toUpperCase()"
                    :href="link.href"
                    >{{ link.name.toUpperCase() }}</a
                  >
                </template>
              </div>
              <p v-if="switchBlock" class="v1-mobile-switch-block">
                {{ switchBlock }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Five purposeful columns; the utility strip never competes with menu links. -->
      <div class="footer-inner v1-desktop-footer-inner">
        <section class="v1-footer-brand-card">
          <div class="v1-brand-card-body">
            <RouterLink class="brand-logo v1-footer-logo" to="/" aria-label="DOP Mart – Trang chủ">
              <span class="brand-dop">DOP</span><span class="brand-mart">Mart</span>
              <span class="brand-sparks" aria-hidden="true">✦</span>
            </RouterLink>
            <strong class="v1-brand-card-slogan">Small Money. Big Happiness.</strong>
            <p class="v1-brand-card-sub">Ở nhà có vợ. Ở công ty có DOP.</p>
          </div>
        </section>
        <section v-for="menu in footerMenus" :key="menu.key" class="footer-group" :class="'footer-'+menu.key">
          <h2 class="v1-footer-heading">{{ menu.label }}</h2>
          <nav :aria-label="menu.label">
            <RouterLink v-for="link in menu.links" :key="link.to" :to="link.to">{{ link.label }}</RouterLink>
          </nav>
        </section>
        <div class="v1-footer-meta">
          <small class="v1-footer-copyright">© 2026 DOP Mart Việt Nam</small>
          <div class="footer-service-content">
            <div class="v1-footer-store-line">
              <h2 class="commerce27-sr-only">Quầy DOP Mart</h2>
              <p><Clock3 :size="14" aria-hidden="true" /> 8:30 – 17:30</p>
            </div>
            <p class="footer-perk">
              <Truck :size="15" aria-hidden="true" />
              <span>Giao tận bàn miễn phí</span>
            </p>
          </div>
          <div v-if="canSwitch" class="v1-desktop-footer-switch footer-design-switch">
            <span>Giao diện {{ design.toUpperCase() }}</span>
            <template v-if="!switchBlock">
              <a v-for="link in switchLinks" :key="link.name" class="v1-switch-pill footer-design-link" :href="link.href">Chuyển sang {{ link.name.toUpperCase() }}</a>
            </template>
            <p v-else class="v1-mobile-switch-block">{{ switchBlock }}</p>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <span
        v-if="route.name === 'storefront'"
        class="v2-home-footer-word v2-motion-track"
        aria-hidden="true"
      >
        <span v-for="copy in 4" :key="copy" class="v2-motion-track-lap"
          >DOP MART</span
        >
      </span>
      <div class="footer-inner">
        <div class="footer-brand-group">
          <RouterLink
            class="brand-logo"
            to="/"
            aria-label="DOP Mart – Trang chủ"
          >
            <span class="brand-dop">DOP</span
            ><span class="brand-mart">Mart</span>
          </RouterLink>
          <strong class="v2-pdp-footer-line"
            >Ở nhà có vợ,<br /><span>ở công ty có DOP.</span></strong
          >
        </div>
        <details class="footer-group" :open="desktop">
          <summary>
            Mua sắm <ChevronDown :size="16" aria-hidden="true" />
          </summary>
          <nav aria-label="Mua sắm">
            <RouterLink to="/products">Sản phẩm</RouterLink>
            <RouterLink to="/deals">Khuyến mãi</RouterLink>
            <RouterLink to="/products?category=combo">Combo</RouterLink>
          </nav>
        </details>
        <details class="footer-group" :open="desktop">
          <summary>
            Cùng nhau <ChevronDown :size="16" aria-hidden="true" />
          </summary>
          <nav aria-label="Cùng nhau">
            <RouterLink :to="groupStageEntry">Đặt nhóm</RouterLink>
            <RouterLink
              :to="design === 'v3' ? '/rao-vat' : '/community#v2-office-board'"
              >Rao vặt</RouterLink
            >
            <RouterLink to="/community#v2-office-shops">Gian hàng</RouterLink>
            <RouterLink to="/news">DOP News</RouterLink>
          </nav>
        </details>
        <details class="footer-group" :open="desktop">
          <summary>
            Hỗ trợ <ChevronDown :size="16" aria-hidden="true" />
          </summary>
          <nav aria-label="Hỗ trợ">
            <RouterLink to="/orders">Đơn hàng của tôi</RouterLink>
            <RouterLink to="/account">Tài khoản</RouterLink>
            <p>Giờ giao 8:30 – 17:30</p>
          </nav>
        </details>
      </div>
      <div class="footer-bottom">
        <span>© 2026 DOP Mart Việt Nam</span
        ><span>Siêu thị ăn vặt văn phòng</span>
        <div v-if="canSwitch" class="footer-design-switch">
          <span>Giao diện {{ design.toUpperCase() }}</span>
          <template v-if="!switchBlock">
            <a
              v-for="link in switchLinks"
              :key="link.name"
              class="footer-design-link"
              :href="link.href"
              >Chuyển sang {{ link.name.toUpperCase() }}</a
            >
          </template>
          <span v-else>{{ switchBlock }}</span>
        </div>
      </div>
    </template>
  </footer>
</template>
