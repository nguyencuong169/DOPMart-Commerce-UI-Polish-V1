<script setup lang="ts">
import { useSellerDesktopWorkspace } from '../composables/useSellerDesktopWorkspace';
import SellerRulesDialog from '../components/seller/SellerRulesDialog.vue';
import SellerDiscardDialog from '../components/seller/SellerDiscardDialog.vue';
import SellerVoucherList from '../components/seller/SellerVoucherList.vue';
import SellerWorkspaceHeader from '../components/seller/SellerWorkspaceHeader.vue';
import DopSelect from '../components/common/DopSelect.vue';
import SellerProductTools from '../components/seller/SellerProductTools.vue';
import SellerProductList from '../components/seller/SellerProductList.vue';
import SellerImagePicker from '../components/seller/SellerImagePicker.vue';
import { useSellerStatistics, sellerReportPeriods, sellerCount, sellerReportUnit } from '../composables/useSellerStatistics';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';
import CustomerNav from '../components/common/CustomerNav.vue';
import { request, connected } from '../services/customer';
import { onBeforeRouteLeave, useRouter, useRoute } from 'vue-router';
import { ref, watch } from 'vue';
import { RefreshCw, Search, X } from '@lucide/vue';
import { auth } from '../stores/auth';
import { sellerArtworkUrl } from '../utils/sellerArtwork';
import { resolveApiBaseUrl } from '../utils/apiBase';
import { useSellerConsole, sellerStatus, sellerOrderActions, sellerVnd, sellerDate, importActionLabels } from '../composables/useSellerConsole';
import '../assets/styles/pages/seller-console.css';

const router=useRouter(), route=useRoute();
watch(connected,value=>{if(!value)void router.replace({name:'login',query:{redirect:route.fullPath}});});
const imageUrl = (raw: unknown, kind: 'logo' | 'product') => sellerArtworkUrl(raw, kind, resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL));
const seller = useSellerConsole(request, undefined, () => route.name === 'seller' ? route.query.order : null);
const rulesDialog = ref<InstanceType<typeof SellerRulesDialog>>();
const { confirmLeave, refreshVoucherUsage, voucherUsageBusy, voucherUsageFailed, discardAction, keepDraft, discardDraft, requestCloseDraft, reloadSeller, importOpen, importText, importBusy, importError, importPreview, startImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,orderPane,orderGroups,selectOrderPane,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock } = seller;
const categoryInvalid = ref(false);
watch(() => productDraft.value?.category, () => { categoryInvalid.value = false; });
function submitProduct() {
  if (!productDraft.value || !categories.value.some(c=>c.id===productDraft.value?.category)) {
    categoryInvalid.value=true;
    document.getElementById('seller-product-category')?.focus();
    return;
  }
  return saveProduct();
}
onBeforeRouteLeave(() => !connected.value || confirmLeave());
const { period:statsPeriod, report:statsReport, busy:statsBusy, error:statsError, load:loadStats, rangeLabel } =
  useSellerStatistics(request, () => tab.value === 'statistics' && canSeeOrders.value);
const { desktop, editorActive, editorSurface, desktopEditor, openProduct, openStock, submitStock } = useSellerDesktopWorkspace(seller, {
  preferenceKey: () => shop.value && auth.profile.email
    ? 'dop-v1-seller-tab:' + JSON.stringify([auth.profile.email, shop.value.id]) : null,
  hasOrderLink: () => Boolean(route.query.order),
  reloadButtonId: 'v1-seller-refresh',
});
</script>

<template>
  <main class="seller-page purchase-page">
    <div class="container">
      <BreadcrumbTrail :parents="[{label:'Tài khoản',to:'/account'}]" current="Gian hàng của tôi" />
      <div class="customer26-layout">
        <CustomerNav current="seller" />
