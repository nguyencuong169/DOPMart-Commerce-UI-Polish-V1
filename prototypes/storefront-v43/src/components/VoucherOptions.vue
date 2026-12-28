<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { money } from '../domain/format'

defineProps<{
  subtotal: number
  offers: readonly { code: string; amount: number; min: number; expired: boolean }[]
  active?: string
  inCart?: boolean
}>()
</script>

<template>
  <article v-for="offer in offers" :key="offer.code" class="voucher-card">
    <span v-if="!inCart" class="voucher-mark"><AppIcon name="ticket" /></span>
    <div class="voucher-copy">
      <span class="voucher-code">{{ offer.code }}</span>
      <h2>Giảm {{ money(offer.amount) }}</h2>
      <p>Món nguyên giá từ {{ money(offer.min) }}</p>
    </div>
    <span v-if="offer.expired" class="v-missing">Hết hạn</span>
    <span v-else-if="offer.min > subtotal" class="v-missing">Thiếu {{ money(offer.min - subtotal) }}</span>
    <button v-else type="button" class="use-code" :class="{ checked: active === offer.code }"
      :data-act="active === offer.code ? 'remove-voucher' : 'use-voucher'" :data-code="offer.code"
      :aria-label="(active === offer.code ? 'Gỡ mã ' : 'Áp dụng ') + offer.code">
      <AppIcon v-if="active === offer.code" name="tick" />
      {{ active === offer.code ? 'Đang dùng' : 'Áp dụng' }}
      <AppIcon v-if="active === offer.code" name="close" />
    </button>
  </article>
</template>
