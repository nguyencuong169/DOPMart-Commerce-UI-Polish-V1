<script setup lang="ts">
import { actionLock } from "../../utils/actionLock";
import { sellerProductStatus, sellerProductStatuses, sellerVnd, type SellerProduct } from '../../composables/useSellerConsole';
import SellerActionMenu from './SellerActionMenu.vue';
import SellerImagePicker from './SellerImagePicker.vue';
import { productPhotoSize } from '../../../../product-photo-size';
const v1Artwork = __STOREFRONT_DESIGN__ === 'v1';

defineProps<{
  items: SellerProduct[];
  hasProducts: boolean;
  busy: boolean;
  saving?: boolean;
  uploadingId?: string|null;
  editing: boolean;
  desktopStockAction?: boolean;
  freeStock: (row: SellerProduct) => number;
  photo: (path?: string | null) => string;
}>();
const emit = defineEmits<{
  edit: [item: SellerProduct];
  stock: [item: SellerProduct];
  photo: [event: Event, id: string];
}>();
</script>

<template>
  <p v-if="!hasProducts && !editing" class="seller-product-empty">Quầy chưa có sản phẩm.</p>
  <p v-else-if="hasProducts && !items.length" class="seller-product-empty" role="status">Không có sản phẩm phù hợp.</p>
  <div v-if="items.length" class="seller-product-table">
    <div class="seller-product-columns" aria-hidden="true"><span>Sản phẩm</span><span>Giá bán</span><span>Tồn kho</span><span>Trạng thái</span><span /></div>
    <ul class="seller-product-rows" aria-label="Danh sách sản phẩm của gian hàng">
      <li v-for="item in items" :key="item.id" class="seller-product-row" :aria-busy="v1Artwork&&uploadingId===item.id||undefined">
        <div class="seller-product-id">
          <img v-if="photo(item.imagePath)" :key="photo(item.imagePath)" :src="photo(item.imagePath)" :data-photo-calibrated="v1Artwork && !!productPhotoSize(photo(item.imagePath)) || undefined" @load="v1Artwork && (($event.currentTarget as HTMLImageElement).dataset.loaded = 'true')" alt="" width="38" height="44" />
          <span v-else class="seller-product-placeholder" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M8 5l9 4"/></svg>
          </span>
          <div><strong>{{ item.name }}</strong><small :title="item.id" class="seller-product-sku">{{ item.id }}</small><small v-if="v1Artwork&&uploadingId===item.id" role="status">Đang tải ảnh…</small></div>
        </div>
        <p class="seller-product-price"><b>{{ sellerVnd(item.price) }}</b> <small><span class="seller-price-separator">/ </span>{{ item.unit }}</small></p>
        <p class="seller-stock-line"><b>{{ freeStock(item) }} khả dụng</b> <small>· {{ item.inventory?.reservedQuantity ?? 0 }} giữ chỗ · {{ item.inventory?.quantity ?? 0 }} tồn thực</small></p>
        <span class="seller-product-status" :data-status="sellerProductStatus(item)">{{ sellerProductStatuses[sellerProductStatus(item)] }}</span>
        <div class="seller-product-row-actions">
          <button class="seller-use-button seller-wide-action" type="button" v-bind="actionLock(!!saving,busy)" @click="emit('edit', item)">Sửa</button>
          <button v-if="desktopStockAction" class="seller-use-button seller-wide-action seller-stock-quick" type="button"
            v-bind="actionLock(!!saving,busy)" aria-label="Điều chỉnh tồn" @click="emit('stock', item)">
            <span class="seller-stock-long">Điều chỉnh tồn</span><span class="seller-stock-short">Chỉnh tồn</span>
          </button>
          <SellerActionMenu :label="'Thao tác ' + item.name" :disabled="busy || saving" :saving="saving && !busy">
            <button class="seller-narrow-action" type="button" v-bind="actionLock(!!saving,busy)" @click="emit('edit', item)">Sửa</button>
            <button type="button" :class="{ 'seller-stock-overflow': desktopStockAction }" v-bind="actionLock(!!saving,busy)" @click="emit('stock', item)">Điều chỉnh tồn</button>
            <SellerImagePicker :label="'Đổi ảnh ' + item.name" :disabled="busy || saving" :pending="v1Artwork&&uploadingId===item.id" @select="emit('photo', $event, item.id)" />
          </SellerActionMenu>
        </div>
      </li>
    </ul>
  </div>
</template>
