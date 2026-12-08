<script setup lang="ts">
import {ref,computed,onMounted} from 'vue';
import {Ticket,Truck,Percent,ChevronDown,Check} from '@lucide/vue';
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
        <article v-for="p in sorted" :key="p.code" class="checkout-coupon" :class="{selected:p.code===appliedCode, unavailable:subtotal<p.minimum&&p.code!==appliedCode}">
          <div class="coupon-stub">
            <Truck v-if="p.kind==='shipping'" :size="20" aria-hidden="true"/><Percent v-else-if="p.kind==='percent'" :size="20" aria-hidden="true"/><Ticket v-else :size="20" aria-hidden="true"/>
            <strong>{{p.kind==='percent'?p.value+'%':formatMoney(p.value)}}</strong>
            <small>{{p.kind==='shipping'?'PHÍ SHIP':'GIẢM GIÁ'}}</small>
          </div>
          <div class="coupon-body">
            <strong class="coupon-title">{{description(p)}}</strong>
            <span class="coupon-code">{{p.code}}</span>
            <small>Đơn từ {{formatMoney(p.minimum)}}<template v-if="p.remaining!=null"> · Còn {{p.remaining}} lượt</template></small>
            <div class="coupon-footer">
              <small v-if="p.code===appliedCode" class="coupon-applied"><Check :size="13"/> Đã áp dụng</small>
              <small v-else-if="subtotal<p.minimum">Thiếu {{formatMoney(p.minimum-subtotal)}}</small>
              <button type="button" class="coupon-action" :disabled="disabled||(p.code!==appliedCode&&subtotal<p.minimum)" @click="emit('choose',p.code===appliedCode?'':p.code)">{{p.code===appliedCode?'Bỏ mã':subtotal<p.minimum?'Chưa đủ':'Áp dụng'}}</button>
            </div>
          </div>
        </article>
      </template>
    </div>
  </div>
</template>
<style scoped>
.voucher-picker{margin:12px 0;min-width:0;container-type:inline-size}
.voucher-picker-toggle{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--commerce-line);border-radius:8px;background:var(--commerce-paper);color:var(--commerce-ink);font:inherit;cursor:pointer;text-align:left}
.voucher-picker-toggle span{display:flex;align-items:center;gap:8px}.voucher-picker-toggle span:first-child svg{color:var(--commerce-action)}.voucher-picker-toggle span:last-child{font-size:12px;color:var(--commerce-muted)}.rotated{transform:rotate(180deg)}
.voucher-picker-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px;max-height:none;overflow:visible}
.voucher-message{grid-column:1/-1;font-size:13px;color:var(--commerce-muted)}
.checkout-coupon{--coupon-accent:var(--commerce-action);--coupon-fill:color-mix(in srgb,var(--primary) 9%,var(--commerce-paper));display:grid;grid-template-columns:88px minmax(0,1fr);position:relative;min-width:0;min-height:116px;border:1px solid color-mix(in srgb,var(--coupon-accent) 35%,var(--commerce-line));border-radius:9px;background:var(--commerce-paper);overflow:hidden;box-sizing:border-box}
.coupon-stub{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:5px;padding:10px 9px;background:var(--coupon-fill);color:var(--coupon-accent);border-right:1px dashed color-mix(in srgb,var(--coupon-accent) 45%,var(--commerce-line));text-align:center}
.coupon-stub::before{content:"";position:absolute;left:-4px;top:0;bottom:0;width:8px;background:radial-gradient(circle at center,var(--commerce-paper) 3px,transparent 3.5px) center top/8px 12px repeat-y;pointer-events:none}
.coupon-stub::after,.coupon-body::after{content:"";position:absolute;width:12px;height:12px;border-radius:50%;background:var(--commerce-paper);border:1px solid var(--commerce-line);pointer-events:none;z-index:1}
.coupon-stub::after{right:-7px;top:-7px}.coupon-body::after{left:-7px;bottom:-7px}
.coupon-stub strong{font-size:16px;line-height:1.2;overflow-wrap:anywhere}.coupon-stub small{font-size:9px;font-weight:750;letter-spacing:.04em}
.coupon-body{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:10px 12px;min-width:0;overflow-wrap:anywhere}
.coupon-title{font-size:13px;line-height:1.35;color:var(--commerce-ink)}.coupon-code{font-size:10px;font-weight:750;letter-spacing:.04em;color:var(--coupon-accent);border:1px dashed currentColor;border-radius:4px;padding:2px 5px}
.coupon-body small{font-size:11px;color:var(--commerce-muted);line-height:1.35}.coupon-footer{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;width:100%;margin-top:auto}.coupon-footer .coupon-applied{display:flex;align-items:center;gap:3px;color:var(--commerce-success)}
.coupon-action{margin-left:auto;min-height:32px;padding:5px 10px;border:1px solid var(--primary);border-radius:7px;background:var(--primary);color:white;font:inherit;font-size:12px;font-weight:650;cursor:pointer;white-space:nowrap}.coupon-action:hover:not(:disabled){background:var(--primary-hover)}.coupon-action:focus-visible,.voucher-picker-toggle:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:2px}
.checkout-coupon.selected{border-color:var(--primary);box-shadow:inset 0 0 0 1px var(--primary)}.selected .coupon-action{background:var(--commerce-paper);color:var(--commerce-action)}
.checkout-coupon.unavailable{--coupon-accent:var(--commerce-muted);--coupon-fill:var(--commerce-neutral);border-color:var(--commerce-line)}.coupon-action:disabled{background:var(--commerce-neutral);border-color:var(--commerce-line);color:var(--commerce-muted);cursor:not-allowed;opacity:1}
@container (max-width:580px){.voucher-picker-list{grid-template-columns:minmax(0,1fr)}}
@container (max-width:300px){.checkout-coupon{grid-template-columns:72px minmax(0,1fr)}.coupon-stub strong{font-size:13px}.coupon-body{padding:9px}}
</style>
