<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    tone?: TicketTone;
    fitHeight?: boolean;
    clickable?: boolean;
  }>(),
  {
    tone: 'neon',
    fitHeight: false,
    clickable: false
  }
);

const emit = defineEmits<{
  (e: 'click', ev: MouseEvent): void;
}>();
</script>

<template>
  <section
    class="receipt-ticket"
    :class="[
      tone !== 'neon' ? `receipt-ticket--${tone}` : '',
      fitHeight ? 'receipt-ticket--fit' : '',
      clickable ? 'receipt-ticket--clickable' : ''
    ]"
    @click="clickable && emit('click', $event)"
  >
    <slot />
  </section>
</template>

<style scoped>
.receipt-ticket--fit {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 340px;
}
.receipt-ticket--clickable {
  cursor: pointer;
}
</style>