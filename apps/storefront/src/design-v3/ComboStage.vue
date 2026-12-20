<script setup lang="ts">
import { ArrowDown } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import ProductCard from '../components/ProductCard.vue';
import MotionTrack from './MotionTrack.vue';
import type { Product } from '../types';

defineProps<{ title: string; spotlight?: Product; hasShelfItems: boolean }>();
const emit = defineEmits<{ wish: [id: string] }>();
</script>

<template>
  <header class="v2-catalog-stage v2-combo-stage">
    <MotionTrack class="v2-combo-word" text="COMBO" />
    <div class="v2-wrap">
      <div class="v2-combo-stage-layout" :class="{ 'v2-combo-stage-layout--solo': !spotlight }">
        <div class="v2-combo-hero-copy">
          <p class="v2-catalog-kicker">DOP COMBO</p>
          <h1 id="v2-catalog-title"><template v-if="title === 'Ghép sẵn, rẻ hơn mua lẻ.'">Ghép sẵn,<br>rẻ hơn mua lẻ.</template><template v-else>{{ title }}</template></h1>
          <p>Chọn sẵn nhiều món trong một combo. Thành phần và giá hiển thị trên từng thẻ.</p>
          <a v-if="hasShelfItems" class="v2-combo-stage-action" href="#catalog-results">Xem các combo <ArrowDown :size="17" aria-hidden="true" /></a>
        </div>
        <section v-if="spotlight" class="v2-combo-spotlight" aria-labelledby="v2-combo-spotlight-title">
          <h2 id="v2-combo-spotlight-title">Combo nổi bật</h2>
          <ProductCard :product="spotlight" eager @wish="emit('wish', $event)" />
        </section>
      </div>
    </div>
  </header>
  <div class="v2-wrap v2-combo-navigation">
    <BreadcrumbTrail :parents="[{ label: 'Sản phẩm', to: '/products' }]" current="Combo" />
    <RouterLink class="v2-combo-all-products" to="/products">Xem tất cả sản phẩm</RouterLink>
  </div>
</template>
