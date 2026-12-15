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
    <button class="shop-card-link" :data-act="product.parts ? 'combo-detail' : 'detail'" :data-id="item" :aria-label="description">
      <span class="shop-art">
        <span v-if="product.parts" class="ensemble" :class="'parts-' + product.parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="part in product.parts" :key="part" :sku="part" :studio="shelf" />
        </span>
        <span v-else class="pair">
          <i class="shade"></i><span class="miniature"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
          <span class="main-pack"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
        </span>
      </span>
      <strong>{{ product.name }}</strong>
    </button>
    <div class="price-line">
      <span v-if="product.parts && !soldOut" class="pack-count">{{ itemCount(product) }} món</span>
      <span v-if="soldOut" class="stock-tag" aria-hidden="true" lang="en">Sold out</span>
      <PriceDisplay v-else :amount="product.price" compact />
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
/* A status in the price row keeps the package unobstructed and avoids a second label. */
.stock-tag{
 display:inline-flex;align-items:center;justify-content:center;gap:.38em;
 min-height:1.8em;padding:.1em .52em;white-space:nowrap;border-radius:999px;
 border:1px solid var(--divider);background:var(--control-fill);color:var(--on-brand);
 font-size:clamp(.72rem,1vw,.86rem);font-weight:600;line-height:1.15;
}
.stock-tag::before{
 content:"";width:.43em;height:.43em;flex:none;border:1px solid currentColor;border-radius:50%;opacity:.8
}
</style>
