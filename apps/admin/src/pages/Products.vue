<script setup lang="ts">
import { ArrowLeft, Image as ImageIcon, CircleAlert, CircleCheck, Download, FileSpreadsheet, PauseCircle, RotateCcw, Upload } from "@lucide/vue";
import PosButton from "../components/common/PosButton.vue";
import { useConfirmDialog } from "../composables/useConfirmDialog";
import { useDialogFocus } from "../composables/useDialogFocus";
import { focusAdminRowAction, provideHeaderActions } from "../composables/useHeaderActions";
import { ref, computed, nextTick, onMounted, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAdmin } from "../store";
import { AdminRequestError, staff } from "../auth";
import { canVisit } from "../router";
import { stockSignals } from "../utils/stockSignals";
import { money, retailPriceFromCost, grossMarginPct } from "../domain";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import PosRightPanel from "../components/common/PosRightPanel.vue";
import PosModalSheet from "../components/common/PosModalSheet.vue";
import PosStockInModal from "../components/common/PosStockInModal.vue";
import PosSelect from "../components/common/PosSelect.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosActGroup from "../components/common/PosActGroup.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import { useAutoFitPageSize } from "../composables/useAutoFitPageSize";
import { useToast } from "../composables/useToast";
import type { AdminProduct } from "../domain";
import { PRODUCT_IMPORT_MAX_BYTES, PRODUCT_IMPORT_MAX_ROWS, PRODUCT_IMPORT_MIME } from "../utils/productImportFormat";
import { downloadProductImportTemplate } from "../utils/productImportTemplate";
import { importStockCell } from "../utils/productSavePayload";
import { resolveAdminProductImageUrl } from "../utils/productImage";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { matchesAdminSearch } from "../utils/adminSearch";
import { baseSaleUnit, stockUnitName } from "../utils/baseSaleUnit";
import type {
  ProductStatusFilter,
  ProductSortMode,
  KpiMetricItem,
} from "../types/admin";

const route = useRoute();
const router = useRouter();
const catalog = useAdmin();
const { showToast } = useToast();
const mayManageProducts = computed(() => ["SUPER_ADMIN", "STORE_MANAGER", "PRODUCT_MANAGER"].includes(staff.value?.role ?? ""));
const mayReceiveStock = computed(() => canVisit("/receipts"));

const searchQuery = useAdminHeaderSearch();
const categoryFilter = ref<string>("all");
const storeFilter = ref<string>(typeof route.query.store === "string" && route.query.store.trim() ? route.query.store.trim() : "all");
watch(() => route.query.store, (next) => {
  const normalized = typeof next === "string" && next.trim() ? next.trim() : "all";
  if (storeFilter.value !== normalized) {
    storeFilter.value = normalized;
    currentPage.value = 1;
  }
});
const statusFilter = ref<ProductStatusFilter | "archived" | "unavailable">("all");
const sortMode = ref<ProductSortMode>("urgent_first");
const currentPage = ref<number>(1);
const catalogCardRef = ref<HTMLElement | null>(null);
const { pageSize, isAutoFit, setManualPageSize, enableAutoFit } =
  useAutoFitPageSize(catalogCardRef, 5);
const PRODUCT_PAGE_SIZE_KEY = "dop-admin-products-page-size";
const MANUAL_PAGE_SIZES = [5, 8, 12];
const mobileFiltersOpen = ref(false);
const filtersActive = computed(() => !!searchQuery.value.trim() || categoryFilter.value !== "all"
  || storeFilter.value !== "all" || statusFilter.value !== "all" || sortMode.value !== "urgent_first");
const loadError = ref("");
const lastLoadedAt = ref<Date>();
const hasCatalogSnapshot = computed(() => !!lastLoadedAt.value || catalog.products.length > 0);
const lastLoadedTime = computed(() =>
  lastLoadedAt.value ? new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
  }).format(lastLoadedAt.value) : "",
);
const categoryNames = computed(() => new Map(catalog.categories.map(({ id, name }) => [id, name])));
function categoryName(key: string) {
  return categoryNames.value.get(key) ?? "Danh mục chưa xác định";
}
const partnerStoreNames = computed(() => new Map(catalog.partnerStores.map(({ id, name }) => [id, name])));
function partnerStoreName(id?: string | null, fallbackName?: string | null) {
  if (!id) return "";
  return partnerStoreNames.value.get(id) ?? fallbackName ?? id;
}
const selectablePartnerStores = computed(() =>
  catalog.partnerStores.filter((st) => !st.selfManaged && (st.status === "ACTIVE" || st.status === "PAUSED" || st.id === draft.value?.partnerStoreId)),
);
const baseUnit = stockUnitName;
const basePrice = (product: AdminProduct) => baseSaleUnit(product)?.price ?? null;
function formatBasePrice(product: AdminProduct) {
  const price = basePrice(product);
  return price === null ? "Chưa xác định" : formatVnd(price);
}
function draftUnits(product: AdminProduct) {
  const base = baseSaleUnit(product);
  const units = product.units?.filter(unit => unit !== base).map(unit => ({ ...unit })) ?? [];
  // If the SKU was configured with packs only, require a price for a real base unit
  // rather than saving any pack price as the per-stock-unit price.
  return [base ? { ...base, isDefault: base.isDefault ?? units.length === 0, sortOrder: base.sortOrder ?? 0 }
    : { name: product.baseUnit ?? "", multiplier: 1, price: NaN, isDefault: units.length === 0, sortOrder: 0 }, ...units];
}

// Browser validation bubbles are English by default; keep the form in Vietnamese.
function vietnameseInvalid(event: Event) {
  const field = event.target as HTMLInputElement | HTMLSelectElement | null;
  if (!field?.validity) return;
  const v = field.validity;
  field.setCustomValidity(
    v.valueMissing ? (field instanceof HTMLSelectElement ? "Vui lòng chọn một mục." : "Vui lòng nhập thông tin này.")
    : v.rangeUnderflow || v.rangeOverflow ? "Giá trị nằm ngoài khoảng cho phép."
    : v.stepMismatch || v.badInput ? "Vui lòng nhập số nguyên hợp lệ."
    : v.tooLong ? "Nội dung quá dài." : "Giá trị chưa hợp lệ.",
  );
}
function clearInvalid(event: Event) {
  (event.target as HTMLInputElement | null)?.setCustomValidity?.("");
}
// An emptied number input yields "" – treat it as "no markdown".
function cleanOldPrice(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "number" ? value : Number(value);
}
const draft = ref<AdminProduct | null>(null);
const baseOldPrice = computed<number | "">({
  get: () => draft.value?.units?.find((unit) => unit.multiplier === 1)?.oldPrice ?? "",
  set: (value) => {
    const base = draft.value?.units?.find((unit) => unit.multiplier === 1);
    if (base) base.oldPrice = cleanOldPrice(value);
  },
});
const editingId = ref<string | null>(null);
let initialUnitSignature = "";
const unitSignature = (units: NonNullable<AdminProduct["units"]>) => JSON.stringify(units.map(({ name, multiplier, price, oldPrice, isDefault }) => [name.trim(), multiplier, price, oldPrice ?? null, !!isDefault]));
const rightPanelOpen = ref(false);
const rightPanelMode = ref<"detail" | "form">("detail");
const productDetailView = ref<HTMLElement | null>(null);
const productFormView = ref<HTMLElement | null>(null);
// Switching modes unmounts the button that opened the new view. Keep
// focus inside the shared drawer so its Escape/Tab handling still works.
watch(rightPanelMode, (mode) => {
  if (!rightPanelOpen.value) return;
  const view = mode === "form" ? productFormView.value : productDetailView.value;
  view?.closest(".pos-panel-body")?.scrollTo({ top: 0 });
  view?.focus({ preventScroll: true });
}, { flush: "post" });
const rightPanelProduct = ref<AdminProduct | null>(null);
const detailStock = computed(() => rightPanelProduct.value ? stockSignals(rightPanelProduct.value) : null);
const xlsxModalOpen = ref(false);
const xlsxFile = ref<File | null>(null);
let xlsxFileHash = "";
const xlsxPreview = ref<ImportRow[]>([]);
const xlsxPanel = ref<HTMLElement | null>(null);
const xlsxInput = ref<HTMLInputElement | null>(null);
const xlsxError = ref("");
const readingWorkbook = ref(false);
const xlsxReadyCount = computed(() => xlsxPreview.value.filter((row) => !row.errors.length).length);

const imageInput = ref<HTMLInputElement | null>(null);
const pendingImageFile = ref<File | null>(null);
const clearImageRequested = ref(false);
const imageBusy = ref(false);
const imageUploadError = ref(false);
const imageName = ref("");
const {
  confirmOpen,
  confirmTitle,
  confirmMessage,
  confirmTone,
  askConfirm,
  finishConfirm,
} = useConfirmDialog();
async function chooseImage(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const current = draft.value;
  input.value = "";
  if (!file || !current || imageBusy.value) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    error.value = "Chọn ảnh JPG, PNG hoặc WebP dưới 10 MB.";
    return;
  }
  imageBusy.value = true;
  imageUploadError.value = false;
  error.value = "";
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Không thể xử lý ảnh");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(value => value ? resolve(value) : reject(Error("Không thể mã hóa ảnh")), "image/webp", 0.82)
      );
      if (blob.size > 5 * 1024 * 1024) throw Error("Ảnh vượt quá giới hạn 5 MB.");
      if (draft.value === current) {
        if (current.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(current.imagePreviewUrl);
        current.imagePreviewUrl = URL.createObjectURL(blob);
        pendingImageFile.value = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
        clearImageRequested.value = false;
        imageName.value = file.name;
      }
    } finally { bitmap.close(); }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Không đọc được ảnh";
  } finally { imageBusy.value = false; }
}
function clearImage() {
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  if (draft.value) {
    draft.value.imagePreviewUrl = undefined;
    draft.value.imagePath = null;
  }
  pendingImageFile.value = null;
  clearImageRequested.value = true;
  imageName.value = "";
}
const error = ref("");
const loading = ref(false);

const urgentCount = computed(() => catalog.products.filter(p => stockSignals(p).needsRestock).length);
const unavailableCount = computed(() => catalog.products.filter(p => stockSignals(p).saleState === "unavailable").length);
const kpiItems = computed<KpiMetricItem[]>(() => [
  { id: "all", code: "Danh mục", tag: "SKU", label: "Mã đang mở bán",
    value: `${catalog.products.filter(p => p.active).length}`, delta: "", deltaTone: "sky", tone: "neon", hint: "Xem danh sách ›" },
  { id: "urgent", code: "Tồn vật lý", tag: "Cần nhập", label: "Mã dưới định mức",
    value: `${urgentCount.value}`, delta: "", deltaTone: "warn", tone: "amber", hint: "Lọc theo định mức ›" },
  { id: "unavailable", code: "Khả dụng", tag: "Mở bán", label: "Mã không còn hàng để bán",
    value: `${unavailableCount.value}`, delta: "", deltaTone: "coral", tone: "coral", hint: "Lọc hết khả dụng ›" },
]);

const filteredProducts = computed<AdminProduct[]>(() => {
  const list = catalog.products.filter((p) => {
    if (statusFilter.value === "archived" ? p.active : !p.active) return false;
    const matchSearch = matchesAdminSearch(
      searchQuery.value,
      p.id,
      p.sku,
      p.name,
      p.category,
      categoryNames.value.get(p.category),
      p.brand,
      p.origin,
      p.partnerStoreId,
      partnerStoreName(p.partnerStoreId, p.partnerStore?.name),
    );
    const matchCat =
      categoryFilter.value === "all" || p.category === categoryFilter.value;
    const matchStore =
      storeFilter.value === "all"
        ? true
        : storeFilter.value === "dop_direct"
          ? !p.partnerStoreId
          : storeFilter.value === "partner_all"
            ? !!p.partnerStoreId
            : p.partnerStoreId === storeFilter.value;

    let matchStatus = true;
    if (statusFilter.value === "urgent") matchStatus = stockSignals(p).needsRestock;
    else if (statusFilter.value === "low")
      matchStatus = p.stock > 0 && p.stock < p.target;
    else if (statusFilter.value === "out") matchStatus = p.stock === 0;
    else if (statusFilter.value === "unavailable") matchStatus = stockSignals(p).saleState === "unavailable";
    else if (statusFilter.value === "active") matchStatus = stockSignals(p).saleState === "available";

    return matchSearch && matchCat && matchStore && matchStatus;
  });

  return [...list].sort((a, b) => {
    if (sortMode.value === "urgent_first") {
      const sigA = stockSignals(a);
      const sigB = stockSignals(b);
      const scoreA = sigA.saleState === "unavailable" ? 2 : sigA.needsRestock ? 1 : 0;
      const scoreB = sigB.saleState === "unavailable" ? 2 : sigB.needsRestock ? 1 : 0;
      if (scoreA !== scoreB) return scoreB - scoreA;
      return sigA.available - sigB.available || sigA.physical - sigB.physical;
    }
    if (sortMode.value === "stock_asc") return a.stock - b.stock;
    if (sortMode.value === "price_desc") return (basePrice(b) ?? -1) - (basePrice(a) ?? -1);
    if (sortMode.value === "name_asc")
      return a.name.localeCompare(b.name, "vi");
    return 0;
  });
});
watch(searchQuery, () => { currentPage.value = 1; });

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredProducts.value.length / pageSize.value)),
);
const visiblePage = computed(() => Math.min(currentPage.value, totalPages.value));
const pageStart = computed(() => (visiblePage.value - 1) * pageSize.value);
const pagedProducts = computed(() =>
  filteredProducts.value.slice(pageStart.value, pageStart.value + pageSize.value),
);
watch(totalPages, () => { currentPage.value = visiblePage.value; });
const pageSizeOptions = computed(() => [
  { label: isAutoFit.value ? `Tự vừa màn hình · ${pageSize.value} SKU` : "Tự vừa màn hình", value: "auto" },
  ...MANUAL_PAGE_SIZES.map((size) => ({ label: `${size} SKU`, value: String(size) })),
]);
const pageSizeModel = computed(() => isAutoFit.value ? "auto" : String(pageSize.value));

function formatVnd(amount: number): string {
  return money(amount);
}

function getStockMeta(p: AdminProduct) {
  const { physical, target, available, shortage } = stockSignals(p);
  return { stock: physical, target, available, suggestAdd: shortage };
}

function getProductImageSrc(p: { imagePreviewUrl?: string; imagePath?: string | null }): string {
  if (p.imagePreviewUrl?.startsWith("blob:")) return p.imagePreviewUrl;
  return resolveAdminProductImageUrl(p.imagePath);
}

