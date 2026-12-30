<script setup lang="ts">
import DopAsyncButton from '../common/DopAsyncButton.vue';
import {computed,onMounted} from 'vue';
import {availablePartnerVouchers,dealsState,loadPartnerVouchers} from '../../stores/deals';
import {formatMoney} from '../../utils/formatMoney';
const props=defineProps<{storeId:string;code?:string;disabled?:boolean;error?:string;checkingCode?:string;errorId?:string}>();
const emit=defineEmits<{pick:[code:string];clear:[]}>();
const offers=computed(()=>availablePartnerVouchers(props.storeId).filter(offer=>offer.code!==props.code || props.checkingCode===offer.code));
const v1=__STOREFRONT_DESIGN__==='v1';
function offerLabel(offer:(typeof offers.value)[number]){
  return offer.code+' · giảm '+(offer.kind==='percent'?offer.value+'%':formatMoney(offer.value??0))+(offer.saved?' · Đã lưu':'')+(offer.minimum?' · từ '+formatMoney(offer.minimum):'')+(offer.accountLimit?' · '+offer.accountLimit+' lượt':'');
}
onMounted(()=>{if(!dealsState.partnerOffers.length)void loadPartnerVouchers();});
</script>
<template>
  <div>
    <p v-if="error" :id="errorId" class="checkout25-error" role="alert">{{error}}</p>
    <DopAsyncButton v-if="v1&&(code||checkingCode==='')" class="purchase-text-link" variant="ghost" icon="none" lock-width
      :label="checkingCode===''?'Đang gỡ mã…':'Bỏ mã gian hàng này'" :phase="checkingCode===''?'checking':'idle'"
      :phase-labels="{idle:'Bỏ mã gian hàng này',checking:'Đang gỡ mã…'}" :disabled="disabled" @click="emit('clear')"/>
    <button v-else-if="code || checkingCode===''" type="button" class="purchase-text-link" :disabled="disabled" :aria-busy="checkingCode==='' || undefined" @click="emit('clear')">{{checkingCode===''?'Đang gỡ mã…':'Bỏ mã gian hàng này'}}</button>
    <details v-if="offers.length" class="cart215-vouchers">
      <summary class="purchase-text-link">Chọn voucher của gian hàng ({{offers.length}})</summary>
      <div class="customer216-voucher-actions">
        <template v-for="offer in offers" :key="offer.id">
        <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="none" lock-width
          :label="offerLabel(offer)+(checkingCode===offer.code?' · Đang kiểm tra…':'')" :phase="checkingCode===offer.code?'checking':'idle'"
          :phase-labels="{idle:offerLabel(offer),checking:offerLabel(offer)+' · Đang kiểm tra…'}"
          :aria-pressed="code===offer.code&&checkingCode!==offer.code" :disabled="disabled||code===offer.code" @click="emit('pick',offer.code)"/>
        <button v-else type="button" class="purchase-btn purchase-btn-outline"
          :aria-pressed="code===offer.code && checkingCode!==offer.code" :aria-busy="checkingCode===offer.code || undefined" :disabled="disabled||code===offer.code" @click="emit('pick',offer.code)">
          {{offer.code}} · giảm {{offer.kind==='percent'?offer.value+'%':formatMoney(offer.value??0)}}<template v-if="offer.saved"> · Đã lưu</template>
          <template v-if="offer.minimum"> · từ {{formatMoney(offer.minimum)}}</template>
          <template v-if="offer.accountLimit"> · {{offer.accountLimit}} lượt</template><template v-if="checkingCode===offer.code"> · Đang kiểm tra…</template>
        </button>
        </template>
      </div>
    </details>
    <p v-else-if="dealsState.partnerError" class="purchase-note">{{dealsState.partnerError}} <button type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button></p>
  </div>
</template>
