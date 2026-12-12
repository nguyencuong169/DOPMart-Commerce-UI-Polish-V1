<script setup lang="ts">
import { computed } from 'vue';
import { categories } from '../../stores/catalog';
import { actions } from '../../runtime/storefront';
import CategoryTile from '../common/CategoryTile.vue';
import HorizontalCarousel from '../common/HorizontalCarousel.vue';
import SectionHeader from '../common/SectionHeader.vue';
defineProps<{ loading?: boolean }>();
const list = computed(() => categories);
function openCategory(id: string) {
  actions.openCatalogCategory(id);
}
</script>
<template>
  <section id="categories-bar" class="section-block commerce-categories" aria-labelledby="category-heading">
    <div class="container">
      <SectionHeader
        kicker="KHÁM PHÁ CỬA HÀNG"
        title="Hôm nay bạn muốn ăn gì?"
        description="Chọn nhanh theo nhóm sản phẩm tiện lợi cho giờ nghỉ văn phòng."
        heading-id="category-heading"
        action-label="Xem tất cả →"
        @action="actions.openCatalogCategory('all')"
      />
      <HorizontalCarousel
        label="Danh mục sản phẩm"
        track-id="category-list"
        track-class="category-row"
        item-variant="category"
      >
        <CategoryTile v-for="c in list" :key="c.id" :id="c.id" :name="c.name" :icon="c.icon" @select="openCategory"/>
      </HorizontalCarousel>
    </div>
  </section>
</template>