async function save() {
  if (
    !mayManageProducts.value ||
    !draft.value ||
    loading.value ||
    importing.value ||
    imageBusy.value ||
    confirmOpen.value
  )
    return;
  const normalizedUnits = (
    draft.value.units?.length
      ? draft.value.units
      : [
          {
            name: draft.value.unit?.trim() || "đơn vị",
            multiplier: 1,
            price: draft.value.price,
            isDefault: true,
            sortOrder: 0,
          },
        ]
  ).map((unit, idx) => ({
    ...unit,
    name: unit.name.trim(),
    oldPrice: cleanOldPrice(unit.oldPrice),
    sortOrder: idx,
  }));
  const baseUnit = normalizedUnits.find((unit) => unit.multiplier === 1);
  const unitNames = new Set(normalizedUnits.map((u) => u.name.toLowerCase()));
  if (
    !baseUnit ||
    !baseUnit.name ||
    unitNames.size !== normalizedUnits.length ||
    normalizedUnits.some(
      (unit) =>
        !unit.name ||
        !Number.isSafeInteger(unit.multiplier) ||
        unit.multiplier < 1 ||
        !Number.isSafeInteger(unit.price) ||
        unit.price < 0,
    )
  ) {
    error.value =
      "Mỗi sản phẩm cần đơn vị cơ sở (hệ số 1) và các đơn vị có tên không trùng, hệ số quy đổi >= 1, giá hợp lệ.";
    return;
  }
  const badMarkdown = normalizedUnits.find(
    (unit) => Number.isNaN(unit.oldPrice) || (unit.oldPrice !== null && (!Number.isSafeInteger(unit.oldPrice) || unit.oldPrice <= unit.price)),
  );
  if (badMarkdown) {
    error.value = `Giá gốc của "${badMarkdown.name}" phải là số nguyên cao hơn giá bán. Để trống nếu không giảm giá.`;
    return;
  }
  const payload = {
    ...draft.value,
    id: draft.value.id.trim(),
    name: draft.value.name.trim(),
    active: draft.value.selling,
    unit: baseUnit.name,
    price: baseUnit.price,
    oldPrice: baseUnit.oldPrice,
    units: normalizedUnits,
  };
  if (
    !payload.name ||
    !catalog.categories.some((c) => c.id === payload.category) ||
    !Number.isSafeInteger(payload.price) ||
    payload.price < 0 ||
    !Number.isSafeInteger(payload.costPrice ?? 0) ||
    (payload.costPrice ?? 0) < 0
  ) {
    error.value = "Kiểm tra tên, danh mục, giá bán và giá vốn.";
    return;
  }
  if (
    editingId.value === null &&
    (!Number.isInteger(payload.stock) ||
      payload.stock < 0 ||
      payload.stock > 1000000)
  ) {
    error.value =
      "Số lượng tồn kho ban đầu phải là số nguyên từ 0 đến 1.000.000.";
    return;
  }
  if (editingId.value !== null && payload.id !== editingId.value) {
    error.value = "SKU chỉnh sửa không hợp lệ.";
    return;
  }
  if (
    !Number.isInteger(payload.target) ||
    payload.target < 1 ||
    payload.target > 1000000
  ) {
    error.value = "Định mức tồn phải từ 1 đến 1.000.000.";
    return;
  }
  const normalized = normalizeName(draft.value.name);
  const similar = catalog.products.find(
    (p) => p.id !== draft.value!.id && normalizeName(p.name) === normalized,
  );
  if (
    similar &&
    !(await askConfirm(
      "Xác nhận sản phẩm trùng tên",
      `Đã có sản phẩm "${similar.name}" (SKU ${similar.id}). Bạn xác nhận vẫn tạo/cập nhật SKU khác?`,
      "amber",
    ))
  )
    return;
  if (loading.value || importing.value) return;
  loading.value = true;
  error.value = "";
  try {
    await catalog.save(
      editingId.value === null ? { ...payload, id: "", sku: "" } : payload,
      editingId.value === null ? "create" : "update",
      pendingImageFile.value,
      clearImageRequested.value,
      editingId.value !== null && initialUnitSignature === unitSignature(normalizedUnits)
        ? { saleUnitWrite: "preserve" } : undefined,
    );
    const savedName = payload.name;
    imageUploadError.value = false;
    resetPanel();
    showToast(`Lưu sản phẩm // ${savedName}`, "neon");
  } catch (e) {
    const savedProductId = (e as Error & { savedProductId?: string })?.savedProductId;
    if (savedProductId && draft.value) {
      const wasNewProduct = editingId.value === null;
      editingId.value = savedProductId;
      initialUnitSignature = unitSignature(normalizedUnits);
      imageUploadError.value = true;
      draft.value.id = savedProductId;
      draft.value.sku = savedProductId;
      error.value = wasNewProduct
        ? `Đã tạo sản phẩm ${savedProductId}, nhưng tải ảnh chưa thành công. Hãy lưu lại để thử lần nữa. (${e instanceof Error ? e.message : "Lỗi không xác định"})`
        : `Đã lưu sản phẩm ${savedProductId}, nhưng tải ảnh chưa thành công. Hãy lưu lại để thử lần nữa. (${e instanceof Error ? e.message : "Lỗi không xác định"})`;
    } else {
      error.value = e instanceof Error ? `Lưu sản phẩm thất bại: ${e.message}` : "Lưu sản phẩm không thành công. Vui lòng thử lại.";
    }
  } finally {
    loading.value = false;
  }
}

async function remove(p: AdminProduct) {
  if (!mayManageProducts.value || loading.value || importing.value || confirmOpen.value || !p.active)
    return;
  if (
    !(await askConfirm(
      "Ngừng bán sản phẩm?",
      `"${p.name}" sẽ không còn mở bán. SKU và lịch sử giao dịch vẫn được giữ.`,
      "coral",
    ))
  )
    return;
  loading.value = true;
  error.value = "";
  try {
    await catalog.remove(p.id);
    if (rightPanelProduct.value?.id === p.id || editingId.value === p.id)
      resetPanel();
    currentPage.value = Math.min(currentPage.value, totalPages.value);
    showToast(`Đã ngừng bán // ${p.name}`, "neon");
  } catch (e) {
    error.value = `Không thể ngừng bán "${p.name}": ${e instanceof Error ? e.message : "Lỗi không xác định"}`;
    showToast(error.value, "coral");
  } finally {
    loading.value = false;
  }
}

const stockInModalOpen = ref(false);
const stockInProductId = ref("");
const stockInQuantity = ref(1);

function adjustStock(p: AdminProduct, delta: number) {
  if (!mayReceiveStock.value || !p.active || loading.value || importing.value || confirmOpen.value)
    return;
  const meta = getStockMeta(p);
  const qty = Math.max(1, delta > 0 ? meta.suggestAdd : delta);
  stockInProductId.value = p.id;
  stockInQuantity.value = qty;
  stockInModalOpen.value = true;
}

async function receiveFromDetail(product: AdminProduct) {
  closeRightPanel();
  await nextTick();
  await nextTick(); // Restore focus from the drawer before opening the stock dialog.
  adjustStock(product, getStockMeta(product).suggestAdd);
}

let lastAutoRetailPrice: number | null = null;
watch(
  () => draft.value?.costPrice,
  (nextCost) => {
    if (
      editingId.value === null &&
      draft.value &&
      Number.isSafeInteger(nextCost) &&
      (nextCost ?? 0) > 0 &&
      (draft.value.price === 0 || draft.value.price === lastAutoRetailPrice)
    ) {
      const recommended = retailPriceFromCost(nextCost!);
      draft.value.price = recommended;
      lastAutoRetailPrice = recommended;
    }
  },
);

function applyRecommendedRetailPrice() {
  if (!draft.value || !Number.isSafeInteger(draft.value.costPrice) || (draft.value.costPrice ?? 0) <= 0) return;
  const recommended = retailPriceFromCost(draft.value.costPrice!);
  draft.value.price = recommended;
  lastAutoRetailPrice = recommended;
}

function edit(p?: AdminProduct) {
  if (!mayManageProducts.value) return;
  if (loading.value) return;
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  error.value = "";
  imageUploadError.value = false;
  imageName.value = "";
  pendingImageFile.value = null;
  clearImageRequested.value = false;
  editingId.value = p?.id ?? null;
  lastAutoRetailPrice = null;
  initialUnitSignature = p ? unitSignature(draftUnits(p)) : "";
  draft.value = p
    ? {
        ...p,
        unit: baseSaleUnit(p)?.name ?? p.baseUnit ?? "",
        price: basePrice(p) ?? NaN,
        oldPrice: baseSaleUnit(p)?.oldPrice ?? null,
        units: draftUnits(p),
        sku: p.id,
        selling: p.active,
        partnerStoreId: p.partnerStoreId ?? null,
      }
    : {
        id: "",
        name: "",
        category: "",
        partnerStoreId:
          storeFilter.value !== "all" &&
          storeFilter.value !== "dop_direct" &&
          storeFilter.value !== "partner_all" &&
          selectablePartnerStores.value.some((st) => st.id === storeFilter.value)
            ? storeFilter.value
            : null,
        price: 0,
        stock: 0,
        target: 10,
        selling: true,
        sku: "",
        active: true,
        oldPrice: null,
        desc: "",
        unit: "",
        units: [
          {
            name: "",
            multiplier: 1,
            price: 0,
            isDefault: true,
            sortOrder: 0,
          },
        ],
        brand: "",
        origin: "",
        shelfLife: "",
        calories: "",
        sugar: "",
        sodium: "",
        protein: "",
        badge: "",
      };
  rightPanelMode.value = "form";
  rightPanelProduct.value = p ?? null;
  rightPanelOpen.value = true;
}

function addProductUnit() {
  if (!draft.value) return;
  if (!draft.value.units?.length) {
    draft.value.units = [
      {
        name: draft.value.unit || "đơn vị",
        multiplier: 1,
        price: draft.value.price,
        isDefault: true,
        sortOrder: 0,
      },
    ];
  }
  draft.value.units.push({
    name: "",
    multiplier: 2,
    price: draft.value.price,
    isDefault: false,
    sortOrder: draft.value.units.length,
  });
}

function removeProductUnit(index: number) {
  if (!draft.value?.units) return;
  const target = draft.value.units[index];
  if (!target || target.multiplier === 1) return;
  draft.value.units.splice(index, 1);
}

watch(
  () => draft.value?.unit,
  (name) => {
    const base = draft.value?.units?.find((unit) => unit.multiplier === 1);
    if (base && name !== undefined) base.name = name;
  },
);

watch(
  () => draft.value?.price,
  (price) => {
    const base = draft.value?.units?.find((unit) => unit.multiplier === 1);
    if (base && price !== undefined) base.price = price;
  },
);

function viewDetail(p: AdminProduct, event?: MouseEvent) {
  if (loading.value) return;
  if (event) focusAdminRowAction(event, `product:view:${p.id}`);
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  draft.value = null;
  editingId.value = null;
  error.value = "";
  rightPanelProduct.value = p;
  rightPanelMode.value = "detail";
  rightPanelOpen.value = true;
}

function resetPanel() {
  rightPanelOpen.value = false;
  rightPanelMode.value = "detail";
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  draft.value = null;
  pendingImageFile.value = null;
  clearImageRequested.value = false;
  editingId.value = null;
  rightPanelProduct.value = null;
}
function closeRightPanel() {
  if (!loading.value && !imageBusy.value && !confirmOpen.value) resetPanel();
}

