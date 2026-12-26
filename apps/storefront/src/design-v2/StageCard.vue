<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ArrowUpRight, Plus, Check } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { PRODUCT_CARD_SIZES, COMBO_CARD_SIZES } from '../../../product-artwork-variants';
import { products } from '../stores/catalog';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import { discountPercent } from '../utils/discountPercent';
import type { Product } from '../types';
import { stageArtwork, stageAvailable, stageBasketState, stageComboProductIds, stageUnit, stageWord } from './stageMerchandising';
import { stageCloud, stagePackTone, stageToneFromImage } from './stagePackTheme';
const props = defineProps<{ product: Product; kind: 'new' | 'deal' | 'combo'; spotlight?: boolean }>();
const { add, lines, blocked, forGroup } = useBrowseBasket();
const adding = ref(false);
const unit = computed(() => stageUnit(props.product));
const detailLink = computed(() => homeUnitDetailLink(props.product.id, unit.value));
const pack = computed(() => stageArtwork(props.product));
const soldOut = computed(() => !stageAvailable(props.product));
const linked = computed(() => stageComboProductIds(props.product)
  .map(id => ({ id, product: products.find(p => p.id === id) }))
  .map(entry => ({ id: entry.id, pack: entry.product ? stageArtwork(entry.product) : null })));
const visiblePacks = computed(() => linked.value.slice(0, 4));
const isMulti = computed(() => props.kind === 'combo' && visiblePacks.value.length > 1);
const photograph = computed(() => props.kind === 'combo' && linked.value.length === 1
  ? linked.value[0]?.pack : pack.value);
const word = computed(() => props.kind === 'new' ? stageWord(props.product) : undefined);
const cloud = computed(() => props.kind === 'new' ? stageCloud(pack.value) : undefined);
const sensed = reactive<Record<string, string | undefined>>({});
const toneFor = (product?: Product | null) => product
  ? stagePackTone(product) ?? (product.imagePath ? sensed[product.imagePath] : undefined) : undefined;
function sense(event: Event, product?: Product | null) {
  if (!product?.imagePath || stagePackTone(product) || !(event.currentTarget instanceof HTMLImageElement)) return;
  const tone = stageToneFromImage(event.currentTarget);
  if (tone) sensed[product.imagePath] = tone;
}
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
  <article class="v2-stage-card" :data-tone="kind === 'combo' ? undefined : toneFor(pack)"
    :data-kind="kind" :data-cloud="cloud" :data-spotlight="spotlight || undefined"
    :data-pack-count="kind === 'combo' ? visiblePacks.length : undefined">
    <span v-if="spotlight" class="v2-spotlight-label">COMBO NỔI BẬT</span>
    <RouterLink class="v2-card-stage" :to="detailLink" :aria-label="'Xem '+product.name">
      <span v-if="word" aria-hidden="true" class="v2-card-word">{{ word }}</span>
      <span v-if="kind==='new'||(saving&&(kind!=='combo'||spotlight))" class="v2-card-tag">{{ kind==='new'?'MỚI':'−'+saving+'%' }}</span>
      <span v-if="isMulti" class="v2-card-photos v2-combo-photos" :style="{ '--stage-pack-count': visiblePacks.length }">
        <span v-for="(entry,index) in visiblePacks" :key="entry.id" class="v2-combo-lane" :data-tone="toneFor(entry.pack)">
          <ProductArtworkImage v-if="entry.pack" :product="entry.pack" alt="" :responsive-sizes="COMBO_CARD_SIZES" @load="sense($event, entry.pack)" />
          <span v-if="index>0" class="v2-combo-plus" aria-hidden="true">+</span>
        </span>
      </span>
      <span v-else class="v2-card-photos">
        <ProductArtworkImage :product="photograph" alt="" :responsive-sizes="PRODUCT_CARD_SIZES" @load="sense($event, photograph)" />
      </span>
      <span v-if="linked.length>4" class="v2-combo-more">+{{ linked.length-4 }} món</span>
    </RouterLink>
    <div class="v2-card-info">
      <RouterLink v-if="kind==='deal'" class="v2-card-name" :to="detailLink">{{ product.name }}</RouterLink>
      <div v-else-if="kind==='combo'">
        <RouterLink class="v2-card-name" :to="detailLink">{{ product.name }}</RouterLink>
        <p v-if="comboLine">{{ comboLine }}</p>
      </div>
      <p v-if="kind!=='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><small>{{ unit?.name || product.unit }}</small><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      <p v-else class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><span v-if="saving&&old"><del>{{ formatMoney(old) }}</del> · −{{ saving }}%</span></p>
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
