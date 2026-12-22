<script setup lang="ts">
import { useSellerStatistics, sellerReportPeriods, sellerCount, sellerReportUnit } from '../composables/useSellerStatistics';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import CustomerNav from '../components/common/CustomerNav.vue';
import { request, connected } from '../services/customer';
import { RouterLink, useRouter, useRoute } from 'vue-router';
import { computed, watch } from 'vue';
import { Store } from '@lucide/vue';
import { sellerArtworkUrl } from '../utils/sellerArtwork';
import { resolveApiBaseUrl } from '../utils/apiBase';
import { useSellerConsole, sellerSections, sellerStatus, sellerOrderActions, sellerVnd, sellerDate, importActionLabels } from '../composables/useSellerConsole';
import '../assets/styles-v3/pages/seller-console.css';

const router=useRouter(), route=useRoute();
watch(connected,value=>{if(!value)void router.replace({name:'login',query:{redirect:route.fullPath}});});
const imageUrl = (raw: unknown, kind: 'logo' | 'product') => sellerArtworkUrl(raw, kind, resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL));
const { importOpen, importText, importBusy, importError, importPreview, startImport, closeImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,openOrders,historyOrders,linkedSettledOrder,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,saveStock,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock } = useSellerConsole(request, undefined, () => route.name === 'seller' ? route.query.order : null);
const storeState = computed(() => {
  const row = shop.value;
  if (!row) return '';
  return row.status === 'ACTIVE' && row.ownerPaused ? 'Đã tạm ngưng nhận đơn' : sellerStatus[row.status] || 'Chưa xác định';
});
const { period:statsPeriod, report:statsReport, busy:statsBusy, error:statsError, load:loadStats, rangeLabel } =
  useSellerStatistics(request, () => tab.value === 'statistics' && canSeeOrders.value);
</script>


