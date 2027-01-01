<script setup lang="ts">
import { computed, ref } from 'vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
const v1=__STOREFRONT_DESIGN__==='v1';
const props = defineProps<{ label: string; disabled?: boolean; pending?: boolean; visibleLabel?: string }>();
const emit = defineEmits<{ select: [event: Event] }>();
const input = ref<HTMLInputElement>();
const reservePickerLabels = computed(() => ['Đang tải ảnh…', props.visibleLabel, 'Đổi ảnh']);
</script>

<template>
  <span class="seller-image-picker">
    <DopAsyncButton v-if="v1" variant="ghost" icon="none" :aria-label="label" :label="pending?'Đang tải ảnh…':visibleLabel||'Đổi ảnh'" :reserve-labels="reservePickerLabels" :phase="pending?'pending':'idle'" :disabled="disabled" @click="input?.click()"/>
    <button v-else type="button" :aria-label="label" :disabled="disabled" @click="input?.click()"><slot>Đổi ảnh</slot></button>
    <input ref="input" type="file" hidden accept="image/jpeg,image/png,image/webp" :disabled="disabled" @change="emit('select', $event)" />
  </span>
</template>
