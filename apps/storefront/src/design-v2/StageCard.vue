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
const props = defineProps<{ product: Product; kind?: 'new' | 'deal' | 'combo'; tone: string; word?: string }>();
const { add, lines, blocked, forGroup } = useBrowseBasket();
const adding = ref(false);
const unit = computed(() => props.product.units?.find(u=>u.isDefault) ?? props.product.units?.[0]);
const pack = computed(() => ({ ...props.product, imagePath: unit.value?.imagePath || props.product.imagePath }));
const soldOut = computed(() => (props.product.inventory?.availableQuantity ?? props.product.inventory?.quantity ?? 0) < (unit.value?.multiplier ?? 1));
const linked = computed(() => (props.product.comboItems ?? []).slice(0, 2).map(line => products.find(p=>p.id===line.productId)).filter((p):p is Product=>!!p));
const price = computed(() => unit.value?.price ?? props.product.price);
const old = computed(() => unit.value?.oldPrice ?? props.product.oldPrice);
const saving = computed(() => discountPercent(price.value, old.value));
const quantity = computed(() => lines.value.find(line => (line.productId ?? line.id) === props.product.id && (line.unitId ?? '') === (unit.value?.id ?? ''))?.qty ?? 0);
async function choose() {
  if (adding.value || blocked.value || soldOut.value) return;
  adding.value = true;
  try { await add(props.product.id, 1, unit.value?.id); }
  finally { adding.value = false; }
}
</script>

<template>
  <article class="v2-stage-card" :data-tone="tone" :data-kind="kind">
    <RouterLink class="v2-card-stage" :to="{name:'pdp',query:{id:product.id}}" :aria-label="'Xem '+product.name">
      <span v-if="word" aria-hidden="true" class="v2-card-word">{{ word }}</span>
      <span v-if="kind==='new'||saving" class="v2-card-tag">{{ kind==='new'?'MỚI':'−'+saving+'%' }}</span>
      <span class="v2-card-photos" :data-pair="linked.length>1 || undefined">
        <template v-if="linked.length>1"><ProductArtworkImage v-for="p in linked" :key="p.id" :product="p" alt="" /></template>
        <ProductArtworkImage v-else :product="pack" alt="" />
      </span>
    </RouterLink>
    <div class="v2-card-info">
      <div>
        <RouterLink class="v2-card-name" :to="{name:'pdp',query:{id:product.id}}">{{ product.name }}</RouterLink>
        <p v-if="kind==='combo'&&linked.length">{{ linked.map(item=>item.name).join(' · ') }}</p>
        <p class="v2-card-price">
          <strong>{{ formatMoney(price) }}</strong>
          <del v-if="saving&&old">{{ formatMoney(old) }}</del>
          <small v-if="kind!=='combo'">{{ unit?.name || product.unit }}</small>
        </p>
      </div>
      <button type="button" class="v2-pick" :disabled="soldOut||blocked||adding" :aria-busy="adding"
        :aria-label="soldOut?'Hết hàng: '+product.name:'Thêm '+product.name+' vào '+(forGroup?'giỏ nhóm':'giỏ hàng')"
        @click="choose">
        <Check v-if="quantity" :size="17" aria-hidden="true"/>
        <Plus v-else :size="19" aria-hidden="true"/>
        <span v-if="soldOut">Hết hàng</span><span v-else-if="quantity">{{ quantity }}</span>
        <span v-else-if="kind==='combo'">Thêm</span>
      </button>
      <ArrowUpRight class="v2-card-linkmark" :size="17" aria-hidden="true"/>
    </div>
  </article>
</template>