<template>
  <main id="account-view" class="account-view active customer26 purchase-page v2-account-subpage v2-seller-stage" data-account-section="seller">
    <div class="container">
      <BreadcrumbTrail :parents="[{label:'Tài khoản',to:'/account'}]" current="Gian hàng của tôi" />
      <div class="customer26-layout">
        <CustomerNav current="seller" />
        <div class="customer26-content">
          <div class="seller-console v2-seller-board" :aria-busy="loading || saving">
          <header class="v2-seller-workspace">
            <h1>Gian hàng của tôi</h1>
            <div v-if="shop" class="v2-seller-shop">
              <img v-if="imageUrl(shop.logoPath, 'logo')" :src="imageUrl(shop.logoPath, 'logo')" alt="" width="44" height="44" />
              <span v-else class="v2-seller-store-icon"><Store :size="22" aria-hidden="true" /></span>
              <div>
                <strong>{{ shop.name }}</strong><span>{{ storeState }}</span>
                <RouterLink v-if="canOperate" class="v2-seller-public-link"
                  :to="{name:'stage-community',query:{shop:shop.id},hash:'#v2-office-shops'}">Xem gian hàng</RouterLink>
              </div>
            </div>
              <nav v-if="canSeeOrders" class="v2-seller-tabs" aria-label="Quản lý gian hàng">
                <button type="button" class="purchase-btn purchase-btn-outline" v-for="section in sellerSections.filter(s => canOperate || ['profile','orders','statistics'].includes(s.id))" :key="section.id" :aria-pressed="tab === section.id"
                  :disabled="saving" @click="selectSection(section.id)">{{ section.label }}<span v-if="section.id === 'orders' && queue?.pending" class="v2-seller-queue-badge"> ({{ queue.pending }} mới)</span></button>
              </nav>
          </header>
            <p v-if="error" class="v2-seller-error" role="alert">{{ error }}</p>
            <p v-if="notice" class="v2-seller-note" role="status">{{ notice }}</p>
            <p v-if="linkedOrderMissing" id="seller-order-link-fallback" class="v2-seller-order-link" tabindex="-1" role="status">Không tìm thấy đơn được liên kết trong danh sách của bạn.</p>
            <div v-if="loading" class="v2-seller-controls" role="status">Đang tải gian hàng…</div>
            <div v-else-if="needsRefresh" class="v2-seller-controls">
              <button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="load(true)">Tải lại dữ liệu</button>
            </div>

            <template v-if="data">


              <section v-if="tab === 'profile'" class="v2-seller-panel">
                <div class="v2-seller-heading">
                  <h2>{{ shop ? 'Thông tin gian hàng' : 'Đăng ký gian hàng liên kết' }}</h2>
                  <p v-if="shop?.status === 'PENDING'">Hồ sơ đang chờ mở bán. Bạn có thể cập nhật thông tin trong lúc chờ.</p>
                  <p v-else>Chủ gian hàng tự nhập hàng, quản lý sản phẩm và giao đơn của mình.</p>
                </div>
                <form v-if="shop?.status !== 'ARCHIVED'" @submit.prevent="saveProfile">
                  <fieldset class="v2-seller-fields" :disabled="loading || saving || needsRefresh">
                    <label v-if="!shop">Mã gian hàng <input v-model.trim="profile.id" required minlength="2" maxlength="64" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="v2-seller-slug-help" /><small id="v2-seller-slug-help">Chữ thường không dấu, số và dấu gạch ngang.</small></label>
                    <label>Tên gian hàng <input v-model.trim="profile.name" required maxlength="120" /></label>
                    <label>Liên hệ vận hành (riêng tư) <input v-model.trim="profile.operationsContact" autocomplete="off" required maxlength="180" /></label>
                    <label>Liên hệ công khai (tùy chọn) <input v-model.trim="profile.contactInfo" maxlength="180" /></label>
                    <label>Giờ mở bán (giờ Việt Nam) <input v-model.trim="profile.dailyHours" placeholder="08:30 - 17:30" maxlength="13" /><small>Để trống nếu không giới hạn giờ.</small></label>
                    <label>Giới thiệu ngắn <input v-model.trim="profile.tagline" maxlength="180" /></label>
                    <label v-if="canOperate" class="v2-seller-check v2-seller-wide"><input v-model="ownerPaused" type="checkbox" /> Tạm ngưng nhận đơn mới</label>
                    <label class="v2-seller-wide">Giới thiệu gian hàng <textarea v-model.trim="profile.description" maxlength="1500" rows="3" /></label>
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">{{ shop ? 'Lưu hồ sơ' : 'Gửi đăng ký' }}</button></div>
                  </fieldset>
                </form>
                <label v-if="shop && shop.status !== 'ARCHIVED'" class="v2-seller-file">Ảnh logo (JPEG, PNG hoặc WebP, tối đa 5 MB)
                  <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="loading || saving || needsRefresh" @change="uploadImage($event)" />
                </label>
              </section>

              <section v-else-if="tab === 'products'" class="v2-seller-panel">
                <header class="v2-seller-heading v2-seller-head-row">
                  <div><h2>Sản phẩm & tồn kho</h2><p>Tồn khả dụng không bao gồm hàng đang giữ cho đơn.</p></div>
                  <div class="v2-seller-controls">
                    <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving || needsRefresh" @click="startImport">Nhập nhanh</button>
                    <button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" @click="editProduct()">Thêm sản phẩm</button>
                  </div>
                </header>
      <div v-if="data.products?.length" class="v2-seller-filter-bar" role="group" aria-label="Lọc sản phẩm của gian hàng">
        <label><span class="v2-seller-filter-label">Tìm sản phẩm</span><input v-model="productSearch" type="search" placeholder="Tên hoặc mã sản phẩm" /></label>
        <label><span class="v2-seller-filter-label">Trạng thái</span><select v-model="productState" aria-label="Trạng thái sản phẩm">
          <option value="all">Tất cả</option><option value="active">Đang bán</option><option value="hidden">Đang ẩn</option>
        </select></label>
        <small role="status">{{ filteredProducts.length }} / {{ data.products.length }} sản phẩm</small>
      </div>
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
                      <button type="button" class="purchase-btn purchase-btn-outline" @click="closeImport">Đóng</button>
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
                <form v-if="productDraft" class="v2-seller-editor" @submit.prevent="saveProduct">
                  <h3>{{ productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h3>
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
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu sản phẩm</button><button type="button" class="purchase-btn purchase-btn-outline" @click="clearDrafts">Đóng</button></div>
                  </fieldset>
                </form>
                <form v-if="stockProduct" class="v2-seller-editor" @submit.prevent="saveStock">
                  <h3>Điều chỉnh tồn: {{ stockProduct.name }}</h3>
                  <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
                  <fieldset class="v2-seller-fields" :disabled="loading || saving || needsRefresh">
                    <label>Số lượng thay đổi <input id="seller-stock-delta" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" /><small>Số dương để nhập, số âm để giảm tồn khả dụng.</small></label>
                    <label>Lý do <input v-model.trim="stock.reason" required maxlength="180" /></label>
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit" :disabled="!stock.delta">Xác nhận cập nhật tồn</button><button type="button" class="purchase-btn purchase-btn-outline" @click="clearDrafts">Đóng</button></div>
                  </fieldset>
                </form>
                <p v-if="!data.products?.length && !productDraft" class="v2-seller-empty">Quầy chưa có sản phẩm.</p>
      <p v-else-if="data.products?.length && !filteredProducts.length" class="v2-seller-empty" role="status">Không có sản phẩm phù hợp.</p>
                <ul class="v2-seller-list">
                  <li v-for="item in filteredProducts" :key="item.id" class="v2-seller-row">
                    <div class="v2-seller-item">
                      <img v-if="imageUrl(item.imagePath, 'product')" :src="imageUrl(item.imagePath, 'product')" alt="" width="48" height="48" />
                      <div><strong>{{ item.name }}</strong><p>Mã hệ thống: {{ item.id }}</p><p>{{ item.active ? 'Đang bán' : 'Đang ẩn' }} · {{ sellerVnd(item.price) }} / {{ item.unit }}</p></div>
                    </div>
                    <p><b>{{ freeStock(item) }}</b> khả dụng · {{ item.inventory?.reservedQuantity ?? 0 }} giữ chỗ · {{ item.inventory?.quantity ?? 0 }} tồn thực</p>
                    <div class="v2-seller-controls">
                      <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving || needsRefresh" @click="editProduct(item)">Sửa</button>
                      <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving || needsRefresh" @click="editStock(item)">Điều chỉnh tồn</button>
                      <label class="v2-seller-file">Đổi ảnh <span class="sr-only">{{ item.name }}</span><input type="file" accept="image/jpeg,image/png,image/webp" :disabled="loading || saving || needsRefresh" @change="uploadImage($event,item.id)" /></label>
                    </div>
                  </li>
                </ul>
              </section>

              <section v-else-if="tab === 'statistics'" class="v2-seller-panel v2-seller-statistics" aria-labelledby="seller-stat-title" :aria-busy="statsBusy">
                <div class="v2-seller-heading">
                  <h2 id="seller-stat-title">Thống kê của quầy</h2>
                  <p>Tính lúc giao xong theo giờ Việt Nam. Tiền hàng sau giảm giá, không gồm phí giao.</p>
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
                    <div><dt>Phần đơn đã giao</dt><dd>{{ sellerCount(statsReport.totals.completedOrders) }}</dd></div>
                    <div><dt>Đơn vị lẻ đã giao</dt><dd>{{ sellerCount(statsReport.totals.baseUnits) }}</dd></div>
                    <div><dt>Doanh thu tiền hàng</dt><dd>{{ sellerVnd(statsReport.totals.netMerchandiseRevenue) }}</dd></div>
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
                  <div><h2>Voucher của quầy</h2><p>Chỉ áp dụng lên sản phẩm của gian hàng này, không áp dụng lên món DOP Mart hay quầy khác.</p></div>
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
                    <div class="v2-seller-controls v2-seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu voucher</button><button type="button" class="purchase-btn purchase-btn-outline" @click="clearDrafts">Đóng</button></div>
                  </fieldset>
                </form>
                <p v-if="!data.vouchers?.length && !voucherDraft" class="v2-seller-empty">Quầy chưa có voucher.</p>
                <ul class="v2-seller-list">
                  <li v-for="voucher in data.vouchers" :key="voucher.id" class="v2-seller-row">
                    <div><strong>{{ voucher.code }}</strong><p>{{ voucher.active ? 'Đã bật' : 'Đã tắt' }} · Giảm {{ voucher.kind === 'percent' ? voucher.value + '%' : sellerVnd(voucher.value) }}</p></div>
                    <p>Đơn quầy từ {{ sellerVnd(voucher.minimum) }} <span v-if="voucher.endsAt">· Đến {{ sellerDate(voucher.endsAt) }}</span></p>
                    <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving || needsRefresh" @click="editVoucher(voucher)">Sửa</button>
                  </li>
                </ul>
              </section>

              <section v-else class="v2-seller-panel">
                <header class="v2-seller-heading v2-seller-head-row">
                  <div><h2>Đơn của quầy</h2><p>Chỉ có các món gian hàng của bạn cần xử lý và giao.</p><p v-if="queue" role="status">{{ queue.open }} đơn chưa xong · {{ queue.pending }} chờ xác nhận</p><p v-if="queue && queue.open > 100">Hiện 100 đơn cần xử lý cũ nhất trước.</p></div>
                  <button type="button" class="purchase-btn purchase-btn-outline" :disabled="loading || saving" @click="load()">Làm mới</button>
                </header>
                <template v-for="group in [{kind:'open', rows:openOrders}, ...(linkedSettledOrder ? [{kind:'linked', rows:[linkedSettledOrder]}] : []), {kind:'history', rows:historyOrders}]" :key="group.kind">
                  <h3 v-if="group.kind==='open'">Cần xử lý</h3>
                  <template v-else-if="group.kind==='history'">
                    <div class="v2-seller-history-tools">
          <h3>Lịch sử đơn</h3>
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
                  <p v-if="!group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (history && !historyBusy && !historyError))"
                    class="v2-seller-empty">{{ group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.' }}</p>
                  <ol class="v2-seller-list v2-seller-orders" :aria-label="group.kind==='linked' ? 'Đơn từ thông báo' : group.kind==='history' ? 'Kết quả lịch sử đơn' : 'Đơn cần xử lý'">
                  <li v-for="order in group.rows" :key="order.id" :id="'seller-part-'+order.id"
                              :aria-current="focusedOrderId === order.id ? 'true' : undefined" :tabindex="focusedOrderId === order.id ? -1 : undefined" class="v2-seller-row">
                    <div class="v2-seller-head-row">
                      <div><strong>Đơn {{ order.orderId }}</strong><small v-if="focusedOrderId === order.id" class="v2-seller-order-link">Đơn từ thông báo</small><p>{{ sellerDate(order.createdAt) }} · {{ sellerStatus[order.status] || order.status }}</p></div>
                      <strong>{{ sellerVnd(order.total) }}</strong>
                    </div>
                    <dl v-if="order.recipient || order.address || order.phone" class="v2-seller-delivery">
                      <div v-if="order.recipient"><dt>Người nhận</dt><dd>{{ order.recipient }}</dd></div>
                      <div v-if="order.phone"><dt>Điện thoại</dt><dd>{{ order.phone }}</dd></div>
                      <div v-if="order.address"><dt>Địa chỉ</dt><dd>{{ order.address }}</dd></div>
                    </dl>
                    <ul class="v2-seller-lines" aria-label="Món thuộc gian hàng">
                      <li v-for="(item, n) in order.items" :key="item.id ?? n"><span>{{ item.productNameAtSale || item.productId }} × {{ item.quantity }} {{ item.unitName }}</span><strong>{{ sellerVnd(item.unitPrice * item.quantity) }}</strong></li>
                    </ul>
                    <p v-if="order.discount">Voucher {{ order.voucherCode }}: −{{ sellerVnd(order.discount) }}</p>
                    <div v-if="orderAction?.order.id === order.id" class="v2-seller-editor">
                      <h3 id="seller-order-review" tabindex="-1">Xác nhận: {{ sellerOrderActions[order.status]?.[orderAction.status] }}</h3>
                      <p v-if="orderAction.status === 'cancelled'">Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.</p>
                      <p v-else-if="orderAction.status === 'completed'">Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.</p>
                      <div class="v2-seller-controls"><button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" @click="saveOrder">Xác nhận</button><button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="clearDrafts">Quay lại</button></div>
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
