<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowUpRight, Plus, ShoppingCart, Check } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { PRODUCT_CARD_SIZES, COMBO_CARD_SIZES } from '../../../product-artwork-variants';
import { vPackRetail } from '../../../pack-retail-directive';
import { retailDescription } from '../../../combo-retail-comparison';
import { comboRetailByProduct, comboRetailLines } from '../utils/comboComponents';
import { comboComposition, comboCardArtwork } from '../stores/catalog';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { formatMoney } from '../utils/formatMoney';
import { discountPercent } from '../utils/discountPercent';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import type { Product } from '../types';
import { stageArtwork, stageAvailable, stageBasketState, stageUnit } from './stageMerchandising';
import PackStageCard from './PackStageCard.vue';
import { arrangeComboCardPacks, packCardMotif, packCardPaint } from './packCardDesign';
import StageSellerIdentity from './StageSellerIdentity.vue';
import { stageSellerClosedLabel } from '../utils/stageSellerDiscovery';
const props = defineProps<{ product: Product; kind?: 'new' | 'deal' | 'combo'; spotlight?: boolean }>();
const { add, lines, blocked, forGroup } = useBrowseBasket();
const adding = ref(false);
const unit = computed(() => stageUnit(props.product));
const pack = computed(() => stageArtwork(props.product));
const detailLink = computed(() => homeUnitDetailLink(props.product.id, unit.value));
const soldOut = computed(() => !stageAvailable(props.product));
const closed = computed(() => stageSellerClosedLabel(props.product));
const retailLines = computed(()=>comboRetailLines(comboComposition.value.get(props.product.id)??[]));
const retail = computed(()=>comboRetailByProduct(comboComposition.value.get(props.product.id)??[]));
const comboArt = computed(() => comboCardArtwork.value.get(props.product.id));
const shown = computed(() => arrangeComboCardPacks(comboArt.value?.items ?? []));
const columns = computed(() => shown.value.map(p => packCardPaint(p)));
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
  <PackStageCard class="v2-stage-card" :product="pack" :items="shown" :featured="kind==='new'" :unavailable="soldOut" :data-kind="kind" :data-spotlight="spotlight || undefined">
    <span v-if="spotlight" class="v2-spotlight-label">COMBO NỔI BẬT</span>
    <RouterLink class="v2-card-stage" :to="detailLink" :aria-label="'Xem '+product.name+(retailLines.length ? '. Giá lẻ: '+retailDescription(retailLines) : '')">
      <span v-if="kind==='new'||(saving&&(kind!=='combo'||spotlight))" class="v2-card-tag">{{ kind==='new'?'MỚI':'−'+saving+'%' }}</span>
      <span v-if="shown.length" class="v2-card-photos" data-pair :data-count="shown.length">
        <span v-for="(p,i) in shown" :key="i+':'+p.id" class="v2-card-slot" v-pack-retail="!soldOut ? retail.get(p.id) : undefined" data-v2-tone="pack" :data-v3-pack-motif="packCardMotif(p)" :style="columns[i]"><ProductArtworkImage :product="p" combo alt="" :responsive-sizes="COMBO_CARD_SIZES" /></span>
      </span>
      <span v-else class="v2-card-photos"><span class="v2-card-slot"><ProductArtworkImage :product="pack" alt="" :responsive-sizes="PRODUCT_CARD_SIZES" /></span></span>
      <span v-if="comboArt && comboArt.remaining" class="v2-combo-more">+{{ comboArt.remaining }} món</span>
    </RouterLink>
    <div class="v2-card-info">
      <div class="v2-card-title-group">
        <StageSellerIdentity v-if="product.category !== 'combo'" :product="product" compact-card />
        <RouterLink v-if="kind!=='new'" class="v2-card-name" :to="detailLink">{{ product.name }}</RouterLink>
        <p v-if="kind!=='combo' && (unit?.name || product.unit)" class="v2-card-spec">{{ unit?.name || product.unit }}</p>
        <p v-if="kind!=='deal' && kind!=='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      </div>
      <p v-if="kind==='deal'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><del v-if="saving&&old">{{ formatMoney(old) }}</del></p>
      <p v-if="kind==='combo'" class="v2-card-price"><strong>{{ formatMoney(price) }}</strong><span v-if="saving&&old"><del>{{ formatMoney(old) }}</del> <span v-if="!spotlight" class="v2-card-saving">−{{ saving }}%</span></span></p>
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
  </PackStageCard>
</template>
