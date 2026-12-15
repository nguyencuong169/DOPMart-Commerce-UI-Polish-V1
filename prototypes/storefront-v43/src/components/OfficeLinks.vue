<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import ProductPack from './ProductPack.vue'
const props=defineProps<{groupArt?:number[];storeArt?:number[]}>()
const links = [
 {action:'group',icon:'people',short:'Đặt nhóm',title:'Đặt hàng nhóm',copy:'Cùng chọn món, gộp đơn và chia tiền.',items:[0,8,2]},
 {action:'stores',icon:'store',short:'Gian hàng liên kết',title:'Gian hàng liên kết',copy:'Khám phá các cửa hàng liên kết.',items:[4,12]},
 {action:'ads',icon:'board',short:'Tin rao vặt',title:'Tin rao vặt',copy:'Mua, bán và tặng đồ cho đồng nghiệp.',items:[]},
]
</script>
<template>
 <button v-for="link in links" :key="link.action" type="button" class="office-link" :data-act="link.action"
  :aria-label="link.title" :aria-haspopup="link.action === 'group' ? undefined : 'dialog'">
  <span class="office-short"><AppIcon :name="link.icon"/>{{ link.short }}</span>
  <span class="office-copy"><strong>{{ link.title }}</strong><span>{{ link.copy }}</span><AppIcon name="brush-arrow" class="brush-arrow"/></span>
  <span class="office-art" aria-hidden="true">
   <ProductPack v-for="id in (link.action==='group'?props.groupArt:link.action==='stores'?props.storeArt:undefined) ?? link.items" :key="id" :sku="id"/>
   <svg v-if="link.action==='ads'" viewBox="0 0 200 200">
    <defs>
     <linearGradient id="horn" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".6" stop-color="#d5eaff"/><stop offset="1" stop-color="#7199df"/></linearGradient>
     <linearGradient id="rim"><stop stop-color="#962430"/><stop offset="1" stop-color="#ff5058"/></linearGradient>
    </defs>
    <g transform="rotate(-18 100 100)">
     <path fill="#153d82" d="M45 102h29l8 67q-2 8-21 4z"/>
     <rect x="13" y="77" width="61" height="42" rx="15" fill="url(#rim)"/>
     <path fill="url(#horn)" d="M54 77Q88 78 132 36v124q-44-41-78-41z"/>
     <ellipse cx="132" cy="98" rx="32" ry="64" fill="url(#rim)"/>
     <ellipse cx="135" cy="98" rx="24" ry="54" fill="#921d3e"/>
     <path fill="url(#horn)" d="M111 78Q144 81 144 98T111 118z"/>
     <path d="M174 72l13-9m-10 35h17m-20 26 13 9" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/>
    </g>
   </svg>
  </span>
 </button>
</template>
