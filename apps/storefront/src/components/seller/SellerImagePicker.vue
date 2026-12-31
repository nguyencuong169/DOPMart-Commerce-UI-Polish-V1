<script setup lang="ts">
import { ref } from 'vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
const v1=__STOREFRONT_DESIGN__==='v1';
defineProps<{ label: string; disabled?: boolean; pending?: boolean; visibleLabel?: string }>();
const emit = defineEmits<{ select: [event: Event] }>();
const input = ref<HTMLInputElement>();
</script>

<template>
  <span class="seller-image-picker">
    <DopAsyncButton v-if="v1" variant="ghost" icon="none" :aria-label="label" :label="pending?'Đang tải ảnh…':visibleLabel||'Đổi ảnh'" :reserve-labels="['Đang tải ảnh…', visibleLabel, 'Đổi ảnh']" :phase="pending?'pending':'idle'" :disabled="disabled" @click="input?.click()"/>
    <button v-else type="button" :aria-label="label" :disabled="disabled" @click="input?.click()"><slot>Đổi ảnh</slot></button>
    <input ref="input" type="file" hidden accept="image/jpeg,image/png,image/webp" :disabled="disabled" @change="emit('select', $event)" />
  </span>
</template>
