<script setup lang="ts">
import {computed, onMounted, ref} from 'vue';
import { Store } from '@lucide/vue';
import {useVoucherCardAction} from '../../composables/useVoucherCardAction';
import {shoppingForGroup} from '../../stores/groupShopping';
import {useRouter,useRoute,RouterLink} from 'vue-router';
import DopAsyncButton from "../common/DopAsyncButton.vue";
import VoucherCard,{type VoucherItem} from './VoucherCard.vue';
import {availablePartnerVouchers,dealsState,dealsOffline,loadPartnerVouchers,savePartnerVoucher,type PartnerOffer} from '../../stores/deals';
import {connected,sessionRevision} from '../../services/customer';
import {actions} from '../../runtime/storefront';
import {formatMoney} from '../../utils/formatMoney';
import {viDateTimeShort} from '../../utils/formatDate';
const props=defineProps<{storeId?:string;hideLoadError?:boolean;marketLocked?:boolean;marketEpoch?:number}>();
const router=useRouter(),route=useRoute();
const v1=__STOREFRONT_DESIGN__==='v1';
const market=()=>v1&&route.name==='partner-market';
const action=useVoucherCardAction({blocked:()=>market()&&!!props.marketLocked,epoch:()=>market()?props.marketEpoch:undefined});
const offers=computed(()=>availablePartnerVouchers(props.storeId));
const saving=ref('');
const offline=computed(()=>v1&&((route.name==='deals'&&dealsOffline.value)||(market()&&!!props.marketLocked)));
const retrying=ref(false);
const retryMessage=ref('');
async function retryPartner(){
  if(!v1){void loadPartnerVouchers(true);return;}
  if(offline.value||retrying.value||dealsState.partnerLoading)return;
  retryMessage.value=dealsState.partnerError;
  retrying.value=true;
  try{await loadPartnerVouchers();}finally{retrying.value=false;}
}

const date=viDateTimeShort;
function item(p:PartnerOffer):VoucherItem{
  return {code:p.code,title:p.code,issuer:p.issuerName,issuerKind:'partner',benefitLabel:'Giảm',benefit:p.kind==='percent'?p.value+'%':formatMoney(p.value??0),
    condition:(p.minimum?'Món nguyên giá từ '+formatMoney(p.minimum):'Chỉ món lẻ nguyên giá')+(p.accountLimit?' · '+p.accountLimit+' lượt/tài khoản':''),
    expiry:p.endsAt?'Đến '+date.format(new Date(p.endsAt)):'',desc:'',amount:p.value??0,tone:'peach'};
}
async function save(p:PartnerOffer){
  if(!connected.value){await router.push({name:'login',query:{redirect:route.fullPath}});return;}
  const epoch=sessionRevision();
  saving.value=p.id;
  const ok=await savePartnerVoucher(p.id);
  saving.value='';
  if(epoch!==sessionRevision())return;
  actions.showToast(ok?'Đã lưu mã '+p.code+' · '+p.issuerName:dealsState.mutationError||'Chưa lưu được voucher. Thử lại. ',ok?'success':'error');
  if(!ok)void loadPartnerVouchers(true);
}
const reserveRetryLabels=['Thử lại','Đang tải…'];
onMounted(()=>{if(!offline.value&&!dealsState.partnerOffers.length)void loadPartnerVouchers();});
</script>
<template>
  <section :id="storeId?undefined:'deals-partner-vouchers'" class="partner-voucher-shelf" v-if="offers.length||(!storeId&&(dealsState.partnerError||retrying))" aria-label="Voucher gian hàng liên kết">
    <div class="partner-voucher-heading" data-voucher-issuer="partner">
      <h3 tabindex="-1"><Store :size="19" aria-hidden="true"/> {{storeId?'Voucher của gian hàng':'Voucher gian hàng liên kết'}} <span v-if="offers.length" class="voucher-shelf-count">{{offers.length}} mã</span></h3>
      <RouterLink v-if="connected&&offers.some(p=>p.saved)" to="/account?tab=vouchers" class="purchase-text-link">Kho mã của tôi</RouterLink>
    </div>
    <p v-if="(dealsState.partnerError||retrying)&&!hideLoadError" role="status" :class="v1?'commerce214-stale':'purchase-note'">{{dealsState.partnerError||retryMessage}}
      <DopAsyncButton v-if="v1" variant="ghost" class="purchase-text-link" icon="refresh" lock-width
        :phase="retrying||dealsState.partnerLoading?'checking':'retry'" :label="retrying||dealsState.partnerLoading?'Đang tải…':'Thử lại'" :reserve-labels="reserveRetryLabels"
        :disabled="offline||retrying||dealsState.partnerLoading" @click="retryPartner"/>
      <button v-else type="button" class="purchase-text-link" @click="loadPartnerVouchers(true)">Thử lại</button>
    </p>
    <div v-if="offers.length" class="voucher-strip" role="region" :tabindex="offers.length>1?0:undefined" aria-label="Danh sách voucher gian hàng liên kết">
      <VoucherCard v-for="offer in offers" :key="offer.id" :v="item(offer)" :is-saved="!!offer.saved" :target-id="offer.id" :for-group="shoppingForGroup"
        :busy="offline||(v1&&(route.name==='deals'||market())&&!!dealsState.partnerError)||dealsState.walletBusy||dealsState.partnerLoading||(v1&&(!!action.active.value||!!action.checking.value))"
        :saving="v1?action.active.value===action.key(offer):saving===offer.id"
        :checking="v1&&action.checking.value===action.key(offer)"
        :problem="v1?action.problem(offer):undefined"
        @save="v1?action.save(offer):save(offer)" @check="action.check(offer)" @use="action.use(offer)" />
    </div>
  </section>
</template>
