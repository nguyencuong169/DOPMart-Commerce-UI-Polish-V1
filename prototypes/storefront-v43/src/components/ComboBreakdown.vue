<script setup lang="ts">
import { computed } from 'vue'
import type { Combo } from '../domain/catalog'
import { comboPricing } from '../domain/comboPricing'
import { money } from '../domain/format'
import ItemPhoto from './ItemPhoto.vue'

const props = defineProps<{ combo: Combo }>()
const pricing = computed(() => comboPricing(props.combo))
</script>

<template>
 <p class="split-note">{{ combo.lineTotals
  ? 'Giá từng món đã phân bổ theo giá combo, chưa tính mã giảm giá.'
  : pricing.saving > 0
  ? 'Mức giảm của một combo được phân bổ theo tỷ lệ giá mua lẻ hiện tại của từng món. Giá đã làm tròn và chưa tính mã giảm giá.'
  : pricing.saving < 0 ? 'Tổng giá mua lẻ hiện thấp hơn giá combo. Khoản chênh lệch được phân bổ theo tỷ lệ giá mua lẻ.'
  : 'Giá combo bằng tổng giá mua lẻ hiện tại. Chưa tính mã giảm giá.' }}</p>
 <ul class="combo-contents breakdown">
  <li v-for="({item, price, discount, quantity, retail}, i) in pricing.lines" :key="i" class="row">
   <ItemPhoto :item="item.id" />
   <span class="line-text"><b>{{ item.name }}</b><small>{{ quantity > 1 ? quantity+" × " : "" }}{{ item.unit }} · {{ money(retail) }}</small></span>
   <span class="split-price"><b>{{ money(price) }}</b><small v-if="discount > 0">Giảm {{ money(discount) }}</small><small v-else-if="discount < 0">Tăng {{ money(-discount) }}</small></span>
  </li>
 </ul>
 <dl class="product-attributes">
  <div><dt>Mua lẻ {{ pricing.lines.reduce((n,line)=>n+line.quantity,0) }} món</dt><dd>{{ money(pricing.retail) }}</dd></div>
  <div><dt>{{ pricing.saving < 0 ? 'Cao hơn mua lẻ' : 'Tiết kiệm' }}</dt><dd>{{ money(Math.abs(pricing.saving)) }}</dd></div>
  <div><dt>Giá một combo</dt><dd>{{ money(combo.price) }}</dd></div>
 </dl>
</template>