<div class="seller-console" :aria-busy="loading || saving">
    <SellerRulesDialog notice-board ref="rulesDialog" :ready="Boolean(data) && !loading && !needsRefresh" :registered="Boolean(shop)" />
    <SellerDiscardDialog :open="Boolean(discardAction)" @keep="keepDraft" @discard="discardDraft" />
    <SellerWorkspaceHeader v1-polish :name="shop?.name" :logo="imageUrl(shop?.logoPath, 'logo')"
      :status="shop?.status" :paused="shop?.ownerPaused" :can-operate="canOperate" :can-see-orders="canSeeOrders"
      :saving="saving" :active="tab" :pending="queue?.pending ?? 0" @navigate="selectSection" @rules="rulesDialog?.showRules()" />
  <p v-if="error && !desktopEditor" class="seller-error" role="alert">{{ error }}</p>
  <p v-if="notice" class="seller-note" role="status">{{ notice }}</p>
  <p v-if="linkedOrderMissing" id="seller-order-link-fallback" class="seller-order-link" tabindex="-1" role="status">Không tìm thấy đơn được liên kết trong danh sách của bạn.</p>
  <div v-if="loading" class="seller-controls" role="status">Đang tải gian hàng…</div>
  <div v-else-if="needsRefresh" class="seller-controls">
    <button id="v1-seller-refresh" type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="reloadSeller">Tải lại dữ liệu</button>
  </div>

  <template v-if="data">


    <section v-if="tab === 'profile'" class="purchase-panel seller-panel seller-profile-panel">
      <div class="seller-profile-intro">
        <div class="seller-heading">
          <p class="seller-eyebrow">DOP MART · GIAN HÀNG LIÊN KẾT</p>
          <h2>{{ shop ? 'Hồ sơ gian hàng' : 'Đăng ký gian hàng liên kết' }}</h2>
          <p v-if="shop?.status === 'PENDING'">Hồ sơ đang chờ mở bán. Bạn có thể cập nhật thông tin trong lúc chờ.</p>
          <p v-else class="seller-header-note">{{ shop ? 'Quản lý thông tin hiển thị công khai, giờ nhận đơn và đầu mối vận hành.' : 'Điền thông tin cơ bản để mở gian hàng nội bộ và nhận đơn từ đồng nghiệp ngay trên DOP Mart.' }}</p>
        </div>
      </div>

      <div v-if="shop?.status !== 'ARCHIVED'" class="seller-profile-layout">
        <form class="seller-profile-form" @submit.prevent="saveProfile">
          <fieldset class="seller-profile-stack" :disabled="loading || saving || needsRefresh">
            <section class="seller-profile-card" aria-labelledby="seller-public-heading">
              <header class="seller-profile-card-head">
                <span class="seller-step-badge" aria-hidden="true">01</span>
                <div>
                  <h3 id="seller-public-heading">Thông tin công khai</h3>
                  <p>Hiển thị trực tiếp trên trang gian hàng cho đồng nghiệp xem.</p>
                </div>
              </header>
              <div class="seller-fields">
                <label v-if="!shop">
                  <span>Mã gian hàng <em class="seller-req" aria-hidden="true">*</em></span>
                  <input v-model.trim="profile.id" required minlength="2" maxlength="64" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="vd: tra-sua-tang-5" aria-describedby="seller-slug-help" />
                  <small id="seller-slug-help">Chữ thường không dấu, số và dấu gạch ngang.</small>
                </label>
                <label>
                  <span>Tên gian hàng <em class="seller-req" aria-hidden="true">*</em></span>
                  <input v-model.trim="profile.name" required maxlength="120" placeholder="vd: Tiệm Trà Sữa Tầng 5" />
                </label>
                <label>
                  <span>Giới thiệu ngắn</span>
                  <input v-model.trim="profile.tagline" maxlength="180" placeholder="vd: Đồ uống giao tận bàn" />
                </label>
                <label>
                  <span>Liên hệ công khai (tùy chọn)</span>
                  <input v-model.trim="profile.contactInfo" maxlength="180" placeholder="vd: Slack @ten-ban" />
                </label>
                <label class="seller-wide">
                  <span>Giới thiệu gian hàng</span>
                  <textarea v-model.trim="profile.description" maxlength="1500" rows="3" placeholder="Món chủ đạo, cách đặt hàng hoặc lưu ý…" />
                </label>
                <div v-if="shop" class="seller-profile-tools">
                  <SellerImagePicker label="Đổi logo gian hàng" :disabled="loading || saving || needsRefresh" @select="uploadImage"><span>Đổi logo gian hàng</span></SellerImagePicker>
                </div>
              </div>
            </section>

            <section class="seller-profile-card" aria-labelledby="seller-ops-heading">
              <header class="seller-profile-card-head">
                <span class="seller-step-badge" aria-hidden="true">02</span>
                <div>
                  <h3 id="seller-ops-heading">Vận hành &amp; nhận đơn</h3>
                  <p>Dùng để thiết lập khung giờ mở bán và đầu mối xử lý đơn nội bộ.</p>
                </div>
              </header>
              <div class="seller-fields">
                <label>
                  <span>Giờ mở bán (giờ Việt Nam)</span>
                  <input v-model.trim="profile.dailyHours" placeholder="08:30 - 17:30" maxlength="13" />
                  <small>Để trống nếu nhận đơn không giới hạn giờ.</small>
                </label>
                <label>
                  <span>Liên hệ vận hành (riêng tư) <em class="seller-req" aria-hidden="true">*</em></span>
                  <input v-model.trim="profile.operationsContact" autocomplete="off" required maxlength="180" placeholder="SĐT / Teams / Email" />
                  <small>Chỉ hiển thị với ban quản trị DOP Mart khi cần hỗ trợ.</small>
                </label>
                <label v-if="canOperate" class="seller-check seller-wide"><input v-model="ownerPaused" type="checkbox" /> Tạm ngưng nhận đơn mới</label>
              </div>
            </section>

            <div class="seller-controls seller-profile-save">
              <p class="seller-submit-note">
                Bằng việc {{ shop ? 'cập nhật hồ sơ' : 'gửi đăng ký' }}, bạn đồng ý tuân thủ
                <button type="button" class="seller-inline-link" aria-haspopup="dialog" @click="rulesDialog?.showRules()">Bảng nội quy gian hàng</button>.
              </p>
              <button class="purchase-btn purchase-btn-primary" type="submit">{{ shop ? 'Lưu hồ sơ' : 'Gửi đăng ký' }}</button>
            </div>
          </fieldset>
        </form>

        <aside class="seller-profile-rail" aria-label="Hướng dẫn &amp; nội quy gian hàng">
          <section class="seller-plaque-card">
            <div class="seller-plaque-head">
              <span class="seller-plaque-tag">BẢNG NỘI QUY</span>
              <h3>5 nguyên tắc gian hàng DOP Mart</h3>
            </div>
            <ul class="seller-plaque-points">
              <li><strong>Đăng bán trung thực:</strong> đúng ảnh, mô tả, giá và tồn kho.</li>
              <li><strong>An toàn &amp; còn hạn:</strong> phù hợp môi trường văn phòng.</li>
              <li><strong>Tự chủ vận hành:</strong> chủ động giao hàng và hỗ trợ người mua.</li>
            </ul>
            <button type="button" class="purchase-btn purchase-btn-outline seller-plaque-btn" aria-haspopup="dialog" @click="rulesDialog?.showRules()">
              Xem đầy đủ bảng nội quy
            </button>
          </section>

          <section v-if="!shop" class="seller-guide-card">
            <h3>Quy trình mở bán</h3>
            <ol class="seller-guide-steps">
              <li><strong>Điền hồ sơ</strong><span>Cung cấp thông tin gian hàng và liên hệ vận hành.</span></li>
              <li><strong>Chờ phê duyệt</strong><span>DOP Mart xác nhận và kích hoạt gian hàng của bạn.</span></li>
              <li><strong>Đăng món &amp; bán</strong><span>Tạo sản phẩm, quản lý tồn kho và nhận đơn nội bộ.</span></li>
            </ol>
          </section>
        </aside>
      </div>
    </section>

    <section v-else-if="tab === 'products'" class="purchase-panel seller-panel seller-products-panel">
      <SellerProductTools v-model:query="productSearch" v-model:state="productState"
        :total="data.products?.length ?? 0" :shown="filteredProducts.length" :busy="loading || saving || needsRefresh"
        @create="openProduct()" @import="startImport" />
      <section v-if="importOpen" class="seller-editor" aria-labelledby="seller-import-heading" :aria-busy="importBusy || saving">
        <h3 id="seller-import-heading">Nhập nhanh sản phẩm</h3>
        <p>Mã do hệ thống cấp. Mẫu tạo mới để trống mã; tệp cập nhật đã điền mã của sản phẩm đang ẩn. Không đổi tồn, ảnh hay trạng thái bán.</p>
        <div class="seller-controls">
          <button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="downloadImportTemplate">Tải mẫu tạo mới</button>
          <DopSelect v-if="draftExportParts > 1" class="seller-import-part" label="Phần danh sách" :model-value="draftExportPart"
            :options="Array.from({length:draftExportParts},(_,i)=>({value:i+1,label:'Phần '+(i+1)}))"
            :disabled="saving || importBusy || needsRefresh" size="lg" @change="draftExportPart=Number($event)" />
          <button type="button" class="purchase-btn purchase-btn-outline" v-if="draftExportParts" :disabled="saving" @click="downloadImportDrafts">Tải danh sách cập nhật</button>
          <label class="seller-file">Chọn tệp Excel
            <input type="file" accept=".xlsx" :disabled="importBusy || saving || needsRefresh" @change="previewImportFile">
          </label>
        </div>
        <fieldset class="seller-fields" :disabled="importBusy || saving || needsRefresh">
          <label class="seller-wide">Hoặc dán bảng từ Excel (có hàng tiêu đề)
            <textarea id="seller-import-paste" v-model="importText" maxlength="76800" rows="5" @input="importTextChanged"></textarea>
          </label>
          <div class="seller-controls seller-wide">
            <button type="button" class="purchase-btn purchase-btn-primary" :disabled="!importText.trim()" @click="previewImportPaste">Xem trước</button>
            <button type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button>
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
          <button type="button" class="purchase-btn purchase-btn-primary" :disabled="!importPreview.reviewToken || saving || loading || needsRefresh" @click="commitImport">Xác nhận lưu nháp</button>
        </template>
      </section>
      <component v-if="editorActive" :is="desktop ? 'dialog' : 'div'" ref="editorSurface"
        class="seller-desktop-editor" :aria-labelledby="desktop ? 'seller-desktop-editor-title' : undefined"
        :aria-busy="desktop && saving ? true : undefined" @keydown.esc.stop @cancel.prevent="requestCloseDraft">
        <header v-if="desktop" class="seller-desktop-editor-head">
          <div>
            <p>Sản phẩm &amp; tồn kho</p>
            <h2 id="seller-desktop-editor-title">{{ stockProduct ? 'Điều chỉnh tồn' : productDraft?.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h2>
            <p v-if="stockProduct || productDraft?.id">{{ stockProduct?.name ?? productDraft?.name }}</p>
          </div>
          <button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="requestCloseDraft">Đóng</button>
        </header>
        <p v-if="desktop && error" class="seller-error" role="alert">{{ error }}</p>
        <form v-if="productDraft" class="seller-editor" @submit.prevent="submitProduct">
          <h3 v-if="!desktop">{{ productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h3>
          <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
            <label>Tên sản phẩm <input id="seller-product-name" v-model.trim="productDraft.name" required maxlength="160" /></label>
            <div class="seller-select-field">
              <DopSelect label="Danh mục" trigger-id="seller-product-category" placeholder="Chọn danh mục" :model-value="productDraft.category"
                :options="categories.map(c=>({value:c.id,label:c.name}))" :disabled="loading || saving || needsRefresh"
                size="lg" :invalid="categoryInvalid" :described-by="categoryInvalid ? 'seller-product-category-error' : undefined"
                @change="productDraft.category=String($event)" />
              <small v-if="categoryInvalid" id="seller-product-category-error" role="alert">Chọn danh mục sản phẩm.</small>
            </div>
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
                <button type="button" class="purchase-btn purchase-btn-outline" v-if="!unit.id" @click="productDraft.units?.splice(i, 1)">Bỏ quy cách</button>
              </div>
              <button type="button" class="purchase-btn purchase-btn-outline" :disabled="(productDraft.units?.length ?? 0) >= 11" @click="addUnit">Thêm quy cách</button>
            </div>
            <div class="seller-controls seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu sản phẩm</button><button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
          </fieldset>
        </form>
        <form v-if="stockProduct" class="seller-editor" @submit.prevent="submitStock">
          <h3 v-if="!desktop">Điều chỉnh tồn: {{ stockProduct.name }}</h3>
          <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
          <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
            <label>Số lượng thay đổi <input id="seller-stock-delta" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" /><small>Số dương để nhập, số âm để giảm tồn khả dụng.</small></label>
            <label>Lý do <input v-model.trim="stock.reason" required maxlength="180" /></label>
            <div class="seller-controls seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit" :disabled="!stock.delta">Xác nhận cập nhật tồn</button><button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
          </fieldset>
        </form>
      </component>
      <SellerProductList :desktop-stock-action="desktop" :items="filteredProducts" :has-products="Boolean(data.products?.length)"
        :busy="loading || saving || needsRefresh" :editing="Boolean(productDraft)" :free-stock="freeStock"
        :photo="(path) => imageUrl(path, 'product')" @edit="openProduct" @stock="openStock" @photo="uploadImage" />
    </section>

    <section v-else-if="tab === 'statistics'" class="purchase-panel seller-panel seller-statistics" aria-labelledby="seller-stat-title" :aria-busy="statsBusy">
      <div class="seller-heading">
        <h2 id="seller-stat-title">Thống kê của quầy</h2>
        <p>Tiền hàng đã giao, sau giảm giá, không gồm phí giao.</p>
      </div>
      <div class="seller-controls" role="group" aria-label="Kỳ thống kê">
        <button type="button" class="purchase-btn purchase-btn-outline" v-for="option in sellerReportPeriods" :key="option.id" :aria-pressed="statsPeriod === option.id" @click="statsPeriod = option.id">{{ option.label }}</button>
      </div>
      <p v-if="statsBusy" role="status">Đang tải thống kê…</p>
      <template v-if="statsError">
        <p class="seller-error" role="alert">{{ statsError }}</p>
        <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy" @click="loadStats(statsReport?.page ?? 1)">Thử lại</button>
      </template>
      <template v-if="statsReport && !statsError">
        <p>{{ rangeLabel(statsReport.from, statsReport.to) }}</p>
        <dl class="seller-stat-metrics">
          <div><dt>Doanh thu tiền hàng</dt><dd>{{ sellerVnd(statsReport.totals.netMerchandiseRevenue) }}</dd></div>
          <div><dt>Phần đơn đã giao</dt><dd>{{ sellerCount(statsReport.totals.completedOrders) }}</dd></div>
          <div><dt>Đơn vị lẻ đã giao</dt><dd>{{ sellerCount(statsReport.totals.baseUnits) }}</dd></div>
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
          <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy || statsReport.page <= 1" @click="loadStats(statsReport.page - 1)">Trang trước</button>
          <span>Trang {{ statsReport.page }} / {{ Math.ceil(statsReport.totalProducts / statsReport.pageSize) }}</span>
          <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy || statsReport.page * statsReport.pageSize >= statsReport.totalProducts" @click="loadStats(statsReport.page + 1)">Trang sau</button>
        </nav>
      </template>
    </section>

    <section v-else-if="tab === 'vouchers'" class="purchase-panel seller-panel">
      <header class="seller-heading seller-head-row">
        <div><h2>Voucher của quầy</h2><p class="seller-header-note">Chỉ áp dụng cho món của gian hàng.</p></div>
        <button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" @click="editVoucher()">Tạo voucher</button>
      </header>
      <form v-if="voucherDraft" class="seller-editor" @submit.prevent="saveVoucher">
        <h3>{{ voucherDraft.id ? 'Sửa voucher' : 'Voucher mới' }}</h3>
        <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
          <label>Mã voucher <input id="seller-voucher-code" v-model.trim="voucherDraft.code" required :readonly="Boolean(voucherDraft.id)" maxlength="32" /></label>
          <DopSelect label="Kiểu giảm" :model-value="voucherDraft.kind" size="lg" :disabled="loading || saving || needsRefresh"
            :options="[{value:'fixed',label:'Giảm tiền (đ)'},{value:'percent',label:'Giảm phần trăm (%)'}]" @change="voucherDraft.kind=$event as 'fixed' | 'percent'" />
          <label>Giá trị giảm <input v-model.number="voucherDraft.value" type="number" min="1" :max="voucherDraft.kind === 'percent' ? 100 : undefined" step="1" required /></label>
          <label>Đơn tối thiểu tại quầy (đ) <input v-model.number="voucherDraft.minimum" type="number" min="0" step="1" required /></label>
          <label>Giới hạn lượt <input v-model.number="voucherDraft.quantityLimit" type="number" min="0" step="1" required /><small>0 = không giới hạn.</small></label>
          <label class="seller-check"><input v-model="voucherDraft.active" type="checkbox" /> Bật voucher</label>
          <label>Bắt đầu (giờ Việt Nam) <input v-model="voucherDraft.startsAt" type="datetime-local" /></label>
          <label>Kết thúc (giờ Việt Nam) <input v-model="voucherDraft.endsAt" type="datetime-local" /></label>
          <div class="seller-controls seller-wide"><button class="purchase-btn purchase-btn-primary" type="submit">Lưu voucher</button><button type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
        </fieldset>
      </form>
      <p v-if="!data.vouchers?.length && !voucherDraft" class="seller-empty">Quầy chưa có voucher.</p>
      <SellerVoucherList :items="data.vouchers ?? []" :busy="loading || saving || needsRefresh"
        :usage-failed="voucherUsageFailed" :usage-busy="voucherUsageBusy" @retry-usage="refreshVoucherUsage(true)" @edit="editVoucher" />
    </section>

    <section v-else class="purchase-panel seller-panel">
      <header class="seller-heading seller-head-row">
        <div><h2>Đơn của quầy</h2><p v-if="queue" role="status">{{ queue.pending }} chờ xác nhận</p><p v-if="queue && queue.open > 100">Hiện 100 đơn cần xử lý cũ nhất trước.</p></div>
        <button type="button" class="purchase-btn purchase-btn-outline seller-mobile-icon-action" aria-label="Làm mới" title="Làm mới" :disabled="loading || saving" @click="load()"><RefreshCw :size="18" aria-hidden="true" /><span>Làm mới</span></button>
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
          <div class="seller-history-tools">

          <form class="seller-fields seller-history-search" role="search" aria-label="Tìm trong lịch sử đơn của quầy" @submit.prevent="searchHistory()">
            <label><span class="seller-history-search-label">Mã đơn hoặc mã phần đơn</span><input v-model="historySearch" aria-label="Mã đơn hoặc mã phần đơn" placeholder="Tìm mã đơn" type="search" maxlength="80" /></label>
            <div class="seller-controls">
              <button class="purchase-btn purchase-btn-outline seller-mobile-icon-action" type="submit" aria-label="Tìm đơn" title="Tìm đơn" :disabled="historyBusy"><Search :size="18" aria-hidden="true" /><span>Tìm đơn</span></button>
              <button class="purchase-btn purchase-btn-outline seller-mobile-icon-action" v-if="historyQuery || historySearch" type="button" aria-label="Xóa tìm kiếm" title="Xóa tìm kiếm" :disabled="historyBusy" @click="searchHistory(true)"><X :size="18" aria-hidden="true" /><span>Xóa tìm kiếm</span></button>
            </div>
          </form>
          </div>
          <p v-if="historyBusy" role="status">Đang tải lịch sử…</p>
          <p v-if="historyError" role="alert">{{ historyError }} <button class="purchase-btn purchase-btn-outline" type="button" @click="loadHistory()">Thử lại</button></p>
          <p v-if="history && !historyBusy && !historyError" role="status">{{ history.total }} đơn đã kết thúc</p>
        </template>
        <p v-if="!group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (group.kind==='history' && history && !historyBusy && !historyError))"
          class="seller-empty">{{ group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.' }}</p>
        <ol class="seller-list seller-orders" :aria-label="group.kind==='linked' ? 'Đơn từ thông báo' : group.kind==='history' ? 'Kết quả lịch sử đơn' : 'Đơn cần xử lý'">
        <li v-for="order in group.rows" :key="order.id" :id="'seller-part-'+order.id"
          :aria-current="focusedOrderId === order.id ? 'true' : undefined" :tabindex="focusedOrderId === order.id ? -1 : undefined" class="seller-row">
          <div class="seller-head-row">
            <div><strong>Đơn {{ order.orderId }}</strong><small v-if="focusedOrderId === order.id" class="seller-order-link">Đơn từ thông báo</small><p>{{ sellerDate(order.createdAt) }} · {{ sellerStatus[order.status] || order.status }}</p></div>
            <strong>{{ sellerVnd(order.total) }}</strong>
          </div>
          <details class="seller-order-detail" :open="focusedOrderId === order.id || undefined">
            <summary>Chi tiết đơn</summary>
            <dl v-if="order.recipient || order.address || order.phone" class="seller-delivery">
            <div v-if="order.recipient"><dt>Người nhận</dt><dd>{{ order.recipient }}</dd></div>
            <div v-if="order.phone"><dt>Điện thoại</dt><dd>{{ order.phone }}</dd></div>
            <div v-if="order.address"><dt>Địa chỉ</dt><dd>{{ order.address }}</dd></div>
          </dl>
          <ul class="seller-lines" aria-label="Món thuộc gian hàng">
            <li v-for="(item, n) in order.items" :key="item.id ?? n"><span>{{ item.productNameAtSale || item.productId }} × {{ item.quantity }} {{ item.unitName }}</span><strong>{{ sellerVnd(item.unitPrice * item.quantity) }}</strong></li>
          </ul>
          <p v-if="order.discount">Voucher {{ order.voucherCode }}: −{{ sellerVnd(order.discount) }}</p>
          </details>
          <div v-if="orderAction?.order.id === order.id" class="seller-editor">
            <h3 id="seller-order-review" tabindex="-1">Xác nhận: {{ sellerOrderActions[order.status]?.[orderAction.status] }}</h3>
            <p v-if="orderAction.status === 'cancelled'">Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.</p>
            <p v-else-if="orderAction.status === 'completed'">Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.</p>
            <div class="seller-controls"><button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" :class="{ 'seller-confirm-cancel': desktop && orderAction.status === 'cancelled' }" @click="saveOrder">{{ desktop && orderAction.status === 'cancelled' ? 'Hủy phần đơn' : 'Xác nhận' }}</button><button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="clearDrafts">Quay lại</button></div>
          </div>
          <div v-else class="seller-controls">
            <button type="button" class="purchase-btn" :class="status === 'cancelled' ? 'purchase-btn-outline' : 'purchase-btn-primary'" v-for="(label,status) in sellerOrderActions[order.status]" :key="status"
              :disabled="loading || saving || needsRefresh" @click="confirmAction(order,String(status))">{{ label }}</button>
          </div>
        </li>
      </ol>
        <nav v-if="group.kind==='history' && history && historyPages>1" class="seller-controls" aria-label="Phân trang lịch sử đơn">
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
  </main>
</template>
