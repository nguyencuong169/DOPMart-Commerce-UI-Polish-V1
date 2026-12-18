<script setup lang="ts">
import { computed, ref } from 'vue';
import { resolveAdminProductImageUrl } from '../../utils/productImage';

const props = defineProps<{ imagePath?: string | null; onReceipt?: boolean }>();
const url = computed(() => resolveAdminProductImageUrl(props.imagePath));
const failedUrl = ref('');
</script>

<template>
  <!-- The visible order line supplies the accessible name. -->
  <span class="order-item-thumb" :class="{ 'order-item-thumb--receipt': onReceipt }" aria-hidden="true" data-receipt-screen-only>
    <img v-if="url && url !== failedUrl" :key="url" :src="url" alt="" width="44" height="44"
      loading="lazy" decoding="async" @error="failedUrl = url" />
    <svg v-else viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5zM4 7.5l8 4.5 8-4.5M12 12v9" />
    </svg>
  </span>
</template>

<style scoped>
.order-item-thumb {
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  display: inline-grid;
  place-items: center;
  overflow: hidden;
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  background: var(--surface-elev);
  color: var(--text-dim);
}
.order-item-thumb--receipt {
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--line-bright);
}
.order-item-thumb img { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
