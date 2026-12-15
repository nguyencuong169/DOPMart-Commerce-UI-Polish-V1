<script setup lang="ts">
import ProductPack from './ProductPack.vue'
import classifiedsArtwork from '../assets/office/v43-classified-pinboard.svg?no-inline'
import { catalogState } from '../domain/catalog'

const props=defineProps<{storeArt?:number[]}>()
const apiOrigin=(import.meta.env.VITE_V43_API_BASE_URL || '/api').replace(/\/$/,'').replace(/\/api$/i,'')
const groupArtwork=apiOrigin+'/uploads/content/v43-group-tray.svg'
const links = [
 {action:'group',style:'white',title:'Đặt hàng nhóm',copy:'Chọn món cho từng người, gộp đơn và chia tiền sau giảm giá.',items:[0,8,2],artwork:catalogState==='demo'?undefined:groupArtwork},
 {action:'ads',style:'black',title:'Tin rao vặt',heading:'Rao vặt',copy:'Mua, bán hoặc tặng đồ cho đồng nghiệp.',items:[],artwork:classifiedsArtwork},
 {action:'stores',style:'blue',title:'Gian hàng liên kết',copy:'Thêm lựa chọn cho giờ nghỉ từ các cửa hàng đối tác.',items:[4,12]},
]

</script>
<template>
 <button v-for="link in links" :key="link.action" type="button" class="promo office-link" :class="link.style" :data-act="link.action"
  :aria-label="link.title" :aria-haspopup="link.action === 'group' ? undefined : 'dialog'">
  <span class="tile-copy"><strong>{{ link.heading ?? link.title }}</strong><span>{{ link.copy }}</span></span>
  <i v-if="link.action==='stores'" class="ice" aria-hidden="true"></i>
  <span class="office-art" aria-hidden="true">
   <img v-if="link.artwork" :src="link.artwork" class="office-illustration" width="256" height="200"
     alt="" decoding="async" draggable="false" @error="($event.target as HTMLImageElement).hidden=true" />
   <template v-else><ProductPack v-for="id in (link.action==='stores'?props.storeArt:undefined) ?? link.items" :key="id" :sku="id"/></template>
  </span>
 </button>
</template>
