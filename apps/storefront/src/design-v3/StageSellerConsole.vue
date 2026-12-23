<script setup lang="ts">
import SellerDiscardDialog from '../components/seller/SellerDiscardDialog.vue';
import SellerVoucherList from '../components/seller/SellerVoucherList.vue';
import SellerWorkspaceHeader from '../components/seller/SellerWorkspaceHeader.vue';
import SellerProductTools from '../components/seller/SellerProductTools.vue';
import SellerProductList from '../components/seller/SellerProductList.vue';
import SellerImagePicker from '../components/seller/SellerImagePicker.vue';
import { useSellerStatistics, sellerReportPeriods, sellerCount, sellerReportUnit } from '../composables/useSellerStatistics';
import CustomerNav from '../components/common/CustomerNav.vue';
import { request, connected } from '../services/customer';
import { RouterLink, onBeforeRouteLeave, useRouter, useRoute } from 'vue-router';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { auth } from '../stores/auth';
import { sellerArtworkUrl } from '../utils/sellerArtwork';
import { resolveApiBaseUrl } from '../utils/apiBase';
import { useSellerConsole, sellerStatus, sellerOrderActions, sellerVnd, sellerDate, sellerSections, importActionLabels } from '../composables/useSellerConsole';
import '../assets/styles-v3/pages/seller-console.css';

const router=useRouter(), route=useRoute();
watch(connected,value=>{if(!value)void router.replace({name:'login',query:{redirect:route.fullPath}});});
const imageUrl = (raw: unknown, kind: 'logo' | 'product') => sellerArtworkUrl(raw, kind, resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL));
const { confirmLeave, refreshVoucherUsage, voucherUsageBusy, voucherUsageFailed, discardAction, keepDraft, discardDraft, requestCloseDraft, reloadSeller, importOpen, importText, importBusy, importError, importPreview, startImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,orderPane,orderGroups,selectOrderPane,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,saveStock,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock } = useSellerConsole(request, undefined, () => route.name === 'seller' ? route.query.order : null);
onBeforeRouteLeave(() => !connected.value || confirmLeave());
const { period:statsPeriod, report:statsReport, busy:statsBusy, error:statsError, load:loadStats, rangeLabel } =
  useSellerStatistics(request, () => tab.value === 'statistics' && canSeeOrders.value);
// Desktop presentation only. Drafts, mutations and the discard guard stay in the shared console.
const desktopQuery = window.matchMedia('(min-width: 1024px)');
const desktop = ref(desktopQuery.matches);
function updateViewport() { desktop.value = desktopQuery.matches; }
onMounted(() => desktopQuery.addEventListener('change', updateViewport));
onBeforeUnmount(() => desktopQuery.removeEventListener('change', updateViewport));

const preferenceKey = computed(() => shop.value && auth.profile.email
  ? 'dop-v3-seller-tab:' + JSON.stringify([auth.profile.email, shop.value.id])
  : null);
let initialTabResolved = false;
watch([loading, canOperate, data], ([busy, operating, view]) => {
  if (busy || !view || initialTabResolved) return;
  initialTabResolved = true;
  if (!desktop.value || !operating || route.query.order || tab.value !== 'profile') return;
  let preferred: string | null = null;
  try {
    if (preferenceKey.value) preferred = localStorage.getItem(preferenceKey.value);
  } catch { /* Storage is optional. */ }
  selectSection(sellerSections.find(section => section.id === preferred)?.id ?? 'products');
}, { flush: 'post' });
watch(tab, (section) => {
  if (!desktop.value || !canOperate.value || !preferenceKey.value || route.query.order) return;
  try { localStorage.setItem(preferenceKey.value, section); } catch { /* Storage is optional. */ }
});

