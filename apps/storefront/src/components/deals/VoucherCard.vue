<script setup lang="ts">
import { actionLock } from "../../utils/actionLock";
import { Check, LoaderCircle, Store, Ticket } from '@lucide/vue';
import { computed, ref, watch, onBeforeUnmount, useId } from 'vue';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import { shoppingForGroup } from '../../stores/groupShopping';

export interface VoucherItem {
  code: string;
  issuer?:string;
  issuerKind?:'dop'|'partner';
  expiry?:string;
  title: string;
  desc: string;
  amount: number;
  tone?: string;
  icon?: string;
  iconBg?: string;
  benefit?: string;
  benefitLabel?: string;
  condition?: string;
}
const props=defineProps<{v: VoucherItem; isSaved: boolean; busy?: boolean; saving?: boolean; checking?:boolean; problem?:{message:string;uncertain:boolean}}>();
const emit = defineEmits<{save: [code: string, amount: number]; use: []; check: []}>();
const v1=__STOREFRONT_DESIGN__==='v1';
const confirmed=ref(false), ownSave=ref(false), messageId=useId();
let timer:ReturnType<typeof setTimeout>|undefined;
watch(()=>[props.saving,props.isSaved] as const,([saving,saved],[wasSaving,wasSaved])=>{
 if(saving&&!wasSaving&&!saved)ownSave.value=true;
 if(!saving&&wasSaving){
  if(saved&&ownSave.value){confirmed.value=true;clearTimeout(timer);timer=setTimeout(()=>confirmed.value=false,800);}
  ownSave.value=false;
 }
 if(!saved&&wasSaved){confirmed.value=false;clearTimeout(timer);}
});
onBeforeUnmount(()=>clearTimeout(timer));
const phase=computed(()=>props.saving?'pending':props.checking?'checking':props.problem?.uncertain?'recovery':
 confirmed.value&&props.isSaved?'success':props.isSaved?'next':props.problem?'retry':'idle');
const label=computed(()=>phase.value==='pending'?'Đang lưu…':phase.value==='checking'?'Đang kiểm tra…':
 phase.value==='recovery'?'Kiểm tra lại':phase.value==='success'?'Đã lưu':phase.value==='next'?(shoppingForGroup.value?'Mở giỏ nhóm':'Sử dụng'):'Lưu mã');
const name=computed(()=>label.value+' '+props.v.code+(props.v.issuer&&props.v.issuer!=='DOP Mart'?' · '+props.v.issuer:''));
function press(){
 if(props.busy||props.saving||props.checking||confirmed.value)return;
 if(props.problem?.uncertain)emit('check');
 else if(props.isSaved)emit('use');
 else emit('save',props.v.code,props.v.amount);
}

</script>

<template>
  <article class="voucher-ticket" :class="v.tone" :data-voucher-issuer="v.issuerKind ?? 'dop'">
    <div class="v1-voucher-value">
      <span>{{ v.benefitLabel }}</span>
      <strong>{{ v.benefit }}</strong>
    </div>
    <div class="v1-voucher-summary">
      <small v-if="v.issuer" class="voucher-code voucher-issuer-name"><Store v-if="v.issuerKind==='partner'" :size="14" aria-hidden="true"/><Ticket v-else :size="14" aria-hidden="true"/><span>{{v.issuer}}</span></small>
      <h3>{{ v.title }}</h3>
      <span v-if="v.title !== v.code" class="voucher-code">{{ v.code }}</span>
      <p class="voucher-ticket-description">{{ v.condition || v.desc }}</p>
      <small v-if="v.expiry" class="voucher-ticket-description">{{v.expiry}}</small>
    </div>
    <DopAsyncButton v-if="v1" class="btn-save-code" :class="phase==='next' ? 'btn-primary' : 'btn-secondary'"
      :variant="phase==='next' ? 'primary' : 'outline'" :label="label" :phase="phase"
      :icon="phase==='idle'?'none':phase==='recovery'?'search':'arrow'"
      v-bind="actionLock(!!busy)" :phase-labels="['Đang lưu…','Đang kiểm tra…','Mở giỏ nhóm']" :aria-label="name" :described-by="problem?messageId:undefined" @click="press" />
    <p v-if="v1&&problem&&!saving&&!checking" :id="messageId" class="voucher-action-error dop-action-status" role="alert" data-tone="error">{{problem.message}}</p>
    <button v-if="!v1" type="button" class="btn-save-code" :class="{saved:isSaved}"
      :disabled="isSaved || busy" :aria-busy="saving || undefined"
      :aria-label="(isSaved ? 'Đã lưu ' : 'Lưu mã ') + v.code + (v.issuer && v.issuer!=='DOP Mart' ? ' · '+v.issuer : '')"
      @click="emit('save',v.code,v.amount)">
      <LoaderCircle v-if="saving" :size="15" class="commerce214-spinner" aria-hidden="true" />
      <Check v-else-if="isSaved" :size="15" aria-hidden="true" />
      <span>{{ saving ? 'Đang lưu…' : isSaved ? 'Đã lưu' : 'Lưu mã' }}</span>
    </button>
  </article>
</template>
