<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import BaseButton from './common/BaseButton.vue'
import { giftClaimUrl, parsePrepaidCode, type PrepaidPurchase } from '../domain/prepaid'
import { money } from '../domain/format'
import { giftStates } from '../../../../apps/prepaid-commerce'
import { copyText } from '../../../../apps/clipboard-copy'

const props=defineProps<{item:PrepaidPurchase; featured?:boolean; focused?:boolean; confirming:boolean; managing:boolean; error?:string; canShare:()=>boolean}>()
defineEmits<{copy:[id:string];manage:[item:PrepaidPurchase];back:[];newRequest:[]}>()
const shortId=computed(()=>props.item.id.slice(-8).toUpperCase())
const statusLabel=computed(()=>{
 const item=props.item
 if(giftStates[item.status])return giftStates[item.status]
 return item.status==='PENDING'?'Chờ xác nhận đã thu tiền':item.mode==='gift'?(item.claimed?'Người nhận đã lưu thẻ':'Đã cấp · Chưa nhận'):'Đã kích hoạt'
})
const date=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
function timestamp(value:string|undefined){return value&&Number.isFinite(Date.parse(value))?date.format(Date.parse(value)):''}
const shareable=computed(()=>props.item.status==='CONFIRMED'&&props.item.mode==='gift'&&!props.item.claimed&&!!parsePrepaidCode(props.item.claimCode))
const expired=computed(()=>Number.isFinite(Date.parse(props.item.linkExpiresAt??''))&&Date.parse(props.item.linkExpiresAt??'')<=Date.now())
type ShareKind='code'|'link'
const copying=ref(false), shareNotice=ref(''), fallbackKind=ref<ShareKind|null>(null)
const fallbackField=ref<HTMLTextAreaElement>()
let shareSeq=0
const shareValue=(kind:ShareKind)=>kind==='code'?parsePrepaidCode(props.item.claimCode):giftClaimUrl(props.item.claimCode??'',location.href)
const fallbackValue=computed(()=>shareable.value&&!expired.value&&!props.managing&&fallbackKind.value?shareValue(fallbackKind.value):null)
watch([()=>props.item.claimCode,()=>props.item.status,()=>props.item.claimed,()=>props.item.linkExpiresAt,()=>props.managing],()=>{
 ++shareSeq;copying.value=false;shareNotice.value='';fallbackKind.value=null
},{flush:'sync'})
async function share(kind:ShareKind,event:MouseEvent){
 if(!props.canShare()||!shareable.value||props.managing||copying.value)return
 fallbackKind.value=null;shareNotice.value=''
 if(Number.isFinite(Date.parse(props.item.linkExpiresAt??''))&&Date.parse(props.item.linkExpiresAt??'')<=Date.now()){
  shareNotice.value='Mã đã hết hạn. Chọn Đổi liên kết để cấp mã mới.';return
 }
 const value=shareValue(kind)
 if(!value)return
 const seq=++shareSeq
 copying.value=true
 const copied=await copyText(value,event.currentTarget instanceof HTMLElement?event.currentTarget:null)
 if(seq!==shareSeq||!props.canShare()||!shareable.value)return
 copying.value=false
 const label=kind==='code'?'mã nhận quà':'liên kết nhận quà'
 if(copied){shareNotice.value='Đã sao chép '+label+'.';return}
 fallbackKind.value=kind
 shareNotice.value='Hãy chọn và sao chép '+label+' trong ô dưới đây.'
 await nextTick()
 if(seq===shareSeq&&props.canShare()&&shareable.value){
  fallbackField.value?.focus({preventScroll:true});fallbackField.value?.select()
 }
}

</script>

