<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'
import { money } from '../domain/format'

defineProps<{ recipient: string; phone: string; address: string; note?: string; pending: boolean; quantity: number; extraLines: number; coveredByPrepaid?:boolean; prepaidApplied?:number; amountDue?:number }>()
defineEmits<{ editDelivery: [] }>()
</script>

<template>
  <div class="checkout-layout payment-review">
    <section class="payment-review-card payment-review-order" aria-labelledby="payment-order-title">
      <header class="payment-review-heading">
        <h3 id="payment-order-title">Đơn của bạn</h3>
        <span v-if="quantity" class="payment-count">{{ quantity }} món</span>
      </header>
      <div class="payment-items">
        <slot name="first-item" />
      </div>
      <details v-if="extraLines" class="payment-more">
        <summary>Xem thêm {{ extraLines }} dòng</summary>
        <div class="payment-items">
          <slot name="other-items" />
        </div>
      </details>
      <div v-if="$slots.costs" class="payment-review-costs">
        <slot name="costs" />
      </div>
    </section>

    <div class="delivery-info payment-review-side">
      <section class="payment-review-card payment-review-delivery" aria-labelledby="payment-delivery-title">
        <header class="payment-review-heading">
          <h3 id="payment-delivery-title"><span class="payment-delivery-icon"><AppIcon name="home-icon" /></span>Nhận hàng</h3>
          <button v-if="!pending" type="button" class="btn light payment-edit" aria-label="Sửa thông tin nhận hàng"
            @click="$emit('editDelivery')"><AppIcon name="edit" /> Sửa</button>
        </header>
        <div class="payment-delivery-details">
          <p class="payment-recipient"><strong>{{ recipient }}</strong><span>{{ phone }}</span></p>
          <p class="payment-address">{{ address }}</p>
          <p v-if="note" class="payment-note">{{ note }}</p>
        </div>
        <div class="payment-cod">
          <AppIcon name="bag" />
          <span v-if="coveredByPrepaid">Thanh toán đủ bằng thẻ · <strong>Không thu khi giao</strong></span>
          <span v-else-if="prepaidApplied&&amountDue!==undefined&&amountDue>0">Thẻ trả trước + COD · Thu <strong>{{ money(amountDue) }}</strong> khi giao</span>
          <span v-else>Thanh toán khi nhận hàng</span>
        </div>
      </section>
      <slot name="voucher" />
      <slot name="prepaid" />
      <slot name="state" />
    </div>
  </div>
</template>
