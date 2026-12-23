<script setup lang="ts">
import QuantityControl from '../components/common/QuantityControl.vue'
import PriceDisplay from '../components/common/PriceDisplay.vue'
import { computed, ref, watch } from 'vue'
import { catalog, comboByKey, itemFor, isDemoSize, itemCount, liveUnitOptions, productCategoryName, variantId, volumes, type ItemId } from '../domain/catalog'
import { DOP_MART, sellerHref } from '../domain/seller'
import { money, reduction } from '../domain/format'
import DetailBackButton from '../components/common/DetailBackButton.vue'
import ChoiceGroup from '../components/common/ChoiceGroup.vue'
import AppIcon from '../components/AppIcon.vue'
import { cartWord } from '../domain/addTarget'
import ComboShowcase from '../components/ComboShowcase.vue'
import { comboPricing } from '../domain/comboPricing'
import { adjacentLabel, detailDepthLines, detailDepthWidth, detailPresentation } from '../domain/detailPresentation'
import ProductPack from '../components/ProductPack.vue'
import { fitDepthPoster as vFitDepthPoster } from '../storefront/fitDepthPoster'
import { fallbackGround, groundVars, type ArtworkBox, type ProductGround } from '../domain/productGround'

const props = defineProps<{ limit: number; stockRevision: number; item: ItemId; size: number; selectedId?:ItemId; fromSearch: boolean; liveActions?:boolean; neighbors?: (ItemId | undefined)[] }>()
const emit = defineEmits<{ size: [index: number] }>()
const base = computed(() => itemFor(props.item))
const pricing = computed(() => base.value.parts ? comboPricing(base.value) : null)
const combo = computed(() => Boolean(pricing.value))
const drink = computed(() => !combo.value && isDemoSize(props.item))
const sku = computed(() => drink.value ? variantId(Number(props.item), props.size) : Number(props.selectedId??props.item))
const selected = computed(() => combo.value ? base.value : itemFor(sku.value))
const selectedAvailable = computed(() => { void props.stockRevision; return selected.value.available })
const sellOptions = computed(()=>{
 void props.stockRevision
 return (liveUnitOptions(props.item).length ? liveUnitOptions(props.item) : [sku.value]).map(id=>{
 const unit=itemFor(id)
 return {value:id,label:unit.unit+' · '+money(unit.price),text:unit.unit,detail:money(unit.price),
  disabled:unit.available===0 && id!==sku.value, note:unit.available===0?'Chưa đủ tồn':undefined}
 })
})
// Phones: a compact dropdown instead of option cards, so the product image keeps the space.
const unitChoices = computed(()=>!combo.value && !drink.value && selected.value.unit && sellOptions.value.length>1 ? sellOptions.value.map(option=>{
 const unit=itemFor(option.value)
 const m=(unit as {multiplier?:number}).multiplier??1
 const saving=((base.value as {multiplier?:number}).multiplier??1)===1&&m>1?Math.max(0,base.value.price*m-unit.price):0
 return {...option,text:unit.unit+' · '+money(unit.price)+(saving?' · tiết kiệm '+money(saving):'')+(option.note?' · '+option.note:'')}
}) : [])
const packSaving = computed(()=>!selected.value.parts&&selected.value.sourceId&&!base.value.parts&&base.value.multiplier===1
 ?Math.max(0,base.value.price*(selected.value.multiplier??1)-selected.value.price):0)
const quantity = ref(1)
const ground=ref<ProductGround>(fallbackGround)
const artwork=ref<ArtworkBox>()
const wideArt=computed(()=>!!artwork.value && artwork.value.width >= artwork.value.height * .98)
const compactJar=computed(()=>{
 const box=artwork.value
 const ratio=box?.height ? box.width / box.height : 0
 // Use the selected pack's silhouette and unit, not a brand name or a fixed SKU.
 return /^hũ(?:\s|$)/iu.test(selected.value.unit.trim().normalize('NFC')) && ratio >= .55 && ratio < .98
})
watch(sku,()=>{quantity.value=1;ground.value=fallbackGround;artwork.value=undefined})
watch(()=>props.limit,()=>{
 const item=selected.value
 if(!item.parts&&item.partnerStore?.isOpenNow===false)return
 quantity.value=Math.min(quantity.value,props.limit)
})
const noun = computed(() => combo.value ? 'Combo' : 'Sản phẩm')
const backDestination = computed(() => props.fromSearch ? 'kết quả tìm kiếm' : 'danh sách ' + noun.value.toLocaleLowerCase('vi'))
const presentation = computed(() => detailPresentation({name: selected.value.name, desc: selected.value.desc ?? ''}))
const depthLines = computed(() => detailDepthLines(presentation.value.led))
const intro = computed(() => combo.value ? base.value.desc : presentation.value.description)
const desktopDescription = computed(() => combo.value ? '' : presentation.value.fullDescription || presentation.value.description)
const hasNutrition = computed(() => !selected.value.parts && !!selected.value.facts?.length)
const navLabels = computed(() => (props.neighbors??[]).map(id => {
 if (id === undefined) return ''
 if (typeof id === 'string') return comboByKey[id]?.name ?? ''
 return adjacentLabel(catalog[id], Object.values(catalog).filter(product=>product.baseId===undefined))
}))
const amountLines = computed(() => {
 const unit = selected.value.unit.trim()
 const match = unit.match(/^(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:ml|cl|lít|l|mg|kg|g))$/iu)
  ?? unit.match(/^(\D+?)\s+(\d+\s+.+)$/u)
 return match ? [match[1], match[2]] : [unit]
})
const type = computed(() => combo.value ? 'is-bundle' : drink.value ? 'is-drink' : 'is-snack')
const caption = computed(() => base.value.parts ? itemCount(base.value)+' món / combo'
 : drink.value ? 'Dung tích' : 'Quy cách')
