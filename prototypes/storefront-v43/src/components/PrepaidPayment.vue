<script setup lang="ts">
import StatusMessage from './common/StatusMessage.vue'
import { money } from '../domain/format'
import type { PrepaidQuote } from '../domain/prepaid'
defineProps<{ quote:PrepaidQuote; checked:boolean; busy:boolean; error?:string }>()
defineEmits<{ toggle:[value:boolean] }>()
</script>

<template>
  <section class="payment-review-card v43-prepaid-payment" aria-labelledby="v43-prepaid-payment-title">
    <header>
      <div><h3 id="v43-prepaid-payment-title">Thẻ trả trước</h3><p>Số dư khả dụng <strong>{{ money(quote.balance) }}</strong></p></div>
      <button id="v43-use-prepaid" type="button" role="switch" class="btn light" :aria-checked="checked"
        aria-label="Dùng số dư thẻ trả trước" :disabled="busy||(!checked&&(!quote.eligible||!quote.balance))"
        @click="$emit('toggle',!checked)">{{ busy ? 'Đang kiểm tra…' : checked && quote.eligible ? 'Đang dùng' : 'Không dùng' }}</button>
    </header>
    <p v-if="!quote.eligible">Đơn này không có phần món DOP Mart đủ điều kiện dùng thẻ.</p>
    <p v-else-if="checked && quote.applied" role="status">Số dư sau đơn này: <strong>{{ money(quote.remaining) }}</strong>.</p>
    <p v-else>Không trừ số dư thẻ ở đơn này.</p>
    <p>Không dùng đồng thời voucher. Phần thiếu vẫn thanh toán COD.</p>
    <StatusMessage v-if="error" tone="error">{{ error }}</StatusMessage>
  </section>
</template>

<style scoped>
.v43-prepaid-payment{display:grid;gap:var(--space-2)}
.v43-prepaid-payment header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-2)}
.v43-prepaid-payment h3{font-size:1rem;margin:0}
.v43-prepaid-payment p{margin:0;font-size:var(--label);color:var(--secondary)}
.v43-prepaid-payment .btn{min-height:var(--hit)}
.v43-prepaid-payment [aria-checked=true]:not(:disabled){border-color:var(--offer-gold)}
.v43-prepaid-payment :focus-visible{outline:2px solid var(--offer-gold);outline-offset:2px}
</style>
