<script setup lang="ts">
import QuantityControl from '../components/common/QuantityControl.vue'
import PriceDisplay from '../components/common/PriceDisplay.vue'
import { computed, ref, watch } from 'vue'
import { itemFor, isDemoSize, itemCount, liveUnitOptions, stores, variantId, volumes, type ItemId } from '../domain/catalog'
import { money, reduction, unitCaption } from '../domain/format'
import DetailBackButton from '../components/common/DetailBackButton.vue'
import ChoiceGroup from '../components/common/ChoiceGroup.vue'
import AppIcon from '../components/AppIcon.vue'
import ComboShowcase from '../components/ComboShowcase.vue'
import { comboPricing } from '../domain/comboPricing'
import ProductPack from '../components/ProductPack.vue'

const props = defineProps<{ limit: number; item: ItemId; size: number; selectedId?:ItemId; fromSearch: boolean }>()
const emit = defineEmits<{ size: [index: number] }>()
const base = computed(() => itemFor(props.item))
const pricing = computed(() => base.value.parts ? comboPricing(base.value) : null)
const combo = computed(() => Boolean(pricing.value))
const drink = computed(() => !combo.value && isDemoSize(props.item))
const sku = computed(() => drink.value ? variantId(Number(props.item), props.size) : Number(props.selectedId??props.item))
const selected = computed(() => combo.value ? base.value : itemFor(sku.value))
const sellOptions = computed(()=>liveUnitOptions(props.item).map(id=>{
 const unit=itemFor(id)
 return {value:id,label:unit.unit+' · '+money(unit.price),text:unit.unit,detail:money(unit.price),
  note:unit.available===0?'Chưa đủ tồn':undefined}
}))
const packSaving = computed(()=>!selected.value.parts&&selected.value.sourceId&&!base.value.parts&&base.value.multiplier===1
 ?Math.max(0,base.value.price*(selected.value.multiplier??1)-selected.value.price):0)
const quantity = ref(1)
watch(sku,()=>{quantity.value=1})
watch(()=>props.limit,()=>{quantity.value=Math.min(quantity.value,props.limit)})
const noun = computed(() => combo.value ? 'Combo' : 'Sản phẩm')
const backDestination = computed(() => props.fromSearch ? 'kết quả tìm kiếm' : 'danh sách ' + noun.value.toLocaleLowerCase('vi'))
const intro = computed(() => 'desc' in base.value ? base.value.desc : '')
const type = computed(() => combo.value ? 'is-bundle' : drink.value ? 'is-drink' : 'is-snack')
const caption = computed(() => base.value.parts ? itemCount(base.value)+' món / combo'
 : drink.value ? 'Dung tích' : [unitCaption(selected.value.unit,base.value.baseUnit),stores[base.value.shop]?.name].filter(Boolean).join(' · '))
const off = computed(() => reduction(selected.value))
const sizes = volumes.map((volume, value) => ({
 value, label: volume+' ml',
 text: volume >= 1000 ? (volume / 1000).toLocaleString('vi-VN')+' lít' : volume+' ml',
}))
const scales = [.86, 1, .91, .94, .98, 1]
const directions = [{ action: 'prev', className: 'previous', label: 'trước' }, { action: 'next', className: 'next', label: 'tiếp theo' }]
</script>

<template>
  <div class="focus-product" :class="type">
    <DetailBackButton class="return-list-heading" :label="fromSearch ? 'Tìm món' : noun" :destination="backDestination" />
    <div class="product-intro">
      <h1>{{ base.name }}</h1>
      <p v-if="intro">{{ intro }}</p>
    </div>
    <div class="portrait">
      <ComboShowcase v-if="pricing" :pricing="pricing" />
      <div v-else class="feature" :style="drink ? { '--scale': scales[size] } : undefined">
        <i class="shade"></i><ProductPack :key="sku" :sku="sku" studio />
      </div>
      <button v-for="direction in directions" :key="direction.action" type="button" class="line-btn direction"
        :class="direction.className" :data-act="direction.action" :title="noun + ' ' + direction.label"
        :aria-label="noun + ' ' + direction.label">
        <svg class="step-arrow" aria-hidden="true" viewBox="0 0 46 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 11H44M34 2L44 11L34 20" />
        </svg>
      </button>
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
      <div class="variant-label"><span>{{ caption }}</span>
        <button type="button" class="more-facts" :data-act="combo ? 'combo-info' : 'product-info'"
          :aria-label="combo ? 'Chi tiết giá và thành phần combo' : base.sourceId ? 'Thông tin sản phẩm' : 'Thông tin dinh dưỡng'">
          <AppIcon name="info" /><span>{{ combo ? 'Chi tiết giá' : base.sourceId ? 'Thông tin' : 'Dinh dưỡng' }}</span>
        </button>
      </div>
      <p v-if="pricing && off" class="allocation-caption">Giá từng món được phân bổ theo giá mua lẻ.</p>
      <ChoiceGroup v-if="drink" class="sizes" label="Chọn dung tích" :value="size"
        :options="sizes" @change="emit('size', $event)" />
      <ChoiceGroup v-if="sellOptions.length" class="sizes sale-unit-options" label="Chọn đơn vị bán" :value="sku"
        :options="sellOptions" @change="emit('size', $event)" />
      <p v-if="packSaving" class="sale-unit-saving" aria-live="polite">Tiết kiệm {{ money(packSaving * quantity) }} so với mua lẻ</p>
      <div class="purchase-line">
        <DetailBackButton class="return-list-purchase" :label="fromSearch ? 'Tìm món' : noun" :destination="backDestination" />
        <div class="detail-qty" role="group" aria-label="Số lượng">
          <QuantityControl :limit="limit" :name="base.name" :quantity="quantity" @step="quantity = Math.min(limit,Math.max(1,quantity+$event))" />
        </div>
        <button type="button" :data-count="quantity" data-act="buy" class="purchase-btn">Thêm vào giỏ</button>
        <button type="button" class="active-member" data-act="group"></button>
      </div>
    </div>
  </div>
</template>
