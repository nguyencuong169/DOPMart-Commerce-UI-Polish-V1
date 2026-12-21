<script setup lang="ts">
import { ref, watch } from 'vue'
import type { SellerOrderSummary } from '../domain/seller'
const props=defineProps<{
 orders:SellerOrderSummary[]; codes:Record<string,string>; busy:boolean; error:string
}>()
const emit=defineEmits<{apply:[codes:Record<string,string>]}>()
const draft=ref<Record<string,string>>({})
watch(()=>props.codes,codes=>{draft.value={...codes}},{immediate:true})
</script>

<template>
 <form class="v43-seller-voucher stack" aria-label="Voucher gian hàng"
   :aria-busy="busy || undefined" @submit.prevent="emit('apply',{...draft})">
  <h3>Voucher gian hàng</h3>
  <p class="help">Mỗi mã chỉ giảm món của đúng gian hàng. Có thể dùng cùng mã DOP Mart.</p>
  <div v-for="store in orders" :key="store.partnerStoreId!" class="field">
   <label :for="'voucher-seller-'+store.partnerStoreId">{{ store.sellerName }}</label>
   <input :id="'voucher-seller-'+store.partnerStoreId" v-model="draft[store.partnerStoreId!]" maxlength="50"
     autocomplete="off" autocapitalize="characters" placeholder="Nhập mã của gian hàng" :disabled="busy">
   <small v-if="codes[store.partnerStoreId!]">Đang áp dụng: {{ codes[store.partnerStoreId!] }}. Xóa mã rồi áp dụng để gỡ.</small>
  </div>
  <p v-if="error" role="alert" class="help v43-seller-voucher-error">{{ error }}</p>
  <button type="submit" class="btn light" :disabled="busy">{{ busy ? 'Đang kiểm tra…' : 'Áp dụng mã gian hàng' }}</button>
 </form>
</template>

<style scoped>
.v43-seller-voucher{padding:var(--space-4);border:1px solid var(--divider);border-radius:16px;background:var(--control-fill)}
.v43-seller-voucher h3,.v43-seller-voucher p{margin:0}
.v43-seller-voucher select,.v43-seller-voucher input,.v43-seller-voucher button{min-block-size:var(--hit)}
.v43-seller-voucher input{min-width:0}
.v43-seller-voucher-error{font-weight:700}
</style>
