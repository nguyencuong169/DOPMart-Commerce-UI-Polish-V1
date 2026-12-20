<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowUpRight, Plus, Check } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { products } from '../stores/catalog';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import { discountPercent } from '../utils/discountPercent';
import type { Product } from '../types';
import { stageArtwork, stageAvailable, stageBasketState, stageUnit } from './stageMerchandising';
const props = defineProps<{ product: Product; kind?: 'new' | 'deal' | 'combo'; tone: string; word?: string; spotlight?: boolean }>();
const { add, lines, blocked, forGroup } = useBrowseBasket();
const adding = ref(false);
const unit = computed(() => stageUnit(props.product));
const pack = computed(() => stageArtwork(props.product));
const soldOut = computed(() => !stageAvailable(props.product));
const linked = computed(() => [...new Set((props.product.comboItems ?? []).map(line => line.productId))].map(id => products.find(p=>p.id===id)).filter((p):p is Product=>!!p).map(stageArtwork));
const comboLine = computed(() => (props.product.comboItems ?? []).map(line => {
  const item = products.find(p=>p.id===line.productId);
  return item ? `${line.qty > 1 ? line.qty + '× ' : ''}${item.name}` : '';
}).filter(Boolean).join(' + '));
const price = computed(() => unit.value?.price ?? props.product.price);
const old = computed(() => unit.value ? unit.value.oldPrice : props.product.oldPrice);
const saving = computed(() => discountPercent(price.value, old.value));
const basketState = computed(() => stageBasketState(props.product, lines.value));
const quantity = computed(() => basketState.value.quantity);
const atLimit = computed(() => basketState.value.atLimit);
async function choose() {
  if (adding.value || blocked.value || soldOut.value || atLimit.value) return;
  adding.value = true;
  try { await add(props.product.id, 1, unit.value?.id); }
  finally { adding.value = false; }
}
</script>

<template>
  <article class="v2-stage-card" :data-tone="tone" :data-kind="kind" :data-spotlight="spotlight || undefined">
    <span v-if="spotlight" class="v2-spotlight-label">COMBO NỔI BẬT</span>
    <RouterLink class="v2-card-stage" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Xem '+product.name">
      <span v-if="word" aria-hidden="true" class="v2-card-word">{{ word }}</span>
      <span v-if="kind==='new'||(saving&&(kind!=='combo'||spotlight))" class="v2-card-tag">{{ kind==='new'?'MỚI':'−'+saving+'%' }}</span>
      <span class="v2-card-photos" :data-pair="linked.length>1 || undefined" :data-count="Math.min(linked.length,4)">
        <template v-if="linked.length>1"><ProductArtworkImage v-for="p in linked.slice(0,4)" :key="p.id" :product="p" alt="" /></template>
        <ProductArtworkImage v-else :product="pack" alt="" />
      </span>
      <span v-if="kind==='combo'&&linked.length===2" class="v2-combo-plus" aria-hidden="true">+</span>
      <span v-if="linked.length>4" class="v2-combo-more">+{{ linked.length-4 }} món</span>
    </RouterLink>
    <div class="v2-card-info">
      <RouterLink v-if="kind==='deal'" class="v2-card-name" :to="{name:'pdp',query:{id:product.id}}">{{ product.name }}</RouterLink>
      <div v-else>
        <RouterLink class="v2-card-name" :to="{name:'pdp',query:{id:product.id}}">{{ product.name }}</RouterLink>
        <p v-if="kind==='combo'&&comboLine">{{ comboLine }}</p>
        <p v-else-if="kind!=='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><small>{{ unit?.name || product.unit }}</small><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      </div>
      <p v-if="kind==='deal'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><small>{{ unit?.name || product.unit }}</small><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      <p v-if="kind==='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><span v-if="saving&&old"><del>{{ formatMoney(old) }}</del> · −{{ saving }}%</span></p>
      <button type="button" class="v2-pick" :data-in-basket="quantity > 0 || undefined" :disabled="soldOut||blocked||adding||atLimit" :aria-busy="adding"
        :aria-label="(soldOut?'Hết hàng: ':atLimit?'Đã đạt giới hạn: ':'Thêm ')+product.name+' · '+(unit?.name || product.unit)+' vào '+(forGroup?'giỏ nhóm':'giỏ hàng')+(quantity?', đang có '+quantity:'')"
        @click="choose">
        <Check v-if="quantity" :size="17" aria-hidden="true"/>
        <Plus v-else :size="19" aria-hidden="true"/>
        <span v-if="soldOut">Hết hàng</span><span v-else-if="atLimit">Đủ</span><span v-else-if="quantity">{{ kind==='combo'?'Trong giỏ · ':'' }}{{ quantity }}</span>
        <span v-else-if="kind==='combo'">Thêm combo</span>
      </button>
      <ArrowUpRight class="v2-card-linkmark" :size="17" aria-hidden="true"/>
    </div>
  </article>
</template>
