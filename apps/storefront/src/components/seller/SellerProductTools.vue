<script setup lang="ts">
import DopSelect from '../common/DopSelect.vue';
import DopSearchField from '../common/DopSearchField.vue';
import DopTaskHeading from '../common/DopTaskHeading.vue';
import { Package, Plus, SlidersHorizontal } from '@lucide/vue';
import SellerActionMenu from './SellerActionMenu.vue';
import { sellerProductStatuses, type SellerProductStatus } from '../../composables/useSellerConsole';
defineProps<{ total: number; shown: number; busy: boolean }>();
const v1 = __STOREFRONT_DESIGN__ === 'v1';
const query = defineModel<string>('query', { required: true });
const state = defineModel<'all' | SellerProductStatus>('state', { required: true });
const emit = defineEmits<{ create: []; import: [] }>();
const productStatusOptions = [{ value: 'all', label: 'Tất cả' }, ...Object.entries(sellerProductStatuses).map(([value, label]) => ({ value, label }))];
</script>

<template>
  <header class="seller-product-toolbar">
    <DopTaskHeading v-if="v1" :icon="Package" title="Sản phẩm &amp; tồn kho" /><h2 v-else>Sản phẩm &amp; tồn kho</h2>
    <div v-if="total" class="seller-product-tools" role="group" aria-label="Lọc sản phẩm của gian hàng">
      <DopSearchField v-if="v1" class="seller-search-field" v-model="query" label="Tìm sản phẩm của gian hàng" placeholder="Tên hoặc mã sản phẩm" />
      <label v-else class="seller-search-field">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></svg>
        <input v-model="query" aria-label="Tìm sản phẩm của gian hàng" type="search" placeholder="Tên hoặc mã sản phẩm" />
      </label>
      <DopSelect v-if="v1" class="seller-stock-dropdown v1-select-toolbar v1-mobile-toolbar-icon"
        trigger-id="seller-stock-filter" label="Trạng thái sản phẩm" :model-value="state" :show-label="false"
        :active="state !== 'all'" :options="productStatusOptions"
        @change="state = $event as 'all' | SellerProductStatus">
        <template #trigger-icon><SlidersHorizontal class="v1-mobile-toolbar-symbol" :size="18" aria-hidden="true" /></template>
      </DopSelect>
      <select v-else id="seller-stock-filter" v-model="state" aria-label="Trạng thái sản phẩm">
        <option value="all">Tất cả</option>
        <option v-for="(label, key) in sellerProductStatuses" :key="key" :value="key">{{ label }}</option>
      </select>
      <span class="seller-result-count" role="status">{{ shown }} / {{ total }} sản phẩm</span>
    </div>
    <div class="seller-toolbar-actions">
      <button class="seller-use-button seller-wide-action" type="button" :disabled="busy" @click="emit('import')">Nhập nhanh</button>
      <button class="seller-use-button seller-primary" aria-label="Thêm sản phẩm" type="button" :disabled="busy" @click="emit('create')">
        <Plus v-if="v1" :size="18" class="seller-mobile-add-icon" aria-hidden="true" />
        <span aria-hidden="true">+ Thêm<span class="seller-add-label"> sản phẩm</span></span>
      </button>
      <SellerActionMenu class="seller-narrow-action" label="Tác vụ sản phẩm khác" :disabled="busy">
        <button type="button" :disabled="busy" @click="emit('import')">Nhập nhanh</button>
      </SellerActionMenu>
    </div>
  </header>
</template>
