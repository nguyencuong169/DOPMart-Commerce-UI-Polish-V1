<script setup lang="ts">
import DopAsyncButton from "../components/common/DopAsyncButton.vue";
import DopFormField from "../components/common/DopFormField.vue";
import DopTextField from "../components/common/DopTextField.vue";
import DopTaskHeading from "../components/common/DopTaskHeading.vue";
import DopResponsiveFormSheet from "../components/common/DopResponsiveFormSheet.vue";
import V1ConfirmationDialog from '../components/common/V1ConfirmationDialog.vue';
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
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { BarChart3, ClipboardList, Clock3, FileSpreadsheet, Package, RefreshCw, Search, ShoppingBag, Store, Ticket, Upload, X } from '@lucide/vue';
import EmptyState from '../components/common/EmptyState.vue';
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
const { offline, reviewConflict, confirmLeave, refreshVoucherUsage, voucherUsageBusy, voucherUsageFailed, discardAction, keepDraft, discardDraft, requestCloseDraft, reloadSeller, importOpen, importText, importBusy, importError, importPreview, startImport, downloadImportTemplate, downloadImportDrafts, draftExportPart, draftExportParts, importTextChanged, previewImportPaste, previewImportFile, commitImport,
    data,categories,orderPane,orderGroups,selectOrderPane,productSearch,productState,filteredProducts,history,historyPages,historyBusy,historyError,historySearch,historyQuery,loadHistory,searchHistory,queue,focusedOrderId,linkedOrderMissing,tab,loading,saving,error,notice,needsRefresh,shop,canOperate,canSeeOrders,ownerPaused,profile,productDraft,stockProduct,
    voucherDraft,orderAction,stock,load,clearDrafts,selectSection,saveProfile,editProduct,editStock,addUnit,
    saveProduct,uploadImage,editVoucher,saveVoucher,confirmAction,saveOrder,freeStock } = seller;
const v1 = __STOREFRONT_DESIGN__ === 'v1';
function openContextImport() {
  if (tab.value === 'products' && canOperate.value && !loading.value && !saving.value && !needsRefresh.value) startImport();
}
const v1SellerOrderActions: Record<string, Record<string, string>> = Object.fromEntries(
  Object.entries(sellerOrderActions).map(([st, actions]) => [
    st,
    Object.fromEntries(Object.entries(actions).sort(([a], [b]) => Number(b === 'cancelled') - Number(a === 'cancelled'))),
  ]),
);
const categoriesById = computed(() => new Map(categories.value.map(c => [c.id, c])));
const categorySelectOptions = computed(() => categories.value.map(c => ({ value: c.id, label: c.name })));
const draftExportPartOptions = computed(() => Array.from({ length: draftExportParts.value }, (_, i) => ({ value: i + 1, label: 'Phần ' + (i + 1) })));
const productPhotoUrl = (path: unknown) => imageUrl(path, 'product');
const sellerBreadcrumbParents = [{ label: 'Tài khoản', to: '/account' }];
const voucherKindOptions = [{ value: 'fixed', label: 'Giảm tiền (đ)' }, { value: 'percent', label: 'Giảm phần trăm (%)' }];
const emptyVouchers: never[] = [];
const reserveReloadLabels = ['Đang tải…', 'Tải lại dữ liệu'];
const reserveProfileSaveLabels = ['Đang lưu…', 'Đang gửi…', 'Lưu hồ sơ', 'Gửi đăng ký'];
const reserveTemplateExportLabels = ['Đang tạo tệp…', 'Tải mẫu tạo mới'];
const reserveDraftsExportLabels = ['Đang tạo tệp…', 'Tải danh sách cập nhật'];
const reserveImportFileLabels = ['Đang kiểm tra…', 'Chọn tệp Excel'];
const reserveImportPreviewLabels = ['Đang kiểm tra…', 'Xem trước'];
const reserveImportCommitLabels = ['Đang lưu…', 'Xác nhận lưu nháp'];
const reserveProductSaveLabels = ['Đang lưu…', 'Lưu sản phẩm'];
const reserveStockSaveLabels = ['Đang cập nhật…', 'Xác nhận cập nhật tồn'];
const reserveVoucherSaveLabels = ['Đang lưu…', 'Lưu voucher'];
const reserveOrderRefreshLabels = ['Đang làm mới…', 'Làm mới'];
const reserveHistorySearchLabels = ['Đang tìm…', 'Tìm đơn'];
const reserveHistoryClearLabels = ['Đang tải…', 'Xóa tìm kiếm'];
const reserveHistoryRetryLabels = ['Đang tải…', 'Thử lại'];
const reserveHistoryPrevLabels = ['Đang tải…', 'Trang trước'];
const reserveHistoryNextLabels = ['Đang tải…', 'Trang sau'];
async function commitOrderAction() {
  await saveOrder();
  await nextTick();
  if (document.activeElement === document.body) document.querySelector<HTMLElement>('.seller-order-switch [aria-pressed="true"]')?.focus({ preventScroll: true });
}
const importFileInput = ref<HTMLInputElement>();
const importFileName = ref('');
const importOrigin=ref<'file'|'paste'|null>(null);
const importCommitBusy=ref(false);
const exportOrigin=ref<'template'|'drafts'|null>(null);
const imageUploadTarget=ref<string|null>(null);
async function selectImportPreview(){
  if(importBusy.value||saving.value||loading.value||needsRefresh.value||!importText.value.trim())return;
  importOrigin.value='paste';
  try{await previewImportPaste();}finally{importOrigin.value=null;}
}
async function runImportCommit(){
  if(importCommitBusy.value||saving.value||loading.value||needsRefresh.value||!importPreview.value?.reviewToken)return;
  importCommitBusy.value=true;
  try{await commitImport();}finally{importCommitBusy.value=false;}
}
async function exportImport(kind:'template'|'drafts'){
  if(exportOrigin.value||saving.value)return;
  exportOrigin.value=kind;
  try{if(kind==='template')await downloadImportTemplate();else await downloadImportDrafts();}
  finally{exportOrigin.value=null;}
}
async function selectImage(event:Event,productId?:string){
  const upload=uploadImage(event,productId);
  if(!v1||!upload)return upload;
  imageUploadTarget.value=productId??'logo';
  try{await upload;}finally{imageUploadTarget.value=null;}
}
const refreshOrigin=ref<'seller'|'orders'|null>(null);
async function manualRefresh(origin:'seller'|'orders'){
  if(offline.value||loading.value||saving.value||refreshOrigin.value)return;
  const result=origin==='seller'?reloadSeller():load();
  if(!result)return; // A discard confirmation is not an API request yet.
  refreshOrigin.value=origin;
  try{await result;}finally{refreshOrigin.value=null;}
}
const historyOrigin=ref<'search'|'clear'|'retry'|'prev'|'next'|null>(null);
function runHistorySearch(clear=false){
  if(historyBusy.value)return;
  historyOrigin.value=clear?'clear':'search';
  searchHistory(clear);
}
async function runHistoryRead(origin:'retry'|'prev'|'next',page?:number){
  if(historyBusy.value)return;
  historyOrigin.value=origin;
  try{await loadHistory(page);}finally{historyOrigin.value=null;}
}
watch(historyBusy,busy=>{if(!busy)historyOrigin.value=null;});
watch(importOpen, open => { if (!open) importFileName.value = ''; });
async function selectImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file || importBusy.value || saving.value || needsRefresh.value)return;
  importFileName.value = file.name;
  importOrigin.value='file';
  try{await previewImportFile(event);}finally{importOrigin.value=null;}
}
const categoryInvalid = ref(false);
const sellerErrors = reactive<Record<string, string>>({});
function clearSellerErrors() {
  for (const key of Object.keys(sellerErrors)) delete sellerErrors[key];
  categoryInvalid.value = false;
}
watch([tab, () => productDraft.value, () => stockProduct.value, () => voucherDraft.value], clearSellerErrors);
watch(() => productDraft.value?.category, () => { categoryInvalid.value = false; delete sellerErrors.productCategory; });
async function focusSellerField(id: string) {
  await nextTick();
  const field = document.getElementById(id);
  field?.focus();
  if (v1) field?.scrollIntoView({block:'nearest', inline:'nearest'});
}
function submitProfile() {
  if (v1) for (const field of ['id','name','tagline','contactInfo','description','dailyHours','operationsContact'] as const) {
    profile[field] = profile[field].trim();
  }
  clearSellerErrors();
  if (!shop.value) {
    const slug = (profile.id ?? '').trim();
    if (!slug || slug.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      sellerErrors.profileId = 'Nhập mã gian hàng chữ thường không dấu, số và dấu gạch ngang (từ 2 ký tự).';
    }
  }
  if (!(profile.name ?? '').trim()) sellerErrors.profileName = 'Nhập tên gian hàng.';
  if (!(profile.operationsContact ?? '').trim()) sellerErrors.profileOps = 'Nhập thông tin liên hệ vận hành.';
  if (Object.keys(sellerErrors).length) {
    void focusSellerField(sellerErrors.profileId ? 'seller-profile-id' : sellerErrors.profileName ? 'seller-profile-name' : 'seller-profile-ops');
    return;
  }
  return saveProfile();
}
function submitProduct() {
  if (!productDraft.value) return;
  if (v1) {
    const draft = productDraft.value;
    draft.name = draft.name.trim(); draft.unit = draft.unit.trim();
    if (draft.brand != null) draft.brand = draft.brand.trim();
    if (draft.desc != null) draft.desc = draft.desc.trim();
    for (const unit of draft.units ?? []) unit.name = unit.name.trim();
  }
  clearSellerErrors();
  if (!productDraft.value.name?.trim()) sellerErrors.productName = 'Nhập tên sản phẩm.';
  if (!categoriesById.value.has(productDraft.value?.category ?? '')) {
    categoryInvalid.value = true;
    sellerErrors.productCategory = 'Chọn danh mục sản phẩm.';
  }
  if (!productDraft.value.unit?.trim()) sellerErrors.productUnit = 'Nhập đơn vị cơ sở.';
  if (!Number.isFinite(productDraft.value.price) || Number(productDraft.value.price) < 1 || (v1 && (!Number.isSafeInteger(productDraft.value.price) || productDraft.value.price>100000000))) {
    sellerErrors.productPrice = v1 ? 'Nhập giá nguyên từ 1đ đến 100.000.000đ.' : 'Nhập giá đơn vị cơ sở lớn hơn 0đ.';
  }
  if (productDraft.value.oldPrice !== undefined && productDraft.value.oldPrice !== null && String(productDraft.value.oldPrice) !== '') {
    if (Number(productDraft.value.oldPrice) < 1 || (v1 && (!Number.isSafeInteger(productDraft.value.oldPrice) || Number(productDraft.value.oldPrice)>100000000))) {
      sellerErrors.productOldPrice = v1 ? 'Nhập giá nguyên từ 1đ đến 100.000.000đ.' : 'Giá trước giảm phải lớn hơn 0đ.';
    } else if (Number.isFinite(productDraft.value.price) && Number(productDraft.value.oldPrice) <= Number(productDraft.value.price)) {
      sellerErrors.productOldPrice = 'Giá trước giảm phải lớn hơn giá đơn vị cơ sở.';
    }
  }
  let firstUnitFocus = '';
  for (const [i, u] of (productDraft.value.units ?? []).entries()) {
    if (u.id && u.multiplier === 1) continue;
    if (!u.name?.trim()) { sellerErrors[`unitName-${i}`] = 'Nhập tên quy cách.'; firstUnitFocus ||= `seller-unit-name-${i}`; }
    const minMult = u.id && u.multiplier === 1 ? 1 : 2;
    if (!Number.isInteger(u.multiplier) || Number(u.multiplier) < minMult || (v1 && Number(u.multiplier)>10000)) { sellerErrors[`unitMult-${i}`] = `Nhập số đơn vị từ ${minMult} trở lên.`; firstUnitFocus ||= `seller-unit-mult-${i}`; }
    if (!Number.isFinite(u.price) || Number(u.price) < 1 || (v1 && (!Number.isSafeInteger(u.price) || u.price>100000000))) { sellerErrors[`unitPrice-${i}`] = v1 ? 'Nhập giá nguyên từ 1đ đến 100.000.000đ.' : 'Nhập giá quy cách lớn hơn 0đ.'; firstUnitFocus ||= `seller-unit-price-${i}`; }
    if (u.oldPrice !== undefined && u.oldPrice !== null && String(u.oldPrice) !== '') {
      if (Number(u.oldPrice) < 1 || (v1 && (!Number.isSafeInteger(u.oldPrice) || Number(u.oldPrice)>100000000))) {
        sellerErrors[`unitOldPrice-${i}`] = v1 ? 'Nhập giá nguyên từ 1đ đến 100.000.000đ.' : 'Giá trước giảm phải lớn hơn 0đ.';
        firstUnitFocus ||= `seller-unit-old-price-${i}`;
      } else if (Number.isFinite(u.price) && Number(u.oldPrice) <= Number(u.price)) {
        sellerErrors[`unitOldPrice-${i}`] = 'Giá trước giảm phải lớn hơn giá quy cách.';
        firstUnitFocus ||= `seller-unit-old-price-${i}`;
      }
    }
  }
  if (Object.keys(sellerErrors).length) {
    const first = sellerErrors.productName ? 'seller-product-name'
      : sellerErrors.productCategory ? 'seller-product-category'
      : sellerErrors.productUnit ? 'seller-product-unit'
      : sellerErrors.productPrice ? 'seller-product-price'
      : sellerErrors.productOldPrice ? 'seller-product-old-price'
      : firstUnitFocus;
    if (first) void focusSellerField(first);
    return;
  }
  return saveProduct();
}
function handleStockSubmit() {
  if (!stockProduct.value) return;
  if (v1) stock.reason = stock.reason.trim();
  clearSellerErrors();
  const maxDrop = freeStock(stockProduct.value);
  if (!Number.isInteger(stock.delta) || stock.delta === 0) {
    sellerErrors.stockDelta = 'Nhập số lượng thay đổi khác 0.';
  } else if (v1 && Math.abs(stock.delta)>1000000) {
    sellerErrors.stockDelta = 'Số lượng điều chỉnh tối đa 1.000.000.';
  } else if (stock.delta < -maxDrop) {
    sellerErrors.stockDelta = `Không thể giảm quá ${maxDrop} ${stockProduct.value.unit} khả dụng.`;
  }
  if (!stock.reason?.trim()) sellerErrors.stockReason = 'Nhập lý do điều chỉnh tồn kho.';
  if (Object.keys(sellerErrors).length) {
    void focusSellerField(sellerErrors.stockDelta ? 'seller-stock-delta' : 'seller-stock-reason');
    return;
  }
  return submitStock();
}
function submitVoucher() {
  if (!voucherDraft.value) return;
  if (v1) voucherDraft.value.code = voucherDraft.value.code.trim();
  clearSellerErrors();
  if (!voucherDraft.value.code?.trim()) sellerErrors.voucherCode = 'Nhập mã voucher.';
  const val = Number(voucherDraft.value.value);
  const inRange = (value: unknown, min:number, max:number) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
  if (v1 && !voucherDraft.value.id && !/^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(voucherDraft.value.code.toUpperCase())) sellerErrors.voucherCode ||= 'Mã từ 2–32 ký tự, gồm chữ, số, gạch ngang hoặc gạch dưới.';
  if (v1 ? !inRange(voucherDraft.value.value,1,voucherDraft.value.kind === 'percent' ? 100 : 100000000) : (!Number.isFinite(val) || val < 1 || (voucherDraft.value.kind === 'percent' && val > 100))) {
    sellerErrors.voucherValue = voucherDraft.value.kind === 'percent' ? 'Nhập mức giảm từ 1% đến 100%.' : 'Nhập giá trị giảm lớn hơn 0đ.';
  }
  if (v1 ? !inRange(voucherDraft.value.minimum,0,100000000) : (!Number.isFinite(Number(voucherDraft.value.minimum)) || Number(voucherDraft.value.minimum) < 0)) {
    sellerErrors.voucherMin = 'Đơn tối thiểu phải từ 0đ trở lên.';
  }
  if (v1 ? !inRange(voucherDraft.value.quantityLimit,0,1000000) : (!Number.isInteger(Number(voucherDraft.value.quantityLimit)) || Number(voucherDraft.value.quantityLimit) < 0)) {
    sellerErrors.voucherLimit = 'Giới hạn lượt phải là số nguyên từ 0 trở lên.';
  }
  if (v1 && voucherDraft.value.accountLimit !== undefined && !inRange(voucherDraft.value.accountLimit,0,1000000)) sellerErrors.voucherAccountLimit = 'Nhập số nguyên từ 0 đến 1.000.000.';
  if (voucherDraft.value.startsAt && voucherDraft.value.endsAt && Date.parse(voucherDraft.value.endsAt) <= Date.parse(voucherDraft.value.startsAt)) {
    sellerErrors.voucherEndsAt = 'Thời gian kết thúc phải sau thời gian bắt đầu.';
  }
  if (Object.keys(sellerErrors).length) {
    const first = sellerErrors.voucherCode ? 'seller-voucher-code'
      : sellerErrors.voucherValue ? 'seller-voucher-value'
      : sellerErrors.voucherMin ? 'seller-voucher-min'
      : sellerErrors.voucherLimit ? 'seller-voucher-limit'
      : sellerErrors.voucherAccountLimit ? 'seller-voucher-account-limit'
      : 'seller-voucher-ends';
    void focusSellerField(first);
    return;
  }
  return saveVoucher();
}
onBeforeRouteLeave(() => !connected.value || confirmLeave());
const { period:statsPeriod, report:statsReport, busy:statsBusy, error:statsError, load:loadStats, rangeLabel } =
  useSellerStatistics(request, () => tab.value === 'statistics' && canSeeOrders.value);
