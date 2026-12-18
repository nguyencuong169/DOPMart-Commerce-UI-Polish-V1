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
 {action:'group',style:'white',title:'Đặt hàng nhóm',copy:catalogState==='demo'?'Cùng đồng nghiệp chọn món, gộp một đơn và chia tiền theo từng người.':'Cùng chọn món, trưởng nhóm chốt và thanh toán khi nhận.'},
 {action:'ads',style:'black',title:'Rao vặt',copy:'Mua, bán hoặc tặng đồ cho đồng nghiệp.',soon:catalogState!=='demo'},
 {action:'stores',style:'blue',title:'Gian hàng liên kết',copy:'Thêm lựa chọn cho giờ nghỉ từ các cửa hàng đối tác.',soon:catalogState!=='demo'},
]
</script>

<template>
 <button v-for="link in links" :key="link.action" type="button" class="promo office-link" :class="link.style" :data-act="link.action"
  :aria-label="link.soon ? link.title + ' – sắp có' : link.title" :aria-haspopup="link.action==='group' ? undefined : 'dialog'">
  <span class="tile-copy">
   <em v-if="link.soon" class="soon-tag" aria-hidden="true">Sắp có</em><strong>{{ link.title }}</strong><span>{{ link.copy }}</span>
   <AppIcon name="select-team" class="office-link-arrow" />
  </span>
  <i v-if="link.action==='group'" class="pack" :class="bottle.atlas" :style="bottleStyle" aria-hidden="true"></i>
  <i v-if="link.action==='stores'" class="ice" aria-hidden="true"></i>
 </button>
 <div class="hero-switch" role="group" aria-label="Chuyển banner nổi bật">
  <button type="button" data-act="prev" aria-label="Banner trước" title="Banner trước"><AppIcon name="select-team" /></button>
  <button type="button" data-act="next" aria-label="Banner sau" title="Banner sau"><AppIcon name="select-team" /></button>
 </div>
 <button type="button" class="play" data-act="demo" title="Xem chuyển động" aria-label="Xem chuyển động"><AppIcon name="play" /><span class="play-label">Xem chuyển động</span></button>
</template>
