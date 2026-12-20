<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ProductCard from '../components/ProductCard.vue'
import { catalogState, type ItemId } from '../domain/catalog'

const props = defineProps<{ items: ItemId[]; add: (id: ItemId, count: number) => void }>()
const scroll = ref<HTMLElement>()
const grid = ref<HTMLElement>()
const stops = ref<number[]>([0])
const page = ref(0)
let observer: ResizeObserver | undefined

function progress() {
 const y = scroll.value?.scrollTop ?? 0
 page.value = stops.value.reduce((best, stop, i) =>
  Math.abs(y - stop) < Math.abs(y - stops.value[best]) ? i : best, 0)
}

function measure() {
 const panel = scroll.value
 const tiles = grid.value
 if (!panel || !tiles) return
 const max = panel.scrollHeight - panel.clientHeight
 const heights = Array.from(tiles.children, tile => (tile as HTMLElement).offsetTop)
 const offsets = [0]
 if (max > 1) {
  for (const y of heights) {
   if (y >= offsets[offsets.length-1] + panel.clientHeight - 1 && y < max - 1) offsets.push(y)
  }
  offsets.push(max)
 }
 stops.value = offsets
 progress()
}

function move(i: number) {
 scroll.value?.scrollTo({ top: stops.value[i], behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
onMounted(() => {
 observer = new ResizeObserver(measure)
 observer.observe(scroll.value!)
 observer.observe(grid.value!)
 measure()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
 <div class="shop-heading combo-heading">
  <div class="combo-heading-lead">
   <h1 class="signature-title">Combo</h1>
   <span v-if="items.length" class="combo-count-pill" :aria-label="items.length + ' combo hiện có'">{{ items.length }} combo</span>
  </div>
  <button class="active-member shop-member" data-act="group" hidden></button>
 </div>
 <div class="combo-body">
  <div ref="scroll" id="combo-scroll" class="combo-scroll" role="region"
   :aria-label="items.length + ' combo'" :tabindex="stops.length > 1 ? 0 : -1" @scroll.passive="progress">
   <div ref="grid" class="shop-grid combo-grid mirror breathe">
    <p v-if="!items.length&&catalogState!=='demo'" class="catalog-status" role="status">{{ catalogState==='error'?'Chưa tải được dữ liệu sản phẩm.':'Chưa có combo trong mục này.' }} <button v-if="catalogState==='error'" type="button" class="btn light" data-act="reload-live-catalog">Thử lại</button></p>
    <ProductCard v-for="id in props.items" :key="id" :item="id" :shelf="false" :add="add" />
   </div>
  </div>
  <nav v-if="stops.length > 1" class="combo-rail" aria-label="Trang combo">
   <strong :aria-label="items.length+' combo'">{{ page + 1 }}/{{ stops.length }}</strong>
   <button v-for="(_,i) in stops" :key="i" :aria-label="'Trang '+(i+1)+' trên '+stops.length"
    type="button" aria-controls="combo-scroll" :aria-current="i===page?'page':undefined" @click="move(i)"></button>
  </nav>
 </div>
</template>

<style scoped>
.combo-heading-lead {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}
.combo-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .26);
  background: rgba(255, 255, 255, .09);
  color: var(--on-brand);
  font-size: .82rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