const { rememberTrigger: rememberXlsxTrigger } = useDialogFocus(xlsxModalOpen, xlsxPanel, {
  onClose: closeXlsxModal,
  suspended: () => confirmOpen.value,
});
function openXlsxModal() {
  if (!mayManageProducts.value) return;
  rememberXlsxTrigger(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  xlsxError.value = "";
  importResult.value = null;
  xlsxModalOpen.value = true;
}

async function downloadImportTemplate() {
  try {
    await catalog.load();
    if (!catalog.categories.length)
      throw new Error("Chưa có danh mục để tạo mẫu import");
    downloadProductImportTemplate(catalog.categories);
    showToast("Đã tạo file Excel với danh mục mới nhất", "neon");
  } catch (e) {
    xlsxError.value = e instanceof Error ? e.message : "Không thể tải mẫu import";
  }
}

function closeXlsxModal() {
  if (importing.value || confirmOpen.value) return;
  xlsxModalOpen.value = false;
  xlsxFile.value = null;
  xlsxFileHash = "";
  readingWorkbook.value = false;
  xlsxPreview.value = [];
}

type ImportRow = {
  row: number;
  product: AdminProduct;
  errors: string[];
  warnings: string[];
  action: "create" | "update";
  outcome?: { state: "saved" | "replayed"; id: string } | { state: "failed" | "uncertain"; message: string };
  preserveStock: boolean;
  hasTarget: boolean;
};
const importing = ref(false);
const importResult = ref<{
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  replayed: number;
  pending: number;
} | null>(null);
const canRetryXlsxImport = computed(() => (importResult.value?.pending ?? 0) > 0);
function normalizeName(value: string) {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("vi-VN");
}
async function onXlsxFile(event: Event) {
  if (!mayManageProducts.value || importing.value || confirmOpen.value) return;
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  (event.target as HTMLInputElement).value = "";
  xlsxError.value = "";
  xlsxFile.value = file;
  xlsxFileHash = "";
  xlsxPreview.value = [];
  importResult.value = null;
  readingWorkbook.value = true;
  try {
    if (!/\.xlsx$/i.test(file.name)) throw new Error("Chỉ hỗ trợ tệp Excel .xlsx.");
    if (file.size > PRODUCT_IMPORT_MAX_BYTES)
      throw new Error("Tệp Excel vượt quá 5 MB. Hãy chia thành nhiều tệp nhỏ hơn.");
    const [{ parseProductImportWorkbook, workbookFingerprint }, bytes] = await Promise.all([
      import("../utils/productImportWorkbook"),
      file.arrayBuffer(),
    ]);
    if (xlsxFile.value !== file) return;
    const [header, ...items] = parseProductImportWorkbook(bytes);
    if (!header) throw new Error("Tệp Excel chưa có dữ liệu.");
    if (header.issues.length) throw new Error("Dòng tiêu đề không hợp lệ. " + header.issues.join(" "));
    const headers = header.cells.map((x) => normalizeName(x));
    const col = (...names: string[]) => {
      const matched = headers.flatMap((value, index) => names.includes(value) ? [index] : []);
      if (matched.length > 1) throw new Error("Trùng cột trong tiêu đề: " + names[names.length - 1]);
      return matched[0] ?? -1;
    };
    const idx = {
      id: col("id", "sku", "mã sku"),
      name: col("name", "tên sản phẩm"),
      category: col("category", "danh mục"),
      price: col("price", "giá bán", "giá bán (vnd)"),
      costPrice: col("costprice", "giá vốn", "giá vốn ban đầu (vnd)"),
      stock: col("stock", "số lượng tồn", "tồn kho", "số lượng tồn kho"),
      unit: col("unit", "đơn vị"),
      target: col("target", "định mức tồn"),
      brand: col("brand", "thương hiệu"),
      origin: col("origin", "xuất xứ"),
      desc: col("desc", "description", "mô tả"),
    };
    if (idx.name < 0 || idx.category < 0 || idx.price < 0)
      throw new Error("Thiếu cột bắt buộc: Tên sản phẩm, Danh mục, Giá bán");
    const productRows = items.filter(({ cells }) => idx.id < 0 || cells[idx.id] !== "__EXAMPLE__");
    if (productRows.length > PRODUCT_IMPORT_MAX_ROWS)
      throw new Error("Mỗi tệp chỉ được nhập tối đa 500 dòng sản phẩm.");
    const seen = new Set<string>();
    const names = new Set<string>();
    xlsxPreview.value = productRows
      .map(({ row, cells: v, issues }) => {
        const get = (k: keyof typeof idx) => idx[k] >= 0 ? (v[idx[k]] ?? "") : "";
        const id = get("id"),
          name = get("name"),
          categoryInput = get("category"),
          price = Number(get("price")),
          targetInput = get("target"),
          stockInput = get("stock");
        const existing = id
          ? catalog.products.find((p) => p.id === id)
          : undefined;
        const target =
          targetInput === "" ? (existing?.target ?? 10) : Number(targetInput);
        const { stock, preserveStock } = importStockCell(stockInput, existing);
        const costPrice =
          idx.costPrice >= 0 && get("costPrice") !== ""
            ? Number(get("costPrice"))
            : (existing?.costPrice ?? 0);
        const matchingCategories = catalog.categories.filter(c =>
          normalizeName(c.name) === normalizeName(categoryInput));
        const exactCategory = catalog.categories.find(c => c.id === categoryInput);
        const categoryRecord = exactCategory ?? (matchingCategories.length === 1 ? matchingCategories[0] : undefined);
        const category = categoryRecord?.id ?? categoryInput;
        const errors: string[] = [...issues],
          warnings: string[] = [];
        if (!name || !category) errors.push("Thiếu tên hoặc danh mục");
        if (v.some((value, index) => value && !headers[index])) errors.push("Có dữ liệu trong cột không có tiêu đề.");
        if (name.length > 200) errors.push("Tên sản phẩm tối đa 200 ký tự.");
        if (get("desc").length > 5000 || get("brand").length > 500 || get("origin").length > 500)
          errors.push("Mô tả tối đa 5.000 ký tự, thương hiệu và xuất xứ tối đa 500 ký tự.");
        if (get("unit").length > 80) errors.push("Tên đơn vị tối đa 80 ký tự.");
        if (id && !existing)
          errors.push("SKU không tồn tại; để trống SKU để tạo mới");
        if (!get("price") || !Number.isSafeInteger(price) || price < 0 || price > 2147483647)
          errors.push("Giá bán không hợp lệ");
        if (
          idx.costPrice >= 0 &&
          get("costPrice") !== "" &&
          (!Number.isSafeInteger(costPrice) || costPrice < 0 || costPrice > 2147483647)
        )
          errors.push("Giá vốn không hợp lệ");
        if (!Number.isSafeInteger(target) || target < 1 || target > 1000000)
          errors.push("Định mức tồn không hợp lệ");
        if (existing && stockInput.trim())
          errors.push("SKU đã có: để trống tồn kho. Dùng Phiếu nhập hoặc Điều chỉnh tồn để đổi số lượng.");
        else if (!existing && (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000))
          errors.push("Số lượng tồn ban đầu phải là số nguyên từ 0 đến 1.000.000");
        if (category === "combo" || normalizeName(categoryInput) === "combo") {
          errors.push("Combo chỉ quản lý ở màn hình Combo, không nhập qua XLSX sản phẩm.");
        } else if (!exactCategory && matchingCategories.length > 1) {
          errors.push("Tên danh mục bị trùng. Hãy dùng Category ID từ file mẫu.");
        } else if (!categoryRecord) errors.push(
            "Danh mục không tồn tại. Hãy chọn danh mục từ file mẫu mới nhất",
          );
        if (id) {
          if (seen.has(id)) errors.push("SKU bị lặp trong file");
          seen.add(id);
        }
        const sameName = catalog.products.find(
          (p) => normalizeName(p.name) === normalizeName(name) && p.id !== id,
        );
        if (sameName) warnings.push("Tên trùng sản phẩm " + sameName.id);
        const normalizedName = normalizeName(name);
        if (names.has(normalizedName)) warnings.push("Tên lặp trong file");
        names.add(normalizedName);
        if (existing && idx.costPrice >= 0 && get("costPrice") !== "")
          warnings.push(
            "Giá vốn SKU hiện có không cập nhật qua import; hãy dùng phiếu nhập kho để tính lại giá vốn bình quân.",
          );
        if (existing?.units?.length && existing.units.filter(unit => unit.multiplier === 1).length !== 1)
          errors.push("SKU cần đúng một quy cách cơ sở. Hãy kiểm tra trong màn hình Sửa trước khi nhập XLSX.");
        const incomingUnit = get("unit");
        const product: AdminProduct = {
          id,
          name,
          category,
          price,
          costPrice,
          stock,
          target,
          selling: existing?.selling ?? true,
          sku: id,
          active: existing?.active ?? true,
          unit: incomingUnit || undefined,
          brand: get("brand") || undefined,
          origin: get("origin") || undefined,
          desc: get("desc") || undefined,
        };
        return {
          row,
          hasTarget: targetInput !== "",
          product,
          errors,
          warnings,
          action: existing ? "update" : "create",
          preserveStock,
        } as ImportRow;
      });
    xlsxFileHash = workbookFingerprint(bytes);
    if (!xlsxPreview.value.length) xlsxError.value = "Chưa có dòng sản phẩm. Hãy bỏ dòng ví dụ và điền dữ liệu.";
  } catch (e) {
    if (xlsxFile.value === file) xlsxError.value = e instanceof Error ? e.message : "Không đọc được tệp Excel.";
  } finally {
    if (xlsxFile.value === file) readingWorkbook.value = false;
  }
}
async function confirmXlsxImport() {
  if (!mayManageProducts.value || readingWorkbook.value || importing.value || loading.value ||
      confirmOpen.value || importResult.value || !xlsxFileHash) return;
  const ready = xlsxPreview.value.filter(row => !row.errors.length);
  if (!ready.length) return;
  const warnings = ready.filter(row => row.warnings.length).length;
  if (!(await askConfirm(
    "Xác nhận import",
    `Nhập tối đa ${ready.length} dòng (dòng đã lưu sẽ không ghi lại); ${xlsxPreview.value.length - ready.length} dòng lỗi bỏ qua, ${warnings} dòng cảnh báo. Tiếp tục?`,
    warnings ? "amber" : "neon",
  ))) return;
  await runXlsxImport();
}

async function runXlsxImport() {
  if (!mayManageProducts.value || importing.value || loading.value || readingWorkbook.value ||
      confirmOpen.value || !xlsxFileHash) return;
  const ready = xlsxPreview.value.filter(row => !row.errors.length);
  const pendingRows = ready.filter(row => !row.outcome || row.outcome.state === "uncertain");
  if (!pendingRows.length) return;
  const fileHash = xlsxFileHash;
  importing.value = true;
  try {
    for (const row of pendingRows) {
      try {
        const { id, replayed } = await catalog.importProductRow(
          row.product, row.action, fileHash, row.row, row.action === "update" && !row.hasTarget,
        );
        row.outcome = { state: replayed ? "replayed" : "saved", id };
      } catch (e) {
        const message = e instanceof Error ? e.message : "Không nhận được xác nhận lưu.";
        if (e instanceof AdminRequestError && [400, 404, 409, 413, 415, 422].includes(e.status)) {
          row.outcome = { state: "failed", message };
          continue;
        }
        // Unknown outcome, expired session, server busy, or connection lost.
        // Pause before sending later rows. Repeating this row is safe.
        row.outcome = { state: "uncertain", message: e instanceof AdminRequestError && [401, 403].includes(e.status)
          ? "Kiểm tra lại phiên đăng nhập hoặc quyền nhập sản phẩm."
          : "Chưa nhận được phản hồi từ máy chủ." };
        break;
      }
    }
    const result = {
      created: ready.filter(row => row.action === "create" && row.outcome?.state === "saved").length,
      updated: ready.filter(row => row.action === "update" && row.outcome?.state === "saved").length,
      replayed: ready.filter(row => row.outcome?.state === "replayed").length,
      skipped: xlsxPreview.value.length - ready.length,
      failed: ready.filter(row => row.outcome?.state === "failed").length,
      pending: ready.filter(row => !row.outcome || row.outcome.state === "uncertain").length,
    };
    if (!result.pending && (result.created || result.updated || result.replayed)) {
      try {
        await catalog.load();
        lastLoadedAt.value = new Date();
        loadError.value = "";
      } catch {
        loadError.value = "Đã ghi dữ liệu nhập Excel, nhưng chưa tải lại được danh sách. Bấm Làm mới.";
      }
    }
    importResult.value = result;
  } finally {
    importing.value = false;
  }
}
async function refreshProducts(notify = true) {
  if (loading.value) return;
  loading.value = true;
  loadError.value = "";
  try {
    await catalog.load();
    lastLoadedAt.value = new Date();
    currentPage.value = visiblePage.value;
    if (notify) showToast("Đã cập nhật danh sách sản phẩm và danh mục", "neon");
  } catch {
    loadError.value = hasCatalogSnapshot.value
      ? "Không cập nhật được sản phẩm & kho. Danh sách đang hiển thị dữ liệu đã tải trước đó."
      : "Không tải được dữ liệu sản phẩm & kho. Kiểm tra kết nối và thử Làm mới.";
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  searchQuery.value = "";
  categoryFilter.value = "all";
  storeFilter.value = "all";
  statusFilter.value = "all";
  sortMode.value = "urgent_first";
  currentPage.value = 1;
  if (route.query.store !== undefined) {
    void router.replace({ query: { ...route.query, store: undefined } });
  }
}

function handleStoreChange(val: string) {
  storeFilter.value = val;
  currentPage.value = 1;
  const nextStore = val === "all" ? undefined : val;
  if ((route.query.store ?? undefined) !== nextStore) {
    void router.replace({ query: { ...route.query, store: nextStore } });
  }
}

function handleStatusChange(val: string) {
  if (
    val === "all" ||
    val === "urgent" ||
    val === "low" ||
    val === "out" ||
    val === "active" ||
    val === "unavailable" ||
    val === "archived"
  ) {
    statusFilter.value = val;
    currentPage.value = 1;
  }
}

function handleCategoryChange(val: string) {
  categoryFilter.value = val;
  currentPage.value = 1;
}

function handleSortChange(val: string) {
  sortMode.value = val as ProductSortMode;
  currentPage.value = 1;
}

function applyPageSize(value: string) {
  if (value === "auto") enableAutoFit();
  else {
    const size = Number(value);
    if (!MANUAL_PAGE_SIZES.includes(size)) return false;
    setManualPageSize(size);
  }
  return true;
}

function handlePageSizeChange(value: string) {
  if (!applyPageSize(value)) return;
  try { localStorage.setItem(PRODUCT_PAGE_SIZE_KEY, value); } catch { /* Storage may be unavailable. */ }
  currentPage.value = 1;
}

function changePage(dir: number) {
  const next = visiblePage.value + dir;
  if (next >= 1 && next <= totalPages.value) {
    currentPage.value = next;
    const table = catalogCardRef.value?.querySelector<HTMLElement>(".table-wrap");
    if (table) table.scrollTop = 0;
  }
}

onMounted(() => {
  try { applyPageSize(localStorage.getItem(PRODUCT_PAGE_SIZE_KEY) ?? "auto"); }
  catch { /* Keep auto fit when storage is unavailable. */ }
  void refreshProducts(false);
});

const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions([
  { type: "button", label: loading.value ? "Đang tải…" : "↻ Làm mới",
    variant: "filter", disabled: loading.value, onClick: () => { void refreshProducts(); } },
  ...(mayManageProducts.value ? [
    { type: "module" as const, id: "create-product", label: "Thêm sản phẩm", primary: true,
      disabled: loading.value, onClick: () => edit() },
    { type: "module" as const, id: "import-products", label: "Nhập Excel",
      disabled: loading.value || importing.value, onClick: openXlsxModal },
  ] : []),
]));
</script>

<template>
  <div class="pos-products-page">
    <PosSkeleton v-if="loading" :lines="3" :blocks="1" class="pos-fade" />
    <div v-if="loadError && !loading" class="catalog-load-feedback">
      <PosError :message="loadError" :tone="hasCatalogSnapshot ? 'amber' : 'coral'" />
      <span v-if="lastLoadedTime" class="catalog-last-update">Lần tải thành công gần nhất: {{ lastLoadedTime }} (giờ Việt Nam)</span>
      <button type="button" class="pos-btn" @click="refreshProducts()">Thử tải lại</button>
    </div>
    <PosError
      v-if="error && !loading && !rightPanelOpen"
      :message="error"
      tone="coral"
      class="pos-fade"
    />

    <section class="receipt-ticket" id="catalogSection" ref="catalogCardRef" aria-label="Sản phẩm trong kho">
      <div class="catalog-wayfinding">
        <button type="button" class="pos-btn pos-btn--ghost catalog-filter-toggle"
          aria-controls="product-filters" :aria-expanded="mobileFiltersOpen"
          @click="mobileFiltersOpen = !mobileFiltersOpen">
          {{ mobileFiltersOpen ? 'Thu bộ lọc' : 'Bộ lọc' }}{{ filtersActive ? ' · Đang lọc' : '' }}
        </button>
        <details class="catalog-metrics">
          <summary>Chỉ số kho</summary>
          <section class="pos-kpis" aria-label="Chỉ số vận hành">
            <KpiTicketCard
              v-for="kpi in kpiItems"
              :key="kpi.id"
              :item="kpi"
              @select="handleStatusChange"
            />
          </section>
        </details>
        <button
          v-if="urgentCount > 0"
          type="button"
          class="act-btn act-btn--amber catalog-urgent"
          :aria-pressed="statusFilter === 'urgent'"
          @click="handleStatusChange('urgent')"
        >
          {{ urgentCount }} SKU cần nhập
        </button>
      </div>

      <div id="product-filters" class="filter-toolbar" :class="{ 'catalog-filter-open': mobileFiltersOpen }">
        <div class="select-group">
          <label class="catalog-filter">
            <span>Danh mục</span>
            <PosSelect
              compact
              :model-value="categoryFilter"
              aria-label="Lọc theo danh mục"
              :options="[
                { label: 'Tất cả', value: 'all' },
                ...catalog.categories.map((c) => ({ label: c.name, value: c.id })),
              ]"
              @update:model-value="handleCategoryChange"
            />
          </label>
          <label class="catalog-filter">
            <span>Gian hàng</span>
            <PosSelect
              compact
              :model-value="storeFilter"
              aria-label="Lọc theo gian hàng"
              :options="[
                { label: 'Tất cả nguồn hàng', value: 'all' },
                { label: 'Tự doanh DOP Mart', value: 'dop_direct' },
                { label: 'Mọi gian hàng liên kết', value: 'partner_all' },
                ...catalog.partnerStores.filter(st => !st.selfManaged && st.status !== 'PENDING').map((st) => ({ label: `Quầy: ${st.name}`, value: st.id })),
              ]"
              @update:model-value="handleStoreChange"
            />
          </label>
          <label class="catalog-filter">
            <span>Trạng thái</span>
            <PosSelect
              compact
              :model-value="statusFilter"
              aria-label="Lọc theo trạng thái"
              :options="[
                { label: 'Chưa ngừng bán', value: 'all' },
                { label: 'Cần nhập gấp', value: 'urgent' },
                { label: 'Tồn kho thấp', value: 'low' },
                { label: 'Hết tồn vật lý', value: 'out' },
                { label: 'Hết khả dụng', value: 'unavailable' },
                { label: 'Còn khả dụng', value: 'active' },
                { label: 'Đã ngừng bán', value: 'archived' },
              ]"
              @update:model-value="handleStatusChange"
            />
          </label>
          <label class="catalog-filter">
            <span>Sắp xếp</span>
            <PosSelect
              compact
              :model-value="sortMode"
              aria-label="Sắp xếp sản phẩm"
              :options="[
                { label: 'Ưu tiên nhập gấp', value: 'urgent_first' },
                { label: 'Tồn kho: Thấp đến cao', value: 'stock_asc' },
                { label: 'Giá bán: Cao đến thấp', value: 'price_desc' },
                { label: 'Tên sản phẩm: A → Z', value: 'name_asc' },
              ]"
              @update:model-value="handleSortChange"
            />
          </label>
          <button v-if="filtersActive" type="button" class="pos-btn pos-btn--ghost catalog-clear-filters" @click="resetFilters">Đặt lại bộ lọc</button>
        </div>
      </div>

      <!-- DESKTOP TABLE -->
      <div class="table-wrap catalog-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Sản phẩm</th>
              <th>Danh mục</th>
              <th class="catalog-price-head">Giá bán cơ sở</th>
              <th>Tồn kho</th>
              <th>Trạng thái bán</th>
              <th>Thao tác nhanh</th>
            </tr>
          </thead>
          <tbody id="productTableBody">
            <tr v-for="p in pagedProducts" :key="p.id" class="catalog-product-row" @click="viewDetail(p, $event)">
              <td>
                <div class="prod-cell">
                  <div class="prod-thumb">
                    <img
                      v-if="getProductImageSrc(p)"
                      width="68"
                      height="68"
                      :src="getProductImageSrc(p)"
                      :alt="p.name"
                    />
                    <span v-if="getProductImageSrc(p)" class="img-popup">
                      <img
                        :src="getProductImageSrc(p)"
                        :alt="p.name"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                  <div>
                    <button type="button" class="prod-name prod-open" :data-admin-row-focus="`product:view:${p.id}`" @click.stop="viewDetail(p)">{{ p.name }}</button>
                    <div class="prod-sku mono">
                      {{ p.id }}
                      <span v-if="p.partnerStoreId" class="prod-partner-pill">Quầy: {{ partnerStoreName(p.partnerStoreId, p.partnerStore?.name) }}</span>
                    </div>
                  </div>
                </div>
              </td>
              <td>{{ categoryName(p.category) }}</td>
              <td class="mono price-cell">
                <span class="catalog-price-number">{{ formatBasePrice(p) }}</span>
                <span v-if="basePrice(p) !== null" class="catalog-unit">/ {{ baseUnit(p) }}</span>
              </td>
              <td>
                <div class="stock-cell-box">
                  <div class="stock-cell-top">{{ getStockMeta(p).available }} {{ baseUnit(p) }} khả dụng</div>
                  <div class="catalog-stock-detail">
                    Tồn {{ getStockMeta(p).stock }} · Định mức {{ getStockMeta(p).target }}
                    <template v-if="p.reservedQuantity"> · Giữ {{ p.reservedQuantity }}</template>
                  </div>
                  <PosStatusTag v-if="p.active && (getStockMeta(p).available === 0 || getStockMeta(p).suggestAdd > 0)"
                    :label="stockSignals(p).stockLabel" :tone="stockSignals(p).stockTone" size="sm" />
                </div>
              </td>
              <td class="nowrap">
                <PosStatusTag
                  :label="p.active ? 'Đang bán' : 'Ngừng bán'"
                  :tone="p.active ? 'neon' : 'sky'"
                />
              </td>
              <td class="nowrap">
                <div class="act-group">
                  <button
                    v-if="mayReceiveStock && p.active && getStockMeta(p).suggestAdd > 0"
                    type="button"
                    class="act-btn act-btn--amber"
                    :data-admin-row-focus="`product:stock-in:${p.id}`" @click.stop="adjustStock(p, getStockMeta(p).suggestAdd)"
                    :disabled="loading"
                  >
                    Nhập {{ getStockMeta(p).suggestAdd }}
                  </button>
                  <button
                    v-if="mayManageProducts"
                    type="button"
                    class="act-btn"
                    :disabled="loading"
                    :data-admin-row-focus="`product:edit:${p.id}`" @click.stop="edit(p)"
                  >
                    Sửa
                  </button>
                  <button v-else type="button" class="act-btn" @click.stop="viewDetail(p)">Xem</button>
                </div>
              </td>
            </tr>
            <tr v-if="pagedProducts.length === 0">
              <td class="empty-td" colspan="6">
                {{ loading ? 'Đang tải sản phẩm…' : loadError && !hasCatalogSnapshot ? 'Chưa có dữ liệu để hiển thị.' : 'Không có sản phẩm khớp bộ lọc' }}
                <button
                  v-if="!loading && filtersActive && (!loadError || hasCatalogSnapshot)"
                  type="button"
                  class="pos-btn pos-btn--ghost"
                  @click="resetFilters"
                >
                  Đặt lại bộ lọc
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- MOBILE TOUCH CARDS -->
      <div class="mobile-prod-list">
        <div v-if="!pagedProducts.length" class="pos-mobile-empty">
          {{ loading ? 'Đang tải sản phẩm…' : loadError && !hasCatalogSnapshot ? 'Chưa có dữ liệu để hiển thị.' : 'Không có sản phẩm khớp bộ lọc' }}
          <button v-if="!loading && filtersActive && (!loadError || hasCatalogSnapshot)" type="button" class="pos-btn pos-btn--ghost" @click="resetFilters">Đặt lại bộ lọc</button>
        </div>
        <div
          v-for="p in pagedProducts"
          :key="p.id"
          class="m-prod-card"
          :class="{
            low: p.stock > 0 && p.stock < p.target,
            out: p.active && getStockMeta(p).available === 0,
          }"
          @click="viewDetail(p, $event)"
        >
          <div class="m-prod-top">
            <div class="prod-thumb">
              <img v-if="getProductImageSrc(p)" width="44" height="44" :src="getProductImageSrc(p)" :alt="p.name" />
            </div>
            <div class="catalog-mobile-identity">
              <button type="button" class="prod-name prod-open" :data-admin-row-focus="`product:view:${p.id}`" @click.stop="viewDetail(p)">
                {{ p.name }}<span class="prod-sku mono">{{ p.id }}</span>
              </button>
              <span v-if="p.partnerStoreId" class="prod-partner-pill">Quầy: {{ partnerStoreName(p.partnerStoreId, p.partnerStore?.name) }}</span>
            </div>
            <button v-if="mayManageProducts" type="button" class="act-btn catalog-mobile-edit" :disabled="loading"
              :aria-label="`Sửa ${p.name}`" :data-admin-row-focus="`product:edit:${p.id}`" @click.stop="edit(p)">Sửa</button>
          </div>
          <div class="catalog-mobile-meta">
            <span><b>{{ formatBasePrice(p) }}</b><template v-if="basePrice(p) !== null"> / {{ baseUnit(p) }}</template> · {{ categoryName(p.category) }}</span>
            <span><b class="product-available">Khả dụng: {{ getStockMeta(p).available }}<template v-if="basePrice(p) === null"> {{ baseUnit(p) }}</template></b><template v-if="p.reservedQuantity || getStockMeta(p).suggestAdd > 0"> · Tồn {{ p.stock }}<template v-if="p.reservedQuantity"> · Giữ {{ p.reservedQuantity }}</template></template></span>
          </div>
          <div v-if="!p.active || getStockMeta(p).available === 0 || getStockMeta(p).suggestAdd > 0" class="m-prod-foot">
            <PosStatusTag :label="stockSignals(p).stockLabel" :tone="stockSignals(p).stockTone" size="sm" />
            <button v-if="mayReceiveStock && p.active && getStockMeta(p).suggestAdd > 0" type="button" class="act-btn act-btn--amber"
              :disabled="loading" :data-admin-row-focus="`product:stock-in:${p.id}`" @click.stop="adjustStock(p, getStockMeta(p).suggestAdd)">Nhập {{ getStockMeta(p).suggestAdd }}</button>
          </div>
        </div>
      </div>

      <!-- PAGINATION -->
      <div class="pagination-bar">
        <p class="pagination-summary" aria-live="polite">
          <template v-if="pagedProducts.length">
            Hiển thị {{ pageStart + 1 }}–{{ pageStart + pagedProducts.length }} / <b>{{ filteredProducts.length }} SKU</b>
          </template>
          <b v-else>0 SKU</b>
        </p>
        <div class="flex flex-center gap-8">
          <span class="text-dim">Mỗi trang</span>
          <PosSelect
            :model-value="pageSizeModel"
            aria-label="Số sản phẩm mỗi trang"
            @update:model-value="handlePageSizeChange"
            :options="pageSizeOptions"
            compact
          />
        </div>
        <div class="page-btns">
          <button
            type="button"
            class="act-btn"
            :disabled="visiblePage <= 1"
            @click="changePage(-1)"
          >
            ‹ Trước
          </button>
          <span class="mono text-ink fw-800 px-8"
            >Trang {{ visiblePage }} / {{ totalPages }}</span
          >
          <button
            type="button"
            class="act-btn"
            :disabled="visiblePage >= totalPages"
            @click="changePage(1)"
          >
            Sau ›
          </button>
        </div>
      </div>
    </section>

    <!-- XLSX IMPORT -->
    <Teleport to="body">
      <div v-if="xlsxModalOpen" class="xlsx-import-backdrop" @click.self="closeXlsxModal">
        <section
          ref="xlsxPanel"
          class="xlsx-import-panel"
          role="dialog"
          tabindex="-1"
          :aria-busy="importing || readingWorkbook || undefined"
          aria-modal="true"
          aria-labelledby="xlsxImportTitle"
          aria-describedby="xlsxImportIntro"
        >
          <header class="xlsx-import-head">
            <div>
              <h2 id="xlsxImportTitle">Nhập sản phẩm hàng loạt</h2>
              <p id="xlsxImportIntro">{{ importResult ? "Đối soát kết quả theo từng dòng trong tệp." : "Chọn tệp .xlsx để kiểm tra trước khi nhập." }}</p>
            </div>
            <span v-if="!xlsxFile" class="xlsx-format-label">Tối đa 500 dòng · 5 MB</span>
          </header>
          <ol class="xlsx-import-steps" aria-label="Tiến trình nhập">
            <li :aria-current="!xlsxPreview.length && !importResult ? 'step' : undefined"><b aria-hidden="true">1</b> Chọn tệp</li>
            <li :aria-current="xlsxPreview.length && !importResult ? 'step' : undefined"><b aria-hidden="true">2</b> Xem trước</li>
            <li :aria-current="importResult ? 'step' : undefined"><b aria-hidden="true">3</b> Kết quả</li>
          </ol>

          <div class="xlsx-import-body">
            <div class="xlsx-import-tools">
              <div v-if="xlsxFile" class="xlsx-file-meta">
                <FileSpreadsheet :size="17" aria-hidden="true" />
                <span class="xlsx-file-name" :title="xlsxFile.name">{{ xlsxFile.name }}</span>
              </div>
              <div v-else class="xlsx-file-meta xlsx-file-empty">
                <FileSpreadsheet :size="18" aria-hidden="true" />
                <div><strong>Chưa chọn tệp</strong><small>Điền sheet “Nhap san pham” trong mẫu Excel.</small></div>
              </div>
              <div class="xlsx-file-actions">
                <PosButton @click="downloadImportTemplate" :disabled="importing">
                  <Download :size="15" aria-hidden="true" /> Tải mẫu Excel
                </PosButton>
                <PosButton v-if="xlsxFile && (xlsxPreview.length || importResult)" @click="xlsxInput?.click()" :disabled="importing">
                  Đổi tệp .xlsx
                </PosButton>
              </div>
              <input ref="xlsxInput" type="file" :accept="'.xlsx,' + PRODUCT_IMPORT_MIME" hidden @change="onXlsxFile" />
            </div>

            <p v-if="readingWorkbook" class="xlsx-message" role="status">Đang đọc tệp Excel…</p>
            <p v-else-if="xlsxError" class="xlsx-import-error xlsx-message" role="alert">{{ xlsxError }}</p>

            <div v-if="importResult" class="xlsx-import-result" :class="{
              'xlsx-import-result--paused': importResult.pending,
              'xlsx-import-result--failed': !importResult.pending && importResult.failed,
            }" role="status">
              <PauseCircle v-if="importResult.pending" :size="19" aria-hidden="true" />
              <CircleAlert v-else-if="importResult.failed" :size="19" aria-hidden="true" />
              <CircleCheck v-else :size="19" aria-hidden="true" />
              <div>
                <strong>{{ importResult.pending ? "Đã tạm dừng" : "Hoàn tất" }}</strong>
                <ul aria-label="Kết quả theo dòng">
                  <li v-if="importResult.pending"><b>{{ importResult.pending }}</b> chưa xác nhận</li>
                  <li v-if="importResult.created"><b>{{ importResult.created }}</b> thêm mới</li>
                  <li v-if="importResult.updated"><b>{{ importResult.updated }}</b> cập nhật</li>
                  <li v-if="importResult.replayed"><b>{{ importResult.replayed }}</b> đã lưu trước đó</li>
                  <li v-if="importResult.skipped"><b>{{ importResult.skipped }}</b> bỏ qua do lỗi</li>
                  <li v-if="importResult.failed"><b>{{ importResult.failed }}</b> thất bại</li>
                </ul>
                <p v-if="importResult.pending">Nếu đã đóng màn hình, chọn lại đúng tệp chưa chỉnh sửa. Dòng đã lưu sẽ không được ghi lần nữa.</p>
              </div>
            </div>
            <div v-else-if="xlsxPreview.length" class="xlsx-import-counts" role="status">
              <strong>Xem trước</strong>
              <span>{{ xlsxPreview.length }} dòng</span>
              <span v-if="xlsxReadyCount" class="xlsx-count-ok">{{ xlsxReadyCount }} hợp lệ</span>
              <span v-if="xlsxPreview.length > xlsxReadyCount" class="xlsx-count-bad">{{ xlsxPreview.length - xlsxReadyCount }} lỗi</span>
            </div>

            <div v-if="xlsxPreview.length" class="xlsx-preview-wrap" role="region" aria-label="Xem trước dữ liệu Excel" tabindex="0">
              <table class="xlsx-preview-table" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Dòng</th>
                    <th scope="col" role="columnheader">SKU</th>
                    <th scope="col" role="columnheader">Tên sản phẩm</th>
                    <th scope="col" role="columnheader">Danh mục</th>
                    <th scope="col" role="columnheader" class="xlsx-number">Giá bán</th>
                    <th scope="col" role="columnheader" class="xlsx-number">Giá vốn</th>
                    <th scope="col" role="columnheader" class="xlsx-number">Tồn kho</th>
                    <th scope="col" role="columnheader">Hành động</th>
                    <th scope="col" role="columnheader">Trạng thái</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  <tr v-for="r in xlsxPreview" :key="r.row" role="row">
                    <td role="cell" class="xlsx-col-row"><small aria-hidden="true">Dòng</small>{{ r.row }}</td>
                    <td role="cell" class="xlsx-col-sku"><small aria-hidden="true">SKU</small>{{ r.outcome && "id" in r.outcome ? r.outcome.id : r.product.id || "Tự động cấp" }}</td>
                    <td role="cell" class="xlsx-col-title">{{ r.product.name || "Chưa nhập tên" }}</td>
                    <td role="cell" class="xlsx-col-category"><small aria-hidden="true">Danh mục</small>{{ categoryNames.get(r.product.category) ?? (r.product.category || "Chưa nhập") }}</td>
                    <td role="cell" class="xlsx-col-price xlsx-number"><small aria-hidden="true">Giá bán</small>{{ Number.isFinite(r.product.price) ? formatVnd(r.product.price) : "—" }}</td>
                    <td role="cell" class="xlsx-col-cost xlsx-number"><small aria-hidden="true">Giá vốn</small>{{ r.product.costPrice ? formatVnd(r.product.costPrice) : "Chưa xác định" }}</td>
                    <td role="cell" class="xlsx-col-stock xlsx-number"><small aria-hidden="true">Tồn kho</small>{{ r.preserveStock ? "Giữ nguyên" : Number.isFinite(r.product.stock) ? r.product.stock.toLocaleString("vi-VN") : "—" }}</td>
                    <td role="cell" class="xlsx-col-action">{{ r.action === "create" ? "Thêm mới" : "Cập nhật" }}</td>
                    <td role="cell" class="xlsx-col-status">
                      <span v-if="r.outcome && 'id' in r.outcome" class="xlsx-count-ok">
                        {{ r.outcome.state === "replayed" ? "Đã lưu trước đó" : "Đã lưu" }}
                      </span>
                      <span v-else-if="r.outcome?.state === 'uncertain'" class="xlsx-count-warn">Chưa xác nhận · {{ r.outcome.message }}</span>
                      <span v-else-if="r.outcome?.state === 'failed'" class="xlsx-count-bad">{{ r.outcome.message }}</span>
                      <span v-else-if="r.errors.length" class="xlsx-count-bad">{{ r.errors.join("; ") }}</span>
                      <span v-else-if="importResult?.pending" class="text-dim">Chưa gửi</span>
                      <span v-else-if="r.warnings.length" class="xlsx-count-warn">{{ r.warnings.join("; ") }}</span>
                      <span v-else>Hợp lệ</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <footer class="xlsx-import-foot">
            <PosButton :tone="importResult && !canRetryXlsxImport ? 'primary' : 'ghost'" :disabled="importing" @click="closeXlsxModal">
              Đóng
            </PosButton>
            <PosButton v-if="!xlsxPreview.length && !importResult" tone="primary" :loading="readingWorkbook" @click="xlsxInput?.click()">
              <Upload v-if="!readingWorkbook" :size="15" aria-hidden="true" />
              {{ readingWorkbook ? "Đang đọc tệp…" : xlsxFile ? "Chọn tệp khác" : "Chọn tệp .xlsx" }}
            </PosButton>
            <PosButton v-else-if="!importResult" tone="primary" :loading="importing" :disabled="loading || !xlsxReadyCount" @click="confirmXlsxImport">
              {{ importing ? "Đang nhập…" : xlsxReadyCount ? `Nhập ${xlsxReadyCount} dòng hợp lệ` : "Xác nhận import" }}
            </PosButton>
            <PosButton v-else-if="canRetryXlsxImport" tone="primary" :loading="importing" :disabled="loading" @click="runXlsxImport">
              <RotateCcw v-if="!importing" :size="15" aria-hidden="true" />
              {{ importing ? "Đang thử lại…" : "Thử lại các dòng chưa xác nhận" }}
            </PosButton>
          </footer>
        </section>
      </div>
    </Teleport>

    <!-- RIGHT PANEL -->
    <Teleport to="body">
      <PosRightPanel
        :is-open="rightPanelOpen"
        :title="
          rightPanelMode === 'form'
            ? editingId
              ? 'Cập nhật · ' +
                (rightPanelProduct?.name || draft?.name || 'Sản phẩm')
              : 'Thêm sản phẩm mới'
            : rightPanelProduct?.name || 'Chi tiết sản phẩm'
        "
        class="product-panel"
        width="720px"
        max-width="96vw"
        tone="neon"
        :busy="loading || imageBusy || confirmOpen"
        @update:is-open="closeRightPanel"
      >
        <template #body>
          <!-- DETAIL VIEW -->
          <div v-if="rightPanelMode === 'detail' && rightPanelProduct && detailStock" ref="productDetailView" class="detail-view" id="rpDetailView" tabindex="-1">
            <section class="product-detail-overview" aria-label="Thông tin sản phẩm">
              <div v-if="getProductImageSrc(rightPanelProduct)" class="product-detail-image">
                <img :src="getProductImageSrc(rightPanelProduct)" :alt="rightPanelProduct.name" draggable="false" />
              </div>
              <div class="product-detail-summary">
                <div class="product-detail-eyeline">
                  <span>{{ categoryName(rightPanelProduct.category) }}</span>
                  <PosStatusTag :label="rightPanelProduct.active ? 'Đang bán' : 'Ngừng bán'"
                    :tone="rightPanelProduct.active ? 'neon' : 'sky'" size="sm" />
                </div>
                <p class="product-detail-price">
                  <strong>{{ formatBasePrice(rightPanelProduct) }}</strong>
                  <span v-if="basePrice(rightPanelProduct) !== null">/ {{ baseUnit(rightPanelProduct) }}</span>
                </p>
                <dl class="product-detail-facts">
                  <div><dt>SKU</dt><dd class="mono">{{ rightPanelProduct.id }}</dd></div>
                  <div>
                    <dt>Nguồn gian hàng</dt>
                    <dd>{{ rightPanelProduct.partnerStoreId ? `Gian hàng · ${partnerStoreName(rightPanelProduct.partnerStoreId, rightPanelProduct.partnerStore?.name)}` : "Tự doanh DOP Mart" }}</dd>
                  </div>
                  <div><dt>Giá vốn bình quân</dt><dd>{{ rightPanelProduct.costKnown ? formatVnd(rightPanelProduct.costPrice ?? 0) : "Chưa xác định" }}</dd></div>
                  <div v-if="basePrice(rightPanelProduct) !== null && rightPanelProduct.costKnown && (rightPanelProduct.costPrice ?? 0) > 0">
                    <dt>Biên lãi</dt><dd>{{ grossMarginPct(basePrice(rightPanelProduct) ?? 0, rightPanelProduct.costPrice ?? 0) }}%</dd>
                  </div>
                  <div v-if="rightPanelProduct.brand"><dt>Thương hiệu</dt><dd>{{ rightPanelProduct.brand }}</dd></div>
                  <div v-if="rightPanelProduct.origin"><dt>Xuất xứ</dt><dd>{{ rightPanelProduct.origin }}</dd></div>
                </dl>
              </div>
            </section>
            <section class="detail-meta-list" aria-labelledby="detail-stock-title">
              <div class="product-detail-section-heading">
                <h3 id="detail-stock-title">Tồn kho <small>· {{ baseUnit(rightPanelProduct) }}</small></h3>
                <PosStatusTag :label="detailStock.stockLabel" :tone="detailStock.stockTone" size="sm" />
              </div>
              <dl class="product-stock-metrics">
                <div><dt>Khả dụng</dt><dd>{{ detailStock.available }}</dd></div>
                <div><dt>Tồn vật lý</dt><dd>{{ detailStock.physical }}</dd></div>
                <div><dt>Đang giữ</dt><dd>{{ detailStock.reserved }}</dd></div>
                <div><dt>Định mức</dt><dd>{{ detailStock.target }}</dd></div>
              </dl>
            </section>
            <section v-if="rightPanelProduct.units?.length" class="detail-meta-list detail-unit-list" aria-labelledby="detail-unit-title">
              <div class="product-detail-section-heading"><h3 id="detail-unit-title">Quy cách bán</h3></div>
              <ul>
                <li v-for="unit in rightPanelProduct.units" :key="unit.id ?? unit.name" class="detail-unit-row">
                  <div class="product-detail-unit-name">
                    <b>{{ unit.name }}</b>
                    <p>{{ unit.multiplier === 1 ? "Đơn vị cơ sở" : unit.multiplier + " × " + baseUnit(rightPanelProduct) }}</p>
                  </div>
                  <PosStatusTag v-if="unit.isDefault" label="Mặc định" tone="sky" size="sm" />
                  <b class="mono detail-unit-price">{{ formatVnd(unit.price) }}</b>
                </li>
              </ul>
            </section>
          </div>

          <!-- FORM VIEW -->
          <div
            v-if="rightPanelMode === 'form' && draft"
            ref="productFormView"
            class="form-view"
            id="rpFormView"
            tabindex="-1"
          >
            <PosButton v-if="rightPanelProduct" class="product-back-to-detail"
              :disabled="loading || imageBusy || confirmOpen"
              title="Về chi tiết và bỏ thay đổi chưa lưu"
              @click="rightPanelProduct && viewDetail(rightPanelProduct)">
              <ArrowLeft :size="14" aria-hidden="true" /> Chi tiết sản phẩm
            </PosButton>
            <form
              :key="editingId ?? 'new-product'"
              @submit.prevent="save"
              @invalid.capture="vietnameseInvalid"
              @input="clearInvalid"
              id="product-edit-form"
              class="pos-form-grid"
            >
              <p v-if="error" class="form-error full" role="alert">{{ error }}</p>
              <fieldset class="product-form-section">
                <legend>Thông tin sản phẩm</legend>
                <div class="pos-field full">
                  <label for="product-name">Tên sản phẩm *</label>
                  <input
                    type="text"
                    id="product-name"
                    v-model="draft.name"
                    required
                    class="pos-input"
                    placeholder="Ví dụ: Trà bí đao 310 ml"
                  />
                </div>
                <div v-if="editingId !== null" class="pos-field">
                  <label for="product-sku">Mã SKU</label>
                  <input
                    type="text"
                    id="product-sku"
                    v-model="draft.id"
                    readonly
                    class="pos-input mono"
                  />
                </div>
                <div class="pos-field" :class="{ full: editingId === null }">
                  <label for="product-category">Danh mục *</label>
                  <select id="product-category" v-model="draft.category" class="pos-input" required>
                    <option disabled value="">Chọn danh mục</option>
                    <option
                      v-for="c in catalog.categories"
                      :key="c.id"
                      :value="c.id"
                    >
                      {{ c.name }}
                    </option>
                  </select>
                </div>
                <div class="pos-field full">
                  <label for="product-partner-store">Nguồn cung ứng / Gian hàng liên kết</label>
                  <select id="product-partner-store" v-model="draft.partnerStoreId" class="pos-input">
                    <option :value="null">Tự doanh DOP Mart (Kho chính)</option>
                    <option
                      v-for="st in selectablePartnerStores"
                      :key="st.id"
                      :value="st.id"
                    >
                      Gian hàng: {{ st.name }}{{ st.status === "PAUSED" ? " (Đang tạm nghỉ)" : st.status === "ARCHIVED" ? " (Đã lưu trữ)" : "" }}
                    </option>
                  </select>
                </div>
                <div class="pos-field">
                  <label for="product-brand">Thương hiệu</label>
                  <input id="product-brand" v-model="draft.brand" type="text" maxlength="500" class="pos-input" placeholder="Ví dụ: Vinamilk" />
                </div>
                <div class="pos-field">
                  <label for="product-origin">Xuất xứ</label>
                  <input id="product-origin" v-model="draft.origin" type="text" maxlength="500" class="pos-input" placeholder="Ví dụ: Việt Nam" />
                </div>
                <div class="pos-field full">
                  <label for="product-desc">Mô tả</label>
                  <textarea id="product-desc" v-model="draft.desc" rows="3" maxlength="5000" class="pos-input" placeholder="Mô tả ngắn hiển thị ở trang chi tiết sản phẩm"></textarea>
                </div>
              </fieldset>
              <fieldset class="product-form-section product-price-section">
                <legend>Giá và quy cách</legend>
                <div class="pos-field">
                  <label for="product-price">Giá bán cơ sở <small>(đ)</small></label>
                  <div class="product-price-input">
                    <input
                      type="number"
                      id="product-price"
                      v-model.number="draft.price"
                      min="0"
                      step="1"
                      required
                      class="pos-input mono"
                      placeholder="0"
                    />
                    <button
                      v-if="(draft.costPrice ?? 0) > 0"
                      type="button"
                      class="pos-btn pos-btn--ghost"
                      title="Tính giá bán = 115% giá vốn (làm tròn 100đ)"
                      @click="applyRecommendedRetailPrice"
                    >
                      115%
                    </button>
                  </div>
                  <small
                    v-if="(draft.costPrice ?? 0) > 0 && draft.price <= (draft.costPrice ?? 0)"
                    class="product-price-warning"
                  >
                    Giá bán không cao hơn giá vốn.
                  </small>
                  <small v-else-if="(draft.costPrice ?? 0) > 0" class="text-dim">
                    Biên lãi {{ grossMarginPct(draft.price, draft.costPrice ?? 0) }}% · Gợi ý {{ formatVnd(retailPriceFromCost(draft.costPrice ?? 0)) }}
                  </small>
                </div>
                <div class="pos-field">
                  <label for="product-cost">{{
                    editingId === null
                      ? "Giá vốn ban đầu"
                      : "Giá vốn bình quân"
                  }} <small>(đ)</small></label>
                  <input
                    type="number"
                    id="product-cost"
                    v-model.number="draft.costPrice"
                    :readonly="editingId !== null"
                    min="0"
                    step="1"
                    class="pos-input mono"
                    placeholder="Nhập giá vốn"
                  />
                  <small v-if="editingId !== null" class="text-dim"
                    >Tự tính từ phiếu nhập kho.</small
                  >
                </div>
                <div class="pos-field">
                  <label for="product-old-price">Giá gốc trước giảm <small>(đ)</small></label>
                  <input
                    type="number"
                    id="product-old-price"
                    v-model.number="baseOldPrice"
                    min="0"
                    step="1"
                    class="pos-input mono"
                    placeholder="Để trống nếu không giảm giá"
                  />
                  <small v-if="baseOldPrice !== '' && Number(baseOldPrice) > draft.price" class="text-dim">
                    Đang giảm {{ Math.round((1 - draft.price / Number(baseOldPrice)) * 100) }}% · hiện ở kệ Khuyến mãi.
                  </small>
                  <small v-else-if="baseOldPrice !== ''" class="product-price-warning">Giá gốc phải cao hơn giá bán.</small>
                </div>
                <div class="pos-field full">
                  <label for="product-unit">Đơn vị cơ sở</label>
                  <input
                    type="text"
                    id="product-unit"
                    v-model="draft.unit"
                    class="pos-input"
                    placeholder="hộp / gói / chai"
                  />
                  <small class="text-dim">Đơn vị dùng để tính tồn kho.</small>
                </div>
                <div class="pos-field full product-unit-editor">
                  <div class="product-unit-editor-head">
                    <span class="product-uom-heading">Quy cách bổ sung</span>
                    <PosButton @click="addProductUnit">+ Thêm đơn vị</PosButton>
                  </div>
                  <div
                    v-for="(unit, index) in (draft.units || []).filter((item) => item.multiplier !== 1)"
                    :key="unit.id || index"
                    class="uom-admin-row"
                  >
                    <label class="uom-admin-field product-unit-name">
                      <span>Tên quy cách</span>
                      <input v-model="unit.name" :aria-label="`Tên đơn vị bổ sung ${index + 1}`"
                        class="pos-input" placeholder="Lốc, vỉ, thùng…" />
                    </label>
                    <label class="uom-admin-field">
                      <span>Hệ số quy đổi</span>
                      <input
                        v-model.number="unit.multiplier"
                        type="number"
                        min="2"
                        step="1"
                        class="pos-input mono"
                      />
                    </label>
                    <label class="uom-admin-field">
                      <span>Giá bán (đ)</span>
                      <input
                        v-model.number="unit.price"
                        type="number"
                        min="0"
                        step="1"
                        class="pos-input mono"
                      />
                    </label>
                    <label class="uom-admin-field">
                      <span>Giá gốc (đ)</span>
                      <input
                        :value="unit.oldPrice ?? ''"
                        type="number"
                        min="0"
                        step="1"
                        class="pos-input mono"
                        placeholder="Không giảm"
                        @input="unit.oldPrice = cleanOldPrice(($event.target as HTMLInputElement).value)"
                      />
                    </label>
                    <button
                      type="button"
                      class="pos-btn pos-btn--ghost product-unit-remove"
                      @click="removeProductUnit((draft.units || []).indexOf(unit))"
                    >
                      Bỏ
                    </button>
                  </div>
                  <small class="text-dim">Ví dụ: lốc 4 hộp có hệ số 4 và giá bán riêng.</small>
                </div>
              </fieldset>
              <fieldset class="product-form-section product-inventory-section">
                <legend>Tồn kho và trạng thái bán</legend>
                <div class="pos-field">
                  <label for="product-stock">{{
                    editingId === null
                      ? "Tồn kho ban đầu"
                      : "Tồn kho hiện tại"
                  }}</label>
                  <input
                    type="number"
                    id="product-stock"
                    v-model.number="draft.stock"
                    :readonly="editingId !== null"
                    min="0"
                    max="1000000"
                    step="1"
                    required
                    inputmode="numeric"
                    class="pos-input mono"
                  />

                </div>
                <div class="pos-field">
                  <label for="product-target">Định mức tồn</label>
                  <input
                    type="number"
                    id="product-target"
                    v-model.number="draft.target"
                    min="1"
                    max="1000000"
                    step="1"
                    required
                    class="pos-input mono"
                  />
                </div>
                <small v-if="editingId !== null" class="pos-field full text-dim">Tồn hiện tại chỉ đọc. Dùng phiếu nhập hoặc điều chỉnh tồn để đổi số lượng.</small>
                <div class="pos-field full">
                  <label for="product-selling">Trạng thái bán</label>
                  <select id="product-selling"
                    class="pos-input"
                    :value="draft?.selling ? '1' : '0'"
                    @change="
                      (e) => {
                        const t = e.target as HTMLSelectElement;
                        if (draft) draft.selling = t.value === '1';
                      }
                    "
                  >
                    <option value="1">Đang bán tại quầy và app</option>
                    <option value="0">Ngừng bán</option>
                  </select>
                </div>
                <small class="pos-field full text-dim">Nhãn "Mới" tự gắn 14 ngày sau khi tạo. "Bán chạy" và "Nổi bật" tự tính theo số lượng đã giao 30 ngày, không cần chọn tay.</small>
              </fieldset>
              <fieldset class="product-form-section">
                <legend>Ảnh sản phẩm</legend>
                <div class="pos-field full upload-field-bottom">
                  <div class="upload-box" :class="{ 'has-error': imageUploadError }">
                    <div class="upload-preview">
                      <img
                        width="72"
                        height="72"
                        :src="draft.imagePreviewUrl || getProductImageSrc(draft)"
                        v-if="!clearImageRequested && (draft.imagePreviewUrl || getProductImageSrc(draft))"
                        :alt="draft.name"
                        draggable="false"
                      />
                      <ImageIcon v-else :size="24" aria-hidden="true" />
                    </div>
                    <div class="product-upload-content">
                      <input
                        ref="imageInput"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        @change="chooseImage"
                      />
                      <span class="product-upload-status">{{
                        imageBusy
                          ? "Đang xử lý ảnh…"
                          : clearImageRequested
                            ? "Sẽ bỏ ảnh khi lưu"
                            : imageName ||
                            (draft.imagePreviewUrl || draft.imagePath
                              ? "Đã có ảnh sản phẩm"
                              : "Chưa chọn ảnh")
                      }}</span>
                      <div class="product-upload-actions">
                        <button
                          type="button"
                          class="pos-btn pos-btn--ghost"
                          :disabled="imageBusy || loading"
                          @click="imageInput?.click()"
                        >
                          Chọn ảnh tải lên
                        </button>
                        <button
                          type="button"
                          class="pos-btn pos-btn--ghost"
                          v-if="draft.imagePath || draft.imagePreviewUrl"
                          :disabled="imageBusy || loading"
                          @click="clearImage"
                        >
                          Bỏ ảnh sản phẩm
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </fieldset>
            </form>
          </div>
        </template>
        <template #foot>
            <div v-if="rightPanelMode === 'detail' && rightPanelProduct" class="detail-actions">
              <button
                v-if="mayReceiveStock && rightPanelProduct.active"
                type="button"
                class="pos-btn"
                :class="mayManageProducts ? 'pos-btn--ghost' : 'pos-btn--primary'"
                @click="receiveFromDetail(rightPanelProduct)"
              >
                + Nhập bổ sung nhanh
              </button>
              <button
                v-if="mayManageProducts"
                type="button"
                class="pos-btn pos-btn--primary"
                @click="edit(rightPanelProduct ?? undefined)"
              >
                Chỉnh sửa SKU
              </button>
              <RouterLink v-if="canVisit('/inventory')" class="pos-btn pos-btn--ghost"
                :to="{ path: '/inventory', query: { sku: rightPanelProduct.id } }">Xem tồn kho ›</RouterLink>
              <button v-if="mayManageProducts && rightPanelProduct.active" type="button" class="pos-btn pos-btn--ghost product-archive"
                :disabled="loading" @click="remove(rightPanelProduct)">Ngừng bán</button>
            </div>
          <div v-if="rightPanelMode === 'form'" class="product-form-actions">
          <button
            type="button"
            class="pos-btn"
            :disabled="loading || imageBusy"
            @click="closeRightPanel"
          >
            Hủy
          </button>
          <PosButton
            tone="primary"
            type="submit"
            form="product-edit-form"
            :loading="loading"
            :disabled="imageBusy || confirmOpen"
          >
            {{ loading ? "Đang lưu…" : "Lưu sản phẩm" }}
          </PosButton>
          </div>
          <PosButton v-else-if="rightPanelMode === 'detail' && !mayManageProducts && !canVisit('/inventory') && !(mayReceiveStock && rightPanelProduct?.active)"
            @click="closeRightPanel">Đóng</PosButton>
        </template>
      </PosRightPanel>
    </Teleport>
    <Teleport to="body">
      <PosModalSheet
        :is-open="confirmOpen"
        :title="confirmTitle"
        width="440px"
        :tone="confirmTone"
        @update:is-open="finishConfirm(false)"
        @confirm="finishConfirm(true)"
      >
        <template #body
          ><p class="pos-confirm-desc">{{ confirmMessage }}</p></template
        >
      </PosModalSheet>
    </Teleport>
    <PosStockInModal
      v-if="mayReceiveStock"
      :is-open="stockInModalOpen"
      :preselect-product-id="stockInProductId"
      :preselect-quantity="stockInQuantity"
      @update:is-open="stockInModalOpen = $event"
      @submitted="() => showToast('Đã xác nhận phiếu và ghi nhận nhập kho', 'neon')"
    />
    <!-- TOAST -->
  </div>
