<script setup lang="ts">
import VoucherTicket from './VoucherTicket.vue';
import {ref,computed,onMounted} from 'vue';
import {Ticket,ChevronDown} from '@lucide/vue';
import * as customer from '../../services/customer';
import {formatMoney} from '../../utils/formatMoney';
import {dealsState} from '../../stores/deals';
type Promotion={code:string;kind:string;value:number;minimum:number;remaining?:number|null};
const props=defineProps<{subtotal:number;appliedCode:string;disabled:boolean}>();
const emit=defineEmits<{choose:[code:string]}>();
const rows=ref<Promotion[]>([]),loading=ref(false),failed=ref(false),expanded=ref(false);
const sorted=computed(()=>[...rows.value].sort((a,b)=>Number(b.code===props.appliedCode)-Number(a.code===props.appliedCode)||Number(b.minimum<=props.subtotal)-Number(a.minimum<=props.subtotal)||Number(dealsState.saved.includes(b.code))-Number(dealsState.saved.includes(a.code))||a.code.localeCompare(b.code)));
async function load(){if(loading.value)return;loading.value=true;failed.value=false;try{rows.value=await customer.request<Promotion[]>('/promotions');}catch{failed.value=true;}finally{loading.value=false;}}
function toggle(){expanded.value=!expanded.value;if(expanded.value)void load();}
function description(p:Promotion){return p.kind==='percent'?'Giảm '+p.value+'% tiền hàng':p.kind==='shipping'?'Giảm phí giao tối đa '+formatMoney(p.value):'Giảm '+formatMoney(p.value);}
onMounted(load);
</script>
<template>
  <div class="voucher-picker">
    <button type="button" class="voucher-picker-toggle" :aria-expanded="expanded" @click="toggle">
      <span><Ticket :size="18" aria-hidden="true"/>{{appliedCode?'Đã áp dụng '+appliedCode:'Chọn mã ưu đãi'}}</span>
      <span>{{expanded?'Thu gọn':loading?'Đang tải…':rows.length+' mã'}}<ChevronDown :size="16" :class="{rotated:expanded}" aria-hidden="true"/></span>
    </button>
    <div v-if="expanded" class="voucher-picker-list" aria-live="polite">
      <p v-if="loading" class="voucher-message">Đang tải ưu đãi…</p>
      <div v-else-if="failed" class="voucher-message"><p>Chưa tải được danh sách. Bạn vẫn có thể nhập mã.</p><button type="button" class="purchase-text-link" @click="load">Thử lại</button></div>
      <p v-else-if="!rows.length" class="voucher-message">Hiện chưa có mã ưu đãi.</p>
      <template v-else>
        <VoucherTicket v-for="p in sorted" :key="p.code" :code="p.code" :title="description(p)" :kind="p.kind" :value-label="p.kind==='percent'?p.value+'%':formatMoney(p.value)" :condition="'Đơn từ '+formatMoney(p.minimum)+(p.remaining!=null?' · Còn '+p.remaining+' lượt':'')" :note="p.code===appliedCode?'Đã áp dụng':subtotal<p.minimum?'Thiếu '+formatMoney(p.minimum-subtotal):''" :selected="p.code===appliedCode" :unavailable="subtotal<p.minimum&&p.code!==appliedCode" :disabled="disabled||(p.code!==appliedCode&&subtotal<p.minimum)" :action="p.code===appliedCode?'Bỏ mã':subtotal<p.minimum?'Chưa đủ':'Áp dụng'" @action="emit('choose',p.code===appliedCode?'':p.code)"/>
      </template>
    </div>
  </div>
</template>
<style scoped>
.voucher-picker{margin:12px 0;min-width:0;container-type:inline-size}
.voucher-picker-toggle{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:var(--commerce-touch);padding:10px 12px;border:1px solid var(--commerce-control-line);border-radius:var(--commerce-control-radius);background:var(--commerce-paper);color:var(--commerce-ink);font:inherit;cursor:pointer;text-align:left}
.voucher-picker-toggle span{display:flex;align-items:center;gap:8px}.voucher-picker-toggle span:first-child svg{color:var(--commerce-action)}.voucher-picker-toggle span:last-child{font-size:12px;color:var(--commerce-muted)}.rotated{transform:rotate(180deg)}
.voucher-picker-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px;max-height:none;overflow:visible}
.voucher-message{grid-column:1/-1;font-size:13px;color:var(--commerce-muted)}
@container (max-width:580px){.voucher-picker-list{grid-template-columns:minmax(0,1fr)}}
.voucher-picker-toggle:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
.voucher-picker-toggle span:first-child{min-width:0;overflow-wrap:anywhere}.voucher-picker-toggle svg{flex-shrink:0}.voucher-picker-toggle span:last-child{flex-shrink:0}
.voucher-picker-toggle:hover{border-color:var(--commerce-action)}
</style>