const editorActive = computed(() => Boolean(productDraft.value || stockProduct.value));
const editorSurface = ref<HTMLElement | null>(null);
const desktopEditor = computed(() => desktop.value && editorActive.value);
let returnFocus: HTMLElement | null = null;
function openProduct(row?: Parameters<typeof editProduct>[0]) {
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  editProduct(row);
}
function openStock(row: Parameters<typeof editStock>[0]) {
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  editStock(row);
}
watch(editorSurface, (surface) => {
  if (surface instanceof HTMLDialogElement && !surface.open) surface.showModal();
}, { flush: 'post' });
watch([editorActive, saving, loading, discardAction], async ([active, writing, busy, confirming]) => {
  if (active || writing || busy || confirming || !returnFocus) return;
  const trigger = returnFocus;
  returnFocus = null;
  // Both native dialogs must leave the top layer before the table can receive focus.
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  if (!desktop.value || tab.value !== 'products' || editorActive.value || discardAction.value) return;
  const visible = trigger !== document.body && trigger.isConnected && trigger.getClientRects().length
    && !trigger.matches(':disabled,[aria-disabled="true"]');
  const fallback = document.getElementById(needsRefresh.value ? 'v3-seller-refresh' : 'seller-stock-filter');
  (visible ? trigger : fallback)?.focus({ preventScroll: true });
}, { flush: 'post' });
</script>


