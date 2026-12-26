<script setup lang="ts">
import { retailDescription } from '../../../../apps/combo-retail-comparison'
import { comboCardPackshots } from '../../../../apps/combo-card-packshots'
import { cardSellerLabel } from '../../../../apps/commerce-seller-label'
import { computed, ref } from 'vue'
import type { ItemId } from '../domain/catalog'
import { catalog, itemFor, newProducts, liveNew, itemCount, comboDisplayParts, cardStockState } from '../domain/catalog'
import { money, reduction, unitCaption } from '../domain/format'
import AppIcon from './AppIcon.vue'
import QuantityControl from './common/QuantityControl.vue'
import PriceDisplay from './common/PriceDisplay.vue'
import ProductPack from './ProductPack.vue'
import StockCloud from './StockCloud.vue'
import { DOP_MART } from '../domain/seller'
import { showroomName, showroomSize } from '../domain/showroomName'
import { cartWord, groupPaused } from '../domain/addTarget'
import { fallbackGround, groundVars, type ProductGround, type ArtworkBox } from '../domain/productGround'

const props = defineProps<{ item: ItemId; shelf: boolean; tour?: boolean; add: (id: ItemId, count: number, origin?: Element) => void }>()
const product = computed(() => itemFor(props.item))
const failedLogo=ref('')
const sellerName=computed(()=>product.value.partnerStore?.name??(product.value.sourceId?DOP_MART:undefined))
const stockState = computed(() => cardStockState(props.item))
const unavailable = computed(() => stockState.value !== null)
// Same wording as V1/V3: what is wrong, then why and what to do.
const stockNote = computed(() => {
  if (stockState.value === 'held') return { title: 'Đang giữ chỗ', reason: 'Số lượng đang được giữ cho các đơn khác' }
  if (stockState.value === 'seller-closed') return { title: 'Quầy tạm nghỉ', reason: 'Gian hàng chưa nhận đơn' }
  return { title: 'Tạm hết hàng', reason: product.value.partnerStore ? 'Gian hàng sẽ cập nhật khi có hàng' : 'Nhắn DOP để yêu cầu nhập lại' }
})
const artwork=ref<ArtworkBox>({left:0,top:.17,width:1,height:.83})
const cloudAnchor=computed(()=>({
 '--cloud-x':(artwork.value.left+artwork.value.width/2)*100+'%',
 '--cloud-y':artwork.value.top*100+'%',
}))
const quantity = ref(1)
const ground=ref<ProductGround>(fallbackGround)
const retailLines = computed(()=>{
 const combo=product.value
 if(!combo.parts)return []
 return combo.parts.map((id,i)=>{
  const item=catalog[id]
  const sale=combo.quantities?item.defaultSale:undefined
  return {name:item.name,quantity:combo.quantities?.[i]??1,unit:sale?.name??(combo.quantities?item.baseUnit??item.unit:item.unit),unitPrice:sale?.price??(combo.quantities?item.basePrice??item.price:item.price)}
 })
})
const comboArt = computed(() => {
  const combo = product.value
  return combo.parts ? comboCardPackshots(comboDisplayParts(combo).map((sku, i) => ({
    product:{sku,retail:retailLines.value[i]}, quantity:combo.quantities?.[i]??1,
  }))) : undefined
})
const parts = computed(() => comboArt.value?.items)
const displayName = computed(() => showroomName(product.value))
const size = computed(() => product.value.parts ? undefined : showroomSize(product.value))
const singleArtwork = computed(() => !!product.value.sourceId&&!product.value.parts)
const percent = computed(() => reduction(product.value))
const isNew = computed(() => !props.tour && typeof props.item === 'number' && (newProducts.includes(props.item)||liveNew.includes(props.item)))
const unitTag=computed(()=>singleArtwork.value
 ?product.value.unit.split(/\s+/)[0]?.toLocaleLowerCase('vi'):undefined)
