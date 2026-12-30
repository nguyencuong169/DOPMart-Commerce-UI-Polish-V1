<script setup lang="ts">
import { ref, watch } from 'vue';
import { AlertCircle } from '@lucide/vue';
import DopAsyncButton from './DopAsyncButton.vue';

const props = defineProps<{
  phase: 'loading' | 'error' | 'stale';
  hasSnapshot?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ retry: [] }>();

const hasFailed = ref(props.phase !== 'loading');
watch(
  () => props.phase,
  (next) => {
    if (next !== 'loading') hasFailed.value = true;
  },
);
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
    <DopAsyncButton
      v-if="phase !== 'loading' || hasFailed"
      class="purchase-btn purchase-btn-primary btn-primary"
      variant="primary"
      icon="refresh"
      lock-width
      live
      :disabled="disabled"
      :phase="phase === 'loading' ? 'checking' : 'recovery'"
      :phase-labels="{ checking: 'Đang tải lại…', recovery: 'Tải lại giỏ hàng' }"
      :label="phase === 'loading' ? 'Đang tải lại…' : 'Tải lại giỏ hàng'"
      @click="emit('retry')"
    />
  </section>
</template>
