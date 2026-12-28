<script setup lang="ts">
import { voucherExpired, type VoucherCatalogOffer } from '../domain/voucherCatalog'
import { money } from '../domain/format'
import type { SellerOrderSummary } from '../domain/seller'

const props=defineProps<{
  offers:VoucherCatalogOffer[]; orders:SellerOrderSummary[]; codes:Record<string,string>; draft:Record<string,string>;
  busy:boolean; error:string; dirty:boolean
}>()
const emit=defineEmits<{ edit:[draft:Record<string,string>]; apply:[]; discard:[] }>()
const choices=(id:string)=>props.offers.filter(o=>o.partnerStoreId===id&&o.code!==props.draft[id]&&!voucherExpired(o))
function edit(id:string,event:Event){
  emit('edit',{...props.draft,[id]:(event.currentTarget as HTMLInputElement).value})
}
</script>

<template>
  <form class="v43-seller-voucher" aria-label="Mã gian hàng"
    :aria-busy="busy || undefined" @submit.prevent="emit('apply')">
    <h3>Mã gian hàng</h3>
    <div v-for="store in orders" :key="store.partnerStoreId!" class="field seller-code-row">
      <label :for="'voucher-seller-'+store.partnerStoreId">{{ store.sellerName }}</label>
      <input :id="'voucher-seller-'+store.partnerStoreId" :value="draft[store.partnerStoreId!] ?? ''" maxlength="50"
        autocomplete="off" autocapitalize="characters" placeholder="Nhập mã" :disabled="busy"
        @input="edit(store.partnerStoreId!,$event)">
      <details v-if="choices(store.partnerStoreId!).length" class="seller-code-applied">
        <summary>Chọn voucher của gian hàng</summary>
        <button v-for="offer in choices(store.partnerStoreId!)" :key="offer.id" class="btn light" type="button"
          :disabled="busy" @click="emit('edit',{...draft,[store.partnerStoreId!]:offer.code})">
          {{offer.code}} · {{offer.kind==='percent'?offer.value+'%':money(offer.value??0)}}{{offer.saved?' · Đã lưu':''}}
        </button>
      </details>
      <small v-if="codes[store.partnerStoreId!] && !dirty" class="seller-code-applied">Đã áp dụng</small>
    </div>
    <p v-if="error" id="checkout-seller-code-error" role="alert" class="v43-seller-voucher-error">{{ error }}</p>
    <div class="seller-code-actions">
      <button v-if="dirty || error" type="button" class="btn light seller-code-discard" :disabled="busy" @click="emit('discard')">Bỏ thay đổi</button>
      <button type="submit" class="btn light" aria-label="Áp dụng mã gian hàng"
        :disabled="busy || (!dirty && !error)">{{ busy ? 'Đang kiểm tra…' : 'Áp dụng' }}</button>
    </div>
  </form>
</template>

<style scoped>
.v43-seller-voucher{display:grid;gap:var(--space-2);min-width:0}
.v43-seller-voucher>h3{margin:0;font-size:var(--label);font-weight:650}
.seller-code-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(112px,1fr);gap:var(--space-1) var(--space-2);align-items:center}
.seller-code-row label{overflow-wrap:anywhere}
.seller-code-row input,.seller-code-actions .btn{min-height:var(--hit)}
.seller-code-row input{min-width:0;width:100%}
.seller-code-applied{grid-column:2;color:var(--secondary);font-size:var(--label)}
.seller-code-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:var(--space-2)}
.seller-code-actions .btn{font-size:var(--label);padding-inline:var(--space-3)}
.seller-code-discard{background:transparent}
.v43-seller-voucher-error{margin:0;color:var(--control-error);font-size:var(--label);line-height:1.45}
</style>