</template>

<style scoped>

.pos-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin-bottom: 4px;
}

.filter-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.select-group {
  order: 1;
}
.pagination-summary {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-dim);
}
.pagination-summary b {
  color: var(--text-ink);
}
.select-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
th {
  text-align: left;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 12px 10px;
  border-bottom: 1.5px solid var(--line-crisp);
  white-space: nowrap;
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}
td {
  padding: 12px;
  border-bottom: 1.5px dashed var(--line-crisp);
  color: var(--text-sub);
  font-weight: 600;
  vertical-align: middle;
}
tbody tr {
  cursor: pointer;
  transition: background-color 0.14s ease;
}
tbody tr:hover td {
  background: rgba(255, 255, 255, 0.03);
}

.prod-cell {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 245px;
}
.prod-thumb {
  width: 68px;
  height: 68px;
  border-radius: var(--radius-lg);
  background: var(--surface-elev);
  border: 1.5px solid var(--line-bright);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  position: relative;
}
.prod-thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  user-drag: none;
  -webkit-user-drag: none;
  transition: transform 0.2s ease-out;
}
.img-popup {
  display: none;
  position: absolute;
  top: -4px;
  left: calc(100% + 12px);
  width: 148px;
  height: 148px;
  border-radius: var(--radius-lg);
  border: 1.5px solid var(--line-neon-border);
  background: var(--surface-raised);
  box-shadow: var(--component-drawer-shadow);
  overflow: hidden;
  z-index: 20;
  pointer-events: none;
  animation: imgPopIn 0.16s ease-out;
}
.img-popup img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
@keyframes imgPopIn {
  from {
    opacity: 0;
    transform: scale(0.92);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@media (hover: hover) and (pointer: fine) {
  .prod-thumb:hover img {
    transform: scale(1.05);
  }
  .prod-thumb:hover .img-popup {
    display: block;
  }
}
.prod-name {
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-ink);
  line-height: 1.3;
}
.prod-sku {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--text-dim);
  margin-top: 3px;
}
.stock-cell-box {
  min-width: 145px;
}
.stock-cell-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-xs);
  font-weight: 800;
  color: var(--text-ink);
  margin-bottom: 5px;
}
.stock-meter {
  height: 7px;
  border-radius: var(--radius-sm);
  background: var(--bg-pos);
  border: 1px solid var(--line-crisp);
  overflow: hidden;
}
.stock-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.2s ease;
  width: var(--stock-pct, 0%);
}
.stock-fill--neon {
  background: var(--neon);
}
.stock-fill--amber {
  background: var(--amber);
}
.stock-fill--coral {
  background: var(--coral);
}
.act-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pagination-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1.5px dashed var(--line-crisp);
  flex-wrap: wrap;
  font-size: var(--fs-xs);
}
.page-btns {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mobile-prod-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-prod-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: var(--radius-lg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  transition:
    transform 0.14s ease,
    box-shadow 0.14s ease;
}
.m-prod-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
}
.m-prod-card.low {
  border-top-color: var(--line-amber);
  border-right-color: var(--line-amber);
  border-bottom-color: var(--line-amber);
  border-left-color: var(--amber);
}
.m-prod-card.out {
  border-top-color: var(--line-coral);
  border-right-color: var(--line-coral);
  border-bottom-color: var(--line-coral);
  border-left-color: var(--coral);
}
.m-prod-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
}
.m-prod-card .prod-cell {
  min-width: 0;
  gap: 12px;
}
.m-prod-card .prod-thumb {
  width: 64px;
  height: 64px;
}
.m-prod-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.m-prod-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
  flex-wrap: wrap;
}
.m-prod-foot .act-group {
  flex: 1 1 auto;
  justify-content: flex-end;
}