const { desktop, editorActive, editorSurface, desktopEditor, openProduct, openStock, submitStock, editorClosed } = useSellerDesktopWorkspace(seller, {
  preferenceKey: () => shop.value && auth.profile.email
    ? 'dop-v1-seller-tab:' + JSON.stringify([auth.profile.email, shop.value.id]) : null,
  hasOrderLink: () => Boolean(route.query.order),
  reloadButtonId: 'v1-seller-refresh',
  commonEditor:v1,
});
// Keep just the responsive stock host alive for its short leave animation;
// draft/save/discard state itself still closes synchronously.
const stockSheetLeaving=ref(false);
let stockSheetReturnFilter=false;
watch(stockProduct,(value,previous)=>{
  if(value){stockSheetLeaving.value=false;stockSheetReturnFilter=false;return;}
  if(v1&&previous&&!value&&!desktop.value&&tab.value==='products'){
    stockSheetLeaving.value=true;
    stockSheetReturnFilter=!!saving.value;
  }
},{flush:'sync'});
watch([tab,desktop],()=>{if(tab.value!=='products'||desktop.value){stockSheetLeaving.value=false;stockSheetReturnFilter=false;}});
function cancelSellerSurface(event?:Event){event?.preventDefault();requestCloseDraft();}
function closeStockSheetMotion(){
  stockSheetLeaving.value=false;
  if(stockSheetReturnFilter&&!stockProduct.value&&!needsRefresh.value&&tab.value==='products'){
    void nextTick(()=>document.getElementById('seller-stock-filter')?.focus());
  }
  stockSheetReturnFilter=false;
}
</script>

<template>
  <main class="seller-page purchase-page">
    <div class="container">
      <BreadcrumbTrail :parents="sellerBreadcrumbParents" current="Gian hàng của tôi" />
      <div class="customer26-layout">
        <CustomerNav current="seller">
          <template v-if="v1 && tab==='products' && canOperate" #context="{close}">
            <button type="button" :disabled="loading||saving||needsRefresh" @click="close(); nextTick(openContextImport)"><FileSpreadsheet :size="19" aria-hidden="true"/><span>Nhập nhanh</span></button>
          </template>
        </CustomerNav>
