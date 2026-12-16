<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import { packStyle } from '../domain/artwork'
import { catalogState } from '../domain/catalog'
import { liveApiBase } from '../services/liveCommerce'

const apiOrigin=liveApiBase(import.meta.env.VITE_V43_API_BASE_URL).replace(/\/api$/i,'')
const bottle=packStyle(16)
const bottleStyle={
 ...bottle.style,
 // This is decorative artwork from the original HTML, not a catalog SKU.
 // The live banner fetches the same atlas from the API; offline demo uses the bundled copy.
 ...(catalogState==='demo'?{}:{backgroundImage:`url("${apiOrigin}/uploads/content/v43-reference-bottles.webp")`}),
}
const links = [
 {action:'group',icon:'people',demoOnly:false,style:'white',title:'Đặt hàng nhóm',copy:catalogState==='demo'?'Chọn món cùng đồng nghiệp.':'Cùng chọn món, trưởng nhóm thanh toán khi nhận.'},
 {action:'ads',icon:'board',demoOnly:catalogState!=='demo',style:'black',title:'Rao vặt',copy:'Mua, bán hoặc tặng đồ.'},
 {action:'stores',icon:'store',demoOnly:catalogState!=='demo',style:'blue',title:'Gian hàng liên kết',copy:'Khám phá món từ đối tác.'},
]
</script>

<template>
 <button v-for="link in links" :key="link.action" type="button" class="promo office-link" :class="link.style" :data-act="link.action"
  :aria-label="link.title" :aria-description="link.demoOnly ? 'Chỉ có trong bản demo' : undefined" :aria-haspopup="link.action==='group' ? undefined : 'dialog'">
  <AppIcon :name="link.icon" class="office-icon" />
    <span class="tile-copy"><strong>{{ link.title }}</strong><span>{{ link.demoOnly ? 'Chỉ có trong bản demo.' : link.copy }}</span><small v-if="link.demoOnly" class="office-demo" aria-hidden="true">Demo</small></span>
  <i v-if="link.action==='group'" class="pack" :class="bottle.atlas" :style="bottleStyle" aria-hidden="true"></i>
  <i v-if="link.action==='stores'" class="ice" aria-hidden="true"></i>
 </button>
 <button type="button" class="play" data-act="demo" title="Xem chuyển động" aria-label="Xem chuyển động"><AppIcon name="play" /></button>
</template>