const sellerSpec = computed(() => size.value || (!parts.value ? product.value.unit : ''))
const addLabel = computed(() => 'Thêm ' + product.value.name +(unitTag.value?' · '+product.value.unit:'')+ ' ' + cartWord())
// Combos say what is inside: "Red Bull · Xúc xích Ponnie" (quantity when more than one).
const partsSummary = computed(() => product.value.parts ? product.value.parts.map((id, i) => {
  const qty = (product.value as { quantities?: number[] }).quantities?.[i] ?? 1
  return (qty > 1 ? qty + '× ' : '') + showroomName(itemFor(id as ItemId))
}).join(' · ') : '')
const description = computed(() => product.value.name + (product.value.parts ? ', ' + itemCount(product.value) + ' món: ' + partsSummary.value : '')
  + (product.value.sourceId && !product.value.parts ? ', ' + unitCaption(product.value.unit,product.value.baseUnit) : '')
  + (sellerName.value ? ', Bên bán: '+sellerName.value : '')
  + (isNew.value ? ', mới' : '') + ', ' + money(product.value.price)
  + (percent.value ? ', giảm ' + percent.value + '%' : '')
  + (retailLines.value.length ? ', giá lẻ: '+retailDescription(retailLines.value) : '')
  + (!props.shelf && !props.tour && !product.value.parts && percent.value && product.value.originalPrice
    ? ', giá trước giảm ' + money(product.value.originalPrice) : ''))

function addSelection(event: MouseEvent) {
 if(unavailable.value)return
 props.add(props.item, quantity.value, event.currentTarget as Element)
 quantity.value = 1
}
</script>