.right-panel-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: rgba(4, 6, 9, 0.72);
  display: none;
  justify-content: flex-end;
}
.right-panel-backdrop.open {
  display: flex;
}
.right-panel-drawer {
  position: fixed;
  right: 0;
  left: auto;
  top: 0;
  bottom: 0;
  width: var(--component-drawer-width);
  max-width: var(--component-drawer-width);
  height: 100vh;
  background: var(--surface-pos);
  border-left: 2px dashed var(--neon);
  padding: 18px 20px 26px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  box-shadow: var(--component-drawer-shadow);
  animation: slideInRight 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}
@keyframes slideInRight {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}
.rp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.rp-head h3 {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 11px;
}
.pos-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.pos-field.full {
  grid-column: 1 / -1;
}
.pos-field label {
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
}
.pos-input {
  width: 100%;
  background: var(--bg-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: var(--radius-md);
  padding: 8px 11px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  outline: none;
}
.pos-input:focus {
  border-color: var(--neon);
}
.form-error {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line-coral);
  border-left: 4px solid var(--coral);
  border-radius: var(--radius-md);
  background: rgba(255, 107, 87, 0.10);
  color: var(--coral);
  font-size: var(--fs-xs);
  font-weight: 700;
  line-height: 1.5;
}
@media (max-width: 980px) {
  .pos-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 860px) {
  .pos-kpis {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    gap: 10px;
    padding-bottom: 4px;
    scrollbar-width: none;
  }
  .pos-kpis::-webkit-scrollbar {
    display: none;
  }
  .pos-kpis .receipt-ticket {
    flex: 0 0 74%;
    scroll-snap-align: start;
  }
  .table-wrap {
    display: none;
  }
  .mobile-prod-list {
    display: flex;
  }
  .right-panel-drawer {
    right: auto;
    left: 0;
    width: 100%;
    max-width: 100%;
    top: auto;
    bottom: 0;
    height: auto;
    max-height: 90dvh;
    border-radius: var(--component-mobile-drawer-radius)
      var(--component-mobile-drawer-radius) 0 0;
    border-left: none;
    border-top: 3px dashed var(--neon);
    padding: 16px 14px calc(22px + env(safe-area-inset-bottom, 0px));
    transform: translateY(100%);
    transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .rp-head .act-btn,
  .rp-head .pos-close-x {
    min-width: 44px;
    min-height: 44px;
  }
  .detail-actions > button {
    flex: 1 1 auto;
    min-height: 44px;
  }
  .right-panel-backdrop.open .right-panel-drawer {
    transform: translateY(0);
  }
  .right-panel-backdrop {
    align-items: flex-end;
    justify-content: center;
  }
  .pos-form-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .select-group {
    width: 100%;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .select-group :deep(.pos-select) {
    width: 100%;
  }
  .pagination-bar {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .pagination-bar > .flex {
    justify-content: space-between;
    width: 100%;
  }
  .pagination-bar .page-btns {
    width: 100%;
    justify-content: space-between;
  }
  .pagination-bar .page-btns > button {
    min-height: 44px;
    min-width: 84px;
  }
  .upload-box .pos-btn {
    min-height: 44px;
  }
}
@media (max-width: 480px) {
  .pos-kpis .receipt-ticket {
    flex: 0 0 85%;
  }
  .pos-form-grid {
    grid-template-columns: 1fr;
  }
  .filter-toolbar {
    flex-direction: column;
    align-items: stretch;
  }
  .select-group {
    width: 100%;
  }
  .select-group .pos-select {
    width: 100%;
  }
  .m-prod-card .m-prod-foot > span:first-child {
    flex: 1 0 100%;
  }
  .m-prod-card .m-prod-foot > .act-btn {
    flex: 1 1 auto;
    justify-content: center;
    text-align: center;
  }
}

.pos-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 85;
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 15px;
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  opacity: 0;
  transform: translateY(12px);
  pointer-events: none;
  transition: opacity 0.16s ease, transform 0.16s ease;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.pos-toast.show {
  opacity: 1;
  transform: translateY(0);
}
.pos-toast::before {
  content: "✓";
  color: var(--neon);
  font-weight: 800;
}

/* --- TOKEN-BASED UTILITY CLASSES --- */
.flex {
  display: flex;
}
.flex-center {
  display: flex;
  align-items: center;
}
.flex-wrap {
  flex-wrap: wrap;
}
.gap-10 {
  gap: 10px;
}
.gap-8 {
  gap: 8px;
}
.nowrap {
  white-space: nowrap;
}
.text-dim {
  color: var(--text-dim);
}
.text-ink {
  color: var(--text-ink);
}
.fw-800 {
  font-weight: 800;
}
.empty-td {
  text-align: center;
  color: var(--text-dim);
  padding: 24px;
}
.price-cell {
  font-weight: 800;
  color: var(--text-ink);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.px-8 {
  padding: 0 8px;
}
.flex-1 {
  flex: 1;
}
.hidden {
  display: none;
}
.tag-pos-small {
  font-size: var(--fs-2xs);
  padding: 2px 6px;
}
.fs-xs {
  font-size: var(--fs-xs);
}
.fs-2xs {
  font-size: var(--fs-2xs);
}
.fw-700 {
  font-weight: 700;
}
.text-sub {
  color: var(--text-sub);
}
.mt-8 {
  margin-top: 8px;
}

.pos-fade {
  transition:
    opacity 0.14s ease-out,
    transform 0.14s ease-out;
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}

/* Keep the primary list above the fold; optional stock KPIs stay available. */
.catalog-wayfinding {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;
}
.catalog-metrics summary {
  width: fit-content;
  min-height: 36px;
  padding: 8px 12px;
  border: 1px dashed var(--line-bright);
  border-radius: var(--radius-md);
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
}
.catalog-metrics[open] { flex-basis: 100%; }
.catalog-metrics[open] > .pos-kpis { margin: 8px 0 0; }
.catalog-wayfinding .catalog-urgent { min-height: 36px; }
.catalog-urgent[aria-pressed="true"] { border-color: var(--amber); background: var(--amber-soft); }
#catalogSection .filter-toolbar { margin-bottom: 8px; }
#catalogSection .table-wrap td { padding: 8px 10px; }
#catalogSection .table-wrap .prod-cell { gap: 10px; min-width: 205px; }
#catalogSection .table-wrap .prod-thumb { width: 50px; height: 50px; }
@media (max-width: 640px) {
  .catalog-metrics summary, .catalog-wayfinding .catalog-urgent { min-height: 44px; padding-block: 11px; }
  #catalogSection .select-group { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  #catalogSection .select-group > :last-child { grid-column: 1 / -1; }
}
/* Fill the remaining admin viewport; catalog rows scroll inside the panel. */
.pos-products-page {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  gap: 14px;
}
.pos-products-page #catalogSection {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.pos-products-page #catalogSection .table-wrap,
.pos-products-page #catalogSection .mobile-prod-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow: auto;
  overscroll-behavior: contain;
}
@media (max-width: 860px) {
  .pos-products-page #catalogSection .mobile-prod-list {
    overflow-y: auto;
  }
}

.xlsx-import-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--overlay-strong, rgba(4, 6, 9, 0.76));
}
.xlsx-import-panel {
  display: flex;
  flex-direction: column;
  width: min(1080px, 100%);
  min-width: 0;
  max-height: min(90dvh, 840px);
  overflow: hidden;
  background: var(--surface-pos);
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-lg);
  box-shadow: var(--component-drawer-shadow);
  color: var(--text-ink);
}
.xlsx-import-head,
.xlsx-import-steps,
.xlsx-import-foot {
  flex: 0 0 auto;
  padding-inline: 20px;
}
.xlsx-import-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding-block: 14px 11px;
}
.xlsx-import-head h2 {
  margin: 0;
  font-size: var(--fs-xl, 18px);
  line-height: 1.24;
  font-weight: 800;
}
.xlsx-import-head p {
  margin: 4px 0 0;
  color: var(--text-dim);
  font-size: var(--fs-sm);
  line-height: 1.4;
}
.xlsx-format-label {
  color: var(--text-dim);
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
}
.xlsx-import-steps {
  display: flex;
  align-items: center;
  gap: clamp(8px, 2vw, 22px);
  list-style: none;
  margin: 0;
  padding-block: 7px;
  border-block: 1px solid var(--line-crisp);
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.xlsx-import-steps li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.xlsx-import-steps b {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid var(--line-crisp);
  font-size: var(--fs-2xs);
}
.xlsx-import-steps [aria-current="step"] { color: var(--text-ink); font-weight: 800; }
.xlsx-import-steps [aria-current="step"] b { color: var(--neon); border-color: var(--line-neon); }
.xlsx-import-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: 12px 20px;
}
.xlsx-import-tools,
.xlsx-import-counts,
.xlsx-file-actions,
.xlsx-file-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.xlsx-import-tools { justify-content: space-between; gap: 10px 12px; flex-wrap: wrap; }
.xlsx-file-meta {
  flex: 1 1 180px;
  color: var(--text-ink);
  font-size: var(--fs-sm);
  font-weight: 700;
}
.xlsx-file-meta svg { flex: none; color: var(--text-dim); }
.xlsx-file-empty { padding-block: 5px; }
.xlsx-file-empty small {
  display: block;
  margin-top: 2px;
  color: var(--text-dim);
  font-size: var(--fs-xs);
  font-weight: 400;
}
.xlsx-file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.xlsx-file-actions { flex-wrap: wrap; }
.xlsx-import-counts {
  flex-wrap: wrap;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.xlsx-import-counts strong { color: var(--text-ink); font-size: var(--fs-sm); margin-right: 3px; }
.xlsx-import-panel:focus-visible,
.xlsx-preview-wrap:focus-visible { outline: 2px solid var(--sky); outline-offset: -2px; }
.xlsx-preview-wrap {
  flex: 0 0 auto;
  min-width: 0;
  max-height: 45dvh;
  overflow: auto;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
  scrollbar-gutter: stable;
}
.xlsx-preview-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: var(--fs-sm);
  line-height: 1.38;
}
.xlsx-preview-table th,
.xlsx-preview-table td {
  padding: 8px 9px;
  text-align: left;
  border-bottom: 1px solid var(--line-crisp);
  vertical-align: top;
  overflow-wrap: anywhere;
}
.xlsx-preview-table th {
  position: sticky;
  z-index: 1;
  top: 0;
  background: var(--surface-elev);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  letter-spacing: normal;
  text-transform: none;
  white-space: nowrap;
}
.xlsx-preview-table td { font-weight: 500; }
.xlsx-preview-table td.xlsx-col-title { font-weight: 700; }
.xlsx-preview-table tbody tr:last-child td { border-bottom: 0; }
.xlsx-preview-table .xlsx-number { text-align: right; font-variant-numeric: tabular-nums; }
.xlsx-preview-table td small { display: none; }
.xlsx-col-row, .xlsx-col-category, .xlsx-col-action, .xlsx-col-status { color: var(--text-sub); }
.xlsx-preview-table th:nth-child(3) { width: 22%; }
.xlsx-preview-table th:last-child { width: 25%; }
.xlsx-col-title { min-width: 130px; }
.xlsx-col-status { min-width: 94px; }
.xlsx-col-sku { font-family: var(--font-mono); font-size: var(--fs-xs); }
@media (pointer: coarse) {
  .xlsx-import-tools .pos-btn, .xlsx-import-foot .pos-btn { min-height: 44px; }
}
.xlsx-count-ok { color: var(--neon); }
.xlsx-count-bad, .xlsx-import-error { color: var(--coral); }
.xlsx-count-warn { color: var(--amber); }
.xlsx-message { margin: 0; font-size: var(--fs-xs); }
.xlsx-import-result {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  background: var(--neon-soft);
  border: 1px solid var(--line-neon);
  border-radius: var(--radius-md);
  font-size: var(--fs-sm);
}
.xlsx-import-result svg { flex: none; color: var(--neon); }
.xlsx-import-result--paused { background: var(--amber-soft); border-color: var(--line-amber); }
.xlsx-import-result--paused svg { color: var(--amber); }
.xlsx-import-result--failed { background: var(--coral-soft); border-color: var(--line-coral-border); }
.xlsx-import-result--failed svg { color: var(--coral); }
.xlsx-import-result ul {
  display: flex;
  gap: 2px 12px;
  flex-wrap: wrap;
  padding: 0;
  margin: 3px 0 0;
  list-style: none;
  color: var(--text-sub);
}
.xlsx-import-result p { margin: 4px 0 0; color: var(--text-sub); font-size: var(--fs-xs); }
.xlsx-import-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-block: 10px;
  border-top: 1px solid var(--line-crisp);
}
.xlsx-import-foot .pos-btn { white-space: normal; }
@media (max-width: 780px) {
  .xlsx-import-backdrop { padding: 8px; }
  .xlsx-import-panel { max-height: calc(100dvh - 16px); }
  .xlsx-import-head, .xlsx-import-steps, .xlsx-import-foot, .xlsx-import-body { padding-inline: 12px; }
  .xlsx-import-head { padding-block: 11px 9px; }
  .xlsx-import-body { gap: 8px; padding-block: 9px; }
  .xlsx-import-tools .pos-btn, .xlsx-import-foot .pos-btn { min-height: 44px; }
  .xlsx-file-meta:not(.xlsx-file-empty) { flex-basis: 76px; }
  .xlsx-preview-wrap { max-height: none; overflow: hidden; scrollbar-gutter: auto; }
  .xlsx-preview-table, .xlsx-preview-table tbody { display: block; }
  .xlsx-preview-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .xlsx-preview-table tbody tr {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px 8px;
    padding: 9px;
    border-bottom: 1px solid var(--line-crisp);
  }
  .xlsx-preview-table tbody tr:last-child { border-bottom: 0; }
  .xlsx-preview-table td, .xlsx-preview-table .xlsx-number {
    min-width: 0;
    padding: 0;
    border: 0;
    text-align: left;
    font-size: var(--fs-xs);
  }
  .xlsx-preview-table td small {
    display: block;
    color: var(--text-dim);
    font-family: var(--font-sans);
    font-size: var(--fs-2xs);
    line-height: 1.35;
  }
  .xlsx-preview-table .xlsx-col-title { grid-area: 1 / 1 / 2 / 3; font-size: var(--fs-md); }
  .xlsx-preview-table .xlsx-col-action { grid-area: 1 / 3 / 2 / 4; text-align: right; align-self: baseline; }
  .xlsx-col-row { grid-area: 2 / 1 / 3 / 2; }
  .xlsx-col-sku { grid-area: 2 / 2 / 3 / 3; }
  .xlsx-col-category { grid-area: 2 / 3 / 3 / 4; }
  .xlsx-col-price { grid-area: 3 / 1 / 4 / 2; }
  .xlsx-col-cost { grid-area: 3 / 2 / 4 / 3; }
  .xlsx-col-stock { grid-area: 3 / 3 / 4 / 4; }
  .xlsx-preview-table .xlsx-col-status {
    grid-column: 1 / -1;
    padding-top: 4px;
    border-top: 1px dashed var(--line-crisp);
  }
  .xlsx-import-foot { padding-block: 8px; }
  .xlsx-import-foot .pos-btn--primary { flex: 1 1 auto; }
}