<template>
  <main id="account-view" class="account-view active customer26 purchase-page v2-account-subpage v2-seller-stage" data-account-section="seller">
    <div class="container">
      <div class="customer26-layout">
        <CustomerNav current="seller" />
        <div class="customer26-content">
          <div class="seller-console v2-seller-board" :aria-busy="loading || saving">
    <SellerDiscardDialog :open="Boolean(discardAction)" @keep="keepDraft" @discard="discardDraft" />
          <SellerWorkspaceHeader :name="shop?.name" :logo="imageUrl(shop?.logoPath, 'logo')"
      :status="shop?.status" :paused="shop?.ownerPaused" :can-operate="canOperate" :can-see-orders="canSeeOrders"
      :saving="saving" :active="tab" :pending="queue?.pending ?? 0" @navigate="selectSection" />
            <p v-if="error && !desktopEditor" class="v2-seller-error" role="alert">{{ error }}</p>
            <p v-if="notice" class="v2-seller-note" role="status">{{ notice }}</p>
            <p v-if="linkedOrderMissing" id="seller-order-link-fallback" class="v2-seller-order-link" tabindex="-1" role="status">Không tìm thấy đơn được liên kết trong danh sách của bạn.</p>
            <div v-if="loading" class="v2-seller-controls" role="status">Đang tải gian hàng…</div>
            <div v-else-if="needsRefresh" class="v2-seller-controls">
              <button id="v3-seller-refresh" type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="reloadSeller">Tải lại dữ liệu</button>
            </div>

            <template v-if="data">


              <section v-if="tab === 'profile'" class="v2-seller-panel">
                <div class="v2-seller-heading">
                  <h2>{{ shop ? 'Hồ sơ gian hàng' : 'Đăng ký gian hàng liên kết' }}</h2>
                  <p v-if="shop?.status === 'PENDING'">Hồ sơ đang chờ mở bán. Bạn có thể cập nhật thông tin trong lúc chờ.</p>
                  <p v-else>Cập nhật thông tin, liên hệ và giờ nhận đơn.</p>
                </div>
                <form v-if="shop?.status !== 'ARCHIVED'" class="seller-profile-form" @submit.prevent="saveProfile">
        <fieldset class="seller-profile-grid" :disabled="loading || saving || needsRefresh">
          <section class="seller-profile-group" aria-label="Thông tin công khai">
            <h3>Thông tin công khai</h3>
            <div class="v2-seller-fields">
              <label v-if="!shop">Mã gian hàng <input v-model.trim="profile.id" required minlength="2" maxlength="64" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="v2-seller-slug-help" /><small id="v2-seller-slug-help">Chữ thường không dấu, số và dấu gạch ngang.</small></label>
              <label>Tên gian hàng <input v-model.trim="profile.name" required maxlength="120" /></label>
              <label>Liên hệ công khai (tùy chọn) <input v-model.trim="profile.contactInfo" maxlength="180" /></label>
              <label>Giới thiệu ngắn <input v-model.trim="profile.tagline" maxlength="180" /></label>
              <label class="v2-seller-wide">Giới thiệu gian hàng <textarea v-model.trim="profile.description" maxlength="1500" rows="3" /></label>
              <div v-if="shop" class="seller-profile-tools">
            <SellerImagePicker label="Đổi logo gian hàng" :disabled="loading || saving || needsRefresh" @select="uploadImage"><span>Đổi logo</span></SellerImagePicker>
            <RouterLink v-if="canOperate" class="v2-seller-public-link"
              :to="{ name:'stage-community', query:{ shop:shop.id }, hash:'#v2-office-shops' }">Xem gian hàng</RouterLink>
          </div>
            </div>
          </section>
          <section class="seller-profile-group" aria-label="Vận hành">
            <h3>Vận hành</h3>
            <div class="v2-seller-fields seller-ops-fields">
              <label>Giờ mở bán (giờ Việt Nam) <input v-model.trim="profile.dailyHours" placeholder="08:30 - 17:30" maxlength="13" /><small>Để trống nếu không giới hạn giờ.</small></label>
              <label>Liên hệ vận hành (riêng tư) <input v-model.trim="profile.operationsContact" autocomplete="off" required maxlength="180" /></label>
              <label v-if="canOperate" class="v2-seller-check v2-seller-wide"><input v-model="ownerPaused" type="checkbox" /> Tạm ngưng nhận đơn mới</label>
            </div>
          </section>
          <div class="v2-seller-controls v2-seller-wide seller-profile-save"><button class="purchase-btn purchase-btn-primary" type="submit">{{ shop ? 'Lưu hồ sơ' : 'Gửi đăng ký' }}</button></div>
        </fieldset>
      </form>

              </section>

              <section v-else-if="tab === 'products'" class="v2-seller-panel seller-products-panel">
                <SellerProductTools v-model:query="productSearch" v-model:state="productState"
        :total="data.products?.length ?? 0" :shown="filteredProducts.length" :busy="loading || saving || needsRefresh"
        @create="openProduct()" @import="startImport" />
      <section v-if="importOpen" class="v2-seller-editor" aria-labelledby="seller-import-heading" :aria-busy="importBusy || saving">
                  <h3 id="seller-import-heading">Nhập nhanh sản phẩm</h3>
                  <p>Mã do hệ thống cấp. Mẫu tạo mới để trống mã; tệp cập nhật đã điền mã của sản phẩm đang ẩn. Không đổi tồn, ảnh hay trạng thái bán.</p>
                  <div class="v2-seller-controls">
                    <button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="downloadImportTemplate">Tải mẫu tạo mới</button>
                    <label v-if="draftExportParts > 1">Phần danh sách <select v-model.number="draftExportPart"><option v-for="part in draftExportParts" :key="part" :value="part">Phần {{ part }}</option></select></label>
                    <button type="button" class="purchase-btn purchase-btn-outline" v-if="draftExportParts" :disabled="saving" @click="downloadImportDrafts">Tải danh sách cập nhật</button>
                    <label class="v2-seller-file">Chọn tệp Excel
                      <input type="file" accept=".xlsx" :disabled="importBusy || saving || needsRefresh" @change="previewImportFile">
                    </label>
                  </div>
                  <fieldset class="v2-seller-fields" :disabled="importBusy || saving || needsRefresh">
                    <label class="v2-seller-wide">Hoặc dán bảng từ Excel (có hàng tiêu đề)
                      <textarea id="seller-import-paste" v-model="importText" maxlength="76800" rows="5" @input="importTextChanged"></textarea>
                    </label>
                    <div class="v2-seller-controls v2-seller-wide">
                      <button type="button" class="purchase-btn purchase-btn-primary" :disabled="!importText.trim()" @click="previewImportPaste">Xem trước</button>
                      <button type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button>
                    </div>
                  </fieldset>
                  <p v-if="importBusy" role="status">Đang kiểm tra các dòng…</p>
                  <p v-if="importError" role="alert">{{ importError }}</p>
                  <template v-if="importPreview">
                    <h4>Kết quả xem trước</h4>
                    <ul class="v2-seller-list" aria-label="Các dòng nhập">
                      <li v-for="row in importPreview.rows" :key="row.row" class="v2-seller-editor">
                        <strong>Dòng {{ row.row }} · {{ row.productId || 'Hệ thống cấp mã sau khi lưu' }} · {{ importActionLabels[row.action] }}</strong>
                        <p v-if="row.issue">{{ row.issue }}</p>
                        <template v-if="row.fields">
                          <p>{{ row.fields.name }} · {{ categories.find(c=>c.id===row.fields?.category)?.name || row.fields.category }} · {{ sellerVnd(row.fields.price) }} / {{ row.fields.unit }}</p>
                          <p v-if="row.fields.oldPrice">Giá trước giảm: {{ sellerVnd(row.fields.oldPrice) }}</p>
                          <p v-if="row.fields.brand">Thương hiệu: {{ row.fields.brand }}</p>
                          <p v-if="row.fields.description">Mô tả: {{ row.fields.description }}</p>
                          <details v-if="row.before && row.action==='update'">
                            <summary>Thông tin trước khi cập nhật</summary>
                            <p>{{ row.before.name }} · {{ categories.find(c=>c.id===row.before?.category)?.name || row.before.category }} · {{ sellerVnd(row.before.price) }} / {{ row.before.unit }}</p>
                            <p v-if="row.before.oldPrice">Giá trước giảm: {{ sellerVnd(row.before.oldPrice) }}</p>
                            <p v-if="row.before.brand">Thương hiệu: {{ row.before.brand }}</p>
                            <p v-if="row.before.description">Mô tả: {{ row.before.description }}</p>
                          </details>
                        </template>
                      </li>
                    </ul>
                    <p v-if="!importPreview.reviewToken" role="status">Sửa các dòng lỗi nếu có, rồi xem trước lại. Bảng không thay đổi sẽ không cần lưu.</p>
                    <button type="button" class="purchase-btn purchase-btn-primary" :disabled="!importPreview.reviewToken || saving || loading || needsRefresh" @click="commitImport">Xác nhận lưu nháp</button>
                  </template>
                </section>
                <component v-if="editorActive" :is="desktop ? 'dialog' : 'div'" ref="editorSurface"
                  class="v3-seller-editor-surface" :aria-labelledby="desktop ? 'v3-seller-editor-title' : undefined"
                  :aria-busy="desktop && saving ? true : undefined" @cancel.prevent="requestCloseDraft">
                  <header v-if="desktop" class="v3-seller-editor-heading">
                    <div>
                      <p>Sản phẩm &amp; tồn kho</p>
                      <h2 id="v3-seller-editor-title">{{ stockProduct ? 'Điều chỉnh tồn' : productDraft?.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h2>
                      <p v-if="stockProduct || productDraft?.id">{{ stockProduct?.name ?? productDraft?.name }}</p>
                    </div>
                    <button class="seller-use-button" type="button" :disabled="saving" @click="requestCloseDraft">Đóng</button>
                  </header>
                  <p v-if="desktop && error" class="v2-seller-error" role="alert">{{ error }}</p>
                <form v-if="productDraft" class="v2-seller-editor" @submit.prevent="saveProduct">
                  <h3 v-if="!desktop">{{ productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h3>
                  <fieldset class="v2-seller-fields" :disabled="loading || saving || needsRefresh">
                    <label>Tên sản phẩm <input id="seller-product-name" v-model.trim="productDraft.name" required maxlength="160" /></label>
                    <label>Danh mục <select v-model="productDraft.category" required><option disabled value="">Chọn danh mục</option><option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option></select></label>
                    <label>Đơn vị cơ sở <input v-model.trim="productDraft.unit" required maxlength="40" /></label>
                    <label>Giá đơn vị cơ sở (đ) <input v-model.number="productDraft.price" type="number" min="1" max="100000000" step="1" required /></label>
                    <label>Giá trước giảm (đ, tùy chọn) <input v-model.number="productDraft.oldPrice" type="number" min="1" max="100000000" step="1" /></label>
                    <label>Thương hiệu <input v-model.trim="productDraft.brand" maxlength="100" /></label>
                    <label class="v2-seller-check"><input v-model="productDraft.active" type="checkbox" /> Hiển thị để bán khi có hàng</label>
                    <label class="v2-seller-wide">Mô tả sản phẩm <textarea v-model.trim="productDraft.desc" rows="2" maxlength="1500" /></label>
                    <div class="v2-seller-wide v2-seller-unit-editor">
                      <h4>Quy cách bán</h4>
                      <p>Đơn vị cơ sở dùng giá ở trên. Thêm lốc hoặc gói nhiều món tại đây; hệ số đã lưu không thể thay đổi.</p>
                      <div v-for="(unit, i) in productDraft.units" :key="unit.id ?? i" class="v2-seller-unit-row" v-show="!unit.id || unit.multiplier !== 1">
                        <label>Tên quy cách <input v-model.trim="unit.name" required maxlength="40" /></label>
                        <label>Số đơn vị <input v-model.number="unit.multiplier" type="number" :min="unit.id && unit.multiplier === 1 ? 1 : 2" max="10000" step="1" required :readonly="Boolean(unit.id)" /></label>
                        <label>Giá (đ) <input v-model.number="unit.price" type="number" min="1" max="100000000" step="1" required /></label>
                        <label>Giá trước giảm (đ) <input v-model.number="unit.oldPrice" type="number" min="1" max="100000000" step="1" /></label>
                        <button type="button" class="purchase-btn purchase-btn-outline" v-if="!unit.id" @click="productDraft.units?.splice(i, 1)">Bỏ quy cách</button>
                      </div>
                      <button type="button" class="purchase-btn purchase-btn-outline" :disabled="(productDraft.units?.length ?? 0) >= 11" @click="addUnit">Thêm quy cách</button>
                    </div>
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu sản phẩm</button><button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
                  </fieldset>
                </form>
                <form v-if="stockProduct" class="v2-seller-editor" @submit.prevent="saveStock">
                  <h3 v-if="!desktop">Điều chỉnh tồn: {{ stockProduct.name }}</h3>
                  <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
                  <fieldset class="v2-seller-fields" :disabled="loading || saving || needsRefresh">
                    <label>Số lượng thay đổi <input id="seller-stock-delta" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" /><small>Số dương để nhập, số âm để giảm tồn khả dụng.</small></label>
                    <label>Lý do <input v-model.trim="stock.reason" required maxlength="180" /></label>
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit" :disabled="!stock.delta">Xác nhận cập nhật tồn</button><button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
                  </fieldset>
                </form>
                </component>
                <SellerProductList :desktop-stock-action="desktop" :items="filteredProducts" :has-products="Boolean(data.products?.length)"
        :busy="loading || saving || needsRefresh" :editing="Boolean(productDraft)" :free-stock="freeStock"
        :photo="(path) => imageUrl(path, 'product')" @edit="openProduct" @stock="openStock" @photo="uploadImage" />
    </section>

              <section v-else-if="tab === 'statistics'" class="v2-seller-panel v2-seller-statistics" aria-labelledby="seller-stat-title" :aria-busy="statsBusy">
                <div class="v2-seller-heading">
                  <h2 id="seller-stat-title">Thống kê của quầy</h2>
                  <p>Tiền hàng đã giao, sau giảm giá, không gồm phí giao.</p>
                </div>
                <div class="v2-seller-controls" role="group" aria-label="Kỳ thống kê">
                  <button type="button" class="purchase-btn purchase-btn-outline" v-for="option in sellerReportPeriods" :key="option.id" :aria-pressed="statsPeriod === option.id" @click="statsPeriod = option.id">{{ option.label }}</button>
                </div>
                <p v-if="statsBusy" role="status">Đang tải thống kê…</p>
                <template v-if="statsError">
                  <p class="v2-seller-error" role="alert">{{ statsError }}</p>
                  <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy" @click="loadStats(statsReport?.page ?? 1)">Thử lại</button>
                </template>
                <template v-if="statsReport && !statsError">
                  <p>{{ rangeLabel(statsReport.from, statsReport.to) }}</p>
                  <dl class="v2-seller-stat-metrics">
                    <div><dt>Doanh thu tiền hàng</dt><dd>{{ sellerVnd(statsReport.totals.netMerchandiseRevenue) }}</dd></div>
                    <div><dt>Phần đơn đã giao</dt><dd>{{ sellerCount(statsReport.totals.completedOrders) }}</dd></div>
                    <div><dt>Đơn vị lẻ đã giao</dt><dd>{{ sellerCount(statsReport.totals.baseUnits) }}</dd></div>
                  </dl>
                  <h3>Đã giao theo sản phẩm</h3>
                  <p v-if="statsReport.products.length === 0">Chưa có sản phẩm đã giao trong kỳ.</p>
                  <ul v-else class="v2-seller-list v2-seller-stat-products" aria-label="Sản phẩm đã giao">
                    <li v-for="row in statsReport.products" :key="row.productId">
                      <div><strong>{{ row.name }}</strong><p>{{ row.productId }}</p></div>
                      <b>{{ sellerCount(row.baseUnits) }} đơn vị lẻ</b>
                      <p>{{ row.units.map(sellerReportUnit).join(' · ') }}</p>
                    </li>
                  </ul>
                  <nav v-if="statsReport.totalProducts > statsReport.pageSize" class="v2-seller-controls" aria-label="Trang thống kê sản phẩm">
                    <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy || statsReport.page <= 1" @click="loadStats(statsReport.page - 1)">Trang trước</button>
                    <span>Trang {{ statsReport.page }} / {{ Math.ceil(statsReport.totalProducts / statsReport.pageSize) }}</span>
                    <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy || statsReport.page * statsReport.pageSize >= statsReport.totalProducts" @click="loadStats(statsReport.page + 1)">Trang sau</button>
                  </nav>
                </template>
              </section>

              <section v-else-if="tab === 'vouchers'" class="v2-seller-panel">
                <header class="v2-seller-heading v2-seller-head-row">
                  <div><h2>Voucher của quầy</h2><p>Chỉ áp dụng cho món của gian hàng.</p></div>
                  <button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" @click="editVoucher()">Tạo voucher</button>
                </header>
                <form v-if="voucherDraft" class="v2-seller-editor" @submit.prevent="saveVoucher">
                  <h3>{{ voucherDraft.id ? 'Sửa voucher' : 'Voucher mới' }}</h3>
                  <fieldset class="v2-seller-fields" :disabled="loading || saving || needsRefresh">
                    <label>Mã voucher <input id="seller-voucher-code" v-model.trim="voucherDraft.code" required :readonly="Boolean(voucherDraft.id)" maxlength="32" /></label>
                    <label>Kiểu giảm <select v-model="voucherDraft.kind"><option value="fixed">Giảm tiền (đ)</option><option value="percent">Giảm phần trăm (%)</option></select></label>
                    <label>Giá trị giảm <input v-model.number="voucherDraft.value" type="number" min="1" :max="voucherDraft.kind === 'percent' ? 100 : undefined" step="1" required /></label>
                    <label>Đơn tối thiểu tại quầy (đ) <input v-model.number="voucherDraft.minimum" type="number" min="0" step="1" required /></label>
                    <label>Giới hạn lượt <input v-model.number="voucherDraft.quantityLimit" type="number" min="0" step="1" required /><small>0 = không giới hạn.</small></label>
                    <label class="v2-seller-check"><input v-model="voucherDraft.active" type="checkbox" /> Bật voucher</label>
                    <label>Bắt đầu (giờ Việt Nam) <input v-model="voucherDraft.startsAt" type="datetime-local" /></label>
                    <label>Kết thúc (giờ Việt Nam) <input v-model="voucherDraft.endsAt" type="datetime-local" /></label>
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu voucher</button><button type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
                  </fieldset>
                </form>
                <p v-if="!data.vouchers?.length && !voucherDraft" class="v2-seller-empty">Quầy chưa có voucher.</p>
                <SellerVoucherList :items="data.vouchers ?? []" :busy="loading || saving || needsRefresh"
        :usage-failed="voucherUsageFailed" :usage-busy="voucherUsageBusy" @retry-usage="refreshVoucherUsage(true)" @edit="editVoucher" />
              </section>

              <section v-else class="v2-seller-panel">
                <header class="v2-seller-heading v2-seller-head-row">
                  <div><h2>Đơn của quầy</h2><p v-if="queue" role="status">{{ queue.pending }} chờ xác nhận</p><p v-if="queue && queue.open > 100">Hiện 100 đơn cần xử lý cũ nhất trước.</p></div>
                  <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving" @click="load()">Làm mới</button>
                </header>
                <div class="seller-order-switch" role="group" aria-label="Nhóm đơn hàng">
        <button class="seller-use-button" type="button" :aria-pressed="orderPane === 'open'" :disabled="saving" @click="selectOrderPane('open')">
          Cần xử lý<span v-if="queue"> · {{ queue.open }}</span>
        </button>
        <button class="seller-use-button" type="button" :aria-pressed="orderPane === 'history'" :disabled="saving" @click="selectOrderPane('history')">Lịch sử đơn</button>
      </div>
      <template v-for="group in orderGroups" :key="group.kind">
                  <h3 v-if="group.kind==='linked'" class="seller-linked-title">Đơn từ thông báo</h3>
                  <template v-else-if="group.kind==='history'">
                    <div class="v2-seller-history-tools">

                    <form class="v2-seller-fields v2-seller-history-search" role="search" aria-label="Tìm trong lịch sử đơn của quầy" @submit.prevent="searchHistory()">
                      <label>Mã đơn hoặc mã phần đơn <input v-model="historySearch" type="search" maxlength="80" /></label>
                      <div class="v2-seller-controls">
                        <button class="purchase-btn purchase-btn-outline" type="submit" :disabled="historyBusy">Tìm đơn</button>
                        <button class="purchase-btn purchase-btn-outline" v-if="historyQuery || historySearch" type="button" :disabled="historyBusy" @click="searchHistory(true)">Xóa tìm kiếm</button>
                      </div>
                    </form>
          </div>
                    <p v-if="historyBusy" role="status">Đang tải lịch sử…</p>
                    <p v-if="historyError" role="alert">{{ historyError }} <button class="purchase-btn purchase-btn-outline" type="button" @click="loadHistory()">Thử lại</button></p>
                    <p v-if="history && !historyBusy && !historyError" role="status">{{ history.total }} đơn đã kết thúc</p>
                  </template>
                  <p v-if="!group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (group.kind==='history' && history && !historyBusy && !historyError))"
                    class="v2-seller-empty">{{ group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.' }}</p>
                  <ol class="v2-seller-list v2-seller-orders" :aria-label="group.kind==='linked' ? 'Đơn từ thông báo' : group.kind==='history' ? 'Kết quả lịch sử đơn' : 'Đơn cần xử lý'">
                  <li v-for="order in group.rows" :key="order.id" :id="'seller-part-'+order.id"
                              :aria-current="focusedOrderId === order.id ? 'true' : undefined" :tabindex="focusedOrderId === order.id ? -1 : undefined" class="v2-seller-row">
                    <div class="v2-seller-head-row">
                      <div><strong>Đơn {{ order.orderId }}</strong><small v-if="focusedOrderId === order.id" class="v2-seller-order-link">Đơn từ thông báo</small><p>{{ sellerDate(order.createdAt) }} · {{ sellerStatus[order.status] || order.status }}</p></div>
                      <strong>{{ sellerVnd(order.total) }}</strong>
                    </div>
                    <details class="seller-order-detail" :open="focusedOrderId === order.id || undefined">
            <summary>Chi tiết đơn</summary>
            <dl v-if="order.recipient || order.address || order.phone" class="v2-seller-delivery">
                      <div v-if="order.recipient"><dt>Người nhận</dt><dd>{{ order.recipient }}</dd></div>
                      <div v-if="order.phone"><dt>Điện thoại</dt><dd>{{ order.phone }}</dd></div>
                      <div v-if="order.address"><dt>Địa chỉ</dt><dd>{{ order.address }}</dd></div>
                    </dl>
                    <ul class="v2-seller-lines" aria-label="Món thuộc gian hàng">
                      <li v-for="(item, n) in order.items" :key="item.id ?? n"><span>{{ item.productNameAtSale || item.productId }} × {{ item.quantity }} {{ item.unitName }}</span><strong>{{ sellerVnd(item.unitPrice * item.quantity) }}</strong></li>
                    </ul>
                    <p v-if="order.discount">Voucher {{ order.voucherCode }}: −{{ sellerVnd(order.discount) }}</p>
          </details>
          <div v-if="orderAction?.order.id === order.id" class="v2-seller-editor">
                      <h3 id="seller-order-review" tabindex="-1">Xác nhận: {{ sellerOrderActions[order.status]?.[orderAction.status] }}</h3>
                      <p v-if="orderAction.status === 'cancelled'">Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.</p>
                      <p v-else-if="orderAction.status === 'completed'">Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.</p>
                      <div class="v2-seller-controls"><button type="button" class="purchase-btn purchase-btn-primary"
                        :class="{ 'v3-seller-confirm-cancel': desktop && orderAction.status === 'cancelled' }"
                        :disabled="loading || saving || needsRefresh" @click="saveOrder">{{ desktop && orderAction.status === 'cancelled' ? 'Hủy phần đơn' : 'Xác nhận' }}</button><button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="clearDrafts">Quay lại</button></div>
                    </div>
                    <div v-else class="v2-seller-controls">
                      <button type="button" class="purchase-btn" :class="status === 'cancelled' ? 'purchase-btn-outline' : 'purchase-btn-primary'" v-for="(label,status) in sellerOrderActions[order.status]" :key="status"
                        :disabled="loading || saving || needsRefresh" @click="confirmAction(order,String(status))">{{ label }}</button>
                    </div>
                  </li>
                </ol>
                  <nav v-if="group.kind==='history' && history && historyPages>1" class="v2-seller-controls" aria-label="Phân trang lịch sử đơn">
                    <button class="purchase-btn purchase-btn-outline" type="button" :disabled="historyBusy || history.page<=1" @click="loadHistory(history.page-1)">Trang trước</button>
                    <span>Trang {{ history.page }} / {{ historyPages }}</span>
                    <button class="purchase-btn purchase-btn-outline" type="button" :disabled="historyBusy || history.page>=historyPages" @click="loadHistory(history.page+1)">Trang sau</button>
                  </nav>
                </template>
              </section>
            </template>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
