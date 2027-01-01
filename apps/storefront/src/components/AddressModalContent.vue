<script setup lang="ts">
import { ref } from 'vue';
import type { AsyncActionPhase } from '../composables/useAsyncAction';
import DopAsyncButton from './common/DopAsyncButton.vue';
const props = defineProps<{ defaultLabel?: string; phase?: AsyncActionPhase; disabled?: boolean }>();
const emit = defineEmits<{ save: [label:string, detail:string]; close: [] }>();

const label = ref(props.defaultLabel || 'Địa chỉ mới');
const detail = ref('');

const savePhaseLabels = { pending: 'Đang lưu…', retry: 'Thử lại' };

function save() {
  if (props.disabled || props.phase === 'pending') return;
  const d = detail.value.trim();
  if (!d) { emit('save', '', ''); return; }
  emit('save', (label.value.trim() || 'Địa chỉ mới'), d);
}
</script>
<template>
<div class="address-modal">
  <div class="form-group">
    <label class="form-label" for="addr-label">Tên gợi nhớ (VD: Nhà riêng, Công ty)</label>
    <input class="form-input" id="addr-label" v-model="label" type="text" placeholder="Nhà riêng" />
  </div>
  <div class="form-group">
    <label class="form-label" for="addr-detail">Địa chỉ chi tiết</label>
    <input class="form-input" id="addr-detail" v-model="detail" type="text" autocomplete="street-address" placeholder="Số nhà, tên đường, phường/xã, Hà Nội" />
  </div>
  <DopAsyncButton variant="primary" icon="none" lock-width class="btn-pill-primary" style="width: 100%; margin-top: 8px;" label="Thêm địa chỉ" :phase="props.phase ?? 'idle'" :phase-labels="savePhaseLabels" :disabled="props.disabled" @click="save" />
</div>
</template>
