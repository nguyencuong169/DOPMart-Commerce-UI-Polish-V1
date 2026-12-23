<script setup lang="ts">
import { computed, ref } from 'vue';
import { ShoppingCart, LoaderCircle } from '@lucide/vue';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { discountPercent } from '../utils/discountPercent';
import { formatMoney } from '../utils/formatMoney';
import { homeUnitDetailLink } from '../utils/homeSaleUnit';
import { purchasePlan } from '../utils/productPurchase';
import { arrangeComboCardPacks } from './packCardDesign';
import type { DealSpotlight } from '../utils/dealSpotlight';

const props = defineProps<{ offer: DealSpotlight; refreshing?: boolean }>();
const { lines, blocked, forGroup, add, target } = useBrowseBasket();
const busy = ref(false);
const combo = computed(() => props.offer.product.category === 'combo');
const packs = computed(() => combo.value ? arrangeComboCardPacks(props.offer.packs) : props.offer.packs);
const plan = computed(() => purchasePlan(props.offer.product, lines.value, 1, props.offer.unit));
const available = computed(() => !blocked.value && !busy.value && !props.refreshing && plan.value.canAdd);
const link = computed(() => homeUnitDetailLink(props.offer.product.id, props.offer.unit));
const action = computed(() => forGroup.value ? 'Thêm vào giỏ nhóm' : combo.value ? 'Thêm combo' : 'Thêm vào giỏ');
async function buy() {
  if (!available.value) return;
  const { product, unit } = props.offer;
  const destination = target.value;
  busy.value = true;
  try { await add(product.id, 1, unit?.id, destination); }
  finally { busy.value = false; }
}
</script>

<template>
  <section class="v3-deal-spotlight" id="deals-hero" aria-labelledby="deal-spotlight-heading">
    <div class="v3-deal-spotlight-copy">
      <p class="v3-deal-spotlight-kicker">✦ {{ combo ? 'COMBO NỔI BẬT' : 'MÓN GIẢM GIÁ' }}</p>
      <h2 id="deal-spotlight-heading">{{ combo ? 'Nạp năng lượng.' : 'Món ngon.' }}<br />Giá hời!</h2>
      <RouterLink class="v3-deal-spotlight-name" :to="link">{{ offer.display.name }}<span v-if="offer.unit"> · {{ offer.unit.name }}</span></RouterLink>
      <div class="v3-deal-spotlight-price">
        <strong>{{ formatMoney(offer.display.price) }}</strong>
        <del>{{ formatMoney(offer.display.oldPrice!) }}</del>
      </div>
      <button type="button" class="v3-deal-spotlight-buy" :disabled="!available" :aria-busy="busy || undefined" @click="buy">
        <LoaderCircle v-if="busy" class="commerce214-spinner" :size="18" aria-hidden="true" />
        <ShoppingCart v-else :size="18" aria-hidden="true" />
        {{ action }}
      </button>
      <small v-if="blocked" role="status">Giỏ nhóm chưa sẵn sàng.</small>
      <small v-else-if="!plan.canAdd" role="status">Đã đạt số lượng khả dụng.</small>
    </div>
    <RouterLink :to="link" class="v3-deal-spotlight-art" :data-count="packs.length" :aria-label="'Xem chi tiết ' + offer.product.name">
      <span class="v3-deal-spotlight-word" aria-hidden="true">DEAL!</span>
      <span class="v3-deal-spotlight-discount">−{{ discountPercent(offer.display.price, offer.display.oldPrice) }}%</span>
      <div class="v3-deal-spotlight-packs">
        <div v-for="(pack, index) in packs" :key="pack.id + ':' + index" class="v3-deal-spotlight-pack">
          <ProductArtworkImage :product="pack" eager alt="" />
        </div>
        <span v-if="packs.length > 1" class="v3-deal-spotlight-plus" aria-hidden="true">+</span>
        <span v-if="offer.remaining" class="v3-deal-spotlight-more">+{{ offer.remaining }} món</span>
      </div>
    </RouterLink>
  </section>
</template>