<template>
  <article class="shop-card" :data-combo-card="!!parts || undefined" :data-seller-line="!!sellerName || undefined" :class="{ item: shelf, 'single-artwork': singleArtwork, 'stock-unavailable': unavailable, 'wide-pack': typeof item === 'number' && (item < 8 || product.parts === undefined && 'cat' in product && product.sourceId && product.theme === 5) }">
    <component :is="unavailable ? 'div' : 'button'" class="shop-card-link" :type="unavailable ? undefined : 'button'" :data-act="unavailable ? undefined : product.parts ? 'combo-detail' : 'detail'" :data-id="item" :aria-label="unavailable ? undefined : description">
      <span class="shop-art">
        <span v-if="parts" class="ensemble" :class="'parts-' + parts.length" aria-hidden="true">
          <i class="shade"></i><ProductPack v-for="(part, i) in parts" :key="i" :sku="part.sku" :retail="unavailable ? undefined : part.retail" studio ground ensemble :thumbnail="320" />
          <span v-if="comboArt && comboArt.remaining" class="combo-card-more">+{{ comboArt.remaining }} món</span>
        </span>
        <span v-else class="pair" :style="singleArtwork ? groundVars(ground) : undefined">
          <i class="shade"></i>
          <span v-if="!singleArtwork" class="miniature"><ProductPack :sku="Number(item)" :studio="shelf" :thumbnail="320" /></span>
          <span v-else-if="!unavailable && 'image' in product && product.image" class="pack-back" aria-hidden="true">
            <ProductPack :sku="Number(item)" :studio="singleArtwork || shelf || tour" :thumbnail="640" />
          </span>
          <span class="main-pack">
            <ProductPack :sku="Number(item)" :studio="singleArtwork || shelf || tour" :thumbnail="640" ground @floor="ground=$event" @artwork="artwork=$event" />
            <span v-if="stockState === 'seller-closed'" class="seller-closed-message">Quầy chưa nhận đơn</span>
            <StockCloud v-else-if="unavailable" :held="stockState === 'held'" :product-name="product.name" :style="cloudAnchor" />
          </span>
        </span>
      </span>
      <span v-if="sellerName" class="seller-card-copy">
        <span v-if="sellerName" :aria-hidden="!unavailable || undefined" class="seller-card-chip" :data-merchant="!!product.partnerStore" :title="sellerName">
          <img v-if="product.partnerStore?.logo && failedLogo!==product.partnerStore.logo" :src="product.partnerStore.logo" alt=""
            @error="failedLogo=product.partnerStore?.logo ?? ''">
          <AppIcon v-else name="store" />
          <span>{{ cardSellerLabel(sellerName) }}</span>
        </span>
        <strong><span class="name-text">{{ displayName }}</span></strong>
        <small v-if="sellerSpec" class="seller-card-spec">{{ sellerSpec }}</small>
        <template v-if="unavailable">
          <span class="price-line stock-spacer-in" aria-hidden="true">
            <span class="stock-spacer-size" aria-hidden="true">
              <PriceDisplay :amount="product.price" :compact="!singleArtwork" />
              <span class="icon-btn touch-cart"><AppIcon name="add-cart" /></span>
            </span>
          </span>
          <span class="stock-banner" role="status" :data-state="stockState"><b>{{ stockNote.title }}</b><small>{{ stockNote.reason }}</small></span>
        </template>
      </span>
      <template v-else>
        <strong><span class="name-text">{{ displayName }}</span></strong>
      </template>
    </component>
    <div v-if="unavailable" class="price-line stock-spacer">
      <span class="stock-spacer-size" aria-hidden="true">
        <PriceDisplay :amount="product.price" :compact="!singleArtwork" />
        <span class="icon-btn touch-cart"><AppIcon name="add-cart" /></span>
      </span>
      <span class="stock-banner" role="status" :data-state="stockState"><b>{{ stockNote.title }}</b><small>{{ stockNote.reason }}</small></span>
    </div>
    <div v-else class="price-line">
      <span v-if="product.parts" class="pack-count">{{ itemCount(product) }} món</span>
      <PriceDisplay :amount="product.price" :compact="!singleArtwork" />
      <del v-if="!shelf && !tour && !product.parts && percent && product.originalPrice" class="card-old-price">{{ money(product.originalPrice) }}</del>
      <small v-if="!sellerName && size" class="card-size">/ {{ size }}</small>
      <small v-else-if="!sellerName && unitTag && !tour" class="price-unit">/ {{ unitTag }}</small>
      <span v-if="percent" class="saving">−{{ percent }}%</span>
      <span v-else-if="isNew" class="saving new-badge">Mới</span>
      <button type="button" class="icon-btn touch-cart" :aria-label="addLabel" :title="addLabel" data-act="quick-add" :data-id="item" :disabled="groupPaused">
        <AppIcon name="add-cart" />
      </button>
    </div>
    <div v-if="!unavailable" class="card-controls" role="group" :aria-label="'Chọn số lượng ' + product.name">
      <QuantityControl :name="product.name" :quantity="quantity" @step="quantity += $event" />
      <button type="button" class="icon-btn cart-add" :title="addLabel" :aria-label="addLabel" data-act="card-add" :data-id="item" :disabled="groupPaused" @click.stop="addSelection">
        <AppIcon name="add-cart" />
      </button>
    </div>
  </article>
</template>

<style scoped>
.combo-card-more {
  position:absolute; z-index:4; inset:auto 0 0 auto; padding:3px 6px;
  border-radius:8px; background:var(--shelf-shadow); color:var(--on-brand); font-size:.72rem; font-weight:650;
}

/* HTML packPair: the same product sits behind the foreground pack only on
   hover. The live API image uses a square canvas, so cap the offsets by
   the card's actual width rather than the transparent canvas width. */
