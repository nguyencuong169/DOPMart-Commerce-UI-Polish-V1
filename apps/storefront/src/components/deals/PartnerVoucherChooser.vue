<script setup lang="ts">
import {computed,onMounted} from 'vue';
import {availablePartnerVouchers,dealsState,loadPartnerVouchers} from '../../stores/deals';
import {formatMoney} from '../../utils/formatMoney';
const props=defineProps<{storeId:string;code?:string;disabled?:boolean;error?:string}>();
const emit=defineEmits<{pick:[code:string];clear:[]}>();
const offers=computed(()=>availablePartnerVouchers(props.storeId).filter(offer=>offer.code!==props.code));
onMounted(()=>{if(!dealsState.partnerOffers.length)void loadPartnerVouchers();});
</script>
<template>
  <div>
    <p v-if="error" class="checkout25-error" role="alert">{{error}}</p>
    <button v-if="code" type="button" class="purchase-text-link" :disabled="disabled" @click="emit('clear')">Bỏ mã gian hàng này</button>
    <details v-if="offers.length" class="cart215-vouchers">
      <summary class="purchase-text-link">Chọn voucher của gian hàng ({{offers.length}})</summary>
      <div class="customer216-voucher-actions">
        <button v-for="offer in offers" :key="offer.id" type="button" class="purchase-btn purchase-btn-outline"
          :aria-pressed="code===offer.code" :disabled="disabled||code===offer.code" @click="emit('pick',offer.code)">
          {{offer.code}} · giảm {{offer.kind==='percent'?offer.value+'%':formatMoney(offer.value??0)}}<template v-if="offer.saved"> · Đã lưu</template>
          <template v-if="offer.minimum"> · từ {{formatMoney(offer.minimum)}}</template>
          <template v-if="offer.accountLimit"> · {{offer.accountLimit}} lượt</template>
        </button>
      </div>
    </details>
    <p v-else-if="dealsState.partnerError" class="purchase-note">{{dealsState.partnerError}} <button type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button></p>
  </div>
</template>
