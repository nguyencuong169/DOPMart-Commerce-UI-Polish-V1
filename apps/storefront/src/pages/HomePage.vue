<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { remote, request } from "../services/customer";
import { actions } from "../runtime/storefront";
import { products, loadProducts, categories, loadCategories } from "../stores/catalog";
import { homeState, searchResults, loadHomeProducts } from "../stores/home";
import ProductGrid from "../components/ProductGrid.vue";
import HeroBanner from "../components/home/HeroBanner.vue";
import CategoryBar from "../components/home/CategoryBar.vue";
import PromoBanner from "../components/home/PromoBanner.vue";
type Banner = { id: string; title: string; image: string; href: string };
const banners = ref<Banner[]>([]);
const bannerError = ref(false);
const productsLoading = ref(true);
const showMoreNew = ref(false);
const { clearSearch, openCollection } = actions;
// DOP NEW: 7 sản phẩm mới nhất (chỉ lấy flag isNew)
const newProducts = computed(() => [...products]
  .filter(p => p.isNew)
  .sort((a, b) => b.id.localeCompare(a.id))
  .slice(0, 7)
  .map(p => ({ ...p, isFeatured: false } as typeof p)));
// DOP BEST SELLER: top 4 sản phẩm được chọn nhiều nhất (isFeatured)
// Override badge = 'Bán chạy' và isNew = false để shelf này chỉ hiển thị tag bán chạy.
const bestSellerProducts = computed(() => products
  .filter(p => p.isFeatured)
  .slice(0, 4)
  .map(p => ({ ...p, badge: 'Bán chạy', isNew: false } as typeof p)));
// Mobile detection
const isMobile = computed(() => typeof window !== 'undefined' && window.innerWidth < 768);
const visibleNewProducts = computed(() => {
  if (showMoreNew.value || !isMobile.value) return newProducts.value;
  return newProducts.value.slice(0, 4);
});
function toggleShowMoreNew() { showMoreNew.value = !showMoreNew.value; }
function onResize() {}
onMounted(() => {
  loadHome();
  window.addEventListener('resize', onResize);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
});
async function loadHome() {
  await Promise.all([loadProducts(), loadCategories(), loadHomeProducts()]);
  if (remote)
    try {
      banners.value = (
        await request<{ banners: Banner[] }>("/homepage")
      ).banners;
    } catch {
      bannerError.value = true;
    }
  await new Promise((r) => setTimeout(r, 700));
  productsLoading.value = false;
}
</script>
<template>
  <main id="storefront-view" lang="vi">
    <!-- Skip link for keyboard users -->
    <a href="#storefront-view" class="skip-link">Bỏ qua nội dung chính</a>

    <div id="top" tabindex="-1"></div>
    <!-- 3. Editorial 2-Column Hero Banner -->
    <HeroBanner />

    <!-- Store Promo Banners -->
    <div
      v-if="remote && banners.length"
      class="container"
      aria-labelledby="promo-banners-heading"
    >
      <h2 id="promo-banners-heading" class="visually-hidden">
        Ưu đãi cửa hàng
      </h2>
      <div v-for="b in banners" :key="b.id">
        <component
          :is="b.href ? 'a' : 'div'"
          :href="b.href || undefined"
          :aria-label="b.title"
          class="banner-link"
        >
          <img
            :src="b.image"
            :alt="b.title"
            loading="lazy"
            decoding="async"
            style="width: 100%; height: auto; display: block"
          />
        </component>
      </div>
    </div>

    <p v-if="bannerError" class="container" role="alert" aria-live="polite">
      Chưa tải được banner.
    </p>

    <!-- Live Search Results -->
    <section
      class="section-block"
      id="search-section"
      v-show="homeState.query.trim()"
      aria-labelledby="search-heading"
    >
      <div class="container">
        <div class="section-head">
          <h2 class="section-heading" id="search-heading">
            Kết quả cho “{{ homeState.query.trim() }}” ({{
              searchResults.length
            }})
          </h2>
          <button class="inline-link" @click="clearSearch()">
            Xóa tìm kiếm
          </button>
        </div>
        <div class="product-grid" id="search-grid">
          <ProductGrid
            :items="searchResults"
            :loading="productsLoading"
            @open="actions.openDetail"
            @wish="actions.toggleWish"
            @add="actions.addToCart"
          />
        </div>
      </div>
    </section>

    <!-- 4. 7-Item Horizontal Category Row -->
    <CategoryBar />

    <!-- 5. 'Sản phẩm mới trên kệ' Editorial Intro + 4-Column Product Shelf -->
    <section
      class="section-block"
      id="new-shelf"
      aria-labelledby="new-shelf-heading"
    >
      <div class="container">
        <div class="new-shelf-layout">
          <!-- Left: Header Card (không sản phẩm, chỉ nội dung header) -->
          <div class="shelf-header-card">
            <div class="shelf-editorial-head">
              <h2 class="shelf-title" id="new-shelf-heading">
                <span class="commerce-kicker">DOP NEW</span>
                Sản phẩm mới trên kệ
                <svg
                  class="shelf-sparkle"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-width="2.4"
                  viewBox="0 0 24 24"
                  width="18"
                  aria-hidden="true"
                  focusable="false"
                >
                  <line x1="6" x2="12" y1="6" y2="12"></line>
                  <line x1="14" x2="15" y1="4" y2="10"></line>
                  <line x1="4" x2="10" y1="14" y2="15"></line>
                </svg>
              </h2>
              <button
                class="shelf-link-mobile"
                @click="openCollection('Sản phẩm mới trên kệ', 'new')"
              >
                Xem tất cả →
              </button>
            </div>
            <p class="shelf-desc">
              Cập nhật những sản phẩm vừa có tại DOP Mart.
            </p>
            <button
              class="btn-pill-sm shelf-cta-desktop"
              @click="openCollection('Sản phẩm mới trên kệ', 'new')"
            >
              Xem tất cả →
            </button>
          </div>

          <!-- Right: Product Grid 2 cột x 2 hàng trên mobile, 4 cột trên desktop -->
          <div class="product-grid new-shelf-grid" id="new-products-grid">
            <ProductGrid
              :items="visibleNewProducts"
              :loading="productsLoading"
              @open="actions.openDetail"
              @wish="actions.toggleWish"
              @add="actions.addToCart"
            />
          </div>
          <button
            v-if="isMobile && newProducts.length > 4 && !showMoreNew"
            class="shelf-see-more"
            @click="toggleShowMoreNew"
          >
            Xem thêm … ({{ newProducts.length - 4 }})
          </button>
        </div>
      </div>
    </section>

    <!-- 6. Dual Promo Banners -->
    <PromoBanner />

    <!-- 7. 'Được chọn nhiều nhất' Shelf -->
    <section
      class="section-block"
      id="featured-shelf"
      aria-labelledby="featured-shelf-heading"
    >
      <div class="container">
        <div class="section-head">
          <h2 class="section-heading" id="featured-shelf-heading">
            <span class="commerce-kicker">DOP BEST SELLER</span>
            Được chọn nhiều nhất
          </h2>
          <button
            class="inline-link"
            @click="openCollection('Được chọn nhiều nhất', 'featured')"
          >
            Xem tất cả →
          </button>
        </div>
        <div class="product-grid" id="featured-products-grid">
          <ProductGrid
            :items="bestSellerProducts"
            :loading="productsLoading"
            @open="actions.openDetail"
            @wish="actions.toggleWish"
            @add="actions.addToCart"
          />
        </div>
      </div>
    </section>
  </main>
</template>
