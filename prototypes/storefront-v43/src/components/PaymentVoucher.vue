<script setup lang="ts">
import { ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import BaseButton from './common/BaseButton.vue'
import { money } from '../domain/format'
type Suggestion = { code:string; discount:number; total:number }

const props=withDefaults(defineProps<{
  activeCode: string
  automatic?: boolean
  activeDiscount?: number
  eligibleSubtotal?: number
  recommendation?: Suggestion | null
  applying: boolean
  scopeLabel?: string
  showDiscount?: boolean
}>(),{scopeLabel:'Mã ưu đãi',showDiscount:true})
defineEmits<{ apply:[code:string]; remove:[]; auto:[] }>()
const manual=ref<HTMLDetailsElement>()
watch(()=>props.activeCode,()=>{if(manual.value)manual.value.open=false})
</script>

<template>
  <section class="payment-review-card payment-voucher" aria-labelledby="payment-voucher-title">
    <header class="payment-voucher-heading">
      <AppIcon name="ticket" /><h3 id="payment-voucher-title">{{ scopeLabel }}</h3>
    </header>
    <p class="payment-voucher-empty">Chỉ món lẻ nguyên giá DOP Mart.<template v-if="eligibleSubtotal !== undefined"> Hợp lệ: {{ money(eligibleSubtotal) }}.</template></p>
    <div v-if="activeCode" class="payment-voucher-choice">
      <div id="payment-voucher-state" class="payment-voucher-description" role="status" tabindex="-1">
        <strong>{{ activeCode }}</strong>
        <span v-if="showDiscount && activeDiscount">{{ automatic ? "Tự động giảm" : "Đã giảm" }} {{ money(activeDiscount) }}</span>
      </div>
      <BaseButton variant="light" :disabled="applying" :aria-label="'Gỡ mã '+activeCode" @click="$emit('remove')">Gỡ</BaseButton>
    </div>
    <div v-else-if="recommendation" class="payment-voucher-choice">
      <div id="payment-voucher-state" class="payment-voucher-description" tabindex="-1">
        <strong>{{ recommendation.code }}</strong>
        <span v-if="showDiscount">Giảm {{ money(recommendation.discount) }}</span>
      </div>
      <BaseButton variant="light" :disabled="applying" :aria-label="'Áp mã tốt nhất '+recommendation.code"
        @click="$emit('apply',recommendation.code)">{{ applying ? 'Đang áp…' : 'Áp dụng' }}</BaseButton>
    </div>
    <p v-else-if="recommendation===null || automatic" id="payment-voucher-state" class="payment-voucher-empty" tabindex="-1">Chưa có mã phù hợp cho đơn này.</p>
    <BaseButton v-if="!automatic" variant="light" :disabled="applying" @click="$emit('auto')">Tự động chọn mã tốt nhất</BaseButton>
    <slot name="quick-feedback" />
    <details ref="manual" class="payment-more payment-voucher-manual">
      <summary>{{ activeCode ? 'Đổi mã' : 'Xem mã khác' }}</summary>
      <slot />
    </details>
  </section>
</template>
