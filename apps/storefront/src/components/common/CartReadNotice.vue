<script setup lang="ts">
import { AlertCircle } from '@lucide/vue';
import DopAsyncButton from './DopAsyncButton.vue';

const v1 = typeof __STOREFRONT_DESIGN__ === 'undefined' || __STOREFRONT_DESIGN__ === 'v1';

defineProps<{
  phase: 'loading' | 'error' | 'stale';
  hasSnapshot?: boolean;
  disabled?: boolean;
}>();

defineEmits<{ retry: [] }>();
const reloadPhaseLabels = { checking: 'Đang tải lại…', recovery: 'Tải lại giỏ hàng' };
</script>

<template>
  <section class="purchase-panel v2-cart-read" aria-labelledby="v2-cart-read-heading">
    <div class="purchase-panel-heading" role="status" aria-atomic="true">
      <h2 id="v2-cart-read-heading">
        <AlertCircle v-if="phase !== 'loading'" :size="20" aria-hidden="true" />
        {{ phase === 'loading' ? 'Đang tải giỏ hàng…' : 'Chưa tải được giỏ hàng' }}
      </h2>
      <p v-if="phase !== 'loading'">
        {{ hasSnapshot
          ? 'Đây là giỏ được tải lần gần nhất. Tải lại để chỉnh sửa hoặc thanh toán.'
          : 'Kiểm tra kết nối rồi thử lại để xem sản phẩm trong giỏ.' }}
      </p>
    </div>
    <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary btn-primary" variant="primary" icon="refresh" lock-width live
      :phase="phase === 'loading' ? 'checking' : 'recovery'"
      :phase-labels="reloadPhaseLabels"
      :label="phase === 'loading' ? 'Đang tải lại…' : 'Tải lại giỏ hàng'"
      :disabled="disabled" @click="$emit('retry')" />
    <button v-else-if="phase !== 'loading'" type="button" class="purchase-btn purchase-btn-primary"
      :disabled="disabled" @click="$emit('retry')">Tải lại giỏ hàng</button>
  </section>
</template>
