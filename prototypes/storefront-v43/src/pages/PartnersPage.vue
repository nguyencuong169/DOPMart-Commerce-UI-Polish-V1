<script setup lang="ts">
import { stores, catalog, ids } from '../domain/catalog'
import ProductPack from '../components/ProductPack.vue'
import AppIcon from '../components/AppIcon.vue'
defineProps<{ closed:(i:number)=>boolean }>()
const covers = [[4,7,0],[10,8,13],[2,6]]
</script>
<template>
 <div class="partner-list">
  <button v-for="(store,i) in stores" :key="store.name" data-act="open-store" :data-id="i"
    :aria-label="'Xem '+store.name" :disabled="closed(i)" class="partner-link">
   <span class="partner-art" aria-hidden="true"><ProductPack v-for="sku in covers[i]" :key="sku" :sku="sku"/></span>
   <span class="partner-text">
    <b>{{store.name}}</b><span>{{store.type}}</span>
    <small>{{closed(i)?'Tạm đóng cửa':ids.filter(id=>catalog[id].shop===i).length+' sản phẩm'}}<AppIcon name="search"/></small>
   </span>
  </button>
 </div>
 <p class="partner-note">Có thể chọn món từ nhiều gian hàng trong cùng một đơn.</p>
</template>
