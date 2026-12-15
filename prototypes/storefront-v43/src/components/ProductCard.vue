<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ItemId } from '../domain/catalog'
import { itemFor, newProducts, liveNew, itemCount } from '../domain/catalog'
import { money, reduction, unitCaption } from '../domain/format'
import AppIcon from './AppIcon.vue'
import QuantityControl from './common/QuantityControl.vue'
import PriceDisplay from './common/PriceDisplay.vue'
import ProductPack from './ProductPack.vue'

const props = defineProps<{ item: ItemId; shelf: boolean; tour?: boolean; add: (id: ItemId, count: number) => void }>()
const product = computed(() => itemFor(props.item))
const quantity = ref(1)
const percent = computed(() => reduction(product.value))
const soldOut = computed(() => props.shelf && !!product.value.sourceId && product.value.available === 0)
const isNew = computed(() => !props.tour && typeof props.item === 'number' && (newProducts.includes(props.item)||liveNew.includes(props.item)))
const addLabel = computed(() => 'Thêm ' + product.value.name + ' vào giỏ')
const description = computed(() => product.value.name + (product.value.parts ? ', ' + itemCount(product.value) + ' món' : '')
  + (product.value.sourceId && !product.value.parts ? ', ' + unitCaption(product.value.unit,product.value.baseUnit) : '')
  + (soldOut.value ? ', hết hàng' : '')
  + (isNew.value ? ', mới' : '') + ', ' + money(product.value.price) + (percent.value ? ', giảm ' + percent.value + '%' : ''))

function addSelection() {
 props.add(props.item, quantity.value)
 quantity.value = 1
}
</script>

<template>
  <article class="shop-card" :class="{ item: shelf, 'wide-pack': typeof item === 'number' && (item < 8 || product.parts === undefined && 'cat' in product && product.sourceId && product.theme === 5) }">
    <button class="shop-card-link" :class="{ 'has-stock-ribbon': soldOut }" :data-act="product.parts ? 'combo-detail' : 'detail'" :data-id="item" :aria-label="description">
      <span class="shop-art">
        <span v-if="product.parts" class="ensemble" :class="'parts-' + product.parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="part in product.parts" :key="part" :sku="part" :studio="shelf" />
        </span>
        <span v-else class="pair">
          <i class="shade"></i><span class="miniature"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
          <span class="main-pack"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
        </span>
      </span>
      <span v-if="soldOut" class="stock-ribbon" aria-hidden="true" lang="en">
        <svg class="stock-ribbon-drawing" viewBox="0 0 100 34" preserveAspectRatio="none">
          <path class="stock-ribbon-band" d="M3 8 C26 4 69 3 97 6 L92 15 L97 25 C69 21 29 23 3 30 L8 19 Z" />
          <path class="stock-ribbon-fold" d="M3 8 L12 11 M3 30 L12 24 M97 6 L89 10 M97 25 L89 20" />
        </svg>
        <span class="stock-ribbon-caption">Sold out</span>
      </span>
      <strong>{{ product.name }}</strong>
    </button>
    <div class="price-line">
      <span v-if="product.parts" class="pack-count">{{ itemCount(product) }} món</span>
      <PriceDisplay :amount="product.price" compact />
      <span v-if="percent" class="saving">−{{ percent }}%</span>
      <span v-else-if="isNew" class="saving new-badge">Mới</span>
      <button type="button" class="icon-btn touch-cart" :aria-label="addLabel" :title="addLabel" data-act="quick-add" :data-id="item">
        <AppIcon :name="tour ? 'add-cart' : 'plus'" />
      </button>
    </div>
    <div class="card-controls" role="group" :aria-label="'Chọn số lượng ' + product.name">
      <QuantityControl :name="product.name" :quantity="quantity" @step="quantity += $event" />
      <button type="button" class="icon-btn cart-add" :title="addLabel" :aria-label="addLabel" data-act="card-add" :data-id="item" @click.stop="addSelection">
        <AppIcon name="add-cart" />
      </button>
    </div>
  </article>
</template>


<style scoped>
.has-stock-ribbon{position:relative}
.stock-ribbon{
 position:absolute;z-index:1;top:11%;left:54%;transform:translateX(-50%) rotate(-9deg);
 display:grid;place-items:center;white-space:nowrap;padding:.2em .96em .32em;
 color:var(--on-brand);pointer-events:none;
 font:700 clamp(1.06rem,2.1vw,1.44rem)/1.12 "Dancing Script",cursive;
}
.stock-ribbon-drawing{
 position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block;color:var(--secondary)
}
.stock-ribbon-band{
 fill:color-mix(in srgb,var(--base) 82%,transparent);
 stroke:currentColor;stroke-width:.9;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke
}
.stock-ribbon-fold{
 fill:none;stroke:currentColor;stroke-width:.7;stroke-linecap:round;opacity:.55;vector-effect:non-scaling-stroke
}
.stock-ribbon-caption{position:relative}
</style>
