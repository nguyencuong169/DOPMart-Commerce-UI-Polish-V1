<script setup lang="ts">
import { groupStageEntry, groupCartEntry } from "../utils/groupLifecycle";
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
import {
  ChevronDown,
  ChevronUp,
  Clock3,
  ShoppingBag,
  Truck,
  UsersRound,
  Store,
  Megaphone,
} from "@lucide/vue";
import { categories } from "../stores/catalog";
import { useStorefrontSwitch } from "../composables/useStorefrontSwitch";

// Same names, order and ids as the header and drawer. "Ưu đãi" has its own link under Khách hàng.
const shopCategories = computed(() =>
  [...categories]
    .filter((c) => c.id !== "sale")
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
);
const route = useRoute();
const { canSwitch, design, switchBlock, switchLinks } = useStorefrontSwitch();
const v1 = design === "v1";

const desktop = ref(false);
const mobileFooterOpen = ref(false);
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
    :class="{ 'v1-footer-compact v1-footer-disclosure': v1 }"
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
          <div class="v1-footer-brand-card v1-footer-brand-card--mobile">
            <div class="v1-brand-card-body">
              <RouterLink
                class="brand-logo v1-footer-logo"
                to="/"
                aria-label="DOP Mart – Trang chủ"
              >
                <span class="brand-dop">DOP</span
                ><span class="brand-mart">Mart</span
                ><span class="brand-sparks" aria-hidden="true">✦</span>
              </RouterLink>
              <strong class="v1-brand-card-slogan"
                >Small Money. Big Happy.</strong
              >
              <p class="v1-brand-card-sub">Ở nhà có vợ. Ở công ty có DOP.</p>
            </div>
          </div>

          <div class="v1-mobile-footer-chips" aria-label="Lối tắt cộng đồng">
            <RouterLink :to="groupCartEntry" @click="mobileFooterOpen = false">
              <UsersRound :size="14" aria-hidden="true" /> Đặt nhóm
            </RouterLink>
            <RouterLink to="/partner-stores" @click="mobileFooterOpen = false">
              <Store :size="14" aria-hidden="true" /> Gian hàng
            </RouterLink>
            <RouterLink to="/rao-vat" @click="mobileFooterOpen = false">
              <Megaphone :size="14" aria-hidden="true" /> Rao vặt
            </RouterLink>
          </div>

          <nav class="v1-mobile-footer-chips" aria-label="Mua sắm và tài khoản">
            <RouterLink to="/products" @click="mobileFooterOpen = false"
              >Tất cả sản phẩm</RouterLink
            >
            <RouterLink to="/deals" @click="mobileFooterOpen = false"
              >Ưu đãi</RouterLink
            >
            <RouterLink to="/prepaid" @click="mobileFooterOpen = false"
              >Thẻ trả trước</RouterLink
            >
            <RouterLink to="/account" @click="mobileFooterOpen = false"
              >Tài khoản</RouterLink
            >
            <RouterLink to="/orders" @click="mobileFooterOpen = false"
              >Theo dõi đơn</RouterLink
            >
            <RouterLink to="/cart" @click="mobileFooterOpen = false"
              >Giỏ hàng</RouterLink
            >
          </nav>
          <p class="v1-mobile-footer-service">
            Giao tận bàn văn phòng · Miễn phí giao hàng nội bộ
          </p>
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
          <small class="v1-footer-copyright">© 2026 DOP Mart Việt Nam</small>
        </div>
      </div>

      <!-- Desktop compact footer; keep version switch available. -->
      <div class="footer-inner v1-desktop-footer-inner">
        <div class="v1-footer-brand-card">
          <div class="v1-brand-card-body">
            <RouterLink
              class="brand-logo v1-footer-logo"
              to="/"
              aria-label="DOP Mart – Trang chủ"
            >
              <span class="brand-dop">DOP</span
              ><span class="brand-mart">Mart</span
              ><span class="brand-sparks" aria-hidden="true">✦</span>
            </RouterLink>
            <strong class="v1-brand-card-slogan"
              >Small Money. Big Happy.</strong
            >
            <p class="v1-brand-card-sub">Ở nhà có vợ. Ở công ty có DOP.</p>
          </div>
        </div>

        <section class="footer-group footer-shop">
          <h2 class="v1-footer-heading">Mua sắm</h2>
          <nav aria-label="Mua sắm">
            <RouterLink to="/products">Tất cả sản phẩm</RouterLink>
            <RouterLink to="/partner-stores">Gian hàng liên kết</RouterLink>
            <RouterLink to="/rao-vat">Rao vặt</RouterLink>
            <RouterLink
              v-for="category in shopCategories"
              :key="category.id"
              :to="`/products?category=${encodeURIComponent(category.id)}`"
              >{{ category.name }}</RouterLink
            >
          </nav>
        </section>

        <section class="footer-group">
          <h2 class="v1-footer-heading">Khách hàng</h2>
          <nav aria-label="Khách hàng">
            <RouterLink :to="groupCartEntry">Đặt nhóm</RouterLink>
            <RouterLink to="/account">Tài khoản của tôi</RouterLink>
            <RouterLink to="/orders">Theo dõi đơn hàng</RouterLink>
            <RouterLink to="/cart">Giỏ hàng</RouterLink>
            <RouterLink to="/deals">Ưu đãi</RouterLink>
            <RouterLink to="/prepaid">Thẻ trả trước</RouterLink>
          </nav>
        </section>

        <section class="footer-group footer-service">
          <h2 class="v1-footer-heading">Quầy DOP Mart</h2>
          <div class="footer-service-content">
            <p><Clock3 :size="15" aria-hidden="true" /> 8:30 – 17:30</p>
            <p>
              <Truck :size="15" aria-hidden="true" /> Giao tận bàn văn phòng
            </p>
            <p class="footer-perk">
              <ShoppingBag :size="15" aria-hidden="true" />
              <span>
                <strong>Miễn phí giao hàng nội bộ</strong>
                <small>Ưu đãi được xác nhận tại bước thanh toán.</small>
              </span>
            </p>
          </div>
          <div
            v-if="canSwitch"
            class="v1-desktop-footer-switch footer-design-switch"
          >
            <span>Giao diện {{ design.toUpperCase() }}</span>
            <template v-if="!switchBlock">
              <a
                v-for="link in switchLinks"
                :key="link.name"
                class="v1-switch-pill footer-design-link"
                :href="link.href"
                >Chuyển sang {{ link.name.toUpperCase() }}</a
              >
            </template>
            <p v-else class="v1-mobile-switch-block">{{ switchBlock }}</p>
          </div>
          <small class="v1-footer-copyright">© 2026 DOP Mart Việt Nam</small>
        </section>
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
