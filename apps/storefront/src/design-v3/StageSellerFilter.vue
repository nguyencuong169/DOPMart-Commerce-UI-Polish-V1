<script setup lang="ts">
import { Store } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { stageMarketLink } from '../utils/stageSellerDiscovery';

defineProps<{ modelValue: string; options: { value: string; label: string }[] }>();
const emit = defineEmits<{ change: [value: string] }>();
</script>

<template>
  <div class="v2-seller-filter" role="group" aria-label="Khám phá gian hàng">
    <label class="v2-seller-filter-label">
      <span>Bên bán</span>
      <select :value="modelValue" aria-label="Bên bán" @change="emit('change', ($event.target as HTMLSelectElement).value)">
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
    </label>
    <RouterLink :to="stageMarketLink()" aria-label="Xem gian hàng liên kết">
      <Store :size="17" aria-hidden="true" /><span>Gian hàng</span>
    </RouterLink>
  </div>
</template>
