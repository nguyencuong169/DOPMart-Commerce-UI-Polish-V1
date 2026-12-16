<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ItemId } from '../domain/catalog'
import { itemFor, newProducts, liveNew, itemCount, comboDisplayParts } from '../domain/catalog'
import { money, reduction, unitCaption } from '../domain/format'
import AppIcon from './AppIcon.vue'
import QuantityControl from './common/QuantityControl.vue'
import PriceDisplay from './common/PriceDisplay.vue'
import ProductPack from './ProductPack.vue'
import { showroomName, showroomSize, showroomSaleUnit } from '../domain/showroomName'

const props = defineProps<{ item: ItemId; shelf: boolean; tour?: boolean; add: (id: ItemId, count: number) => void }>()
const product = computed(() => itemFor(props.item))
const quantity = ref(1)
const parts = computed(() => product.value.parts ? comboDisplayParts(product.value) : undefined)
const displayName = computed(() => showroomName(product.value))
const size = computed(() => product.value.parts ? undefined : showroomSize(product.value))
const singleArtwork = computed(() => !!product.value.sourceId&&!product.value.parts)
const percent = computed(() => reduction(product.value))
const isNew = computed(() => !props.tour && typeof props.item === 'number' && (newProducts.includes(props.item)||liveNew.includes(props.item)))
const unitTag=computed(()=>singleArtwork.value
 ?product.value.unit.split(/\s+/)[0]?.toLocaleLowerCase('vi'):undefined)
const tourUnit=computed(()=>props.tour && !product.value.parts && product.value.sourceId ? showroomSaleUnit(product.value) : undefined)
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
        <span v-if="parts" class="ensemble" :class="'parts-' + parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="(part, i) in parts" :key="i" :sku="part" :studio="shelf || tour" />
        </span>
        <span v-else class="pair">
          <i class="shade"></i>
          <span v-if="!singleArtwork" class="miniature"><ProductPack :sku="Number(item)" :studio="shelf" /></span>
          <span v-else-if="'image' in product && product.image" class="pack-back" aria-hidden="true">
            <ProductPack :sku="Number(item)" :studio="shelf || tour" />
          </span>
          <span class="main-pack"><ProductPack :sku="Number(item)" :studio="shelf || tour" /></span>
        </span>
      </span>
      <strong>{{ displayName }}</strong>
    </button>
    <div class="price-line">
      <span class="price-meta">
       <span v-if="product.parts" class="pack-count">{{ itemCount(product) }} món</span>
      <PriceDisplay :amount="product.price" :compact="Boolean(tour) || !singleArtwork" />
      <small v-if="tourUnit" class="price-unit">/ {{ tourUnit }}</small>
       <small v-if="size" class="card-size">· {{ size }}</small>
      <small v-else-if="unitTag && !tour" class="price-unit">/ {{ unitTag }}</small>
      <span v-if="percent" class="saving">−{{ percent }}%</span>
      <span v-else-if="isNew" class="saving new-badge">Mới</span>
      </span>
       <button type="button" class="icon-btn touch-cart" :aria-label="addLabel" :title="addLabel" data-act="quick-add" :data-id="item">
        <AppIcon name="plus" />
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
/* HTML packPair: the same product sits behind the foreground pack only on
   hover. The live API image uses a square canvas, so cap the offsets by
   the card's actual width rather than the transparent canvas width. */
#viewport .shop-card.single-artwork .shop-art{container-type:inline-size;overflow-x:clip;overflow-y:visible}
/* In the catalog the stage clips the sweep, not each card. Per-card
   clipping turns the HTML's long sweep into an apparent fade-in. */
#viewport .shelf-grid .shop-card.single-artwork .shop-art{overflow:visible}
#viewport .shop-card.single-artwork .pair .main-pack{transform:none}
#viewport .shop-card.single-artwork .pair > .pack-back{
 display:none;opacity:0;visibility:hidden;pointer-events:none
}
@media(min-width:801px) and (min-height:526px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
 #viewport .shop-card.single-artwork{
  --rear-shift:min(17cqi,calc(var(--pack-height) * .19));
  --front-shift:min(14cqi,calc(var(--pack-height) * .12));
  --front-size:1.13;--rear-size:.79;
 }
 #viewport .shop-card.single-artwork.wide-pack{
  --rear-shift:min(19cqi,calc(var(--pack-height) * .23));
  --front-shift:min(11cqi,calc(var(--pack-height) * .105));
  --front-size:1.11;--rear-size:.74;
 }
 #viewport .shop-card.single-artwork .pair > .main-pack,
 #viewport .shop-card.single-artwork .pair > .pack-back{
  transition:scale .45s cubic-bezier(.21,.75,.2,1),translate .45s cubic-bezier(.21,.75,.2,1),opacity .36s;
  transform-origin:50% 83%;
 }
 #viewport .shop-card.single-artwork .pair > .pack-back{
  display:flex;visibility:visible;scale:.72;filter:brightness(.93) blur(.35px)
 }
 #viewport :is(.shop-grid,.shelf-grid,.tour-window:not(.is-moving)) .shop-card.single-artwork:is(:hover,:has(:focus-visible)) .main-pack{
  scale:var(--front-size);translate:calc(-1 * var(--front-shift)) -2%
 }
 #viewport :is(.shop-grid,.shelf-grid,.tour-window:not(.is-moving)) .shop-card.single-artwork:is(:hover,:has(:focus-visible)) .pack-back{
  opacity:1;scale:var(--rear-size);translate:var(--rear-shift) 0
 }
}
/* One soft ambient shadow plus a tighter contact shadow. Use the same
   blue cast as the showroom, without adding pixels to the API artwork. */
#viewport .shop-card.single-artwork .shop-art .shade{
 --floor-ink:var(--shelf-shadow);
 width:152%;right:-26%;height:10%;bottom:-3.1%;opacity:.97;
 background:
  radial-gradient(ellipse 37% 24% at 50% 44%,var(--floor-ink) 12%,color-mix(in srgb,var(--floor-ink) 78%,transparent) 50%,transparent 100%),
  radial-gradient(ellipse 50% 45% at 50% 52%,color-mix(in srgb,var(--floor-ink) 84%,transparent) 12%,color-mix(in srgb,var(--floor-ink) 42%,transparent) 60%,transparent 100%);
 filter:blur(1.25px);transition:translate .45s var(--ui-ease),scale .45s var(--ui-ease)
}
@media(prefers-reduced-motion:no-preference){
 #viewport .breathe .shop-card.single-artwork .shade{animation-name:showroom-floor}
 @keyframes showroom-floor{0%,100%{opacity:.97}48%{opacity:.79}}
}
@media(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
 #viewport .shop-card.single-artwork:is(:hover,:has(:focus-visible)) .shade{
  translate:0 9%;scale:1.13 1.05
 }
}
.price-meta{display:contents}
.card-size{font-size:.72em;white-space:nowrap;color:var(--secondary)}
.price-unit{font-size:.75em;opacity:.84;white-space:nowrap}
@media(max-width:800px),(max-aspect-ratio:11/10),(max-width:950px) and (max-height:525px){
 #viewport .shelf-grid .shop-card.single-artwork .price-line{flex-wrap:nowrap;gap:4px}
 #viewport .shelf-grid .shop-card.single-artwork .saving{display:none}
}
</style>