.pos-form-grid .pos-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 9px 11px;
  appearance: none;
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-md);
  background-color: var(--bg-pos);
  color: var(--text-ink);
  font: 600 var(--fs-sm)/1.35 var(--font-sans);
  color-scheme: dark;
  transition:
    border-color 0.14s ease,
    box-shadow 0.14s ease,
    background 0.14s ease;
}
.pos-form-grid select.pos-input {
  padding-right: 30px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none' stroke='%23aeb8c8' stroke-width='1.5'%3E%3Cpath d='m2 4 4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
}
.pos-form-grid select option {
  background: var(--surface-pos);
  color: var(--text-ink);
}
.pos-form-grid .pos-input::placeholder {
  color: var(--text-dim);
  opacity: 1;
}
.pos-form-grid .pos-input:focus {
  outline: none;
  border-color: var(--amber);
  box-shadow: 0 0 0 3px var(--amber-soft);
}
.pos-form-grid input.pos-input[readonly] {
  opacity: 0.7;
  cursor: not-allowed;
}

.pos-form-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-width: 0;
  gap: 12px;
}
.pos-field {
  min-width: 0;
  gap: 6px;
}
.right-panel-drawer {
  max-width: 100vw;
  height: 100dvh;
  overflow-x: hidden;
  overscroll-behavior: contain;
}
@media (max-width: 860px) {
  .pos-products-page {
    overflow: visible;
    flex: 0 0 auto;
    width: 100%;
    max-width: 100%;
  }
  .pos-products-page #catalogSection {
    overflow: visible;
    flex: 0 0 auto;
    min-width: 0;
  }
  .pos-products-page #catalogSection .table-wrap {
    display: none;
  }
  .pos-products-page #catalogSection .mobile-prod-list {
    display: flex;
    overflow: visible;
    flex: 0 0 auto;
    min-width: 0;
  }
  .right-panel-drawer {
    height: auto;
    max-height: 90dvh;
    padding: 16px 14px calc(22px + env(safe-area-inset-bottom, 0px));
    animation: none;
  }
  .pos-form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .pos-form-grid .pos-input {
    min-height: 44px;
    font-size: 16px;
  }
  .m-prod-card,
  .m-prod-top,
  .prod-cell,
  .prod-name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .m-prod-top {
    flex-wrap: wrap;
  }
  .filter-toolbar,
  .select-group,
  .pagination-bar {
    min-width: 0;
    max-width: 100%;
    flex-wrap: wrap;
  }
  .upload-box {
    flex-wrap: wrap;
  }
  .rp-head h2,
  .rp-head h3 {
    min-width: 0;
    overflow-wrap: anywhere;
  }
}

