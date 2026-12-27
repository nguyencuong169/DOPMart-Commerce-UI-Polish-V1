<script setup lang="ts">
import { Check, LoaderCircle } from '@lucide/vue';

export interface VoucherItem {
  code: string;
  title: string;
  desc: string;
  amount: number;
  tone?: string;
  icon?: string;
  iconBg?: string;
  benefit?: string;
  benefitLabel?: string;
  condition?: string;
}
defineProps<{v: VoucherItem; isSaved: boolean; busy?: boolean; saving?: boolean}>();
const emit = defineEmits<{save: [code: string, amount: number]}>();
</script>

<template>
  <article class="voucher-ticket" :class="v.tone">
    <div class="v1-voucher-value">
      <span>{{ v.benefitLabel }}</span>
      <strong>{{ v.benefit }}</strong>
    </div>
    <div class="v1-voucher-summary">
      <h3>{{ v.title }}</h3>
      <span v-if="v.title !== v.code" class="voucher-code">{{ v.code }}</span>
      <p class="voucher-ticket-description">{{ v.condition || v.desc }}</p>
    </div>
    <button type="button" class="btn-save-code" :class="{saved:isSaved}"
      :disabled="isSaved || busy" :aria-busy="saving || undefined"
      :aria-label="(isSaved ? 'Đã lưu ' : 'Lưu mã ') + v.code"
      @click="emit('save',v.code,v.amount)">
      <LoaderCircle v-if="saving" :size="15" class="commerce214-spinner" aria-hidden="true" />
      <Check v-else-if="isSaved" :size="15" aria-hidden="true" />
      <span>{{ saving ? 'Đang lưu…' : isSaved ? 'Đã lưu' : 'Lưu mã' }}</span>
    </button>
  </article>
</template>
