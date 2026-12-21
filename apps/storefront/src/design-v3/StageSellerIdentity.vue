<script setup lang="ts">
import { cardSellerLabel } from '../../../commerce-seller-label'
import { computed, ref } from 'vue';
import { Store } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import type { Product } from '../types';
import { resolveApiBaseUrl } from '../utils/apiBase';
import { sellerArtworkUrl } from '../utils/sellerArtwork';
import { productSeller } from '../utils/v1SellerDisplay';
import { stageMarketLink } from '../utils/stageSellerDiscovery';

const props = defineProps<{
  product: Pick<Product, 'partnerStore' | 'partnerStoreId'>;
  detail?: boolean;
  compactCard?: boolean;
}>();
const seller = computed(() => productSeller(props.product));
const logo = computed(() => sellerArtworkUrl(props.product.partnerStore?.logoPath, 'logo',
  resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)));
const failedLogo = ref('');
</script>

<template>
  <span class="v2-seller-identity" :class="{ 'v2-seller-identity--detail': detail }" :title="seller.name">
    <img v-if="logo && logo !== failedLogo" :key="logo" :src="logo" alt="" width="18" height="18"
      loading="lazy" @error="failedLogo = logo" />
    <Store v-else :size="14" aria-hidden="true" />
    <span v-if="detail" class="v2-seller-identity-copy">
      <span>{{ !seller.storeId || seller.selfFulfilled ? 'Bán và giao bởi' : 'Bán bởi' }}</span>
      <RouterLink v-if="seller.storeId" :to="stageMarketLink(seller.storeId)">{{ seller.name }}</RouterLink>
      <strong v-else>{{ seller.name }}</strong>
      <span v-if="seller.storeId && !seller.selfFulfilled">· DOP Mart giao</span>
    </span>
    <span v-else class="v2-seller-identity-name">{{ compactCard ? cardSellerLabel(seller.name) : seller.name }}</span>
  </span>
</template>
