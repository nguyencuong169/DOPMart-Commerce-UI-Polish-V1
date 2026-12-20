<script setup lang="ts">
import { AlertCircle } from '@lucide/vue';

defineProps<{
  phase: 'loading' | 'error' | 'stale';
  hasSnapshot?: boolean;
  disabled?: boolean;
}>();
defineEmits<{ retry: [] }>();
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
    <button v-if="phase !== 'loading'" type="button" class="purchase-btn purchase-btn-primary"
      :disabled="disabled" @click="$emit('retry')">Tải lại giỏ hàng</button>
  </section>
</template>
