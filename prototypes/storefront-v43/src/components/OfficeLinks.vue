<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import ProductPack from './ProductPack.vue'
import classifiedsArtwork from '../assets/office/v43-classified-pinboard.svg?no-inline'
import { catalogState } from '../domain/catalog'

const props=defineProps<{storeArt?:number[]}>()
const apiOrigin=(import.meta.env.VITE_V43_API_BASE_URL || '/api').replace(/\/$/,'').replace(/\/api$/i,'')
const groupArtwork=apiOrigin+'/uploads/content/v43-group-tray.svg'
const links = [
 {action:'group',icon:'people',short:'Đặt nhóm',title:'Đặt hàng nhóm',copy:'Cùng chọn món, gộp đơn và chia tiền.',items:[0,8,2],artwork:catalogState==='demo'?undefined:groupArtwork},
 {action:'stores',icon:'store',short:'Gian hàng liên kết',title:'Gian hàng liên kết',copy:'Khám phá các cửa hàng liên kết.',items:[4,12]},
 {action:'ads',icon:'board',short:'Tin rao vặt',title:'Tin rao vặt',copy:'Mua, bán và tặng đồ cho đồng nghiệp.',items:[],artwork:classifiedsArtwork},
]
</script>
<template>
 <button v-for="link in links" :key="link.action" type="button" class="office-link" :data-act="link.action"
  :aria-label="link.title" :aria-haspopup="link.action === 'group' ? undefined : 'dialog'">
  <span class="office-short"><AppIcon :name="link.icon"/>{{ link.short }}</span>
  <span class="office-copy"><strong>{{ link.title }}</strong><span>{{ link.copy }}</span><AppIcon name="brush-arrow" class="brush-arrow"/></span>
  <span class="office-art" aria-hidden="true">
   <img v-if="link.artwork" :src="link.artwork" class="office-illustration" width="256" height="200"
     alt="" decoding="async" draggable="false" @error="($event.target as HTMLImageElement).hidden=true" />
   <template v-else><ProductPack v-for="id in (link.action==='stores'?props.storeArt:undefined) ?? link.items" :key="id" :sku="id"/></template>
  </span>
 </button>
</template>
