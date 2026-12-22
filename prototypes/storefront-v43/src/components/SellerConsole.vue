<script setup lang="ts">
import { useSellerStatistics, sellerReportPeriods, sellerCount, sellerReportUnit } from '../../../../apps/storefront/src/composables/useSellerStatistics';
import BaseButton from './common/BaseButton.vue';
import StatusMessage from './common/StatusMessage.vue';
import { sellerArtworkUrl } from '../../../../apps/storefront/src/utils/sellerArtwork';
import { useSellerConsole, sellerSections, sellerStatus, sellerOrderActions, sellerVnd, sellerDate, importActionLabels, type SellerRequest } from '../../../../apps/storefront/src/composables/useSellerConsole';
import '../styles/seller-console.css';

const props = defineProps<{ request: SellerRequest; apiBase: string; linkedOrder?: string | null }>();
const emit = defineEmits<{ expired: [] }>();
const imageUrl = (raw: unknown, kind: 'logo' | 'product') => sellerArtworkUrl(raw,kind,props.apiBase);
const { importOpen, importText, importBusy, importError, importPreview, startImport, closeImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,openOrders,historyOrders,linkedSettledOrder,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,saveStock,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock } = useSellerConsole(props.request, () => emit('expired'), () => props.linkedOrder);
const { period:statsPeriod, report:statsReport, busy:statsBusy, error:statsError, load:loadStats, rangeLabel } =
  useSellerStatistics(props.request, () => tab.value === 'statistics' && canSeeOrders.value, () => emit('expired'));
</script>