<template>
 <article :id="'v43-purchase-'+item.id" tabindex="-1" :data-focused="focused || undefined"
   class="v43-request-record" :class="{ 'v43-request-featured': featured }">
   <header class="v43-request-head">
     <div>
       <h3 v-if="featured" role="status">{{ statusLabel }}</h3>
       <strong v-else>{{ item.name }}</strong>
       <small>{{ featured ? item.name+' · ' : '' }}{{ item.mode==='gift'?'Gửi tặng':'Mua cho mình' }}</small>
     </div>
     <span v-if="!featured" class="v43-request-pill">{{ statusLabel }}</span>
   </header>
   <div v-if="item.status==='PENDING'" class="v43-request-payment">
     <div><small>Số tiền cần nộp tại quầy</small><strong class="v43-request-amount">{{ money(item.price) }}</strong></div>
     <div class="v43-request-reference">
       <small>Mã yêu cầu <b>#{{ shortId }}</b></small>
       <BaseButton :variant="featured?'main':'light'" :aria-label="'Sao chép mã yêu cầu #'+shortId" @click="$emit('copy',item.id)">Sao chép mã yêu cầu</BaseButton>
     </div>
   </div>
   <p v-if="item.status==='PENDING'">Thẻ được cấp sau khi DOP Mart xác nhận đã thu tiền. Mã yêu cầu chỉ để đối soát, không dùng nhận quà.</p>
   <p v-else-if="!shareable">Mã yêu cầu <b>#{{ shortId }}</b> · Giá mua {{ money(item.price) }}</p>
   <section v-if="shareable" class="v43-request-share" :aria-labelledby="'v43-gift-heading-'+item.id">
     <div class="v43-gift-info">
       <div><small class="v43-gift-kicker">THẺ QUÀ TẶNG</small><h4 :id="'v43-gift-heading-'+item.id">Sẵn sàng gửi quà</h4></div>
       <strong class="v43-request-amount">{{ money(item.faceValue) }}</strong>
     </div>
     <small>Mã yêu cầu <b>#{{ shortId }}</b> · Giá mua {{ money(item.price) }}</small>
     <p>Gửi mã để người nhận nhập thủ công, hoặc gửi liên kết để nhận trực tiếp. Mã đối soát không dùng để nhận quà.</p>
     <small v-if="expired">Mã nhận quà và liên kết đã hết hạn. Chọn Đổi liên kết để cấp lại.</small>
     <div v-else class="v43-request-actions">
       <BaseButton :disabled="managing||copying" @click="share('code',$event)">Sao chép mã nhận quà</BaseButton>
       <BaseButton variant="light" :disabled="managing||copying" @click="share('link',$event)">Sao chép liên kết</BaseButton>
     </div>
     <small>Chỉ chia sẻ mã hoặc liên kết với người nhận.</small>
     <p v-if="shareNotice" role="status" class="v43-gift-copy-notice">{{ shareNotice }}</p>
     <label v-if="fallbackValue" class="v43-gift-copy-field">
       <small>{{ fallbackKind==='code'?'Mã nhận quà':'Liên kết nhận quà' }}</small>
       <textarea ref="fallbackField" readonly :value="fallbackValue" rows="2" autocomplete="off" spellcheck="false" @focus="($event.target as HTMLTextAreaElement).select()" />
     </label>
   </section>
   <div v-if="item.status==='PENDING'||item.claimCode" class="v43-request-meta">
     <small v-if="timestamp(item.expiresAt)&&item.status==='PENDING'">Thanh toán trước {{ timestamp(item.expiresAt) }}</small>
     <small v-if="timestamp(item.linkExpiresAt)">Hạn mã và liên kết {{ timestamp(item.linkExpiresAt) }}</small>
     <small v-if="item.designated">Chỉ tài khoản được chỉ định mới nhận được.</small>
     <div class="v43-request-actions">
       <BaseButton variant="light" :disabled="managing" @click="$emit('manage',item)">{{ confirming ? (item.claimCode?'Xác nhận vô hiệu mã và link cũ':'Xác nhận hủy yêu cầu') : (item.claimCode?'Đổi liên kết':'Hủy yêu cầu') }}</BaseButton>
       <BaseButton variant="light" v-if="confirming" :disabled="managing" @click="$emit('back')">Quay lại</BaseButton>
       <BaseButton v-if="featured&&!confirming" variant="light" :disabled="managing" @click="$emit('newRequest')">Tạo yêu cầu khác</BaseButton>
     </div>
     <p v-if="confirming&&error" role="alert">{{ error }}</p>
   </div>
   <BaseButton v-if="featured&&item.status!=='PENDING'&&!item.claimCode" variant="light" :disabled="managing" @click="$emit('newRequest')">Tạo yêu cầu khác</BaseButton>
 </article>
</template>

<style scoped>
.v43-request-record{display:grid;gap:var(--space-2);min-inline-size:0}
.v43-request-record :is(h3,h4,p,small){margin:0}
.v43-request-record h3{font-size:1rem;line-height:1.3}
.v43-request-record :is(p,small){color:var(--secondary);overflow-wrap:anywhere}
.v43-request-record small{display:block}
.v43-request-head{display:flex;align-items:start;justify-content:space-between;gap:var(--space-2);flex-wrap:wrap}
.v43-request-head>div{display:grid;gap:var(--space-1)}
.v43-request-pill{border:1px solid var(--divider);border-radius:999px;padding:4px 8px;font-size:var(--label);color:var(--secondary)}
.v43-request-payment{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--space-2);align-items:center;padding-block:var(--space-2);border-block:1px solid var(--divider)}
.v43-request-payment>div{display:grid;gap:var(--space-1);min-inline-size:0}
.v43-request-amount{font-size:1.15rem;color:var(--on-brand);font-weight:830;font-variant-numeric:tabular-nums}
.v43-request-featured .v43-request-amount{font-size:var(--price)}
.v43-request-reference b{font-size:var(--label);color:var(--on-brand);font-variant-numeric:tabular-nums}
.v43-request-share,.v43-request-meta{display:grid;gap:var(--space-2)}
.v43-request-actions{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.v43-request-record .btn{inline-size:fit-content;justify-self:start;max-inline-size:100%;min-block-size:var(--hit);white-space:normal}
.v43-request-share{border-block:1px solid var(--divider);padding:var(--space-3) 0}
.v43-gift-info{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.v43-gift-info>div{display:grid;gap:var(--space-1)}
.v43-gift-info h4{font-size:1.08rem;color:var(--on-brand)}
.v43-request-record .v43-gift-kicker{font-size:var(--label);font-weight:750;letter-spacing:.08em;color:var(--offer-gold)}
.v43-gift-copy-field{display:grid;gap:6px}
.v43-gift-copy-field textarea{inline-size:100%;box-sizing:border-box;min-inline-size:0;resize:vertical;color:var(--on-brand);background:var(--control-fill);border:1px solid var(--divider);border-radius:10px;padding:10px;font:inherit;font-size:16px;overflow-wrap:anywhere;user-select:text}
.v43-request-record .v43-gift-copy-notice{color:var(--on-brand);font-size:var(--label)}

.v43-request-record[data-focused]{outline:2px solid var(--offer-gold);outline-offset:4px;border-radius:8px}
.v43-request-record :focus-visible{outline:2px solid var(--offer-gold);outline-offset:2px}
@media(max-width:430px){.v43-request-reference{flex:1 1 auto}}
</style>
