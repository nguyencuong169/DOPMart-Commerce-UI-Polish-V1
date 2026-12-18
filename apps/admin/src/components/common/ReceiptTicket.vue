<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

const props = withDefaults(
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

function activate(event: KeyboardEvent) {
  if (!props.clickable || event.target !== event.currentTarget) return;
  event.preventDefault();
  (event.currentTarget as HTMLElement).click();
}
</script>

<template>
  <section
    class="receipt-ticket"
    :class="[
      tone !== 'neon' ? `receipt-ticket--${tone}` : '',
      fitHeight ? 'receipt-ticket--fit' : '',
      clickable ? 'receipt-ticket--clickable' : ''
    ]"
    :role="clickable ? 'button' : undefined"
    :tabindex="clickable ? 0 : undefined"
    @keydown.enter="activate"
    @keydown.space="activate"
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
.receipt-ticket--clickable:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: -3px;
}
</style>