#viewport .shop-card.single-artwork .shop-art{container-type:inline-size;overflow-x:clip;overflow-y:visible}
/* A single common square for both wide and tall live photos. */
#viewport .shop-card.single-artwork .shop-art .pair{height:100%;max-height:100cqi}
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
 #viewport :is(.shop-grid,.shelf-grid,.tour-window:not(.is-moving)) .shop-card.single-artwork:not(.stock-unavailable):is(:hover,:has(:focus-visible)) .main-pack{
  scale:var(--front-size);translate:calc(-1 * var(--front-shift)) -2%
 }
 #viewport :is(.shop-grid,.shelf-grid,.tour-window:not(.is-moving)) .shop-card.single-artwork:not(.stock-unavailable):is(:hover,:has(:focus-visible)) .pack-back{
  opacity:1;scale:var(--rear-size);translate:var(--rear-shift) 0
 }
}
/* The contact lobe stays anchored; the cast tapers to the right. */
#viewport .shop-card.single-artwork:not(:where(.item,.tour-stage *)) .shop-art .shade{
 inset:auto auto calc(92.7% - var(--floor-y)) var(--floor-x);
 width:clamp(122%,calc(var(--floor-width) * 345%),218%);height:13%;
 transform:translateX(-29%);transform-origin:29% center;opacity:.84;
 filter:blur(2px);transition:translate .45s var(--ui-ease),scale .45s var(--ui-ease)
}
@media(prefers-reduced-motion:no-preference){
 #viewport .breathe .shop-card.single-artwork .shade{animation-name:showroom-floor}
 @keyframes showroom-floor{0%,100%{opacity:.84}48%{opacity:.62}}
}
@media(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
 #viewport .shop-card.single-artwork:not(.stock-unavailable):not(:where(.item,.tour-stage *)):is(:hover,:has(:focus-visible)) .shade{
  translate:0 9%;scale:1.13 1.05
 }
}
#viewport .shop-card.stock-unavailable .shop-card-link{cursor:default;opacity:1}
#viewport .shop-card.stock-unavailable .shop-art{overflow:visible;scale:none;opacity:1}
#viewport .shop-card.stock-unavailable .main-pack{scale:1;translate:none;transform:none}
/* Same content as a real price line, only invisible, so a sold-out card is exactly as tall as an available one. */
#viewport .shop-card.stock-unavailable .price-line.stock-spacer{display:grid;justify-items:center;align-items:center}
#viewport .shop-card.stock-unavailable .stock-spacer-size{grid-area:1/1;display:inline-flex;align-items:center;gap:5px;visibility:hidden}
/* Product list: no cloud and no overlay on the pack. The seller / size / price block is replaced by a banner of the same size, so every row keeps its height and its lines. */
.stock-banner,.stock-spacer-in{display:none}
#viewport #shop-grid .shop-card.stock-unavailable .stock-cloud,
#viewport #shop-grid .shop-card.stock-unavailable .seller-closed-message{display:none}
#viewport #shop-grid .shop-card.stock-unavailable .main-pack{filter:grayscale(.45);opacity:.68}
#viewport #shop-grid .shop-card.stock-unavailable .seller-card-copy,
#viewport #shop-grid .shop-card.stock-unavailable .price-line.stock-spacer{position:relative}
#viewport #shop-grid .shop-card.stock-unavailable .seller-card-copy > :not(.stock-banner){visibility:hidden}
#viewport #shop-grid .shop-card.stock-unavailable .seller-card-copy > .stock-spacer-in{display:flex;margin:-6px 0 0}
#viewport #shop-grid .shop-card.stock-unavailable:has(.seller-card-copy) > .price-line.stock-spacer{display:none}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner{
 position:absolute;inset:0 10px auto 0;min-block-size:100%;z-index:2;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:.65em;align-items:center;
 padding:.4em .8em;border-radius:12px;border:1px solid rgba(255,255,255,.3);visibility:visible;
 background:linear-gradient(180deg,rgba(255,255,255,.17),rgba(255,255,255,.06));
 color:var(--on-brand);text-align:start;pointer-events:none
}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner::before{
 content:"";grid-row:1 / span 2;inline-size:1.55rem;block-size:1.55rem;border-radius:50%;border:1.5px solid currentColor;
 background:linear-gradient(135deg,transparent calc(50% - .75px),currentColor calc(50% - .75px) calc(50% + .75px),transparent calc(50% + .75px));opacity:.9
}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner b{
 font-size:clamp(.8rem,.74rem + .3vw,.94rem);font-weight:700;line-height:1.2;white-space:nowrap
}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner small{
 font-size:clamp(.64rem,.6rem + .2vw,.74rem);font-weight:500;line-height:1.22;opacity:.9;text-wrap:balance
}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner[data-state=held]{color:#ffe2a8}
#viewport #shop-grid .shop-card.stock-unavailable .stock-banner[data-state=seller-closed]{color:#ffc9c0}
#viewport .shop-card[data-seller-line] .seller-card-copy{
 display:grid;justify-items:start;gap:2px;min-inline-size:0;padding-inline:var(--space-1);
 margin-block-start:clamp(7px,1.3svh,14px);text-align:start;color:var(--on-brand)
}
#viewport .shop-card[data-seller-line] .seller-card-copy strong{
 position:static;display:block;inline-size:100%;block-size:auto;min-block-size:0;clip-path:none;
 margin:0;padding:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-wrap:initial;
 text-align:start;line-height:1.26
}
.seller-card-chip{
 display:inline-flex;align-items:center;gap:var(--space-1);max-inline-size:100%;min-inline-size:0;
 color:var(--secondary);font-size:clamp(.69rem,1.3vw,.81rem);line-height:1.25;font-weight:700
}
.seller-card-chip > span,.seller-card-spec{min-inline-size:0;max-inline-size:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.seller-card-chip > :is(img,:deep(.ico)){inline-size:1.15em;block-size:1.15em;object-fit:contain;flex:none}
.seller-card-chip > img{border-radius:50%}
.seller-card-spec{font-size:clamp(.68rem,1.2vw,.8rem);color:var(--secondary);line-height:1.2}
@media(max-width:800px),(max-aspect-ratio:11/10),(max-width:950px) and (max-height:525px){
 #viewport[data-view=shelf] .shelf-grid .shop-card[data-seller-line] .shop-art{
  --pack-height:min(44vw,max(44px,calc(var(--row-height) - 70px)))
 }
 #viewport[data-view=shop] .shop-inner>.shop-grid:not(.combo-grid)>.shop-card[data-seller-line] .shop-art{
  --pack-height:min(44vw,max(44px,calc(var(--listing-row) - 76px)))
 }
 #viewport .shop-card[data-seller-line] .seller-card-copy{margin-block-start:5px}
 #viewport[data-view] :is(.shop-grid,.shelf-grid) .shop-card[data-seller-line] .seller-card-copy strong{
  position:static;inline-size:100%;block-size:auto;clip-path:none;font-size:clamp(.74rem,2.95vw,.92rem)
 }
}
.seller-closed-message{position:absolute;inset:auto 0 8%;z-index:3;padding:4px;background:var(--shelf-shadow);color:var(--on-brand);border-radius:8px;font-size:.72rem;text-align:center}
.card-old-price{font-size:.78em;font-weight:400;color:var(--secondary);opacity:.82;white-space:nowrap;font-variant-numeric:tabular-nums}
.card-size{font-size:.72em;white-space:nowrap;color:var(--secondary)}
.price-unit{font-size:.75em;opacity:.84;white-space:nowrap}
@media(max-width:800px),(max-aspect-ratio:11/10),(max-width:950px) and (max-height:525px){
 #viewport .shelf-grid .shop-card.single-artwork .price-line{flex-wrap:nowrap;gap:4px}
 #viewport .shelf-grid .shop-card.single-artwork .saving{display:none}
}
@media (max-width:767px){
 #viewport .shop-card .shop-card-link strong,
 #viewport .shop-card[data-seller-line] .shop-card-link .seller-card-copy strong,
 #viewport[data-view] :is(.shop-grid,.shelf-grid) .shop-card .shop-card-link .seller-card-copy strong{
  position:absolute;inline-size:1px;block-size:1px;min-block-size:0;
  padding:0;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap
 }
}
/* Product list, every screen size: only size and price under the pack. Name and seller are on the detail page. */
#viewport #shop-grid .shop-card .shop-card-link strong{
 position:absolute;inline-size:1px;block-size:1px;min-block-size:0;
 padding:0;margin:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap
}
#viewport #shop-grid .shop-card .seller-card-chip{display:none}
/* Product list, the row under the pack: a size chip over the price and its tag, both centred under the pack. */
#viewport #shop-grid .shop-card .seller-card-copy{justify-items:center;gap:6px;margin-block-start:clamp(8px,1.4svh,14px)}
#viewport #shop-grid .shop-card .seller-card-spec{
 padding:.2em .75em;border-radius:999px;border:1px solid rgba(255,255,255,.26);background:rgba(255,255,255,.1);
 color:var(--on-brand);font-size:.76rem;font-weight:600;line-height:1.25;letter-spacing:.01em
}
#viewport #shop-grid .shop-card .price-line{justify-content:center;align-items:center;gap:8px}
#viewport #shop-grid .shop-card .price-line .shop-price{font-size:clamp(1.02rem,.94rem + .4vw,1.22rem);font-weight:700;letter-spacing:-.01em}
#viewport #shop-grid .shop-card .price-line .saving{
 border:0;padding:.24em .6em;border-radius:999px;font-size:.72rem;font-weight:700;line-height:1.1;
 background:rgba(255,128,102,.26);color:#ffe0d9
}
#viewport #shop-grid .shop-card .price-line .saving.new-badge{background:rgba(112,226,176,.22);color:#d6fff0}
@media(max-width:740px),(max-aspect-ratio:11/10),(hover:none),(pointer:coarse),(max-height:525px){
 #viewport #shop-grid .shop-card .price-line{box-sizing:border-box;block-size:40px;min-block-size:40px}
}

