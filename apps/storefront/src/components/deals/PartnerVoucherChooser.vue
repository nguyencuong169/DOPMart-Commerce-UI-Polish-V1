<script setup lang="ts">
import { actionLock } from "../../utils/actionLock";
import {computed,onMounted} from 'vue';
import {availablePartnerVouchers,dealsState,loadPartnerVouchers} from '../../stores/deals';
import {formatMoney} from '../../utils/formatMoney';
const props=defineProps<{storeId:string;code?:string;disabled?:boolean;quoting?:boolean;error?:string;checkingCode?:string;errorId?:string}>();
const emit=defineEmits<{pick:[code:string];clear:[]}>();
const offers=computed(()=>availablePartnerVouchers(props.storeId).filter(offer=>offer.code!==props.code || props.checkingCode===offer.code));
onMounted(()=>{if(!dealsState.partnerOffers.length)void loadPartnerVouchers();});
</script>
<template>
  <div>
    <p v-if="error" :id="errorId" class="checkout25-error" role="alert">{{error}}</p>
    <button v-if="code || checkingCode===''" type="button" class="purchase-text-link" v-bind="actionLock(!!quoting, !!disabled)" :aria-busy="checkingCode==='' || undefined" @click="emit('clear')">{{checkingCode===''?'Đang gỡ mã…':'Bỏ mã gian hàng này'}}</button>
    <details v-if="offers.length" class="cart215-vouchers">
      <summary class="purchase-text-link">Chọn voucher của gian hàng ({{offers.length}})</summary>
      <div class="customer216-voucher-actions">
        <button v-for="offer in offers" :key="offer.id" type="button" class="purchase-btn purchase-btn-outline"
          :aria-pressed="code===offer.code && checkingCode!==offer.code" :aria-busy="checkingCode===offer.code || undefined" v-bind="actionLock(!!quoting, !!disabled || code===offer.code)" @click="emit('pick',offer.code)">
          {{offer.code}} · giảm {{offer.kind==='percent'?offer.value+'%':formatMoney(offer.value??0)}}<template v-if="offer.saved"> · Đã lưu</template>
          <template v-if="offer.minimum"> · từ {{formatMoney(offer.minimum)}}</template>
          <template v-if="offer.accountLimit"> · {{offer.accountLimit}} lượt</template><template v-if="checkingCode===offer.code"> · Đang kiểm tra…</template>
        </button>
      </div>
    </details>
    <p v-else-if="dealsState.partnerError" class="purchase-note">{{dealsState.partnerError}} <button type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button></p>
  </div>
</template>
