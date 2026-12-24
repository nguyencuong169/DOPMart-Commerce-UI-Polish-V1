<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from './common/BaseButton.vue'
import type { PrepaidPurchase } from '../domain/prepaid'
import { money } from '../domain/format'
import { giftStates } from '../../../../apps/prepaid-commerce'

const props=defineProps<{item:PrepaidPurchase; featured?:boolean; focused?:boolean; confirming:boolean; managing:boolean; error?:string}>()
defineEmits<{copy:[id:string];share:[item:PrepaidPurchase];manage:[item:PrepaidPurchase];back:[];newRequest:[]}>()
const shortId=computed(()=>props.item.id.slice(-8).toUpperCase())
const statusLabel=computed(()=>{
 const item=props.item
 if(giftStates[item.status])return giftStates[item.status]
 return item.status==='PENDING'?'Chờ xác nhận đã thu tiền':item.mode==='gift'?(item.claimed?'Người nhận đã lưu thẻ':'Đã cấp · Chưa nhận'):'Đã kích hoạt'
})
const date=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
function timestamp(value:string|undefined){return value&&Number.isFinite(Date.parse(value))?date.format(Date.parse(value)):''}
const shareable=computed(()=>props.item.status==='CONFIRMED'&&!props.item.claimed&&!!props.item.claimCode)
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
   <p v-if="item.status==='PENDING'">Thẻ được cấp sau khi DOP Mart xác nhận đã thu tiền.</p>
   <p v-else-if="!shareable">Mã yêu cầu <b>#{{ shortId }}</b> · Giá mua {{ money(item.price) }}</p>
   <div v-if="shareable" class="v43-request-share">
     <small>Mã yêu cầu <b>#{{ shortId }}</b> · Giá mua {{ money(item.price) }}</small>
     <p>Chỉ gửi liên kết cho người nhận.</p>
     <BaseButton @click="$emit('share',item)">Gửi quà</BaseButton>
   </div>
   <div v-if="item.status==='PENDING'||item.claimCode" class="v43-request-meta">
     <small v-if="timestamp(item.expiresAt)&&item.status==='PENDING'">Thanh toán trước {{ timestamp(item.expiresAt) }}</small>
     <small v-if="timestamp(item.linkExpiresAt)">Hạn liên kết {{ timestamp(item.linkExpiresAt) }} · Hết hạn? Chọn Đổi liên kết.</small>
     <small v-if="item.designated">Chỉ tài khoản được chỉ định mới nhận được.</small>
     <div class="v43-request-actions">
       <BaseButton variant="light" :disabled="managing" @click="$emit('manage',item)">{{ confirming ? (item.claimCode?'Xác nhận vô hiệu link cũ và cấp lại':'Xác nhận hủy yêu cầu') : (item.claimCode?'Đổi liên kết':'Hủy yêu cầu') }}</BaseButton>
       <BaseButton variant="light" v-if="confirming" :disabled="managing" @click="$emit('back')">Quay lại</BaseButton>
     </div>
     <p v-if="confirming&&error" role="alert">{{ error }}</p>
   </div>
   <BaseButton v-if="featured" variant="light" :disabled="managing" @click="$emit('newRequest')">Tạo yêu cầu khác</BaseButton>
 </article>
</template>

<style scoped>
.v43-request-record{display:grid;gap:var(--space-2);min-inline-size:0}
.v43-request-record :is(h3,p,small){margin:0}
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
.v43-request-record .btn{max-inline-size:100%;min-block-size:var(--hit);white-space:normal}
.v43-request-record[data-focused]{outline:2px solid var(--offer-gold);outline-offset:4px;border-radius:8px}
.v43-request-record :focus-visible{outline:2px solid var(--offer-gold);outline-offset:2px}
@media(max-width:430px){.v43-request-reference{flex:1 1 auto}}
</style>