/* Product-only layout: retain POS shell, shared controls and modal focus contracts. */
.catalog-load-feedback { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--text-sub); }
.catalog-load-feedback :deep(.pos-error) { flex: 1 1 100%; margin: 0; }
.catalog-last-update,
.catalog-stock-detail,
.catalog-unit { color: var(--text-sub); font: 500 var(--fs-xs)/1.35 var(--font-sans); }
.catalog-stock-detail { margin-bottom: 4px; }
.catalog-filter { display: grid; gap: 4px; min-width: 0; color: var(--text-sub); font-size: var(--fs-xs); font-weight: 700; }
.catalog-filter :deep(.pos-select) { width: 100%; }
.filter-toolbar .select-group { align-items: end; }
.catalog-mobile-meta { display: grid; gap: 4px; color: var(--text-sub); font-size: var(--fs-xs); line-height: 1.4; overflow-wrap: anywhere; }
.catalog-mobile-meta b { color: var(--text-ink); }
.product-uom-heading { font-size: var(--fs-xs); font-weight: 700; color: var(--text-sub); }
.pagination-summary { flex-wrap: wrap; margin: 0; }
.prod-open { border: 0; padding: 0; background: transparent; text-align: left; cursor: pointer; }
.prod-open:hover { text-decoration: underline; }
.prod-open:focus-visible { outline: 2px solid var(--neon); outline-offset: 3px; border-radius: 2px; }
.product-form-section {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px 16px;
  grid-column: 1 / -1;
  margin: 0;
  min-width: 0;
  padding: 10px 0 0;
  border: 0;
  border-top: 1px dashed var(--line-crisp);
}
.product-form-section > legend {
  padding: 0 10px 0 0;
  font-weight: 800;
  color: var(--text-ink);
  font-size: var(--fs-sm);
}
.product-form-section > :is(.pos-field, .pos-field > div) { min-width: 0; }
@media (max-width: 860px) {
  .m-prod-foot .act-btn, .catalog-load-feedback .pos-btn { min-height: 44px; }
  .m-prod-card .prod-open { min-height: 44px; }
  .pos-mobile-empty .pos-btn { min-height: 44px; margin-inline-start: 6px; }
  .product-form-section :is(.pos-btn, .act-btn) { min-height: 44px; }
}
@media (max-width: 640px) {
  .product-form-section { grid-template-columns: minmax(0, 1fr); }
  #catalogSection .select-group { gap: 6px 8px; }
  .pagination-bar > .flex { flex-wrap: wrap; }
}

