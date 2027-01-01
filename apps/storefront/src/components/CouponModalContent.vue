<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import type { Coupon } from '../types';
import type { AsyncActionPhase } from '../composables/useAsyncAction';
import DopAsyncButton from './common/DopAsyncButton.vue';
const props = defineProps<{ applied: Coupon | null; phase?: AsyncActionPhase; disabled?: boolean }>();
const emit = defineEmits<{ apply: [code: string]; close: [] }>();

const code = ref('');
const isApplied = computed(() => !!props.applied);

function applyCode() {
  if (props.disabled || props.phase === 'pending') return;
  const c = code.value.trim().toUpperCase();
  if (!c) { emit('apply', ''); return; }
  if (c === 'DOP10K') { emit('apply', 'DOP10K'); return; }
  if (c === 'FREESHIP') { emit('apply', 'FREESHIP'); return; }
  emit('apply', c);
}

const codeId = useId();
const applyPhaseLabels = { pending: 'Đang áp dụng…', retry: 'Thử lại' };
const COUPONS = [
  { code: 'DOP10K', amount: 10000, label: 'DOP10K', desc: 'Giảm trực tiếp 10.000đ cho đơn hàng' },
  { code: 'FREESHIP', amount: 20000, label: 'FREESHIP', desc: 'Miễn phí giao nhanh 2 giờ (20.000đ)' },
];
</script>
<template>
<div class="coupon-modal">
  <div class="form-group">
    <label class="form-label" :for="codeId">Nhập mã ưu đãi</label>
    <div class="coupon-input-row">
      <input :id="codeId" class="form-input" v-model="code" placeholder="VD: DOP10K" type="text" autocomplete="off" @keyup.enter="applyCode" />
      <DopAsyncButton variant="primary" icon="none" lock-width class="btn-pill-primary" label="Áp dụng" :phase="props.phase ?? 'idle'" :phase-labels="applyPhaseLabels" :disabled="props.disabled" @click="applyCode" />
    </div>
  </div>
  <div class="coupon-list">
    <button v-for="c in COUPONS" :key="c.code" class="acc-addr-item coupon-chip" :class="{active: props.applied?.code === c.code}" @click="code = c.code; applyCode()" type="button">
      <div>
        <div class="coupon-chip-code">{{c.label}}</div>
        <div class="coupon-chip-desc">{{c.desc}}</div>
      </div>
      <span class="acc-action-link">{{ isApplied && props.applied?.code === c.code ? 'Đang áp dụng' : 'Dùng mã' }}</span>
    </button>
  </div>
</div>
</template>

<style scoped>
.coupon-input-row {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.coupon-input-row .form-input { flex: 1; }
.coupon-list { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.coupon-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border-hairline);
  border-radius: 12px;
  background-color: var(--bg-page);
  cursor: pointer;
  text-align: left;
  width: 100%;
}
.coupon-chip.active {
  border-color: var(--primary);
  background-color: var(--primary-soft);
}
.coupon-chip-code { font-weight: 700; font-size: 13px; color: var(--primary); }
.coupon-chip-desc { font-size: 12px; color: var(--text-muted); }
.acc-action-link { margin-left: auto; font-size: 12px; color: var(--text-main); cursor: pointer; }
.acc-action-link:hover { text-decoration: underline; }
</style>
