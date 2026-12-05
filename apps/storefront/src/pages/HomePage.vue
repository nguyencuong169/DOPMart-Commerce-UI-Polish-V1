<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { products, loadProducts, loadCategories, loading, error } from '../stores/catalog';
import { actions } from '../runtime/storefront';
import ProductGrid from '../components/ProductGrid.vue';
import HeroBanner from '../components/home/HeroBanner.vue';
import CategoryBar from '../components/home/CategoryBar.vue';
import PromoBanner from '../components/home/PromoBanner.vue';
import SectionHeader from '../components/common/SectionHeader.vue';
import { Truck, ShoppingBasket, Clock3, HeartHandshake } from '@lucide/vue';
const shelves = computed(() => {
  const highlighted = products.filter(p => p.isFeatured && p.category !== 'combo');
  return [
  { id:'featured', kicker:'DOP PICKS', title:highlighted.length ? 'Món ngon dành cho bạn' : 'Khám phá sản phẩm', description:'Những lựa chọn cho giờ nghỉ văn phòng.', mode:highlighted.length ? 'featured' : 'all', items:(highlighted.length ? highlighted : products.filter(p=>p.category!=='combo')).slice(0,5) },
  { id:'combo', mode:'combo', kicker:'MUA CÙNG ĐỒNG NGHIỆP', title:'Combo văn phòng', description:'Kết hợp món yêu thích, thêm vui mỗi ngày.', items:products.filter(p=>p.category==='combo').slice(0,5) },
  { id:'new', mode:'new', kicker:'VỪA LÊN KỆ', title:'Sản phẩm mới', description:'Khám phá những món vừa có tại DOP Mart.', items:products.filter(p=>p.isNew && p.category!=='combo').slice(0,5) },
];
});
function loadHome(){ void Promise.all([loadProducts(),loadCategories()]); }
onMounted(loadHome);
</script>
<template>
  <main id="storefront-view" class="commerce-home" lang="vi">
    <div id="top" tabindex="-1"></div>
    <HeroBanner />
    <CategoryBar :loading="loading && !products.length" />
    <div v-if="error" class="container commerce-load-error" role="alert">Chưa tải được sản phẩm. <button @click="loadHome">Thử lại</button></div>
    <template v-for="shelf in shelves" :key="shelf.id">
      <PromoBanner v-if="shelf.id==='combo'" :loading="loading" />
      <section v-if="shelf.items.length || (loading && !products.length)" :id="shelf.id+'-shelf'" class="section-block commerce-shelf" :aria-labelledby="shelf.id+'-heading'">
        <div class="container">
          <SectionHeader :kicker="shelf.kicker" :title="shelf.title" :heading-id="shelf.id+'-heading'" action-label="Xem tất cả →" @action="actions.openCollection(shelf.title,shelf.mode)" />
          <p class="shelf-description">{{ shelf.description }}</p>
          <div class="product-grid commerce-shelf-grid" :aria-busy="loading">
            <template v-if="loading && !products.length"><div v-for="n in 5" :key="n" class="shelf-skeleton skeleton-row" aria-hidden="true"></div></template>
            <ProductGrid v-else :items="shelf.items" :empty-action-label="'Khám phá sản phẩm'" @empty-action="actions.openCollection(shelf.title,shelf.mode)" @open="actions.openDetail" @wish="actions.toggleWish" @add="actions.addToCart" />
          </div>
        </div>
      </section>
    </template>
    <section id="about-dop" class="commerce-about container" aria-labelledby="about-heading">
      <div class="about-message">
        <p class="about-eyebrow">DOP MART · FOR OFFICE, FOR YOU</p>
        <h2 id="about-heading">Ở nhà có vợ.<br/>Ở công ty có DOP.</h2>
        <p>Một góc pantry thân quen, nơi đồng nghiệp tìm thấy những món yêu thích cho mỗi giờ nghỉ.</p>
        <button class="btn-pill-primary" @click="actions.openCatalogCategory('all')">Khám phá cửa hàng →</button>
      </div>
      <div class="about-benefits">
        <div><ShoppingBasket aria-hidden="true"/><h3>Đa dạng món ngon</h3><p>Snack, bánh kẹo, mì ly và đồ uống.</p></div>
        <div><Truck aria-hidden="true"/><h3>Giao tận văn phòng</h3><p>Xem phí giao hàng trước khi đặt.</p></div>
        <div><Clock3 aria-hidden="true"/><h3>Giờ phục vụ</h3><p>8:30 – 17:30.</p></div>
        <div><HeartHandshake aria-hidden="true"/><h3>Mua sắm tiện lợi</h3><p>Chọn món, thêm vào giỏ, đặt hàng.</p></div>
      </div>
    </section>
  </main>
</template>
