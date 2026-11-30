<script setup lang="ts">
import { ref } from 'vue';
import type { Address } from '../types';
const props = defineProps<{ defaultLabel?: string }>();
const emit = defineEmits<{ save: [label:string, detail:string]; close: [] }>();

const label = ref(props.defaultLabel || 'Địa chỉ mới');
const detail = ref('');

function save() {
  const d = detail.value.trim();
  if (!d) { emit('save', '', ''); return; }
  emit('save', (label.value.trim() || 'Địa chỉ mới'), d);
}
</script>
<template>
<div class="address-modal">
  <div class="form-group">
    <label class="form-label">Tên gợi nhớ (VD: Nhà riêng, Công ty)</label>
    <input class="form-input" id="addr-label" v-model="label" type="text" placeholder="Nhà riêng" />
  </div>
  <div class="form-group">
    <label class="form-label">Địa chỉ chi tiết</label>
    <input class="form-input" id="addr-detail" v-model="detail" type="text" placeholder="Số nhà, tên đường, phường/xã, Hà Nội" />
  </div>
  <button class="btn-pill-primary" style="width: 100%; margin-top: 8px;" type="button" @click="save">Thêm địa chỉ</button>
</div>
</template>
