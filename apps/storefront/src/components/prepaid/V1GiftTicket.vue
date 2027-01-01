<script setup lang="ts">
import { type CSSProperties } from 'vue'
import { formatMoney } from '../../utils/formatMoney'
import { v1GiftHeroName, type PrepaidPlan, type V1GiftConcept } from '../../utils/prepaidCards'
import V1GiftBreakArtwork from './V1GiftBreakArtwork.vue'
import artwork from '../../assets/images/gift/hero-reference.webp'
defineProps<{plan:Pick<PrepaidPlan,"name"|"faceValue"> & Partial<Pick<PrepaidPlan,"price">>; flipped?:boolean; frontOnly?:boolean; compact?:boolean; concept:V1GiftConcept}>()
const art:Record<number,{edition:string;x:number;y:number;w:number}> = {
  100000:{edition:'01',x:259,y:151,w:150},
  200000:{edition:'02',x:280,y:362,w:128},
  300000:{edition:'03',x:259,y:556,w:150},
  500000:{edition:'04',x:259,y:757,w:150},
  1000000:{edition:'05',x:279,y:985,w:128},
}
const amountLabel=(p:Pick<PrepaidPlan,"name"|"faceValue">)=>p.faceValue%1000000===0 ? p.faceValue/1000000+'M' : p.faceValue%1000===0?p.faceValue/1000+'K':formatMoney(p.faceValue)
const title=(p:Pick<PrepaidPlan,"name"|"faceValue">)=>v1GiftHeroName(p.faceValue)??p.name
function sprite(p:Pick<PrepaidPlan,"name"|"faceValue">):CSSProperties{
  const a=art[p.faceValue];if(!a)return {}
  return {'--sprite-w':100*863/a.w+'%','--sprite-x':-100*a.x/a.w+'%','--sprite-y':-100*a.y/a.w+'%'} as CSSProperties
}
</script>
<template>
        <span v-if="compact" class="prepaid-v1-compact-ticket" aria-hidden="true">
          <V1GiftBreakArtwork v-if="concept==='break-club'" :face-value="plan.faceValue" :compact="compact"/>
          <span v-else-if="art[plan.faceValue]" class="prepaid-v1-hero-emblem" :style="sprite(plan)"><img :src="artwork" alt="" draggable="false" /></span>
          <small>DOP Gift</small><b>{{amountLabel(plan)}}</b>
        </span>
        <span v-else class="prepaid-v1-hero-inner">
          <span class="prepaid-v1-hero-face prepaid-v1-hero-front" :aria-hidden="flipped">
            <V1GiftBreakArtwork v-if="concept==='break-club'" :face-value="plan.faceValue" :compact="compact"/>
          <span v-else-if="art[plan.faceValue]" class="prepaid-v1-hero-emblem" :style="sprite(plan)"><img :src="artwork" alt="" draggable="false" /></span>
            <span class="prepaid-v1-hero-brand">DOP Mart<span>✦</span><small>{{concept==='break-club'?'SMALL MONEY. BIG HAPPINESS.':'HERO COLLECTION'}}</small></span>
            <span v-if="plan.faceValue===1000000" class="prepaid-v1-hero-vip">VIP</span>
            <strong class="prepaid-v1-hero-name">{{ concept==='break-club'?'THẺ TRẢ TRƯỚC':title(plan) }}</strong>
            <span class="prepaid-v1-hero-amount">{{ amountLabel(plan) }}<small>{{ plan.faceValue===1000000?'VIP EDITION':concept==='break-club'?'BREAK CLUB':'HERO EDITION' }} · {{ art[plan.faceValue]?.edition??'GIFT' }}</small></span>
          </span>
          <span v-if="!frontOnly" class="prepaid-v1-hero-face prepaid-v1-hero-back" :aria-hidden="!flipped">
            <V1GiftBreakArtwork v-if="concept==='break-club'" :face-value="plan.faceValue" stage/>
            <span class="prepaid-v1-hero-brand">DOP Mart<span>✦</span></span>
            <span class="prepaid-v1-hero-real"><span>Giá trị thực tế của thẻ</span><b>{{formatMoney(plan.faceValue)}}</b></span>
            <span class="prepaid-v1-hero-terms"><b>SỬ DỤNG</b><span>Chờ đối soát, lưu ví hoặc tặng thẻ. Trừ dần số dư tại DOP Mart.</span></span>
            <span class="prepaid-v1-hero-terms"><b>LƯU Ý</b><span>{{ (plan.price??plan.faceValue)<plan.faceValue?'Chỉ món lẻ nguyên giá. Không dùng combo, món giảm giá, gian hàng liên kết; không cộng dồn voucher.':'Chỉ dùng tại DOP Mart; không dùng cho gian hàng liên kết hoặc phí giao hàng.' }}</span></span>
          </span>
        </span>
</template>