<div class="seller-console" :aria-busy="loading || saving">
    <SellerRulesDialog notice-board ref="rulesDialog" :ready="Boolean(data) && !loading && !needsRefresh" :registered="Boolean(shop)" />
    <V1ConfirmationDialog v-if="v1" :open="!!discardAction" primary-action="cancel" title="Bỏ thay đổi chưa lưu?" message="Thay đổi sẽ mất nếu bạn tiếp tục mà chưa lưu."
      confirm-label="Bỏ thay đổi" cancel-label="Tiếp tục chỉnh sửa" @confirm="discardDraft" @cancel="keepDraft" />
    <SellerDiscardDialog v-if="!v1" :open="Boolean(discardAction)" @keep="keepDraft" @discard="discardDraft" />
    <SellerWorkspaceHeader v1-polish :name="shop?.name" :logo="imageUrl(shop?.logoPath, 'logo')"
      :status="shop?.status" :paused="shop?.ownerPaused" :can-operate="canOperate" :can-see-orders="canSeeOrders"
      :saving="saving" :active="tab" :pending="queue?.pending ?? 0" @navigate="selectSection" @rules="rulesDialog?.showRules()" />
  <p v-if="error && !desktopEditor" class="seller-error" role="alert">{{ error }}</p>
  <p v-if="notice" class="seller-note" role="status">{{ notice }}</p>
  <p v-if="linkedOrderMissing" id="seller-order-link-fallback" class="seller-order-link" tabindex="-1" role="status">Không tìm thấy đơn được liên kết trong danh sách của bạn.</p>
  <div v-if="loading&&(!v1||!refreshOrigin)" class="seller-controls" role="status">Đang tải gian hàng…</div>
  <div v-else-if="(needsRefresh||refreshOrigin==='seller') && !desktopEditor" class="seller-controls">
    <DopAsyncButton v-if="v1" id="v1-seller-refresh" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh"
      :label="refreshOrigin==='seller'?'Đang tải…':'Tải lại dữ liệu'" :reserve-labels="reserveReloadLabels" :phase="refreshOrigin==='seller'?'checking':'retry'" :disabled="offline||saving||loading" @click="manualRefresh('seller')"/>
    <button v-else id="v1-seller-refresh" type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="reloadSeller">Tải lại dữ liệu</button>
  </div>

  <template v-if="data">


    <section v-if="tab === 'profile'" class="purchase-panel seller-panel seller-profile-panel">
      <div class="seller-profile-intro">
        <div class="seller-heading">
          <p class="seller-eyebrow">DOP MART · GIAN HÀNG LIÊN KẾT</p>
          <DopTaskHeading v-if="v1" :icon="Store" :title="shop ? 'Hồ sơ gian hàng' : 'Đăng ký gian hàng liên kết'" /><h2 v-else>{{ shop ? 'Hồ sơ gian hàng' : 'Đăng ký gian hàng liên kết' }}</h2>
          <p v-if="shop?.status === 'PENDING'">Hồ sơ đang chờ mở bán. Bạn có thể cập nhật thông tin trong lúc chờ.</p>
          <p v-else-if="shop?.status === 'ARCHIVED'" role="status">Gian hàng đã lưu trữ. Bạn vẫn có thể xem đơn hàng và thống kê.</p>
          <p v-else class="seller-header-note">{{ shop ? 'Quản lý thông tin hiển thị công khai, giờ nhận đơn và đầu mối vận hành.' : 'Điền thông tin cơ bản để mở gian hàng nội bộ và nhận đơn từ đồng nghiệp ngay trên DOP Mart.' }}</p>
        </div>
      </div>

      <div v-if="shop?.status !== 'ARCHIVED'" class="seller-profile-layout">
        <form class="seller-profile-form" novalidate @submit.prevent="submitProfile">
          <fieldset class="seller-profile-stack" :disabled="loading || saving || (!v1 && needsRefresh)">
            <section class="seller-profile-card" aria-labelledby="seller-public-heading">
              <header class="seller-profile-card-head">
                <span v-if="!v1" class="seller-step-badge" aria-hidden="true">01</span>
                <div>
                  <DopTaskHeading v-if="v1" id="seller-public-heading" level="h3" :icon="Store" title="Thông tin công khai" /><h3 v-else id="seller-public-heading">Thông tin công khai</h3>
                  <p>Hiển thị trực tiếp trên trang gian hàng cho đồng nghiệp xem.</p>
                </div>
              </header>
              <div class="seller-fields">
                <DopTextField v-if="v1&&(!shop)" id="seller-profile-id" label="Mã gian hàng" required :error="sellerErrors.profileId" error-id="seller-err-profile-id" hint="Chữ thường không dấu, số và dấu gạch ngang." preserve-hint-on-error hint-id="seller-slug-help" :state="saving?'pending':'idle'" v-model="profile.id" :maxlength="64" :minlength="2" placeholder="vd: tra-sua-tang-5" @change="delete sellerErrors.profileId" autocapitalize="none" :spellcheck="false" @blur="profile.id=profile.id.trim()" />
                <label v-else-if="!v1&&(!shop)">
                  <span>Mã gian hàng <em class="seller-req" aria-hidden="true">*</em></span>
                  <input id="seller-profile-id" v-model.trim="profile.id" required minlength="2" maxlength="64" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="vd: tra-sua-tang-5" :aria-invalid="sellerErrors.profileId ? 'true' : undefined" :aria-describedby="sellerErrors.profileId ? 'seller-slug-help seller-err-profile-id' : 'seller-slug-help'" @input="delete sellerErrors.profileId" />
                  <small v-if="sellerErrors.profileId" id="seller-err-profile-id" class="seller-error" role="alert">{{ sellerErrors.profileId }}</small>
                  <small id="seller-slug-help">Chữ thường không dấu, số và dấu gạch ngang.</small>
                </label>
                <DopTextField v-if="v1" id="seller-profile-name" label="Tên gian hàng" required :error="sellerErrors.profileName" error-id="seller-err-profile-name" :state="saving?'pending':'idle'" v-model="profile.name" :maxlength="120" placeholder="vd: Tiệm Trà Sữa Tầng 5" @change="delete sellerErrors.profileName" @blur="profile.name=profile.name.trim()" />
                <label v-else>
                  <span>Tên gian hàng <em class="seller-req" aria-hidden="true">*</em></span>
                  <input id="seller-profile-name" v-model.trim="profile.name" required maxlength="120" placeholder="vd: Tiệm Trà Sữa Tầng 5" :aria-invalid="sellerErrors.profileName ? 'true' : undefined" :aria-describedby="sellerErrors.profileName ? 'seller-err-profile-name' : undefined" @input="delete sellerErrors.profileName" />
                  <small v-if="sellerErrors.profileName" id="seller-err-profile-name" class="seller-error" role="alert">{{ sellerErrors.profileName }}</small>
                </label>
                <DopTextField v-if="v1" id="seller-profile-tagline" label="Giới thiệu ngắn" v-model="profile.tagline" :maxlength="180" placeholder="vd: Đồ uống giao tận bàn" @blur="profile.tagline=profile.tagline.trim()" />
                <label v-else><span>Giới thiệu ngắn</span><input v-model.trim="profile.tagline" maxlength="180" placeholder="vd: Đồ uống giao tận bàn" /></label>
                <DopTextField v-if="v1" id="seller-profile-contact" label="Liên hệ công khai (tùy chọn)" v-model="profile.contactInfo" :maxlength="180" placeholder="vd: Slack @ten-ban" @blur="profile.contactInfo=profile.contactInfo.trim()" />
                <label v-else><span>Liên hệ công khai (tùy chọn)</span><input v-model.trim="profile.contactInfo" maxlength="180" placeholder="vd: Slack @ten-ban" /></label>
                <DopTextField v-if="v1" class="seller-wide" id="seller-profile-description" label="Giới thiệu gian hàng" v-model="profile.description" multiline :maxlength="1500" :rows="3" placeholder="Món chủ đạo, cách đặt hàng hoặc lưu ý…" @blur="profile.description=profile.description.trim()" />
                <label v-else class="seller-wide"><span>Giới thiệu gian hàng</span><textarea v-model.trim="profile.description" maxlength="1500" rows="3" placeholder="Món chủ đạo, cách đặt hàng hoặc lưu ý…" /></label>
                <div v-if="shop" class="seller-profile-tools">
                  <SellerImagePicker label="Đổi logo gian hàng" visible-label="Đổi logo gian hàng" :disabled="loading || saving || needsRefresh" :pending="v1&&imageUploadTarget==='logo'" @select="selectImage"><span>Đổi logo gian hàng</span></SellerImagePicker>
                </div>
              </div>
            </section>

            <section class="seller-profile-card" aria-labelledby="seller-ops-heading">
              <header class="seller-profile-card-head">
                <span v-if="!v1" class="seller-step-badge" aria-hidden="true">02</span>
                <div>
                  <DopTaskHeading v-if="v1" id="seller-ops-heading" level="h3" :icon="Clock3" title="Vận hành &amp; nhận đơn" /><h3 v-else id="seller-ops-heading">Vận hành &amp; nhận đơn</h3>
                  <p>Dùng để thiết lập khung giờ mở bán và đầu mối xử lý đơn nội bộ.</p>
                </div>
              </header>
              <div class="seller-fields">
                <DopTextField v-if="v1" id="seller-profile-hours" label="Giờ mở bán (giờ Việt Nam)" v-model="profile.dailyHours" placeholder="08:30 - 17:30" :maxlength="13" hint="Để trống nếu nhận đơn không giới hạn giờ." @blur="profile.dailyHours=profile.dailyHours.trim()" />
                <label v-else><span>Giờ mở bán (giờ Việt Nam)</span><input v-model.trim="profile.dailyHours" placeholder="08:30 - 17:30" maxlength="13" /><small>Để trống nếu nhận đơn không giới hạn giờ.</small></label>
                <DopTextField v-if="v1" id="seller-profile-ops" label="Liên hệ vận hành (riêng tư)" required :error="sellerErrors.profileOps" error-id="seller-err-profile-ops"
                  hint="Chỉ hiển thị với ban quản trị DOP Mart khi cần hỗ trợ." preserve-hint-on-error :state="saving?'pending':'idle'" v-model="profile.operationsContact" :maxlength="180" placeholder="SĐT / Teams / Email" autocomplete="off" @change="delete sellerErrors.profileOps" @blur="profile.operationsContact=profile.operationsContact.trim()" />
                <label v-else>
                  <span>Liên hệ vận hành (riêng tư) <em class="seller-req" aria-hidden="true">*</em></span>
                  <input id="seller-profile-ops" v-model.trim="profile.operationsContact" autocomplete="off" required maxlength="180" placeholder="SĐT / Teams / Email" :aria-invalid="sellerErrors.profileOps ? 'true' : undefined" :aria-describedby="sellerErrors.profileOps ? 'seller-err-profile-ops' : undefined" @input="delete sellerErrors.profileOps" />
                  <small v-if="sellerErrors.profileOps" id="seller-err-profile-ops" class="seller-error" role="alert">{{ sellerErrors.profileOps }}</small>
                  <small>Chỉ hiển thị với ban quản trị DOP Mart khi cần hỗ trợ.</small>
                </label>
                <label v-if="canOperate" class="seller-check seller-wide"><input v-model="ownerPaused" type="checkbox" /> Tạm ngưng nhận đơn mới</label>
              </div>
            </section>

            <div class="seller-controls seller-profile-save">
              <p class="seller-submit-note">
                Bằng việc {{ shop ? 'cập nhật hồ sơ' : 'gửi đăng ký' }}, bạn đồng ý tuân thủ
                <template v-if="v1">Bảng nội quy gian hàng (xem ở đầu trang)</template><button v-else type="button" class="seller-inline-link" aria-haspopup="dialog" @click="rulesDialog?.showRules()">Bảng nội quy gian hàng</button>.
              </p>
              <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" type="submit" :disabled="loading||saving||needsRefresh" :label="saving&&!imageUploadTarget?(shop?'Đang lưu…':'Đang gửi…'):shop?'Lưu hồ sơ':'Gửi đăng ký'" :reserve-labels="reserveProfileSaveLabels" :phase="saving&&!imageUploadTarget?'pending':'idle'"/><button v-else class="purchase-btn purchase-btn-primary" type="submit">{{ shop ? 'Lưu hồ sơ' : 'Gửi đăng ký' }}</button>
            </div>
          </fieldset>
        </form>

        <aside class="seller-profile-rail" aria-label="Hướng dẫn &amp; nội quy gian hàng">
          <section class="seller-plaque-card">
            <div class="seller-plaque-head">
              <span class="seller-plaque-tag">BẢNG NỘI QUY</span>
              <DopTaskHeading v-if="v1" level="h3" :icon="ClipboardList" title="5 nguyên tắc gian hàng DOP Mart" /><h3 v-else>5 nguyên tắc gian hàng DOP Mart</h3>
            </div>
            <ul class="seller-plaque-points">
              <li><strong>Đăng bán trung thực:</strong> đúng ảnh, mô tả, giá và tồn kho.</li>
              <li><strong>An toàn &amp; còn hạn:</strong> phù hợp môi trường văn phòng.</li>
              <li><strong>Tự chủ vận hành:</strong> chủ động giao hàng và hỗ trợ người mua.</li>
            </ul>
            <button v-if="!v1" type="button" class="purchase-btn purchase-btn-outline seller-plaque-btn" aria-haspopup="dialog" @click="rulesDialog?.showRules()">
              Xem đầy đủ bảng nội quy
            </button>
          </section>

          <section v-if="!shop" class="seller-guide-card">
            <DopTaskHeading v-if="v1" level="h3" :icon="ClipboardList" title="Quy trình mở bán" /><h3 v-else>Quy trình mở bán</h3>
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
        <DopTaskHeading v-if="v1" id="seller-import-heading" level="h3" :icon="FileSpreadsheet" title="Nhập nhanh sản phẩm" /><h3 v-else id="seller-import-heading">Nhập nhanh sản phẩm</h3>
        <p>Mã do hệ thống cấp. Mẫu tạo mới để trống mã; tệp cập nhật đã điền mã của sản phẩm đang ẩn. Không đổi tồn, ảnh hay trạng thái bán.</p>
        <div class="seller-controls">
          <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="none" :label="exportOrigin==='template'?'Đang tạo tệp…':'Tải mẫu tạo mới'" :reserve-labels="reserveTemplateExportLabels" :phase="exportOrigin==='template'?'pending':'idle'" :disabled="saving||!!exportOrigin" @click="exportImport('template')"/>
          <button v-else type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="downloadImportTemplate">Tải mẫu tạo mới</button>
          <DopSelect v-if="draftExportParts > 1" class="seller-import-part" label="Phần danh sách" :model-value="draftExportPart"
            :options="draftExportPartOptions"
            :disabled="saving || importBusy || needsRefresh" size="lg" @change="draftExportPart=Number($event)" />
          <DopAsyncButton v-if="v1&&draftExportParts" class="purchase-btn purchase-btn-outline" variant="outline" icon="none" :label="exportOrigin==='drafts'?'Đang tạo tệp…':'Tải danh sách cập nhật'" :reserve-labels="reserveDraftsExportLabels" :phase="exportOrigin==='drafts'?'pending':'idle'" :disabled="saving||!!exportOrigin" @click="exportImport('drafts')"/>
          <button v-else-if="draftExportParts" type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="downloadImportDrafts">Tải danh sách cập nhật</button>
          <div v-if="v1" class="seller-file">
            <input ref="importFileInput" type="file" hidden accept=".xlsx" :disabled="importBusy || saving || needsRefresh" @change="selectImportFile">
            <DopAsyncButton class="purchase-btn purchase-btn-outline" variant="outline" icon="none" aria-label="Chọn tệp Excel"
              :label="importOrigin==='file'?'Đang kiểm tra…':'Chọn tệp Excel'" :reserve-labels="reserveImportFileLabels" :phase="importOrigin==='file'?'checking':'idle'" :disabled="importBusy||saving||needsRefresh"
              @click="importFileInput?.click()"><template #icon><Upload :size="18" aria-hidden="true" /></template></DopAsyncButton>
            <small v-if="importFileName" role="status">{{ importFileName }}</small>
          </div>
          <label v-else class="seller-file">Chọn tệp Excel
            <input type="file" accept=".xlsx" :disabled="importBusy || saving || needsRefresh" @change="previewImportFile">
          </label>
        </div>
        <fieldset class="seller-fields" :disabled="importBusy || saving || needsRefresh">
          <DopTextField v-if="v1" class="seller-wide" id="seller-import-paste" label="Hoặc dán bảng từ Excel (có hàng tiêu đề)" v-model="importText" multiline :maxlength="76800" :rows="5" @change="importTextChanged" />
          <label v-else class="seller-wide">Hoặc dán bảng từ Excel (có hàng tiêu đề)<textarea id="seller-import-paste" v-model="importText" maxlength="76800" rows="5" @input="importTextChanged"></textarea></label>
          <div class="seller-controls seller-wide" :class="{'seller-primary-actions':v1}">
            <button v-if="v1" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button>
            <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" :label="importOrigin==='paste'?'Đang kiểm tra…':'Xem trước'" :reserve-labels="reserveImportPreviewLabels" :phase="importOrigin==='paste'?'checking':'idle'" :disabled="!importText.trim()||importBusy||saving||needsRefresh" @click="selectImportPreview"/>
            <button v-else type="button" class="purchase-btn purchase-btn-primary" :disabled="!importText.trim()" @click="previewImportPaste">Xem trước</button>
            <button v-if="!v1" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button>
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
                <p>{{ row.fields.name }} · {{ categoriesById.get(row.fields.category)?.name || row.fields.category }} · {{ sellerVnd(row.fields.price) }} / {{ row.fields.unit }}</p>
                <p v-if="row.fields.oldPrice">Giá trước giảm: {{ sellerVnd(row.fields.oldPrice) }}</p>
                <p v-if="row.fields.brand">Thương hiệu: {{ row.fields.brand }}</p>
                <p v-if="row.fields.description">Mô tả: {{ row.fields.description }}</p>
                <details v-if="row.before && row.action==='update'">
                  <summary>Thông tin trước khi cập nhật</summary>
                  <p>{{ row.before.name }} · {{ categoriesById.get(row.before.category)?.name || row.before.category }} · {{ sellerVnd(row.before.price) }} / {{ row.before.unit }}</p>
                  <p v-if="row.before.oldPrice">Giá trước giảm: {{ sellerVnd(row.before.oldPrice) }}</p>
                  <p v-if="row.before.brand">Thương hiệu: {{ row.before.brand }}</p>
                  <p v-if="row.before.description">Mô tả: {{ row.before.description }}</p>
                </details>
              </template>
            </li>
          </ul>
          <p v-if="!importPreview.reviewToken" role="status">Sửa các dòng lỗi nếu có, rồi xem trước lại. Bảng không thay đổi sẽ không cần lưu.</p>
          <DopAsyncButton v-if="v1" type="button" class="purchase-btn purchase-btn-primary" :disabled="!importPreview.reviewToken || saving || loading || needsRefresh" @click="runImportCommit" :label="importCommitBusy?'Đang lưu…':'Xác nhận lưu nháp'" :reserve-labels="reserveImportCommitLabels" :phase="importCommitBusy?'pending':'idle'"/><button v-else type="button" class="purchase-btn purchase-btn-primary" :disabled="!importPreview.reviewToken || saving || loading || needsRefresh" @click="commitImport">Xác nhận lưu nháp</button>
        </template>
      </section>
      <component v-if="v1 || editorActive || stockSheetLeaving" :is="v1 ? DopResponsiveFormSheet : desktop ? 'dialog' : 'div'" ref="editorSurface"
        v-bind="v1?{open:editorActive||stockSheetLeaving,enabled:desktop,modalPlacement:desktop?'side':'responsive',
          titleId:'seller-desktop-editor-title',initialFocus:stockProduct?'#seller-stock-delta':'#seller-product-name',busy:saving||loading}:{}"
        class="seller-desktop-editor" :aria-labelledby="desktop ? 'seller-desktop-editor-title' : undefined"
        :aria-busy="desktop && saving ? true : undefined" @keydown.esc.stop @cancel="cancelSellerSurface" @closed="editorClosed">
        <header v-if="desktop" class="seller-desktop-editor-head">
          <div>
            <p>Sản phẩm &amp; tồn kho</p>
            <DopTaskHeading v-if="v1" id="seller-desktop-editor-title" :icon="Package" :title="stockProduct ? 'Điều chỉnh tồn' : productDraft?.id ? 'Sửa sản phẩm' : 'Sản phẩm mới'" /><h2 v-else id="seller-desktop-editor-title">{{ stockProduct ? 'Điều chỉnh tồn' : productDraft?.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h2>
            <p v-if="stockProduct || productDraft?.id">{{ stockProduct?.name ?? productDraft?.name }}</p>
          </div>
          <button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="requestCloseDraft">Đóng</button>
        </header>
        <p v-if="desktop && error" class="seller-error" role="alert">{{ error }}</p>
        <button v-if="desktop && (reviewConflict||needsRefresh)" type="button" class="purchase-btn purchase-btn-outline" :disabled="offline || loading || saving" @click="reloadSeller">Tải lại dữ liệu</button>
        <form v-if="productDraft" class="seller-editor" novalidate @submit.prevent="submitProduct">
          <DopTaskHeading v-if="v1 && !desktop" level="h3" :icon="Package" :title="productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới'" /><h3 v-else-if="!desktop">{{ productDraft.id ? 'Sửa sản phẩm' : 'Sản phẩm mới' }}</h3>
          <fieldset class="seller-fields" :disabled="loading || saving || (!v1 && needsRefresh)">
            <DopTextField v-if="v1" id="seller-product-name" label="Tên sản phẩm" :error="sellerErrors.productName" error-id="seller-err-product-name" :state="saving?'pending':'idle'" v-model="productDraft.name" :maxlength="160" required @change="delete sellerErrors.productName" @blur="productDraft.name=productDraft.name.trim()" />
            <label v-else>Tên sản phẩm <input id="seller-product-name" v-model.trim="productDraft.name" required maxlength="160" :aria-invalid="sellerErrors.productName ? 'true' : undefined" :aria-describedby="sellerErrors.productName ? 'seller-err-product-name' : undefined" @input="delete sellerErrors.productName" /><small v-if="sellerErrors.productName" id="seller-err-product-name" class="seller-error" role="alert">{{ sellerErrors.productName }}</small></label>
            <div class="seller-select-field">
              <DopSelect :class="{'dop-form-select':v1}" label="Danh mục" trigger-id="seller-product-category" placeholder="Chọn danh mục" :model-value="productDraft.category"
                :options="categorySelectOptions" :disabled="loading || saving || (!v1 && needsRefresh)"
                size="lg" :invalid="categoryInvalid" :described-by="categoryInvalid ? 'seller-product-category-error' : undefined"
                @change="productDraft.category=String($event)" />
              <small v-if="categoryInvalid" id="seller-product-category-error" class="seller-error" role="alert">Chọn danh mục sản phẩm.</small>
            </div>
            <DopTextField v-if="v1" id="seller-product-unit" label="Đơn vị cơ sở" :error="sellerErrors.productUnit" error-id="seller-err-product-unit" :state="saving?'pending':'idle'" v-model="productDraft.unit" :maxlength="40" required @change="delete sellerErrors.productUnit" @blur="productDraft.unit=productDraft.unit.trim()" />
            <label v-else>Đơn vị cơ sở <input id="seller-product-unit" v-model.trim="productDraft.unit" required maxlength="40" :aria-invalid="sellerErrors.productUnit ? 'true' : undefined" :aria-describedby="sellerErrors.productUnit ? 'seller-err-product-unit' : undefined" @input="delete sellerErrors.productUnit" /><small v-if="sellerErrors.productUnit" id="seller-err-product-unit" class="seller-error" role="alert">{{ sellerErrors.productUnit }}</small></label>
            <DopFormField v-if="v1" id="seller-product-price" required label="Giá đơn vị cơ sở (đ)" :error="sellerErrors.productPrice" error-id="seller-err-product-price" :state="saving?'pending':'idle'" v-slot="{attrs}">
              <input v-bind="attrs" v-model.number="productDraft.price" type="number" min="1" max="100000000" step="1" required @input="delete sellerErrors.productPrice" />
            </DopFormField>
            <label v-else>Giá đơn vị cơ sở (đ) <input id="seller-product-price" v-model.number="productDraft.price" type="number" min="1" max="100000000" step="1" required :aria-invalid="sellerErrors.productPrice ? 'true' : undefined" :aria-describedby="sellerErrors.productPrice ? 'seller-err-product-price' : undefined" @input="delete sellerErrors.productPrice" /><small v-if="sellerErrors.productPrice" id="seller-err-product-price" class="seller-error" role="alert">{{ sellerErrors.productPrice }}</small></label>
            <DopFormField v-if="v1" id="seller-product-old-price" label="Giá trước giảm (đ, tùy chọn)" :error="sellerErrors.productOldPrice" error-id="seller-err-product-old-price" :state="saving?'pending':'idle'" v-slot="{attrs}">
              <input v-bind="attrs" v-model.number="productDraft.oldPrice" type="number" min="1" max="100000000" step="1" @input="delete sellerErrors.productOldPrice" />
            </DopFormField>
            <label v-else>Giá trước giảm (đ, tùy chọn) <input id="seller-product-old-price" v-model.number="productDraft.oldPrice" type="number" min="1" max="100000000" step="1" :aria-invalid="sellerErrors.productOldPrice ? 'true' : undefined" :aria-describedby="sellerErrors.productOldPrice ? 'seller-err-product-old-price' : undefined" @input="delete sellerErrors.productOldPrice" /><small v-if="sellerErrors.productOldPrice" id="seller-err-product-old-price" class="seller-error" role="alert">{{ sellerErrors.productOldPrice }}</small></label>
            <DopTextField v-if="v1" id="seller-product-brand" label="Thương hiệu" :model-value="productDraft.brand ?? ''" :maxlength="100" @update:model-value="productDraft.brand=$event" @blur="productDraft.brand!=null && (productDraft.brand=productDraft.brand.trim())" /><label v-else>Thương hiệu <input v-model.trim="productDraft.brand" maxlength="100" /></label>
            <label class="seller-check"><input v-model="productDraft.active" type="checkbox" /> Hiển thị để bán khi có hàng</label>
            <DopTextField v-if="v1" class="seller-wide" id="seller-product-description" label="Mô tả sản phẩm" :model-value="productDraft.desc ?? ''" multiline :rows="2" :maxlength="1500" @update:model-value="productDraft.desc=$event" @blur="productDraft.desc!=null && (productDraft.desc=productDraft.desc.trim())" /><label v-else class="seller-wide">Mô tả sản phẩm <textarea v-model.trim="productDraft.desc" rows="2" maxlength="1500" /></label>
            <div class="seller-wide seller-unit-editor">
              <h4>Quy cách bán</h4>
              <p>Đơn vị cơ sở dùng giá ở trên. Thêm lốc hoặc gói nhiều món tại đây; hệ số đã lưu không thể thay đổi.</p>
              <div v-for="(unit, i) in productDraft.units" :key="unit.id ?? i" class="seller-unit-row" v-show="!unit.id || unit.multiplier !== 1">
                <DopTextField v-if="v1" :id="'seller-unit-name-'+i" label="Tên quy cách" :error="sellerErrors['unitName-'+i]" :error-id="'seller-err-unit-name-'+i" :state="saving?'pending':'idle'" v-model="unit.name" :maxlength="40" required @change="delete sellerErrors['unitName-'+i]" @blur="unit.name=unit.name.trim()" />
                <label v-else>Tên quy cách <input :id="'seller-unit-name-'+i" v-model.trim="unit.name" required maxlength="40" :aria-invalid="sellerErrors['unitName-'+i] ? 'true' : undefined" :aria-describedby="sellerErrors['unitName-'+i] ? 'seller-err-unit-name-'+i : undefined" @input="delete sellerErrors['unitName-'+i]" /><small v-if="sellerErrors['unitName-'+i]" :id="'seller-err-unit-name-'+i" class="seller-error" role="alert">{{ sellerErrors['unitName-'+i] }}</small></label>
                <DopFormField v-if="v1" :id="'seller-unit-mult-'+i" required label="Số đơn vị" :error="sellerErrors['unitMult-'+i]" :error-id="'seller-err-unit-mult-'+i" :state="saving?'pending':'idle'" v-slot="{attrs}">
                  <input v-bind="attrs" v-model.number="unit.multiplier" type="number" :min="unit.id && unit.multiplier === 1 ? 1 : 2" max="10000" step="1" required :readonly="Boolean(unit.id)" @input="delete sellerErrors['unitMult-'+i]" />
                </DopFormField>
                <label v-else>Số đơn vị <input :id="'seller-unit-mult-'+i" v-model.number="unit.multiplier" type="number" :min="unit.id && unit.multiplier === 1 ? 1 : 2" max="10000" step="1" required :readonly="Boolean(unit.id)" :aria-invalid="sellerErrors['unitMult-'+i] ? 'true' : undefined" :aria-describedby="sellerErrors['unitMult-'+i] ? 'seller-err-unit-mult-'+i : undefined" @input="delete sellerErrors['unitMult-'+i]" /><small v-if="sellerErrors['unitMult-'+i]" :id="'seller-err-unit-mult-'+i" class="seller-error" role="alert">{{ sellerErrors['unitMult-'+i] }}</small></label>
                <DopFormField v-if="v1" :id="'seller-unit-price-'+i" required label="Giá (đ)" :error="sellerErrors['unitPrice-'+i]" :error-id="'seller-err-unit-price-'+i" :state="saving?'pending':'idle'" v-slot="{attrs}">
                  <input v-bind="attrs" v-model.number="unit.price" type="number" min="1" max="100000000" step="1" required @input="delete sellerErrors['unitPrice-'+i]" />
                </DopFormField>
                <label v-else>Giá (đ) <input :id="'seller-unit-price-'+i" v-model.number="unit.price" type="number" min="1" max="100000000" step="1" required :aria-invalid="sellerErrors['unitPrice-'+i] ? 'true' : undefined" :aria-describedby="sellerErrors['unitPrice-'+i] ? 'seller-err-unit-price-'+i : undefined" @input="delete sellerErrors['unitPrice-'+i]" /><small v-if="sellerErrors['unitPrice-'+i]" :id="'seller-err-unit-price-'+i" class="seller-error" role="alert">{{ sellerErrors['unitPrice-'+i] }}</small></label>
                <DopFormField v-if="v1" :id="'seller-unit-old-price-'+i" label="Giá trước giảm (đ)" :error="sellerErrors['unitOldPrice-'+i]" :error-id="'seller-err-unit-old-price-'+i" :state="saving?'pending':'idle'" v-slot="{attrs}">
                  <input v-bind="attrs" v-model.number="unit.oldPrice" type="number" min="1" max="100000000" step="1" @input="delete sellerErrors['unitOldPrice-'+i]" />
                </DopFormField>
                <label v-else>Giá trước giảm (đ) <input :id="'seller-unit-old-price-'+i" v-model.number="unit.oldPrice" type="number" min="1" max="100000000" step="1" :aria-invalid="sellerErrors['unitOldPrice-'+i] ? 'true' : undefined" :aria-describedby="sellerErrors['unitOldPrice-'+i] ? 'seller-err-unit-old-price-'+i : undefined" @input="delete sellerErrors['unitOldPrice-'+i]" /><small v-if="sellerErrors['unitOldPrice-'+i]" :id="'seller-err-unit-old-price-'+i" class="seller-error" role="alert">{{ sellerErrors['unitOldPrice-'+i] }}</small></label>
                <button type="button" class="purchase-btn purchase-btn-outline" v-if="!unit.id" @click="productDraft.units?.splice(i, 1)">Bỏ quy cách</button>
              </div>
              <button type="button" class="purchase-btn purchase-btn-outline" :disabled="(productDraft.units?.length ?? 0) >= 11" @click="addUnit">Thêm quy cách</button>
            </div>
            <div class="seller-controls seller-wide" :class="{'seller-primary-actions':v1}"><button v-if="v1 && !desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button><DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" type="submit" :disabled="loading||saving||needsRefresh" :label="saving?'Đang lưu…':'Lưu sản phẩm'" :reserve-labels="reserveProductSaveLabels" :phase="saving?'pending':'idle'"/><button v-else class="purchase-btn purchase-btn-primary" type="submit">Lưu sản phẩm</button><button v-if="!v1 && !desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
          </fieldset>
        </form>
        <DopResponsiveFormSheet v-if="v1" :open="!!stockProduct" :enabled="!desktop" title-id="v1-seller-stock-heading" :busy="saving||loading" @cancel="requestCloseDraft" @closed="closeStockSheetMotion">
          <form v-if="stockProduct" class="seller-editor seller-stock-form" novalidate @submit.prevent="handleStockSubmit">
            <DopTaskHeading v-if="!desktop" id="v1-seller-stock-heading" tabindex="-1" level="h3" :icon="Package" :title="'Điều chỉnh tồn: '+stockProduct.name" />
            <div class="dop-sheet-body seller-stock-body">
              <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
              <div v-if="error || needsRefresh" class="seller-stock-sheet-error">
                <p v-if="error" class="seller-error" role="alert">{{error}}</p>
                <DopAsyncButton v-if="needsRefresh" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh" :label="refreshOrigin==='seller'?'Đang tải…':'Tải lại dữ liệu'" :reserve-labels="reserveReloadLabels" :phase="refreshOrigin==='seller'?'checking':'retry'" :disabled="offline||saving||loading" @click="manualRefresh('seller')" />
              </div>
              <fieldset class="seller-fields" :disabled="loading||saving||needsRefresh">
                <DopFormField id="seller-stock-delta" label="Số lượng thay đổi" required :error="sellerErrors.stockDelta" error-id="seller-err-stock-delta" hint="Số dương để nhập, số âm để giảm tồn khả dụng." preserve-hint-on-error :state="saving?'pending':'idle'" v-slot="{attrs}">
                  <input v-bind="attrs" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" max="1000000" @input="delete sellerErrors.stockDelta" />
                </DopFormField>
                <DopTextField id="seller-stock-reason" label="Lý do" :error="sellerErrors.stockReason" error-id="seller-err-stock-reason" :state="saving?'pending':'idle'" v-model="stock.reason" :maxlength="180" required @change="delete sellerErrors.stockReason" @blur="stock.reason=stock.reason.trim()" />
              </fieldset>
            </div>
            <div class="seller-controls seller-primary-actions dop-sheet-actions">
              <button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" :disabled="saving||loading" @click="requestCloseDraft">Đóng</button>
              <DopAsyncButton class="purchase-btn purchase-btn-primary" type="submit" :disabled="loading||saving||needsRefresh" :label="saving?'Đang cập nhật…':'Xác nhận cập nhật tồn'" :reserve-labels="reserveStockSaveLabels" :phase="saving?'pending':'idle'"/>
            </div>
          </form>
        </DopResponsiveFormSheet>
        <form v-else-if="stockProduct" class="seller-editor" novalidate @submit.prevent="handleStockSubmit">
          <h3 v-if="!desktop">Điều chỉnh tồn: {{ stockProduct.name }}</h3>
          <p>Hiện có {{ stockProduct.inventory?.quantity ?? 0 }}, giữ chỗ {{ stockProduct.inventory?.reservedQuantity ?? 0 }}, khả dụng {{ freeStock(stockProduct) }} {{ stockProduct.unit }}.</p>
          <fieldset class="seller-fields" :disabled="loading || saving || needsRefresh">
            <DopFormField v-if="v1" id="seller-stock-delta" label="Số lượng thay đổi" :error="sellerErrors.stockDelta" error-id="seller-err-stock-delta" hint="Số dương để nhập, số âm để giảm tồn khả dụng." preserve-hint-on-error :state="saving?'pending':'idle'" v-slot="{attrs}">
              <input v-bind="attrs" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" @input="delete sellerErrors.stockDelta" />
            </DopFormField>
            <label v-else>Số lượng thay đổi <input id="seller-stock-delta" v-model.number="stock.delta" type="number" step="1" required :min="-freeStock(stockProduct)" :aria-invalid="sellerErrors.stockDelta ? 'true' : undefined" :aria-describedby="sellerErrors.stockDelta ? 'seller-err-stock-delta' : undefined" @input="delete sellerErrors.stockDelta" /><small v-if="sellerErrors.stockDelta" id="seller-err-stock-delta" class="seller-error" role="alert">{{ sellerErrors.stockDelta }}</small><small>Số dương để nhập, số âm để giảm tồn khả dụng.</small></label>
            <DopFormField v-if="v1" id="seller-stock-reason" label="Lý do" :error="sellerErrors.stockReason" error-id="seller-err-stock-reason" :state="saving?'pending':'idle'" v-slot="{attrs}">
              <input v-bind="attrs" v-model.trim="stock.reason" required maxlength="180" @input="delete sellerErrors.stockReason" />
            </DopFormField>
            <label v-else>Lý do <input id="seller-stock-reason" v-model.trim="stock.reason" required maxlength="180" :aria-invalid="sellerErrors.stockReason ? 'true' : undefined" :aria-describedby="sellerErrors.stockReason ? 'seller-err-stock-reason' : undefined" @input="delete sellerErrors.stockReason" /><small v-if="sellerErrors.stockReason" id="seller-err-stock-reason" class="seller-error" role="alert">{{ sellerErrors.stockReason }}</small></label>
            <div class="seller-controls seller-wide"><DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" type="submit" :label="saving?'Đang cập nhật…':'Xác nhận cập nhật tồn'" :reserve-labels="reserveStockSaveLabels" :phase="saving?'pending':'idle'"/><button v-else class="purchase-btn purchase-btn-primary" type="submit">Xác nhận cập nhật tồn</button><button v-if="!desktop" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
          </fieldset>
        </form>
      </component>
      <SellerProductList :desktop-stock-action="desktop" :items="filteredProducts" :has-products="Boolean(data.products?.length)"
        :busy="loading || saving || needsRefresh" :editing="Boolean(productDraft)" :free-stock="freeStock"
        :photo="productPhotoUrl" :uploading-id="v1?imageUploadTarget:null" @edit="openProduct" @stock="openStock" @photo="selectImage" />
    </section>

    <section v-else-if="tab === 'statistics'" class="purchase-panel seller-panel seller-statistics" aria-labelledby="seller-stat-title" :aria-busy="statsBusy">
      <div class="seller-heading">
        <DopTaskHeading v-if="v1" id="seller-stat-title" :icon="BarChart3" title="Thống kê của quầy" /><h2 v-else id="seller-stat-title">Thống kê của quầy</h2>
        <p>Tiền hàng đã giao, sau giảm giá, không gồm phí giao.</p>
      </div>
      <div class="seller-controls" role="group" aria-label="Kỳ thống kê">
        <button type="button" class="purchase-btn purchase-btn-outline" v-for="option in sellerReportPeriods" :key="option.id" :aria-pressed="statsPeriod === option.id" @click="statsPeriod = option.id">{{ option.label }}</button>
      </div>
      <p v-if="statsBusy" role="status">Đang tải thống kê…</p>
      <template v-if="statsError">
        <p class="seller-error" role="alert">{{ statsError }}</p>
        <button type="button" class="purchase-btn purchase-btn-outline" :disabled="statsBusy" @click="loadStats()">Thử lại</button>
      </template>
      <template v-if="statsReport && !statsError">
        <p>{{ rangeLabel(statsReport.from, statsReport.to) }}</p>
        <dl class="seller-stat-metrics">
          <div><dt>Doanh thu tiền hàng</dt><dd>{{ sellerVnd(statsReport.totals.netMerchandiseRevenue) }}</dd></div>
          <div><dt>Phần đơn đã giao</dt><dd>{{ sellerCount(statsReport.totals.completedOrders) }}</dd></div>
          <div><dt>Đơn vị lẻ đã giao</dt><dd>{{ sellerCount(statsReport.totals.baseUnits) }}</dd></div>
        </dl>
        <DopTaskHeading v-if="v1" level="h3" :icon="Package" title="Đã giao theo sản phẩm" /><h3 v-else>Đã giao theo sản phẩm</h3>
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
        <div><DopTaskHeading v-if="v1" :icon="Ticket" title="Voucher của quầy" /><h2 v-else>Voucher của quầy</h2><p class="seller-header-note">Chỉ áp dụng cho món của gian hàng.</p></div>
        <button type="button" class="purchase-btn purchase-btn-primary" :disabled="loading || saving || needsRefresh" @click="editVoucher()">Tạo voucher</button>
      </header>
      <form v-if="voucherDraft" class="seller-editor" novalidate @submit.prevent="submitVoucher">
        <DopTaskHeading v-if="v1" level="h3" :icon="Ticket" :title="voucherDraft.id ? 'Sửa voucher' : 'Voucher mới'" /><h3 v-else>{{ voucherDraft.id ? 'Sửa voucher' : 'Voucher mới' }}</h3>
        <fieldset class="seller-fields" :disabled="loading || saving || (!v1 && needsRefresh)">
          <DopTextField v-if="v1" id="seller-voucher-code" label="Mã voucher" :error="sellerErrors.voucherCode" error-id="seller-err-voucher-code" :state="saving?'pending':voucherDraft.id?'readonly':'idle'" v-model="voucherDraft.code" :maxlength="32" required @change="delete sellerErrors.voucherCode" autocapitalize="none" :spellcheck="false" @blur="voucherDraft.code=voucherDraft.code.trim()" />
          <label v-else>Mã voucher <input id="seller-voucher-code" v-model.trim="voucherDraft.code" required :readonly="Boolean(voucherDraft.id)" maxlength="32" :aria-invalid="sellerErrors.voucherCode ? 'true' : undefined" :aria-describedby="sellerErrors.voucherCode ? 'seller-err-voucher-code' : undefined" @input="delete sellerErrors.voucherCode" /><small v-if="sellerErrors.voucherCode" id="seller-err-voucher-code" class="seller-error" role="alert">{{ sellerErrors.voucherCode }}</small></label>
          <DopSelect :class="{'dop-form-select':v1}" label="Kiểu giảm" :model-value="voucherDraft.kind" size="lg" :disabled="loading || saving || (!v1 && needsRefresh)"
            :options="voucherKindOptions" @change="voucherDraft.kind=$event as 'fixed' | 'percent'" />
          <DopFormField v-if="v1" id="seller-voucher-value" required label="Giá trị giảm" :error="sellerErrors.voucherValue" error-id="seller-err-voucher-value" :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model.number="voucherDraft.value" type="number" min="1" :max="voucherDraft.kind === 'percent' ? 100 : undefined" step="1" required @input="delete sellerErrors.voucherValue" />
          </DopFormField>
          <label v-else>Giá trị giảm <input id="seller-voucher-value" v-model.number="voucherDraft.value" type="number" min="1" :max="voucherDraft.kind === 'percent' ? 100 : undefined" step="1" required :aria-invalid="sellerErrors.voucherValue ? 'true' : undefined" :aria-describedby="sellerErrors.voucherValue ? 'seller-err-voucher-value' : undefined" @input="delete sellerErrors.voucherValue" /><small v-if="sellerErrors.voucherValue" id="seller-err-voucher-value" class="seller-error" role="alert">{{ sellerErrors.voucherValue }}</small></label>
          <DopFormField v-if="v1" id="seller-voucher-min" required label="Đơn tối thiểu tại quầy (đ)" :error="sellerErrors.voucherMin" error-id="seller-err-voucher-min" :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model.number="voucherDraft.minimum" type="number" min="0" step="1" required @input="delete sellerErrors.voucherMin" />
          </DopFormField>
          <label v-else>Đơn tối thiểu tại quầy (đ) <input id="seller-voucher-min" v-model.number="voucherDraft.minimum" type="number" min="0" step="1" required :aria-invalid="sellerErrors.voucherMin ? 'true' : undefined" :aria-describedby="sellerErrors.voucherMin ? 'seller-err-voucher-min' : undefined" @input="delete sellerErrors.voucherMin" /><small v-if="sellerErrors.voucherMin" id="seller-err-voucher-min" class="seller-error" role="alert">{{ sellerErrors.voucherMin }}</small></label>
          <DopFormField v-if="v1" id="seller-voucher-limit" required label="Giới hạn lượt" :error="sellerErrors.voucherLimit" error-id="seller-err-voucher-limit" hint="0 = không giới hạn." preserve-hint-on-error :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model.number="voucherDraft.quantityLimit" type="number" min="0" step="1" required @input="delete sellerErrors.voucherLimit" />
          </DopFormField>
          <label v-else>Giới hạn lượt <input id="seller-voucher-limit" v-model.number="voucherDraft.quantityLimit" type="number" min="0" step="1" required :aria-invalid="sellerErrors.voucherLimit ? 'true' : undefined" :aria-describedby="sellerErrors.voucherLimit ? 'seller-err-voucher-limit' : undefined" @input="delete sellerErrors.voucherLimit" /><small v-if="sellerErrors.voucherLimit" id="seller-err-voucher-limit" class="seller-error" role="alert">{{ sellerErrors.voucherLimit }}</small><small>0 = không giới hạn.</small></label>
          <DopFormField v-if="v1" id="seller-voucher-account-limit" label="Lượt mỗi tài khoản" :error="sellerErrors.voucherAccountLimit" hint="Mặc định 1, 0 = không giới hạn." preserve-hint-on-error :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model.number="voucherDraft.accountLimit" type="number" min="0" max="1000000" step="1" @input="delete sellerErrors.voucherAccountLimit" />
          </DopFormField>
          <label v-else>Lượt mỗi tài khoản <input v-model.number="voucherDraft.accountLimit" type="number" min="0" step="1" /><small>Mặc định 1, 0 = không giới hạn.</small></label>
          <label class="seller-check"><input v-model="voucherDraft.active" type="checkbox" /> Bật voucher</label>
          <DopFormField v-if="v1" id="seller-voucher-starts" label="Bắt đầu (giờ Việt Nam)" :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model="voucherDraft.startsAt" type="datetime-local" @input="delete sellerErrors.voucherEndsAt" />
          </DopFormField>
          <label v-else>Bắt đầu (giờ Việt Nam) <input v-model="voucherDraft.startsAt" type="datetime-local" @input="delete sellerErrors.voucherEndsAt" /></label>
          <DopFormField v-if="v1" id="seller-voucher-ends" label="Kết thúc (giờ Việt Nam)" :error="sellerErrors.voucherEndsAt" error-id="seller-err-voucher-ends" :state="saving?'pending':'idle'" v-slot="{attrs}">
            <input v-bind="attrs" v-model="voucherDraft.endsAt" type="datetime-local" @input="delete sellerErrors.voucherEndsAt" />
          </DopFormField>
          <label v-else>Kết thúc (giờ Việt Nam) <input id="seller-voucher-ends" v-model="voucherDraft.endsAt" type="datetime-local" :aria-invalid="sellerErrors.voucherEndsAt ? 'true' : undefined" :aria-describedby="sellerErrors.voucherEndsAt ? 'seller-err-voucher-ends' : undefined" @input="delete sellerErrors.voucherEndsAt" /><small v-if="sellerErrors.voucherEndsAt" id="seller-err-voucher-ends" class="seller-error" role="alert">{{ sellerErrors.voucherEndsAt }}</small></label>
          <div class="seller-controls seller-wide" :class="{'seller-primary-actions':v1}"><button v-if="v1" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button><DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-primary" type="submit" :disabled="loading||saving||needsRefresh" :label="saving?'Đang lưu…':'Lưu voucher'" :reserve-labels="reserveVoucherSaveLabels" :phase="saving?'pending':'idle'"/><button v-else class="purchase-btn purchase-btn-primary" type="submit">Lưu voucher</button><button v-if="!v1" type="button" class="purchase-btn purchase-btn-outline" @click="requestCloseDraft">Đóng</button></div>
        </fieldset>
      </form>
      <EmptyState v-if="v1 && !data.vouchers?.length && !voucherDraft" compact icon="voucher" message="Quầy chưa có voucher." />
      <p v-else-if="!data.vouchers?.length && !voucherDraft" class="seller-empty">Quầy chưa có voucher.</p>
      <SellerVoucherList :items="data.vouchers ?? emptyVouchers" :busy="loading || saving || needsRefresh"
        :usage-failed="voucherUsageFailed" :usage-busy="voucherUsageBusy" @retry-usage="refreshVoucherUsage(true)" @edit="editVoucher" />
    </section>

    <section v-else class="purchase-panel seller-panel">
      <header class="seller-heading seller-head-row">
        <div><DopTaskHeading v-if="v1" :icon="ShoppingBag" title="Đơn của quầy" /><h2 v-else>Đơn của quầy</h2><p v-if="queue" role="status">{{ queue.pending }} chờ xác nhận</p><p v-if="queue && queue.open > 100">Hiện 100 đơn cần xử lý cũ nhất trước.</p></div>
        <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline seller-mobile-icon-action" variant="outline" icon="refresh" aria-label="Làm mới" title="Làm mới"
          :label="refreshOrigin==='orders'?'Đang làm mới…':'Làm mới'" :reserve-labels="reserveOrderRefreshLabels" mobile-icon-only :phase="refreshOrigin==='orders'?'checking':'idle'" :disabled="loading||saving" @click="manualRefresh('orders')"/>
        <button v-else type="button" class="purchase-btn purchase-btn-outline seller-mobile-icon-action" aria-label="Làm mới" title="Làm mới" :disabled="loading || saving" @click="load()"><RefreshCw :size="18" aria-hidden="true" /><span>Làm mới</span></button>
      </header>
      <div class="seller-order-switch" role="group" aria-label="Nhóm đơn hàng">
        <button class="seller-use-button" type="button" :aria-pressed="orderPane === 'open'" :disabled="saving" @click="selectOrderPane('open')">
          Cần xử lý<span v-if="queue"> · {{ queue.open }}</span>
        </button>
        <button class="seller-use-button" type="button" :aria-pressed="orderPane === 'history'" :disabled="saving" @click="selectOrderPane('history')">Lịch sử đơn</button>
      </div>
      <template v-for="group in orderGroups" :key="group.kind">
        <DopTaskHeading v-if="v1 && group.kind==='linked'" class="seller-linked-title" level="h3" :icon="ClipboardList" title="Đơn từ thông báo" /><h3 v-else-if="group.kind==='linked'" class="seller-linked-title">Đơn từ thông báo</h3>
        <template v-else-if="group.kind==='history'">
          <div class="seller-history-tools">

          <form class="seller-fields seller-history-search" role="search" aria-label="Tìm trong lịch sử đơn của quầy" @submit.prevent="v1?runHistorySearch():searchHistory()">
            <DopFormField v-if="v1" id="seller-history-search" label="Mã đơn hoặc mã phần đơn" label-class="seller-history-search-label" :state="historyBusy ? 'pending' : 'idle'" v-slot="{ attrs }">
              <input v-bind="attrs" v-model="historySearch" aria-label="Mã đơn hoặc mã phần đơn" placeholder="Tìm mã đơn" type="search" maxlength="80" />
            </DopFormField>
            <label v-else><span class="seller-history-search-label">Mã đơn hoặc mã phần đơn</span><input v-model="historySearch" aria-label="Mã đơn hoặc mã phần đơn" placeholder="Tìm mã đơn" type="search" maxlength="80" /></label>
            <div class="seller-controls">
              <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline seller-mobile-icon-action seller-search-submit" type="submit" variant="outline" icon="search" aria-label="Tìm đơn" title="Tìm đơn"
                :label="historyOrigin==='search'?'Đang tìm…':'Tìm đơn'" :reserve-labels="reserveHistorySearchLabels" mobile-icon-only :phase="historyBusy&&historyOrigin==='search'?'checking':'idle'" :disabled="historyBusy"/>
              <button v-else class="purchase-btn purchase-btn-outline seller-mobile-icon-action" type="submit" aria-label="Tìm đơn" title="Tìm đơn" :disabled="historyBusy"><Search :size="18" aria-hidden="true" /><span>Tìm đơn</span></button>
              <DopAsyncButton v-if="v1&&(historyQuery||historySearch||historyOrigin==='clear')" class="purchase-btn purchase-btn-outline seller-mobile-icon-action" variant="outline" icon="none" aria-label="Xóa tìm kiếm" title="Xóa tìm kiếm"
                :label="historyOrigin==='clear'?'Đang tải…':'Xóa tìm kiếm'" :reserve-labels="reserveHistoryClearLabels" mobile-icon-only :phase="historyBusy&&historyOrigin==='clear'?'checking':'idle'" :disabled="historyBusy" @click="runHistorySearch(true)"><template #icon><X :size="18" aria-hidden="true"/></template></DopAsyncButton>
              <button class="purchase-btn purchase-btn-outline seller-mobile-icon-action" v-else-if="!v1&&(historyQuery || historySearch)" type="button" aria-label="Xóa tìm kiếm" title="Xóa tìm kiếm" :disabled="historyBusy" @click="searchHistory(true)"><X :size="18" aria-hidden="true" /><span>Xóa tìm kiếm</span></button>
            </div>
          </form>
          </div>
          <p v-if="historyBusy" role="status">Đang tải lịch sử…</p>
          <p v-if="historyError||(v1&&historyOrigin==='retry')" :role="historyError?'alert':'status'">{{ historyError }}
            <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh" :label="historyOrigin==='retry'?'Đang tải…':'Thử lại'" :reserve-labels="reserveHistoryRetryLabels" :phase="historyOrigin==='retry'?'checking':'retry'" @click="runHistoryRead('retry')"/>
            <button v-else class="purchase-btn purchase-btn-outline" type="button" @click="loadHistory()">Thử lại</button></p>
          <p v-if="history && !historyBusy && !historyError" role="status">{{ history.total }} đơn đã kết thúc</p>
        </template>
        <EmptyState v-if="v1 && !group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (group.kind==='history' && history && !historyBusy && !historyError))"
          compact icon="cart" :message="group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.'" />
        <p v-else-if="!group.rows.length && !loading && !needsRefresh && (group.kind==='open' || (group.kind==='history' && history && !historyBusy && !historyError))"
          class="seller-empty">{{ group.kind==='open' ? 'Không có đơn cần xử lý.' : historyQuery ? 'Không tìm thấy đơn phù hợp.' : 'Chưa có đơn đã kết thúc.' }}</p>
        <ol class="seller-list seller-orders" :aria-label="group.kind==='linked' ? 'Đơn từ thông báo' : group.kind==='history' ? 'Kết quả lịch sử đơn' : 'Đơn cần xử lý'">
        <li v-for="order in group.rows" :key="order.id" :id="'seller-part-'+order.id"
          :aria-current="focusedOrderId === order.id ? 'true' : undefined" :tabindex="focusedOrderId === order.id ? -1 : undefined" class="seller-row">
          <div class="seller-head-row">
            <div><strong>Đơn {{ order.orderId }}</strong><small v-if="focusedOrderId === order.id" class="seller-order-link">Đơn từ thông báo</small><p>{{ sellerDate(order.createdAt) }} · <span :class="v1?'seller-order-status':undefined" :data-status="v1?order.status:undefined">{{ sellerStatus[order.status] || order.status }}</span></p></div>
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
          <div v-if="!v1 && orderAction?.order.id === order.id" class="seller-editor">
            <h3 id="seller-order-review" tabindex="-1">Xác nhận: {{ sellerOrderActions[order.status]?.[orderAction.status] }}</h3>
            <p v-if="orderAction.status === 'cancelled'">Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.</p>
            <p v-else-if="orderAction.status === 'completed'">Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.</p>
            <div class="seller-controls"><button type="button" class="purchase-btn" :class="orderAction.status === 'cancelled' ? ['purchase-btn-danger', { 'seller-confirm-cancel': desktop }] : 'purchase-btn-primary'" :disabled="loading || saving || needsRefresh" @click="saveOrder" :aria-busy="v1&&saving||undefined">{{ v1&&saving?'Đang cập nhật…':orderAction.status === 'cancelled' ? 'Hủy phần đơn' : 'Xác nhận' }}</button><button type="button" class="purchase-btn purchase-btn-outline" :disabled="saving" @click="clearDrafts">Quay lại</button></div>
          </div>
          <div v-else class="seller-controls" :class="{'seller-primary-actions':v1}">
            <button type="button" class="purchase-btn" :class="status === 'cancelled' ? 'purchase-btn-outline' : 'purchase-btn-primary'" v-for="(label,status) in (v1 ? v1SellerOrderActions[order.status] : sellerOrderActions[order.status])" :key="status"
              :disabled="loading || saving || needsRefresh" @click="confirmAction(order,String(status))">{{ label }}</button>
          </div>
          <V1ConfirmationDialog v-if="v1" :open="orderAction?.order.id === order.id"
            :title="'Xác nhận: ' + (sellerOrderActions[orderAction?.order.status ?? order.status]?.[orderAction?.status ?? ''] ?? 'Cập nhật trạng thái đơn')"
            :message="orderAction?.status === 'cancelled' ? 'Hủy phần đơn của quầy và giải phóng hàng đang giữ cho phần đơn này.' : orderAction?.status === 'completed' ? 'Xác nhận chỉ khi khách đã nhận hàng. Tồn thực sẽ giảm theo các món đã giao.' : orderAction?.status === 'shipping' ? 'Phần đơn sẽ chuyển sang Đang giao.' : 'Phần đơn sẽ chuyển sang Đã xác nhận.'"
            :tone="orderAction?.status === 'cancelled' ? 'danger' : 'primary'" :confirm-label="orderAction?.status === 'cancelled' ? 'Hủy phần đơn' : 'Xác nhận'"
            :busy="loading || saving" :can-confirm="!needsRefresh" @confirm="commitOrderAction" @cancel="clearDrafts" />
        </li>
      </ol>
        <nav v-if="group.kind==='history' && history && historyPages>1" class="seller-controls" aria-label="Phân trang lịch sử đơn">
          <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="none" :label="historyOrigin==='prev'?'Đang tải…':'Trang trước'" :reserve-labels="reserveHistoryPrevLabels" :phase="historyBusy&&historyOrigin==='prev'?'checking':'idle'" :disabled="historyBusy||history.page<=1" @click="runHistoryRead('prev',history.page-1)"/>
          <button v-else class="purchase-btn purchase-btn-outline" type="button" :disabled="historyBusy || history.page<=1" @click="loadHistory(history.page-1)">Trang trước</button>
          <span>Trang {{ history.page }} / {{ historyPages }}</span>
          <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="none" :label="historyOrigin==='next'?'Đang tải…':'Trang sau'" :reserve-labels="reserveHistoryNextLabels" :phase="historyBusy&&historyOrigin==='next'?'checking':'idle'" :disabled="historyBusy||history.page>=historyPages" @click="runHistoryRead('next',history.page+1)"/>
          <button v-else class="purchase-btn purchase-btn-outline" type="button" :disabled="historyBusy || history.page>=historyPages" @click="loadHistory(history.page+1)">Trang sau</button>
        </nav>
      </template>
    </section>
  </template>
</div>
      </div>
    </div>
  </main>
</template>