<template>
<div class="seller-console" :aria-busy="loading || saving">
  <StatusMessage v-if="error" tone="error">{{ error }}</StatusMessage>
  <StatusMessage v-if="notice" tone="success">{{ notice }}</StatusMessage>
  <p v-if="linkedOrderMissing" id="seller-order-link-fallback" class="seller-order-link" tabindex="-1" role="status">Không tìm thấy đơn được liên kết trong danh sách của bạn.</p>
  <div v-if="loading" class="seller-controls" role="status">Đang tải gian hàng…</div>
  <div v-else-if="needsRefresh" class="seller-controls">
    <BaseButton variant="light" :disabled="saving" @click="load(true)">Tải lại dữ liệu</BaseButton>
  </div>

  <template v-if="data">
    <header class="seller-workspace" v-if="shop">
    <div v-if="shop" class="seller-identity">
      <img v-if="imageUrl(shop.logoPath, 'logo')" :src="imageUrl(shop.logoPath, 'logo')" alt="" width="48" height="48" />
      <div><strong>{{ shop.name }}</strong><p>{{ shop.status === 'ACTIVE' && shop.ownerPaused ? 'Chủ quầy tạm ngưng bán' : sellerStatus[shop.status] || 'Chưa xác định' }}</p></div>
    </div>
    <nav v-if="canSeeOrders" class="seller-tabs" aria-label="Quản lý gian hàng">
      <BaseButton variant="light" v-for="section in sellerSections.filter(s => canOperate || ['profile','orders','statistics'].includes(s.id))" :key="section.id" :aria-pressed="tab === section.id"
        :disabled="saving" @click="selectSection(section.id)">{{ section.label }}<span v-if="section.id === 'orders' && queue?.pending" class="seller-queue-badge"> ({{ queue.pending }} mới)</span></BaseButton>
    </nav>
    </header>

    <section v-if="tab === 'profile'" class="content-card seller-panel">
      <div class="seller-heading">
        <h2>{{ shop ? 'Thông tin gian hàng' : 'Đăng ký gian hàng liên kết' }}</h2>
        <p v-if="shop?.status === 'PENDING'">Hồ sơ đang chờ mở bán. Bạn có thể cập nhật thông tin trong lúc chờ.</p>
        <p v-else>Chủ gian hàng tự nhập hàng, quản lý sản phẩm và giao đơn của mình.</p>
      </div>
      <form v-if="shop?.status !== 'ARCHIVED'" @submit.prevent="saveProfile">
        <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
          <label v-if="!shop">Mã gian hàng <input v-model.trim="profile.id" required minlength="2" maxlength="64" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="seller-slug-help" /><small id="seller-slug-help">Chữ thường không dấu, số và dấu gạch ngang.</small></label>
          <label>Tên gian hàng <input v-model.trim="profile.name" required maxlength="120" /></label>
          <label>Liên hệ vận hành (riêng tư) <input v-model.trim="profile.operationsContact" autocomplete="off" required maxlength="180" /></label>
          <label>Liên hệ công khai (tùy chọn) <input v-model.trim="profile.contactInfo" maxlength="180" /></label>
          <label>Giờ mở bán (giờ Việt Nam) <input v-model.trim="profile.dailyHours" placeholder="08:30 - 17:30" maxlength="13" /><small>Để trống nếu không giới hạn giờ.</small></label>
          <label>Giới thiệu ngắn <input v-model.trim="profile.tagline" maxlength="180" /></label>
          <label v-if="canOperate" class="seller-check seller-wide"><input v-model="ownerPaused" type="checkbox" /> Tạm ngưng nhận đơn mới</label>
          <label class="seller-wide">Giới thiệu gian hàng <textarea v-model.trim="profile.description" maxlength="1500" rows="3" /></label>
          <div class="seller-controls seller-wide"><BaseButton type="submit">{{ shop ? 'Lưu hồ sơ' : 'Gửi đăng ký' }}</BaseButton></div>
        </fieldset>
      </form>
      <label v-if="shop && shop.status !== 'ARCHIVED'" class="seller-file">Ảnh logo (JPEG, PNG hoặc WebP, tối đa 5 MB)
        <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="loading || saving || needsRefresh" @change="uploadImage($event)" />
      </label>
    </section>

    <section v-else-if="tab === 'products'" class="content-card seller-panel">
      <header class="seller-heading seller-head-row">
        <div><h2>Sản phẩm & tồn kho</h2><p>Tồn khả dụng không bao gồm hàng đang giữ cho đơn.</p></div>
        <div class="seller-controls">
          <BaseButton type="button" variant="light" :disabled="loading || saving || needsRefresh" @click="startImport">Nhập nhanh</BaseButton>
          <BaseButton :disabled="loading || saving || needsRefresh" @click="editProduct()">Thêm sản phẩm</BaseButton>
        </div>
      </header>
      <div v-if="data.products?.length" class="seller-filter-bar" role="group" aria-label="Lọc sản phẩm của gian hàng">
        <label><span class="seller-filter-label">Tìm sản phẩm</span><input v-model="productSearch" type="search" placeholder="Tên hoặc mã sản phẩm" /></label>
        <label><span class="seller-filter-label">Trạng thái</span><select v-model="productState" aria-label="Trạng thái sản phẩm">
          <option value="all">Tất cả</option><option value="active">Đang bán</option><option value="hidden">Đang ẩn</option>
        </select></label>
        <small role="status">{{ filteredProducts.length }} / {{ data.products.length }} sản phẩm</small>
      </div>
      <section v-if="importOpen" class="seller-editor" aria-labelledby="seller-import-heading" :aria-busy="importBusy || saving">
        <h3 id="seller-import-heading">Nhập nhanh sản phẩm</h3>
        <p>Mã do hệ thống cấp. Mẫu tạo mới để trống mã; tệp cập nhật đã điền mã của sản phẩm đang ẩn. Không đổi tồn, ảnh hay trạng thái bán.</p>
        <div class="seller-controls">
          <BaseButton type="button" variant="light" :disabled="saving" @click="downloadImportTemplate">Tải mẫu tạo mới</BaseButton>
          <label v-if="draftExportParts > 1">Phần danh sách <select v-model.number="draftExportPart"><option v-for="part in draftExportParts" :key="part" :value="part">Phần {{ part }}</option></select></label>
          <BaseButton type="button" variant="light" v-if="draftExportParts" :disabled="saving" @click="downloadImportDrafts">Tải danh sách cập nhật</BaseButton>
          <label class="seller-file">Chọn tệp Excel
            <input type="file" accept=".xlsx" :disabled="importBusy || saving || needsRefresh" @change="previewImportFile">
          </label>
        </div>
        <fieldset class="seller-fields" :disabled="importBusy || saving || needsRefresh">
          <label class="seller-wide">Hoặc dán bảng từ Excel (có hàng tiêu đề)
            <textarea id="seller-import-paste" v-model="importText" maxlength="76800" rows="5" @input="importTextChanged"></textarea>
          </label>
          <div class="seller-controls seller-wide">
            <BaseButton type="button" :disabled="!importText.trim()" @click="previewImportPaste">Xem trước</BaseButton>
            <BaseButton type="button" variant="light" @click="closeImport">Đóng</BaseButton>
          </div>
        </fieldset>
        <p v-if="importBusy" role="status">Đang kiểm tra các dòng…</p>
        <p v-if="importError" role="alert">{{ importError }}</p>
        <template v-if="importPreview">
          <h4>Kết quả xem trước</h4>
          <ul class="seller-list" aria-label="Các dòng nhập">
            <li v-for="row in importPreview.rows" :key="row.row" class="seller-editor">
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
          <BaseButton type="button" :disabled="!importPreview.reviewToken || saving || loading || needsRefresh" @click="commitImport">Xác nhận lưu nháp</BaseButton>
        </template>
      </section>
      <form v-if="productDraft" class="seller-editor seller-product-editor" aria-labelledby="seller-product-editor-title" @submit.prevent="saveProduct">
        <h3 id="seller-product-editor-title">{{ productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h3>
        <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
          <label>Tên sản phẩm <input id="seller-product-name" v-model.trim="productDraft.name" required maxlength="160" /></label>
          <label>Danh mục <select v-model="productDraft.category" required><option disabled value="">Chọn danh mục</option><option v-for="category in categories" :key="category.id" :value="category.id">{{ category.name }}</option></select></label>
          <label>Đơn vị cơ sở <input v-model.trim="productDraft.unit" required maxlength="40" /></label>
          <label>Giá đơn vị cơ sở (đ) <input v-model.number="productDraft.price" type="number" min="1" max="100000000" step="1" required /></label>
          <label>Giá trước giảm (đ, tùy chọn) <input v-model.number="productDraft.oldPrice" type="number" min="1" max="100000000" step="1" /></label>
          <label>Thương hiệu <input v-model.trim="productDraft.brand" maxlength="100" /></label>
          <label class="seller-check"><input v-model="productDraft.active" type="checkbox" /> Hiển thị để bán khi có hàng</label>
          <label class="seller-wide">Mô tả sản phẩm <textarea v-model.trim="productDraft.desc" rows="2" maxlength="1500" /></label>
          <div class="seller-wide seller-unit-editor">
            <h4>Quy cách bán</h4>
            <p>Đơn vị cơ sở dùng giá ở trên. Thêm lốc hoặc gói nhiều món tại đây; hệ số đã lưu không thể thay đổi.</p>
            <div v-for="(unit, i) in productDraft.units" :key="unit.id ?? i" class="seller-unit-row" v-show="!unit.id || unit.multiplier !== 1">
              <label>Tên quy cách <input v-model.trim="unit.name" required maxlength="40" /></label>
              <label>Số đơn vị <input v-model.number="unit.multiplier" type="number" :min="unit.id && unit.multiplier === 1 ? 1 : 2" max="10000" step="1" required :readonly="Boolean(unit.id)" /></label>
              <label>Giá (đ) <input v-model.number="unit.price" type="number" min="1" max="100000000" step="1" required /></label>
              <label>Giá trước giảm (đ) <input v-model.number="unit.oldPrice" type="number" min="1" max="100000000" step="1" /></label>
              <BaseButton variant="light" v-if="!unit.id" @click="productDraft.units?.splice(i, 1)">Bỏ quy cách</BaseButton>
            </div>
            <BaseButton variant="light" :disabled="(productDraft.units?.length ?? 0) >= 11" @click="addUnit">Thêm quy cách</BaseButton>
          </div>
        </fieldset>
        <div class="seller-controls seller-product-actions">
          <BaseButton type="button" variant="light" :disabled="loading || saving || needsRefresh" @click="clearDrafts">Đóng</BaseButton>
          <BaseButton type="submit" :disabled="loading || saving || needsRefresh">Lưu sản phẩm</BaseButton>
        </div>
      </form>
      <form v-if="stockProduct" class="seller-editor" @submit.prevent="saveStock">
        <h3>Điều chỉnh tồn: {{ stockProduct.name }}</h3>
        <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
        <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
          <label>Số lượng thay đổi <input id="seller-stock-delta" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" /><small>Số dương để nhập, số âm để giảm tồn khả dụng.</small></label>
          <label>Lý do <input v-model.trim="stock.reason" required maxlength="180" /></label>
          <div class="seller-controls seller-wide"><BaseButton type="submit" :disabled="!stock.delta">Xác nhận cập nhật tồn</BaseButton><BaseButton variant="light" @click="clearDrafts">Đóng</BaseButton></div>
        </fieldset>
      </form>
      <p v-if="!data.products?.length && !productDraft" class="seller-empty">Quầy chưa có sản phẩm.</p>
      <p v-else-if="data.products?.length && !filteredProducts.length" class="seller-empty" role="status">Không có sản phẩm phù hợp.</p>
      <ul class="seller-list">
        <li v-for="item in filteredProducts" :key="item.id" class="seller-row">
          <div class="seller-item">
            <img v-if="imageUrl(item.imagePath, 'product')" :src="imageUrl(item.imagePath, 'product')" alt="" width="48" height="48" />
            <div><strong>{{ item.name }}</strong><p>Mã hệ thống: {{ item.id }}</p><p>{{ item.active ? 'Đang bán' : 'Đang ẩn' }} · {{ sellerVnd(item.price) }} / {{ item.unit }}</p></div>
          </div>
          <p><b>{{ freeStock(item) }}</b> khả dụng · {{ item.inventory?.reservedQuantity ?? 0 }} giữ chỗ · {{ item.inventory?.quantity ?? 0 }} tồn thực</p>
          <div class="seller-controls">
            <BaseButton variant="light" :disabled="loading || saving || needsRefresh" @click="editProduct(item)">Sửa</BaseButton>
            <BaseButton variant="light" :disabled="loading || saving || needsRefresh" @click="editStock(item)">Điều chỉnh tồn</BaseButton>
            <label class="seller-file">Đổi ảnh <span class="sr-only">{{ item.name }}</span><input type="file" accept="image/jpeg,image/png,image/webp" :disabled="loading || saving || needsRefresh" @change="uploadImage($event,item.id)" /></label>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="tab === 'statistics'" class="content-card seller-panel seller-statistics" aria-labelledby="seller-stat-title" :aria-busy="statsBusy">
      <div class="seller-heading">
        <h2 id="seller-stat-title">Thống kê của quầy</h2>
        <p>Tính lúc giao xong theo giờ Việt Nam. Tiền hàng sau giảm giá, không gồm phí giao.</p>
      </div>
      <div class="seller-controls" role="group" aria-label="Kỳ thống kê">
        <BaseButton variant="light" v-for="option in sellerReportPeriods" :key="option.id" :aria-pressed="statsPeriod === option.id" @click="statsPeriod = option.id">{{ option.label }}</BaseButton>
      </div>
      <p v-if="statsBusy" role="status">Đang tải thống kê…</p>
      <template v-if="statsError">
        <StatusMessage tone="error">{{ statsError }}</StatusMessage>
        <BaseButton variant="light" :disabled="statsBusy" @click="loadStats(statsReport?.page ?? 1)">Thử lại</BaseButton>
      </template>
      <template v-if="statsReport && !statsError">
        <p>{{ rangeLabel(statsReport.from, statsReport.to) }}</p>
        <dl class="seller-stat-metrics">
          <div><dt>Phần đơn đã giao</dt><dd>{{ sellerCount(statsReport.totals.completedOrders) }}</dd></div>
          <div><dt>Đơn vị lẻ đã giao</dt><dd>{{ sellerCount(statsReport.totals.baseUnits) }}</dd></div>
          <div><dt>Doanh thu tiền hàng</dt><dd>{{ sellerVnd(statsReport.totals.netMerchandiseRevenue) }}</dd></div>
        </dl>
        <h3>Đã giao theo sản phẩm</h3>
        <p v-if="statsReport.products.length === 0">Chưa có sản phẩm đã giao trong kỳ.</p>
        <ul v-else class="seller-list seller-stat-products" aria-label="Sản phẩm đã giao">
          <li v-for="row in statsReport.products" :key="row.productId">
            <div><strong>{{ row.name }}</strong><p>{{ row.productId }}</p></div>
            <b>{{ sellerCount(row.baseUnits) }} đơn vị lẻ</b>
            <p>{{ row.units.map(sellerReportUnit).join(' · ') }}</p>
          </li>
        </ul>
        <nav v-if="statsReport.totalProducts > statsReport.pageSize" class="seller-controls" aria-label="Trang thống kê sản phẩm">
          <BaseButton variant="light" :disabled="statsBusy || statsReport.page <= 1" @click="loadStats(statsReport.page - 1)">Trang trước</BaseButton>
          <span>Trang {{ statsReport.page }} / {{ Math.ceil(statsReport.totalProducts / statsReport.pageSize) }}</span>
          <BaseButton variant="light" :disabled="statsBusy || statsReport.page * statsReport.pageSize >= statsReport.totalProducts" @click="loadStats(statsReport.page + 1)">Trang sau</BaseButton>
        </nav>
      </template>
    </section>

    <section v-else-if="tab === 'vouchers'" class="content-card seller-panel">
      <header class="seller-heading seller-head-row">
        <div><h2>Voucher của quầy</h2><p>Chỉ áp dụng lên sản phẩm của gian hàng này, không áp dụng lên món DOP Mart hay quầy khác.</p></div>
        <BaseButton :disabled="loading || saving || needsRefresh" @click="editVoucher()">Tạo voucher</BaseButton>
      </header>
      <form v-if="voucherDraft" class="seller-editor" @submit.prevent="saveVoucher">
        <h3>{{ voucherDraft.id ? 'Sửa voucher' : 'Voucher mới' }}</h3>
        <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
          <label>Mã voucher <input id="seller-voucher-code" v-model.trim="voucherDraft.code" required :readonly="Boolean(voucherDraft.id)" maxlength="32" /></label>
          <label>Kiểu giảm <select v-model="voucherDraft.kind"><option value="fixed">Giảm tiền (đ)</option><option value="percent">Giảm phần trăm (%)</option></select></label>
          <label>Giá trị giảm <input v-model.number="voucherDraft.value" type="number" min="1" :max="voucherDraft.kind === 'percent' ? 100 : undefined" step="1" required /></label>
          <label>Đơn tối thiểu tại quầy (đ) <input v-model.number="voucherDraft.minimum" type="number" min="0" step="1" required /></label>
          <label>Giới hạn lượt <input v-model.number="voucherDraft.quantityLimit" type="number" min="0" step="1" required /><small>0 = không giới hạn.</small></label>
          <label class="seller-check"><input v-model="voucherDraft.active" type="checkbox" /> Bật voucher</label>
          <label>Bắt đầu (giờ Việt Nam) <input v-model="voucherDraft.startsAt" type="datetime-local" /></label>
          <label>Kết thúc (giờ Việt Nam) <input v-model="voucherDraft.endsAt" type="datetime-local" /></label>
          <div class="seller-controls seller-wide"><BaseButton type="submit">Lưu voucher</BaseButton><BaseButton variant="light" @click="clearDrafts">Đóng</BaseButton></div>
        </fieldset>
      </form>
      <p v-if="!data.vouchers?.length && !voucherDraft" class="seller-empty">Quầy chưa có voucher.</p>
      <ul class="seller-list">
        <li v-for="voucher in data.vouchers" :key="voucher.id" class="seller-row">
          <div><strong>{{ voucher.code }}</strong><p>{{ voucher.active ? 'Đã bật' : 'Đã tắt' }} · Giảm {{ voucher.kind === 'percent' ? voucher.value + '%' : sellerVnd(voucher.value) }}</p></div>
          <p>Đơn quầy từ {{ sellerVnd(voucher.minimum) }} <span v-if="voucher.endsAt">· Đến {{ sellerDate(voucher.endsAt) }}</span></p>
          <BaseButton variant="light" :disabled="loading || saving || needsRefresh" @click="editVoucher(voucher)">Sửa</BaseButton>
        </li>
      </ul>
    </section>

    <section v-else class="content-card seller-panel">
      <header class="seller-heading seller-head-row">
        <div><h2>Đơn của quầy</h2><p>Chỉ có các món gian hàng của bạn cần xử lý và giao.</p><p v-if="queue" role="status">{{ queue.open }} đơn chưa xong · {{ queue.pending }} chờ xác nhận</p><p v-if="queue && queue.open > 100">Hiện 100 đơn cần xử lý cũ nhất trước.</p></div>
        <BaseButton variant="light" :disabled="loading || saving" @click="load()">Làm mới</BaseButton>
      </header>
      <template v-for="group in [{kind:'open', rows:openOrders}, ...(linkedSettledOrder ? [{kind:'linked', rows:[linkedSettledOrder]}] : []), {kind:'history', rows:historyOrders}]" :key="group.kind">
        <h3 v-if="group.kind==='open'">Cần xử lý</h3>
        <template v-else-if="group.kind==='history'">
          <div class="seller-history-tools">
          <h3>Lịch sử đơn</h3>
          <form class="seller-fields seller-history-search" role="search" aria-label="Tìm trong lịch sử đơn của quầy" @submit.prevent="searchHistory()">
            <label>Mã đơn hoặc mã phần đơn <input v-model="historySearch" type="search" maxlength="80" /></label>
            <div class="seller-controls">
              <BaseButton variant="light" type="submit" :disabled="historyBusy">Tìm đơn</BaseButton>
              <BaseButton variant="light" v-if="historyQuery || historySearch" type="button" :disabled="historyBusy" @click="searchHistory(true)">Xóa tìm kiếm</BaseButton>
            </div>
          </form>
          </div>
          <p v-if="historyBusy" role="status">Đang tải lịch sử…</p>
          <p v-if="historyError" role="alert">{{ historyError }} <BaseButton variant="light" type="button" @click="loadHistory()">Thử lại</BaseButton></p>
          <p v-if="history && !historyBusy && !historyError" role="status">{{ history.total }} đơn đã kết thúc</p>
        </template>
        <p v-if="!group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (history && !historyBusy && !historyError))"
          class="seller-empty">{{ group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.' }}</p>
        <ol class="seller-list seller-orders" :aria-label="group.kind==='linked' ? 'Đơn từ thông báo' : group.kind==='history' ? 'Kết quả lịch sử đơn' : 'Đơn cần xử lý'">
        <li v-for="order in group.rows" :key="order.id" :id="'seller-part-'+order.id"
          :aria-current="focusedOrderId === order.id ? 'true' : undefined" :tabindex="focusedOrderId === order.id ? -1 : undefined" class="seller-row">
          <div class="seller-head-row">
            <div><strong>Đơn {{ order.orderId }}</strong><small v-if="focusedOrderId === order.id" class="seller-order-link">Đơn từ thông báo</small><p>{{ sellerDate(order.createdAt) }} · {{ sellerStatus[order.status] || order.status }}</p></div>
            <strong>{{ sellerVnd(order.total) }}</strong>
          </div>
          <dl v-if="order.recipient || order.address || order.phone" class="seller-delivery">
            <div v-if="order.recipient"><dt>Người nhận</dt><dd>{{ order.recipient }}</dd></div>
            <div v-if="order.phone"><dt>Điện thoại</dt><dd>{{ order.phone }}</dd></div>
            <div v-if="order.address"><dt>Địa chỉ</dt><dd>{{ order.address }}</dd></div>
          </dl>
          <ul class="seller-lines" aria-label="Món thuộc gian hàng">
            <li v-for="(item, n) in order.items" :key="item.id ?? n"><span>{{ item.productNameAtSale || item.productId }} × {{ item.quantity }} {{ item.unitName }}</span><strong>{{ sellerVnd(item.unitPrice * item.quantity) }}</strong></li>
          </ul>
          <p v-if="order.discount">Voucher {{ order.voucherCode }}: −{{ sellerVnd(order.discount) }}</p>
          <div v-if="orderAction?.order.id === order.id" class="seller-editor">
            <h3 id="seller-order-review" tabindex="-1">Xác nhận: {{ sellerOrderActions[order.status]?.[orderAction.status] }}</h3>
            <p v-if="orderAction.status === 'cancelled'">Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.</p>
            <p v-else-if="orderAction.status === 'completed'">Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.</p>
            <div class="seller-controls"><BaseButton :disabled="loading || saving || needsRefresh" @click="saveOrder">Xác nhận</BaseButton><BaseButton variant="light" :disabled="saving" @click="clearDrafts">Quay lại</BaseButton></div>
          </div>
          <div v-else class="seller-controls">
            <BaseButton variant="light" v-for="(label,status) in sellerOrderActions[order.status]" :key="status"
              :disabled="loading || saving || needsRefresh" @click="confirmAction(order,String(status))">{{ label }}</BaseButton>
          </div>
        </li>
      </ol>
        <nav v-if="group.kind==='history' && history && historyPages>1" class="seller-controls" aria-label="Phân trang lịch sử đơn">
          <BaseButton variant="light" type="button" :disabled="historyBusy || history.page<=1" @click="loadHistory(history.page-1)">Trang trước</BaseButton>
          <span>Trang {{ history.page }} / {{ historyPages }}</span>
          <BaseButton variant="light" type="button" :disabled="historyBusy || history.page>=historyPages" @click="loadHistory(history.page+1)">Trang sau</BaseButton>
        </nav>
      </template>
    </section>
  </template>
</div>
</template>
