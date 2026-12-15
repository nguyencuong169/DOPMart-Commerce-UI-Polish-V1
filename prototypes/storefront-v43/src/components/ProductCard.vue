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
const singleArtwork = computed(() => !!product.value.sourceId&&!product.value.parts)
const percent = computed(() => reduction(product.value))
const isNew = computed(() => !props.tour && typeof props.item === 'number' && (newProducts.includes(props.item)||liveNew.includes(props.item)))
const unitTag=computed(()=>singleArtwork.value
 ?product.value.unit.split(/\s+/)[0]?.toLocaleLowerCase('vi'):undefined)
const addLabel = computed(() => 'Thêm ' + product.value.name +(unitTag.value?' · '+product.value.unit:'')+ ' vào giỏ')
const description = computed(() => product.value.name + (product.value.parts ? ', ' + itemCount(product.value) + ' món' : '')
  + (product.value.sourceId && !product.value.parts ? ', ' + unitCaption(product.value.unit,product.value.baseUnit) : '')
  + (isNew.value ? ', mới' : '') + ', ' + money(product.value.price) + (percent.value ? ', giảm ' + percent.value + '%' : ''))

function addSelection() {
 props.add(props.item, quantity.value)
 quantity.value = 1
}
</script>

<template>
  <article class="shop-card" :class="{ item: shelf, 'single-artwork': singleArtwork, 'wide-pack': typeof item === 'number' && (item < 8 || product.parts === undefined && 'cat' in product && product.sourceId && product.theme === 5) }">
    <button class="shop-card-link" :data-act="product.parts ? 'combo-detail' : 'detail'" :data-id="item" :aria-label="description">
      <span class="shop-art">
        <span v-if="product.parts" class="ensemble" :class="'parts-' + product.parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="part in product.parts" :key="part" :sku="part" :studio="shelf" />
        </span>
        <span v-else class="pair">
          <i class="shade"></i><span v-if="!singleArtwork" class="miniature"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
          <span class="main-pack"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
        </span>
      </span>
      <strong>{{ product.name }}</strong>
    </button>
    <div class="price-line">
      <span v-if="product.parts" class="pack-count">{{ itemCount(product) }} món</span>
      <PriceDisplay :amount="product.price" :compact="!singleArtwork" />
      <small v-if="unitTag && !tour" class="price-unit">/ {{ unitTag }}</small>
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
#viewport .shop-card.single-artwork .pair .main-pack{transform:none}
#viewport .shop-card.single-artwork .shop-art .shade{width:120%;right:-10%}
.price-unit{font-size:.75em;opacity:.84;white-space:nowrap}
@media(max-width:800px),(max-aspect-ratio:11/10),(max-width:950px) and (max-height:525px){
 .shop-card.item .shop-card-link>strong{display:none}
 #viewport .shelf-grid .shop-card.single-artwork .price-line{flex-wrap:nowrap;gap:4px}
 #viewport .shelf-grid .shop-card.single-artwork .saving{display:none}
}
</style>
