<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ItemId } from '../domain/catalog'
import { itemFor, newProducts, liveNew, itemCount } from '../domain/catalog'
import { money, reduction } from '../domain/format'
import AppIcon from './AppIcon.vue'
import QuantityControl from './common/QuantityControl.vue'
import PriceDisplay from './common/PriceDisplay.vue'
import ProductPack from './ProductPack.vue'

const props = defineProps<{ item: ItemId; shelf: boolean; tour?: boolean; favorite?: boolean; favoriteAction?: (id: ItemId) => void;
 catalogQuantity?: number; catalogAddEnabled?: boolean; catalogLocked?: boolean; catalogRemove?: (id: ItemId) => void; add: (id: ItemId, count: number) => void }>()
const product = computed(() => itemFor(props.item))
const quantity = ref(1)
const percent = computed(() => reduction(product.value))
const isNew = computed(() => !props.tour && typeof props.item === 'number' && (newProducts.includes(props.item)||liveNew.includes(props.item)))
const addLabel = computed(() => 'Thêm ' + product.value.name + ' vào giỏ')
const description = computed(() => product.value.name + (product.value.parts ? ', ' + itemCount(product.value) + ' món' : '')
  + (isNew.value ? ', mới' : '') + ', ' + money(product.value.price) + (percent.value ? ', giảm ' + percent.value + '%' : ''))

function addSelection() {
 props.add(props.item, quantity.value)
 quantity.value = 1
}
</script>

<template>
  <article class="shop-card" :class="{ item: shelf, 'wide-pack': typeof item === 'number' && (item < 8 || product.parts === undefined && 'cat' in product && product.sourceId && product.theme === 5) }">
    <button v-if="favoriteAction" type="button" class="icon-btn catalog-card-favorite"
      :aria-pressed="favorite ?? false" :aria-label="'Yêu thích ' + product.name" @click.stop="favoriteAction(item)">
      <AppIcon name="heart" />
    </button>
    <button class="shop-card-link" :data-act="product.parts ? 'combo-detail' : 'detail'" :data-id="item" :aria-label="description">
      <span class="shop-art">
        <span v-if="product.parts" class="ensemble" :class="'parts-' + product.parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="part in product.parts" :key="part" :sku="part" />
        </span>
        <span v-else class="pair">
          <i class="shade"></i><span class="miniature"><ProductPack :sku="Number(item)" /></span>
          <span class="main-pack"><ProductPack :sku="Number(item)" /></span>
        </span>
      </span>
      <strong>{{ product.name }}</strong>
    </button>
    <div v-if="favoriteAction" class="catalog-card-meta">
      <span>{{ product.unit }}</span><span>{{ product.available ? 'Còn ' + product.available : 'Hết hàng' }}</span>
    </div>
    <div class="price-line">
      <span v-if="product.parts" class="pack-count">{{ itemCount(product) }} món</span>
      <PriceDisplay :amount="product.price" compact />
      <span v-if="percent" class="saving">−{{ percent }}%</span>
      <span v-else-if="isNew" class="saving new-badge">Mới</span>
      <button v-if="!catalogQuantity" type="button" class="icon-btn touch-cart" :aria-label="addLabel" :title="addLabel" data-act="quick-add" :data-id="item">
        <AppIcon :name="tour ? 'add-cart' : 'plus'" />
      </button>
    </div>
    <div v-if="catalogQuantity && catalogRemove" class="catalog-card-quantity" role="group"
      :aria-label="'Số lượng ' + product.name + ' trong giỏ'">
      <button type="button" class="catalog-control" :disabled="catalogLocked"
        :aria-label="catalogQuantity === 1 ? 'Bỏ ' + product.name + ' khỏi giỏ' : 'Giảm số lượng ' + product.name"
        @click.stop="catalogRemove(item)"><AppIcon name="minus" /></button>
      <output aria-live="polite">{{ catalogQuantity }}</output>
      <button type="button" class="catalog-control" :disabled="!catalogAddEnabled"
        :aria-label="'Tăng số lượng ' + product.name" @click.stop="add(item, 1)"><AppIcon name="plus" /></button>
    </div>
    <div class="card-controls" role="group" :aria-label="'Chọn số lượng ' + product.name">
      <QuantityControl :name="product.name" :quantity="quantity" @step="quantity += $event" />
      <button type="button" class="icon-btn cart-add" :title="addLabel" :aria-label="addLabel" data-act="card-add" :data-id="item" @click.stop="addSelection">
        <AppIcon name="add-cart" />
      </button>
    </div>
  </article>
</template>