const off = computed(() => reduction(selected.value))
const sizes = volumes.map((volume, value) => ({
 value, label: volume+' ml',
 text: volume >= 1000 ? (volume / 1000).toLocaleString('vi-VN')+' lít' : volume+' ml',
}))
const scales = [.86, 1, .91, .94, .98, 1]
const directions = [{ action: 'prev', className: 'previous', label: 'trước' }, { action: 'next', className: 'next', label: 'tiếp theo' }]
</script>

<template>
  <div class="focus-product" :class="[type, { 'detail-polished': !combo }]">
    <DetailBackButton class="return-list-heading" :label="fromSearch ? 'Tìm món' : noun" :destination="backDestination" />
    <div class="product-intro">
      <small v-if="!base.parts" class="detail-category">{{ productCategoryName(base.cat) }}</small>
      <h1>{{ base.name }}</h1>
      <button v-if="!combo" type="button" class="detail-intro-info" :data-act="'product-info'"
        :aria-label="base.sourceId ? 'Thông tin sản phẩm' : 'Thông tin dinh dưỡng'"><AppIcon name="info" /></button>
      <div v-if="base.sourceId" class="detail-seller"><span>{{ !base.partnerStore || base.partnerStore.selfFulfilled ? 'Bán và giao bởi' : 'Bán bởi' }}</span>
        <a v-if="base.partnerStore" :href="sellerHref(base.partnerStore.id)" data-act="partner-seller" :data-seller="base.partnerStore.id">{{ base.partnerStore.name }}</a>
        <strong v-else>{{ DOP_MART }}</strong>
        <span v-if="base.partnerStore && !base.partnerStore.selfFulfilled">· Giao bởi {{ DOP_MART }}</span>
      </div>
      <p v-if="intro" :class="{ 'detail-short-description': !combo }">{{ intro }}</p>
      <p v-if="desktopDescription" class="detail-full-description">{{ desktopDescription }}</p>
    </div>
    <div class="portrait">
      <ComboShowcase v-if="pricing" :pricing="pricing" />
      <div v-else class="detail-stage" :class="{ 'detail-stage-wide-art': wideArt, 'detail-stage-compact-jar': compactJar }">
        <div v-if="depthLines.length" v-fit-depth-poster class="detail-depth" aria-hidden="true">
          <div class="detail-depth-ink">
            <span v-for="(line, index) in depthLines" :key="index"
              :style="{ '--depth-line-width': detailDepthWidth(line) }"><b class="depth-face" :data-depth-line="line">{{ line }}</b></span>
          </div>
        </div>
        <div class="feature" :style="[groundVars(ground), drink ? { '--scale': scales[size] } : undefined]">
          <i class="detail-cast-shadow" aria-hidden="true"></i><i class="shade" aria-hidden="true"></i>
          <ProductPack :key="sku" :sku="sku" studio ground reflect @floor="ground=$event" @artwork="artwork=$event" />
        </div>
        <span v-if="selected.unit" class="detail-amount">
          <span>{{ amountLines[0] }}<template v-if="amountLines[1]"><br>{{ ' ' + amountLines[1] }}</template></span>
        </span>
      </div>
      <nav class="detail-switcher" :class="{ 'combo-switcher': combo }"
        :aria-label="combo ? 'Chuyển combo' : 'Chuyển sản phẩm'">
        <button v-for="(direction, index) in directions" :key="direction.action" type="button" class="line-btn direction"
          :class="direction.className" :data-act="direction.action" :hidden="combo && !navLabels[index] ? true : undefined"
          :title="navLabels[index] || noun + ' ' + direction.label"
          :aria-label="noun + ' ' + direction.label + (navLabels[index] ? ': ' + navLabels[index] : '')">
          <svg class="step-arrow" aria-hidden="true" viewBox="0 0 68 20"
            fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 10H66M58 2L66 10L58 18" />
          </svg>
          <span v-if="!combo" class="step-wait" aria-hidden="true">•••</span>
          <span class="direction-name">{{ navLabels[index] || (noun + ' ' + direction.label) }}</span>
        </button>
      </nav>
    </div>
    <div class="purchase">
      <div v-if="pricing" class="combo-summary">
        <div class="bundle-price">
          <b aria-live="polite">{{ money(selected.price * quantity) }}</b>
          <span v-if="off" class="bundle-off">−{{ off }}%</span>
        </div>
        <p v-if="pricing.saving > 0">Mua lẻ <del>{{ money(pricing.retail * quantity) }}</del>
          <strong>Tiết kiệm {{ money(pricing.saving * quantity) }}</strong>
        </p>
        <p v-else-if="pricing.saving < 0">Mua lẻ rẻ hơn {{ money(-pricing.saving * quantity) }}</p>
        <p v-else>Bằng giá mua lẻ {{ itemCount(base) * quantity }} món</p>
      </div>
      <div v-else class="current-price">
        <b aria-live="polite"><PriceDisplay :amount="selected.price * quantity" /></b><template v-if="off && selected.originalPrice"><del>{{ money(selected.originalPrice * quantity) }}</del>
        <span>−{{ off }}%</span></template>
      </div>
      <div class="variant-label" :class="{ 'has-unit-select': unitChoices.length, 'single-unit': !combo && !drink && sellOptions.length === 1 }"><span>{{ caption }}</span>
        <label v-if="unitChoices.length" class="sale-unit-select">
          <span class="sr">Chọn đơn vị bán</span>
          <select :value="String(sku)" @change="emit('size', Number(($event.target as HTMLSelectElement).value))">
            <option v-for="option in unitChoices" :key="option.value" :value="String(option.value)" :disabled="option.disabled">{{ option.text }}</option>
          </select>
          <i class="select-chevron" aria-hidden="true"></i>
        </label>
        <button type="button" class="more-facts" :class="{ 'detail-compact-info': !combo }" :data-act="combo ? 'combo-info' : 'product-info'"
          :aria-label="combo ? 'Chi tiết giá và thành phần combo' : base.sourceId ? 'Thông tin sản phẩm' : 'Thông tin dinh dưỡng'">
          <AppIcon name="info" /><span>{{ combo ? 'Chi tiết giá' : base.sourceId ? 'Thông tin' : 'Dinh dưỡng' }}</span>
        </button>
        <div v-if="!combo" class="detail-desktop-actions">
          <button v-if="base.sourceId" type="button" class="more-facts" data-act="product-info">
            <AppIcon name="info" /><span>Thông tin</span>
          </button>
          <button v-if="hasNutrition" type="button" class="more-facts" data-act="product-nutrition">
            <AppIcon name="info" /><span>Dinh dưỡng</span>
          </button>
          <button type="button" class="more-facts detail-favorite" data-act="favorite"
            aria-label="Cập nhật yêu thích" title="Cập nhật yêu thích">
            <AppIcon name="heart" />
          </button>
        </div>
      </div>
      <ChoiceGroup v-if="drink" class="sizes" label="Chọn dung tích" :value="size"
        :options="sizes" @change="emit('size', $event)" />
      <ChoiceGroup v-if="!combo && !drink && selected.unit" class="sizes sale-unit-options" label="Chọn đơn vị bán" :value="sku"
        :options="sellOptions" @change="emit('size', $event)" />
      <p v-if="packSaving" class="sale-unit-saving" aria-live="polite">Tiết kiệm {{ money(packSaving * quantity) }} so với mua lẻ</p>
      <div class="purchase-line">
        <DetailBackButton class="return-list-purchase" :label="fromSearch ? 'Tìm món' : noun" :destination="backDestination" />
        <div class="detail-qty" role="group" aria-label="Số lượng">
          <QuantityControl :limit="limit" :name="base.name" :quantity="quantity" @step="quantity = Math.min(limit,Math.max(1,quantity+$event))" />
        </div>
        <button type="button" :data-count="quantity" data-act="buy" class="purchase-btn"><template v-if="combo">Thêm {{ cartWord() }}</template><template v-else>
          <span class="purchase-cta-label">Thêm {{ cartWord() }} · {{ money(selected.price * quantity) }}</span><span class="purchase-state-label" hidden></span>
        </template></button>
        <div v-if="liveActions && !combo" class="detail-purchase-links">
          <button type="button" data-act="buy-now" :data-count="quantity" :disabled="selectedAvailable===0">Mua ngay</button>
          <button type="button" data-act="detail-pair">Mua kèm</button>
        </div>
        <button type="button" class="active-member" data-act="group"></button>
      </div>
    </div>
  </div>
</template>
