<script setup lang="ts">
import { Check, ChevronRight } from '@lucide/vue';
import { RouterLink } from 'vue-router';
defineProps<{ current: 'cart' | 'checkout' | 'review'; reviewFlow?: boolean }>();
</script>
<template>
  <nav class="purchase-steps" aria-label="Tiến trình đặt hàng">
    <RouterLink to="/cart" :aria-current="current === 'cart' ? 'step' : undefined" :class="{'step-complete':current!=='cart'}">
      <span class="purchase-step-number"><Check v-if="current!=='cart'" :size="14" aria-hidden="true"/><template v-else>1</template></span>
      <span>Giỏ hàng</span>
    </RouterLink>
    <ChevronRight class="purchase-step-separator" :size="16" aria-hidden="true"/>
    <span :aria-current="current==='checkout' ? 'step' : undefined" :class="{'step-complete':current==='review'}">
      <span class="purchase-step-number"><Check v-if="current==='review'" :size="14" aria-hidden="true"/><template v-else>2</template></span><span>Thanh toán</span>
    </span>
    <ChevronRight class="purchase-step-separator" :size="16" aria-hidden="true"/>
    <span :aria-current="current==='review' ? 'step' : undefined"><span class="purchase-step-number">3</span><span>{{ reviewFlow ? 'Kiểm tra đơn' : 'Hoàn tất' }}</span></span>
  </nav>
</template>