/* The combo is a single composition rather than four tiny absolute
   sprites at the outside edges. Fill the available stage, then fit the
   actual silhouette into each half/quadrant. No other card or PDP changes. */
#viewport .shop-card .shop-art .ensemble{
 display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr);
 width:94%;max-width:none;height:100%;gap:6px;align-items:center;justify-items:center;
}
#viewport .shop-card .shop-art .ensemble:is(.parts-3,.parts-4){
 grid-template-rows:repeat(2,minmax(0,1fr));
 width:min(94%,calc(var(--pack-height)*1.02));
}
#viewport .shop-card .shop-art .ensemble > :deep(.pack){
 position:relative;inset:auto;margin:0;z-index:2;
 --combo-cell-height:calc(100cqh - 10px);
 --combo-ratio:var(--art-ratio,1);
 width:min(calc(50cqw - 10px),calc(var(--combo-ratio)*var(--combo-cell-height)*max(.76,var(--pack-edge,1))));
 max-width:none;max-height:none;height:auto;aspect-ratio:var(--combo-ratio);
 translate:none;transform:none;scale:1;
}
#viewport .shop-card .shop-art .ensemble:is(.parts-3,.parts-4) > :deep(.pack){
 --combo-cell-height:calc(50cqh - 7px);
}
#viewport .shop-card .shop-art .ensemble.parts-3 > :deep(.pack:nth-child(3 of .pack)){
 grid-column:1/-1;
}
#viewport .shop-card .shop-art .ensemble > .shade{
 position:absolute;inset:auto 8% 0;width:84%;height:8%;transform:none;pointer-events:none;
}
#viewport :is(.shop-grid,.tour-window) .shop-card:is(:hover,:has(:focus-visible)) .shop-art .ensemble{
 scale:1;
}
#viewport :is(.shop-grid,.tour-window) .shop-card:is(:hover,:has(:focus-visible)) .shop-art .ensemble > :deep(.pack){
 translate:none;
}
</style>