.catalog-filter-toggle { display: none; }
.catalog-mobile-identity { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.catalog-clear-filters { align-self: end; }
#catalogSection .catalog-stock-detail { margin-bottom: 2px; }
.detail-actions a.pos-btn { text-decoration: none; }
@media (max-width: 860px) {
  .catalog-filter-toggle { display: inline-flex; min-height: 44px; }
  #catalogSection .filter-toolbar:not(.catalog-filter-open) { display: none; }
  #catalogSection .catalog-wayfinding { margin-bottom: 6px; gap: 6px; align-items: center; }
  #catalogSection .catalog-metrics summary, #catalogSection .catalog-urgent { min-height: 44px; }
  #catalogSection .m-prod-card { padding: 8px 10px; gap: 5px; }
  #catalogSection .m-prod-top { align-items: center; flex-wrap: nowrap; gap: 8px; }
  #catalogSection .m-prod-top .prod-thumb { flex: 0 0 44px; width: 44px; height: 44px; }
  #catalogSection .m-prod-top .prod-open { display: block; min-height: 44px; padding: 2px 0; }
  #catalogSection .m-prod-top .prod-open .prod-sku { display: block; }
  #catalogSection .catalog-mobile-identity { min-height: 44px; }
  #catalogSection .catalog-mobile-edit { min-height: 44px; flex-shrink: 0; }
  #catalogSection .m-prod-foot { display: grid; grid-template-columns: minmax(0, 1fr) auto; padding-top: 4px; gap: 6px; }
  #catalogSection .m-prod-foot :deep(.tag-pos) { justify-self: start; max-width: 100%; }
  #catalogSection .m-prod-foot > .act-btn { flex: 0 0 auto; min-height: 44px; }
  #catalogSection .catalog-clear-filters { min-height: 44px; }
}
/* Product-only polish: one spacing system for the shared drawer, never for Excel. */
.catalog-table-wrap thead th {
  padding-top: 8px;
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  letter-spacing: normal;
  text-transform: none;
}
.catalog-table-wrap .catalog-price-head,
.catalog-table-wrap .price-cell { text-align: right; }
.catalog-table-wrap .price-cell { font-variant-numeric: tabular-nums; }
.catalog-table-wrap .catalog-price-number, .catalog-table-wrap .catalog-unit { display: block; }
#catalogSection .prod-open:not(:focus-visible):hover { color: var(--text-ink); text-underline-offset: 3px; }
#catalogSection .catalog-urgent { color: var(--amber); border-color: var(--line-amber); }
#catalogSection .catalog-urgent[aria-pressed="true"] { background: var(--amber-soft); }
#catalogSection .catalog-stock-detail { line-height: 1.3; }
#catalogSection :is(.catalog-product-row, .m-prod-foot) .act-btn--amber { color: var(--amber); border-color: var(--line-amber-border); }
#catalogSection .m-prod-foot .act-btn--amber:hover:not(:disabled) { color: var(--text-ink); background: var(--surface-elev); }
#catalogSection .m-prod-card .catalog-mobile-meta { gap: 3px; }
.catalog-mobile-meta .catalog-unit { white-space: normal; font-size: inherit; }
.catalog-mobile-meta .product-available { font-variant-numeric: tabular-nums; }

.product-panel :deep(.pos-panel-head-title) {
  font-family: var(--font-sans);
  font-size: var(--fs-xl);
  font-weight: 800;
  line-height: 1.24;
  color: var(--text-ink);
}
.product-panel :deep(.pos-panel-body) { gap: 12px; }
.product-panel :deep(.pos-panel-foot) { padding-block: 11px; }
.detail-view { display: grid; gap: 11px; min-width: 0; }
.detail-view:focus, #rpFormView:focus { outline: none; }
.product-detail-overview,
.detail-meta-list {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-lg);
  background: var(--surface-elev);
}
.product-detail-overview { display: flex; align-items: flex-start; gap: 14px; }
.product-detail-image {
  flex: 0 0 108px;
  aspect-ratio: 1;
  padding: 8px;
  display: grid;
  place-items: center;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
  background: var(--bg-pos);
}
.product-detail-image img { display: block; width: 100%; height: 100%; object-fit: contain; }
.product-detail-summary { flex: 1; min-width: 0; }
.product-detail-eyeline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 9px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
}
.product-detail-price {
  margin: 6px 0 8px;
  color: var(--text-ink);
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 3px 6px;
  line-height: 1.25;
}
.product-detail-price strong { font-size: var(--fs-xl); font-variant-numeric: tabular-nums; }
.product-detail-price span { color: var(--text-dim); font-size: var(--fs-xs); }
.product-detail-facts {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 13px;
}
.product-detail-facts div { display: flex; gap: 4px; align-items: baseline; min-width: 0; font-size: var(--fs-xs); }
.product-detail-facts dt, .product-stock-metrics dt { color: var(--text-dim); }
.product-detail-facts dd, .product-stock-metrics dd { margin: 0; color: var(--text-ink); font-weight: 700; overflow-wrap: anywhere; }
.product-detail-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 5px 10px; flex-wrap: wrap; }
.product-detail-section-heading h3 { margin: 0; font-size: var(--fs-md); font-weight: 800; }
.product-detail-section-heading small { color: var(--text-dim); font-size: var(--fs-xs); font-weight: 500; }
.product-stock-metrics { margin: 8px 0 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.product-stock-metrics dt { font-size: var(--fs-xs); line-height: 1.25; }
.product-stock-metrics dd { margin-top: 3px; font-family: var(--font-mono); font-size: var(--fs-lg); line-height: 1.25; font-variant-numeric: tabular-nums; }
.detail-unit-list ul { padding: 0; margin: 6px 0 0; list-style: none; }
.detail-unit-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; padding-block: 7px; border-top: 1px dashed var(--line-crisp); font-size: var(--fs-sm); }
.detail-unit-row:last-child { padding-bottom: 0; }
.product-detail-unit-name { flex: 1 1 105px; min-width: 0; overflow-wrap: anywhere; }
.product-detail-unit-name p { margin: 2px 0 0; color: var(--text-dim); font-size: var(--fs-xs); }
.detail-unit-price { margin-inline-start: auto; white-space: nowrap; font-variant-numeric: tabular-nums; }

.detail-actions, .product-form-actions { width: 100%; display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 7px; }
.detail-actions .pos-btn { white-space: normal; }
.detail-actions .product-archive { color: var(--coral); border-color: var(--line-coral-border); }
.detail-actions .product-archive:hover:not(:disabled) { color: var(--coral); background: var(--coral-soft); border-color: var(--coral); }
.detail-actions .pos-btn--primary { flex: 1 1 auto; }
#rpFormView { display: grid; min-width: 0; gap: 9px; }
#rpFormView .pos-form-grid { display: grid; gap: 12px; }
.product-back-to-detail { justify-self: start; }
.product-price-input { display: flex; gap: 5px; min-width: 0; align-items: stretch; }
.product-price-input .pos-input { flex: 1; min-width: 0; }
.product-price-input .pos-btn { flex: none; padding-inline: 8px; }
.product-price-warning { color: var(--coral); font-weight: 700; }
.pos-field > small { font-size: var(--fs-xs); line-height: 1.35; }
.product-unit-editor { gap: 7px; }
.product-unit-editor-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.uom-admin-row {
  display: grid;
  grid-template-columns: minmax(128px, 1.35fr) minmax(80px, .68fr) minmax(100px, 1fr) minmax(100px, 1fr) auto;
  gap: 7px;
  align-items: end;
  padding: 8px;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
  background: var(--surface-elev);
}
.uom-admin-field { display: grid; gap: 3px; min-width: 0; }
.product-unit-remove { min-height: 40px; }
.upload-box {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 8px;
  border: 1px dashed var(--line-bright);
  border-radius: var(--radius-md);
  background: var(--surface-elev);
}
.upload-box.has-error { border-color: var(--coral); background: var(--coral-soft); }
.upload-preview {
  flex: 0 0 78px;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  color: var(--text-dim);
  background: var(--bg-pos);
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.upload-preview img { display: block; width: 100%; height: 100%; object-fit: contain; }
.product-upload-content { min-width: 0; flex: 1; display: grid; gap: 6px; }
.product-upload-status { color: var(--text-sub); font-size: var(--fs-xs); overflow-wrap: anywhere; }
.product-upload-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.prod-partner-pill {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--sky);
  font-family: var(--font-sans, inherit);
  font-size: var(--fs-2xs, 11px);
  font-weight: 700;
  vertical-align: middle;
}
.catalog-mobile-identity > .prod-partner-pill {
  margin-left: 0;
  margin-top: 3px;
  align-self: flex-start;
}
@media (max-width: 860px) {
  .product-panel :deep(.pos-panel-head-title) { font-size: var(--fs-lg); }
  .product-panel :deep(.pos-panel-head) { padding: 8px 12px; }
  .product-panel :deep(.pos-panel-body) { padding: 9px 12px; }
  .product-panel :deep(.pos-panel-foot) { padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px)); }
  .product-detail-overview { display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 8px; padding: 9px; }
  .product-detail-overview:not(:has(.product-detail-image)) { grid-template-columns: minmax(0, 1fr); }
  .product-detail-image { padding: 5px; }
  .product-detail-eyeline { gap: 3px 6px; }
  .product-detail-facts { gap: 4px 9px; }
  .detail-meta-list { padding: 9px; }
  .product-stock-metrics { gap: 5px; }
  .detail-actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .detail-actions .pos-btn { min-width: 0; min-height: 44px; padding-inline: 4px; text-align: center; }
  .detail-actions .pos-btn--primary { grid-column: 1 / -1; grid-row: 1; }
  .detail-actions .pos-btn:only-child { grid-column: 1 / -1; }
  .product-form-actions .pos-btn { min-height: 44px; }
  .product-form-actions .pos-btn--primary { flex: 1 1 auto; }
  #catalogSection .page-btns .act-btn { min-height: 44px; min-width: 44px; }
  .product-back-to-detail { min-height: 44px; }
}
@media (max-width: 640px) {
  #rpFormView .product-price-section, #rpFormView .product-inventory-section { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  #rpFormView .pos-form-grid { gap: 10px; }
  .uom-admin-row { grid-template-columns: 1fr 1fr; }
  .uom-admin-row > .product-unit-name { grid-column: 1 / -1; }
  .product-unit-remove { grid-column: 2; justify-self: end; }
  .product-upload-actions .pos-btn { white-space: normal; }
}
@media (max-width: 360px) {
  .product-price-input { flex-wrap: wrap; }
  .product-price-input .pos-input { min-width: 100%; }
}
</style>
