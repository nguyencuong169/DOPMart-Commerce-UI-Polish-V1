<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowUpRight, Plus, ShoppingCart, Check } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { products } from '../stores/catalog';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import { discountPercent } from '../utils/discountPercent';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import type { Product } from '../types';
import { comboPartArtwork, stageArtwork, stageAvailable, stageBasketState, stageUnit } from './stageMerchandising';
import StageOrnament from './StageOrnament.vue';
import { stageOrnament } from './stageOrnament';
import StageSellerIdentity from './StageSellerIdentity.vue';
import { stageSellerClosedLabel } from '../utils/stageSellerDiscovery';
import { stageTone, stageTones, type StagePaint } from './packTone';
const props = defineProps<{ product: Product; kind?: 'new' | 'deal' | 'combo'; tone?: StagePaint; word?: string; spotlight?: boolean }>();
const { add, lines, blocked, forGroup } = useBrowseBasket();
const adding = ref(false);
const unit = computed(() => stageUnit(props.product));
const pack = computed(() => stageArtwork(props.product));
const ornament = computed(() => props.kind === 'new' ? stageOrnament(props.product) : null);
const detailLink = computed(() => homeUnitDetailLink(props.product.id, unit.value));
const soldOut = computed(() => !stageAvailable(props.product));
const closed = computed(() => stageSellerClosedLabel(props.product));
const linked = computed(() => [...new Set((props.product.comboItems ?? []).map(line => line.productId))].map(id => products.find(p=>p.id===id)).filter((p):p is Product=>!!p).map(comboPartArtwork));
const shown = computed(() => linked.value.length > 1 ? linked.value.slice(0, 4) : []);
const columns = computed(() => stageTones(shown.value));
const cardTone = computed(() => props.tone ?? stageTone(pack.value));
const comboLine = computed(() => (props.product.comboItems ?? []).map(line => {
  const item = products.find(p=>p.id===line.productId);
  return item ? `${line.qty > 1 ? line.qty + '× ' : ''}${item.name}` : '';
}).filter(Boolean).join(' + '));
const price = computed(() => pack.value.price);
const old = computed(() => pack.value.oldPrice);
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
  <article class="v2-stage-card" data-v2-tone="pack" :style="cardTone" :data-kind="kind" :data-stage-scene="ornament==='sky' ? 'milk-sky' : undefined" :data-combo-count="shown.length || undefined" :data-spotlight="spotlight || undefined">
    <span v-if="shown.length" class="v2-combo-columns" aria-hidden="true"><i v-for="(t,i) in columns" :key="i" data-v2-tone="pack" :style="t" /></span>
    <span v-if="spotlight" class="v2-spotlight-label">COMBO NỔI BẬT</span>
    <RouterLink class="v2-card-stage" :to="detailLink" :aria-label="'Xem '+product.name">
      <StageOrnament v-if="ornament" :motif="ornament" />
      <span v-if="word" aria-hidden="true" class="v2-card-word">{{ word }}</span>
      <span v-if="kind==='new'||(saving&&(kind!=='combo'||spotlight))" class="v2-card-tag">{{ kind==='new'?'MỚI':'−'+saving+'%' }}</span>
      <span v-if="shown.length" class="v2-card-photos" data-pair :data-count="shown.length">
        <span v-for="(p,i) in shown" :key="p.id" class="v2-card-slot" data-v2-tone="pack" :style="columns[i]"><ProductArtworkImage :product="p" alt="" /></span>
      </span>
      <span v-else class="v2-card-photos"><span class="v2-card-slot"><ProductArtworkImage :product="pack" alt="" /></span></span>
      <span v-if="linked.length>4" class="v2-combo-more">+{{ linked.length-4 }} món</span>
    </RouterLink>
    <div class="v2-card-info">
      <RouterLink v-if="kind==='deal'" class="v2-card-name" :to="detailLink">
        {{ product.name }}<StageSellerIdentity :product="product" />
      </RouterLink>
      <div v-else>
        <RouterLink v-if="kind==='combo'" class="v2-card-name" :to="detailLink">{{ product.name }}</RouterLink>
        <StageSellerIdentity :product="product" />
        <p v-if="kind==='combo'&&comboLine">{{ comboLine }}</p>
        <p v-else-if="kind!=='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><small>{{ unit?.name || product.unit }}</small><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      </div>
      <p v-if="kind==='deal'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><small>{{ unit?.name || product.unit }}</small><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      <p v-if="kind==='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><span v-if="saving&&old"><del>{{ formatMoney(old) }}</del> <span class="v2-card-saving">−{{ saving }}%</span></span></p>
      <button type="button" class="v2-pick" :data-in-basket="quantity > 0 || undefined" :disabled="soldOut||blocked||adding||atLimit" :aria-busy="adding"
        :aria-label="(soldOut?(closed || 'Hết hàng')+': ':atLimit?'Đã đạt giới hạn: ':'Thêm ')+product.name+' · '+(unit?.name || product.unit)+' vào '+(forGroup?'giỏ nhóm':'giỏ hàng')+(quantity?', đang có '+quantity:'')"
        @click="choose">
        <Check v-if="quantity" :size="17" aria-hidden="true"/>
        <Plus v-else-if="kind==='combo'" :size="19" aria-hidden="true"/>
        <ShoppingCart v-else :size="19" aria-hidden="true"/>
        <span v-if="soldOut">{{ closed || 'Hết hàng' }}</span><span v-else-if="atLimit">Đủ</span><span v-else-if="quantity">{{ kind==='combo'?'Trong giỏ · ':'' }}{{ quantity }}</span>
        <span v-else-if="kind==='combo'">Thêm combo</span>
      </button>
      <ArrowUpRight class="v2-card-linkmark" :size="17" aria-hidden="true"/>
    </div>
  </article>
</template>
