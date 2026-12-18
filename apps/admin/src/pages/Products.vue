<script setup lang="ts">
import { useConfirmDialog } from "../composables/useConfirmDialog";
import { useDialogFocus } from "../composables/useDialogFocus";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { ref, computed, nextTick, onMounted, watch, watchEffect } from "vue";
import { useAdmin } from "../store";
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

const catalog = useAdmin();
const { showToast } = useToast();

const searchQuery = useAdminHeaderSearch();
const categoryFilter = ref<string>("all");
const statusFilter = ref<ProductStatusFilter | "archived">("all");
const sortMode = ref<ProductSortMode>("urgent_first");
const currentPage = ref<number>(1);
const catalogCardRef = ref<HTMLElement | null>(null);
const { pageSize, isAutoFit, setManualPageSize, enableAutoFit } =
  useAutoFitPageSize(catalogCardRef, 5);
const PRODUCT_PAGE_SIZE_KEY = "dop-admin-products-page-size";
const MANUAL_PAGE_SIZES = [5, 8, 12];
const mobileActionsOpen = ref(false);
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

const draft = ref<AdminProduct | null>(null);
const editingId = ref<string | null>(null);
const rightPanelOpen = ref(false);
const rightPanelMode = ref<"detail" | "form">("detail");
const rightPanelProduct = ref<AdminProduct | null>(null);
const csvModalOpen = ref(false);
const csvFile = ref<File | null>(null);
const csvPreview = ref<ImportRow[]>([]);
const csvPanel = ref<HTMLElement | null>(null);
const csvInput = ref<HTMLInputElement | null>(null);
const csvError = ref("");
const csvReadyCount = computed(() => csvPreview.value.filter((row) => !row.errors.length).length);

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
  if (draft.value) draft.value.imagePreviewUrl = undefined;
  pendingImageFile.value = null;
  clearImageRequested.value = true;
  imageName.value = "";
}
const error = ref("");
const loading = ref(false);

const kpiLowVal = computed(
  () =>
    catalog.products.filter(
      (p) => p.active && p.stock < p.target && p.stock > 0,
    ).length,
);
const kpiOutVal = computed(
  () => catalog.products.filter((p) => p.active && p.stock === 0).length,
);
const urgentCount = computed(() => kpiLowVal.value + kpiOutVal.value);
const unknownCostStock = computed(
  () =>
    catalog.products.filter((p) => p.active && p.stock > 0 && !p.costKnown)
      .length,
);
const totalStockValue = computed(() =>
  catalog.products.reduce(
    (n, p) => n + (p.active && p.costKnown ? p.stock * (p.costPrice ?? 0) : 0),
    0,
  ),
);

const kpiItems = computed<KpiMetricItem[]>(() => [
  {
    id: "all",
    code: "KPI_01 // SKU",
    tag: "CATALOG",
    label: "Tổng mã sản phẩm",
    value: `${catalog.products.filter((p) => p.active).length} SKU`,
    delta: "ĐANG VẬN HÀNH",
    deltaTone: "up",
    tone: "neon",
    hint: "Xem tất cả ›",
  },
  {
    id: "urgent",
    code: "KPI_02 // LOW",
    tag: "REPLENISH",
    label: "Tồn thấp / Hết hàng",
    value: `${urgentCount.value} mã`,
    delta: "CẦN NHẬP THÊM",
    deltaTone: "warn",
    tone: "amber",
    hint: "Lọc ngay ›",
  },
  {
    id: "out",
    code: "KPI_03 // OUT",
    tag: "ALERT",
    label: "Mã hàng hết sạch",
    value: `${kpiOutVal.value} mã`,
    delta: "ƯU TIÊN CAO",
    deltaTone: "coral",
    tone: "coral",
    hint: "Kiểm tra ›",
  },
  {
    id: "val",
    code: "KPI_04 // VAL",
    tag: "VNĐ",
    label: "Giá trị tồn kho theo giá vốn",
    value: unknownCostStock.value
      ? "Chưa đủ dữ liệu"
      : formatVnd(totalStockValue.value),
    delta: unknownCostStock.value
      ? `${unknownCostStock.value} SKU chưa có giá vốn`
      : "THEO GIÁ VỐN",
    deltaTone: "sky",
    tone: "sky",
    hint: "Real-time",
  },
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
    );
    const matchCat =
      categoryFilter.value === "all" || p.category === categoryFilter.value;

    let matchStatus = true;
    if (statusFilter.value === "urgent") matchStatus = p.stock < p.target;
    else if (statusFilter.value === "low")
      matchStatus = p.stock > 0 && p.stock < p.target;
    else if (statusFilter.value === "out") matchStatus = p.stock === 0;
    else if (statusFilter.value === "active")
      matchStatus = p.active && p.stock > 0;

    return matchSearch && matchCat && matchStatus;
  });

  return [...list].sort((a, b) => {
    if (sortMode.value === "urgent_first") {
      const sa = b.stock === 0 ? 2 : b.stock < b.target ? 1 : 0;
      const sb = a.stock === 0 ? 2 : a.stock < a.target ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return a.stock - b.stock;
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
  const stock = Math.max(0, p.stock);
  const target = Math.max(1, p.target || 10);
  const pct = Math.min(100, Math.round((stock / target) * 100));
  const isOut = stock === 0;
  const isLow = stock > 0 && stock < target;
  const suggestAdd = Math.max(0, target - stock);
  const available = Math.max(0, p.availableStock ?? (stock - (p.reservedQuantity ?? 0)));
  return { stock, target, pct, isOut, isLow, suggestAdd, available };
}

function stockTone(stock: number, target = 10): "neon" | "amber" | "coral" {
  if (stock === 0) return "coral";
  if (stock < target) return "amber";
  return "neon";
}

function stockLabel(stock: number, active = true, target = 10): string {
  if (!active) return "Ngừng bán";
  if (stock === 0) return "Hết hàng";
  if (stock < target) return "Tồn thấp";
  return "Đang bán";
}

function getProductImageSrc(p: { imagePreviewUrl?: string; imagePath?: string | null }): string {
  if (p.imagePreviewUrl?.startsWith("blob:")) return p.imagePreviewUrl;
  return resolveAdminProductImageUrl(p.imagePath);
}

async function save() {
  if (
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
  const payload = {
    ...draft.value,
    id: draft.value.id.trim(),
    name: draft.value.name.trim(),
    active: draft.value.selling,
    unit: baseUnit.name,
    price: baseUnit.price,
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
  if (loading.value || importing.value || confirmOpen.value || !p.active)
    return;
  if (
    !(await askConfirm(
      "Xác nhận xóa sản phẩm",
      `Xóa "${p.name}" khỏi danh sách đang bán? Lịch sử giao dịch vẫn được giữ.`,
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
    error.value = `Không thể xóa "${p.name}": ${e instanceof Error ? e.message : "Lỗi không xác định"}`;
    showToast(error.value, "coral");
  } finally {
    loading.value = false;
  }
}

const stockInModalOpen = ref(false);
const stockInProductId = ref("");
const stockInQuantity = ref(1);

function adjustStock(p: AdminProduct, delta: number) {
  if (!p.active || loading.value || importing.value || confirmOpen.value)
    return;
  const meta = getStockMeta(p);
  const qty = Math.max(1, delta > 0 ? meta.suggestAdd : delta);
  stockInProductId.value = p.id;
  stockInQuantity.value = qty;
  stockInModalOpen.value = true;
}

watch(
  () => draft.value?.costPrice,
  (nextCost) => {
    if (
      editingId.value === null &&
      draft.value &&
      Number.isSafeInteger(nextCost) &&
      (nextCost ?? 0) > 0
    ) {
      draft.value.price = retailPriceFromCost(nextCost!);
    }
  },
);

function applyRecommendedRetailPrice() {
  if (!draft.value || !Number.isSafeInteger(draft.value.costPrice) || (draft.value.costPrice ?? 0) <= 0) return;
  draft.value.price = retailPriceFromCost(draft.value.costPrice!);
}

function edit(p?: AdminProduct) {
  if (loading.value) return;
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  error.value = "";
  imageUploadError.value = false;
  imageName.value = "";
  pendingImageFile.value = null;
  clearImageRequested.value = false;
  editingId.value = p?.id ?? null;
  draft.value = p
    ? {
        ...p,
        unit: baseSaleUnit(p)?.name ?? p.baseUnit ?? "",
        price: basePrice(p) ?? NaN,
        oldPrice: baseSaleUnit(p)?.oldPrice ?? null,
        units: draftUnits(p),
        sku: p.id,
        selling: p.active,
      }
    : {
        id: "",
        name: "",
        category: "",
        price: 0,
        stock: 0,
        target: 10,
        selling: true,
        sku: "",
        active: true,
        oldPrice: null,
        isNew: false,
        isFeatured: false,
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

function viewDetail(p: AdminProduct) {
  if (loading.value) return;
  if (draft.value?.imagePreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(draft.value.imagePreviewUrl);
  draft.value = null;
  editingId.value = null;
  error.value = "";
  rightPanelProduct.value = p;
  rightPanelMode.value = "detail";
  rightPanelOpen.value = true;
}

function openFormMode() {
  if (rightPanelProduct.value && rightPanelMode.value !== "form")
    edit(rightPanelProduct.value);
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

const { rememberTrigger: rememberCsvTrigger } = useDialogFocus(csvModalOpen, csvPanel, {
  onClose: closeCsvModal,
  suspended: () => confirmOpen.value,
});
function openCsvModal() {
  rememberCsvTrigger(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  csvError.value = "";
  importResult.value = null;
  csvModalOpen.value = true;
}

async function downloadImportTemplate() {
  try {
    await catalog.load();
    if (!catalog.categories.length)
      throw new Error("Chưa có danh mục để tạo mẫu import");
    downloadProductImportTemplate(catalog.categories);
    showToast("Đã tạo file Excel với danh mục mới nhất", "neon");
  } catch (e) {
    csvError.value = e instanceof Error ? e.message : "Không thể tải mẫu import";
  }
}

function closeCsvModal() {
  if (importing.value || confirmOpen.value) return;
  csvModalOpen.value = false;
  csvFile.value = null;
  csvPreview.value = [];
}

type ImportRow = {
  row: number;
  product: AdminProduct;
  errors: string[];
  warnings: string[];
  action: "create" | "update" | "skip";
  preserveStock: boolean;
};
const importing = ref(false);
const importResult = ref<{
  created: number;
  updated: number;
  skipped: number;
  failed: number;
} | null>(null);
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      out.push(value.trim());
      value = "";
    } else value += ch;
  }
  out.push(value.trim());
  return out;
}
function normalizeName(value: string) {
  return value
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("vi-VN");
}
function onCsvFile(event: Event) {
  if (importing.value || confirmOpen.value) return;
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  (event.target as HTMLInputElement).value = "";
  csvError.value = "";
  csvFile.value = file;
  csvPreview.value = [];
  importResult.value = null;
  const reader = new FileReader();
  reader.onload = () => {
    if (csvFile.value !== file) return;
    try {
      const lines = String(reader.result ?? "")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter((x) => x.trim());
      if (lines.length < 2) throw new Error("File CSV không có dữ liệu");
      const headers = parseCsvLine(lines[0]).map((x) =>
        x.toLocaleLowerCase("vi-VN"),
      );
      const col = (...names: string[]) =>
        headers.findIndex((h) => names.includes(h));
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
        throw new Error("Thiếu cột bắt buộc: name, category, price");
      const seen = new Set<string>();
      const names = new Set<string>();
      csvPreview.value = lines
        .slice(1)
        .map((line, i) => ({ line, i }))
        .filter(
          ({ line }) =>
            idx.id < 0 || parseCsvLine(line)[idx.id]?.trim() !== "__EXAMPLE__",
        )
        .map(({ line, i }) => {
          const v = parseCsvLine(line),
            get = (k: keyof typeof idx) =>
              idx[k] >= 0 ? (v[idx[k]] ?? "") : "";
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
          const categoryRecord = catalog.categories.find(
            (c) =>
              c.id === categoryInput ||
              normalizeName(c.name) === normalizeName(categoryInput),
          );
          const category = categoryRecord?.id ?? categoryInput;
          const errors: string[] = [],
            warnings: string[] = [];
          if (!name || !category) errors.push("Thiếu tên hoặc danh mục");
          if (id && !existing)
            errors.push("SKU không tồn tại; để trống SKU để tạo mới");
          if (!get("price") || !Number.isSafeInteger(price) || price < 0)
            errors.push("Giá bán không hợp lệ");
          if (
            idx.costPrice >= 0 &&
            get("costPrice") !== "" &&
            (!Number.isSafeInteger(costPrice) || costPrice < 0)
          )
            errors.push("Giá vốn không hợp lệ");
          if (!Number.isSafeInteger(target) || target < 1 || target > 1000000)
            errors.push("Định mức tồn không hợp lệ");
          if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000)
            errors.push("Số lượng tồn phải là số nguyên từ 0 đến 1.000.000");
          if (!categoryRecord)
            errors.push(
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
          const existingBase = existing && baseSaleUnit(existing);
          if (existing?.units?.length && !existingBase) errors.push("SKU chưa có quy cách cơ sở. Hãy bổ sung trong màn hình Sửa trước khi nhập CSV.");
          const incomingUnit = idx.unit >= 0 ? get("unit") : "";
          const inventoryUnit = incomingUnit || existingBase?.name || existing?.unit;
          const product: AdminProduct = {
            ...existing,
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
            unit: inventoryUnit,
            ...(existing?.units?.length && existingBase ? {
              units: [{ ...existingBase, price, name: inventoryUnit || existingBase.name },
                ...existing.units.filter(unit => unit !== existingBase)],
            } : {}),
            brand: idx.brand >= 0 ? get("brand") : existing?.brand,
            origin: idx.origin >= 0 ? get("origin") : existing?.origin,
            desc: idx.desc >= 0 ? get("desc") : existing?.desc,
          };
          return {
            row: i + 2,
            product,
            errors,
            warnings,
            action: existing ? "update" : "create",
            preserveStock,
          } as ImportRow;
        });
      if (!csvPreview.value.length) csvError.value = "Chưa có dòng sản phẩm. Hãy bỏ dòng ví dụ và điền dữ liệu.";
    } catch (e) {
      csvError.value = e instanceof Error ? e.message : "Không đọc được CSV";
    }
  };
  reader.onerror = () => {
    if (csvFile.value === file) csvError.value = "Không thể đọc file CSV";
  };
  reader.readAsText(file, "UTF-8");
}
async function confirmCsvImport() {
  if (
    importing.value ||
    loading.value ||
    confirmOpen.value ||
    importResult.value
  )
    return;
  const rows = csvPreview.value as ImportRow[];
  const valid = rows.filter((r) => !r.errors.length);
  const warnings = valid.filter((r) => r.warnings.length);
  if (!valid.length) return;
  if (
    !(await askConfirm(
      "Xác nhận import",
      `Thêm ${valid.filter((r) => r.action === "create").length} sản phẩm, cập nhật ${valid.filter((r) => r.action === "update").length} sản phẩm; ${rows.length - valid.length} dòng lỗi bỏ qua, ${warnings.length} dòng cảnh báo. Tiếp tục?`,
      warnings.length ? "amber" : "neon",
    ))
  )
    return;
  if (importing.value || loading.value || importResult.value) return;
  importing.value = true;
  const result = { created: 0, updated: 0, skipped: 0, failed: 0 };
  try {
    for (const row of valid) {
      try {
        await catalog.save(
          row.product,
          row.action === "create" ? "create" : "update",
          undefined,
          false,
          { preserveStock: row.preserveStock },
        );
        if (row.action === "create") result.created++;
        else result.updated++;
      } catch (e) {
        result.failed++;
        row.errors.push(e instanceof Error ? e.message : "Lưu thất bại");
      }
    }
    result.skipped = rows.length - valid.length;
    importResult.value = result;
    showToast(
      `Import CSV: ${result.created} tạo mới, ${result.updated} cập nhật, ${result.failed} lỗi, ${result.skipped} bỏ qua`,
      result.failed ? "coral" : result.skipped ? "amber" : "neon",
    );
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

async function runMobileAction(action: () => void) {
  mobileActionsOpen.value = false;
  await nextTick();
  await nextTick(); // Let the sheet restore focus before opening another dialog.
  action();
}

function resetFilters() {
  searchQuery.value = "";
  categoryFilter.value = "all";
  statusFilter.value = "all";
  sortMode.value = "urgent_first";
  currentPage.value = 1;
}

function handleStatusChange(val: string) {
  if (
    val === "all" ||
    val === "urgent" ||
    val === "low" ||
    val === "out" ||
    val === "active" ||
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
watchEffect(() =>
  shellActions.setActions([
    {
      type: "button",
      label: "Đặt lại lọc",
      class: "product-action-desktop",
      variant: "filter",
      disabled: false,
      onClick: () => {
        void resetFilters();
      },
    },
    {
      type: "button",
      label: loading.value ? "Đang tải…" : "↻ Làm mới",
      class: "product-action-desktop",
      variant: "filter",
      disabled: loading.value,
      onClick: () => {
        void refreshProducts();
      },
    },
    {
      type: "button",
      label: "↑ Nhập tệp CSV",
      class: "product-action-desktop",
      variant: "filter",
      disabled: false,
      onClick: () => {
        void openCsvModal();
      },
    },
    {
      type: "button",
      label: "Thêm thao tác",
      variant: "action",
      class: "product-action-mobile",
      onClick: () => { mobileActionsOpen.value = true; },
    },
    {
      type: "button",
      label: "+ Thêm sản phẩm",
      variant: "primary",
      disabled: loading.value,
      onClick: () => {
        void edit();
      },
    },
  ]),
);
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
        <details class="catalog-metrics">
          <summary>Chỉ số kho</summary>
          <section class="pos-kpis" aria-label="Chỉ số vận hành">
            <KpiTicketCard
              v-for="kpi in kpiItems"
              :key="kpi.id"
              :item="kpi"
              @select="(id) => { if (id === 'all' || id === 'urgent' || id === 'out') handleStatusChange(id); }"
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

      <div class="filter-toolbar">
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
            <span>Trạng thái</span>
            <PosSelect
              compact
              :model-value="statusFilter"
              aria-label="Lọc theo trạng thái"
              :options="[
                { label: 'Tất cả', value: 'all' },
                { label: 'Cần nhập gấp', value: 'urgent' },
                { label: 'Tồn kho thấp', value: 'low' },
                { label: 'Hết hàng', value: 'out' },
                { label: 'Đang mở bán', value: 'active' },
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
        </div>
      </div>

      <!-- DESKTOP TABLE -->
      <div class="table-wrap" style="overflow-x: auto">
        <table>
          <thead style="position: sticky; top: 0">
            <tr>
              <th>Sản phẩm</th>
              <th>Danh mục</th>
              <th>Giá bán cơ sở</th>
              <th>Tồn kho</th>
              <th>Trạng thái</th>
              <th>Thao tác nhanh</th>
            </tr>
          </thead>
          <tbody id="productTableBody">
            <tr v-for="p in pagedProducts" :key="p.id" @click="viewDetail(p)">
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
                    <button type="button" class="prod-name prod-open" @click.stop="viewDetail(p)">{{ p.name }}</button>
                    <div class="prod-sku mono">{{ p.id }}</div>
                  </div>
                </div>
              </td>
              <td>{{ categoryName(p.category) }}</td>
              <td class="mono price-cell">
                {{ formatBasePrice(p) }} <span v-if="basePrice(p) !== null" class="catalog-unit">/ {{ baseUnit(p) }}</span>
              </td>
              <td>
                <div class="stock-cell-box">
                  <div class="stock-cell-top">{{ getStockMeta(p).available }} {{ baseUnit(p) }} khả dụng</div>
                  <div class="catalog-stock-detail">
                    Tồn {{ getStockMeta(p).stock }} · Định mức {{ getStockMeta(p).target }}
                    <template v-if="p.reservedQuantity"> · Giữ {{ p.reservedQuantity }}</template>
                  </div>
                  <div class="stock-meter" aria-hidden="true">
                    <div
                      class="stock-fill"
                      :style="{ '--stock-pct': getStockMeta(p).pct + '%' }"
                      :class="`stock-fill--${stockTone(p.stock, p.target)}`"
                    />
                  </div>
                </div>
              </td>
              <td class="nowrap">
                <PosStatusTag
                  :label="stockLabel(p.stock, p.active, p.target)"
                  :tone="p.active ? stockTone(p.stock, p.target) : 'coral'"
                />
              </td>
              <td class="nowrap">
                <div class="act-group">
                  <button
                    v-if="p.active && getStockMeta(p).suggestAdd > 0"
                    type="button"
                    class="act-btn act-btn--go"
                    @click.stop="adjustStock(p, getStockMeta(p).suggestAdd)"
                    :disabled="loading"
                  >
                    Nhập {{ getStockMeta(p).suggestAdd }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    :disabled="loading"
                    @click.stop="edit(p)"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="act-btn act-btn--danger"
                    @click.stop="remove(p)"
                    :disabled="loading || !p.active"
                  >
                    Xóa
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="pagedProducts.length === 0">
              <td class="empty-td" colspan="6">
                {{ loading ? 'Đang tải sản phẩm…' : loadError && !hasCatalogSnapshot ? 'Chưa có dữ liệu để hiển thị.' : 'Không có sản phẩm khớp bộ lọc' }}
                <button
                  v-if="!loading && (!loadError || hasCatalogSnapshot)"
                  type="button"
                  class="pos-btn pos-btn--primary"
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
          <button v-if="!loading && (!loadError || hasCatalogSnapshot)" type="button" class="pos-btn" @click="resetFilters">Đặt lại bộ lọc</button>
        </div>
        <div
          v-for="p in pagedProducts"
          :key="p.id"
          class="m-prod-card"
          :class="{
            low: p.stock > 0 && p.stock < p.target,
            out: p.stock === 0,
          }"
          @click="viewDetail(p)"
        >
          <div class="m-prod-top">
            <div class="prod-cell">
              <div class="prod-thumb">
                <img
                  width="64"
                  height="64"
                  :src="getProductImageSrc(p)"
                  :alt="p.name"
                />
                <span class="img-popup">
                  <img
                    :src="getProductImageSrc(p)"
                    :alt="p.name"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div>
                <button type="button" class="prod-name prod-open" @click.stop="viewDetail(p)">{{ p.name }}</button>
                <div class="prod-sku mono">{{ p.id }}</div>
              </div>
            </div>
            <span
              class="tag-pos"
              :class="`tag-pos--${p.active ? stockTone(p.stock, p.target) : 'coral'}`"
              >{{ stockLabel(p.stock, p.active, p.target) }}</span
            >
          </div>
          <div class="catalog-mobile-meta">
            <span><b>{{ formatBasePrice(p) }}</b><template v-if="basePrice(p) !== null"> / {{ baseUnit(p) }}</template> · {{ categoryName(p.category) }}</span>
            <span><b>{{ getStockMeta(p).available }} {{ baseUnit(p) }} khả dụng</b> · Tồn {{ getStockMeta(p).stock }} · Định mức {{ getStockMeta(p).target }}<template v-if="p.reservedQuantity"> · Giữ {{ p.reservedQuantity }}</template></span>
          </div>
          <div class="m-prod-foot">
            <button
              v-if="p.active && getStockMeta(p).suggestAdd > 0"
              type="button"
              class="act-btn act-btn--go"
              @click.stop="adjustStock(p, getStockMeta(p).suggestAdd)"
              :disabled="loading"
            >
              Nhập {{ getStockMeta(p).suggestAdd }}
            </button>
            <button
              type="button"
              class="act-btn"
              :disabled="loading"
              @click.stop="edit(p)"
            >
              Sửa
            </button>
            <button
              type="button"
              class="act-btn act-btn--danger"
              :disabled="loading || !p.active"
              @click.stop="remove(p)"
            >
              Xóa
            </button>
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

    <PosModalSheet
      :is-open="mobileActionsOpen"
      title="Thêm thao tác"
      :footer-actions="false"
      @update:is-open="mobileActionsOpen = $event"
    >
      <div class="catalog-mobile-actions">
        <button type="button" class="pos-btn" @click="runMobileAction(resetFilters)">Đặt lại bộ lọc</button>
        <button type="button" class="pos-btn" :disabled="loading" @click="runMobileAction(refreshProducts)">Làm mới danh sách</button>
        <button type="button" class="pos-btn" :disabled="loading || importing" @click="runMobileAction(openCsvModal)">Nhập tệp CSV</button>
      </div>
    </PosModalSheet>

    <!-- CSV IMPORT -->
    <Teleport to="body">
      <div
        v-if="csvModalOpen"
        class="csv-import-backdrop"
        @click.self="closeCsvModal"
      >
        <section
          ref="csvPanel"
          class="csv-import-panel"
          role="dialog"
          tabindex="-1"
          :aria-busy="importing || undefined"
          aria-modal="true"
          aria-labelledby="csvImportTitle"
          aria-describedby="csvImportIntro"
        >
          <header class="csv-import-head">
            <div>
              <h2 id="csvImportTitle">Import sản phẩm hàng loạt</h2>
              <p id="csvImportIntro">Điền mẫu Excel, lưu dưới dạng CSV UTF-8 rồi kiểm tra trước khi nhập.</p>
            </div>
          </header>
          <ol class="csv-import-steps" aria-label="Tiến trình import">
            <li :aria-current="!csvPreview.length && !importResult ? 'step' : undefined">1. Chọn tệp</li>
            <li :aria-current="csvPreview.length && !importResult ? 'step' : undefined">2. Kiểm tra dữ liệu</li>
            <li :aria-current="importResult ? 'step' : undefined">3. Kết quả</li>
          </ol>
          <div class="csv-import-tools">
            <button type="button" class="act-btn" @click="downloadImportTemplate" :disabled="importing">
              Tải mẫu Excel
            </button>
            <button type="button" class="act-btn" :class="{ 'act-btn--go': !csvReadyCount || !!importResult }" @click="csvInput?.click()" :disabled="importing">
              {{ csvFile ? "Đổi tệp CSV" : "Chọn tệp CSV" }}
            </button>
            <input ref="csvInput" type="file" accept=".csv,text/csv" hidden @change="onCsvFile" />
            <span v-if="csvFile" class="csv-file-name">{{ csvFile.name }}</span>
          </div>
          <p v-if="csvError" class="csv-import-error" role="alert">{{ csvError }}</p>
          <div v-if="csvPreview.length" class="csv-import-counts" role="status">
            <span>{{ csvPreview.length }} dòng</span>
            <span class="csv-count-ok">{{ csvReadyCount }} hợp lệ</span>
            <span class="csv-count-bad">{{ csvPreview.length - csvReadyCount }} lỗi</span>
          </div>
          <div v-if="csvPreview.length" class="csv-preview-wrap" role="region" aria-label="Xem trước dữ liệu CSV" tabindex="0">
            <table class="csv-preview-table">
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>SKU</th>
                  <th>Tên sản phẩm</th>
                  <th>Danh mục</th>
                  <th>Giá bán</th>
                  <th>Giá vốn</th>
                  <th>Tồn kho</th>
                  <th>Hành động</th>
                  <th>Kiểm tra</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in csvPreview" :key="r.row">
                  <td>{{ r.row }}</td>
                  <td>{{ r.product.id || "Tự động cấp" }}</td>
                  <td>{{ r.product.name }}</td>
                  <td>{{ categoryNames.get(r.product.category) ?? (r.product.category || "Chưa nhập") }}</td>
                  <td>{{ formatVnd(r.product.price) }}</td>
                  <td>
                    {{
                      r.product.costPrice
                        ? formatVnd(r.product.costPrice)
                        : "Chưa xác định"
                    }}
                  </td>
                  <td>{{ r.preserveStock ? "Giữ tồn hiện tại" : r.product.stock.toLocaleString("vi-VN") }}</td>
                  <td>{{ r.action === "create" ? "Thêm mới" : "Cập nhật" }}</td>
                  <td>
                    <span v-if="r.errors.length" class="csv-count-bad">{{
                      r.errors.join("; ")
                    }}</span><span
                      v-else-if="r.warnings.length"
                      class="csv-count-warn"
                      >{{ r.warnings.join("; ") }}</span
                    ><span v-else class="csv-count-ok">Hợp lệ</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="importResult" class="csv-import-result" role="status">
            Hoàn tất: {{ importResult.created }} thêm mới ·
            {{ importResult.updated }} cập nhật · {{ importResult.skipped }} bỏ
            qua do lỗi · {{ importResult.failed }} thất bại
          </div>
          <footer class="csv-import-foot">
            <button type="button" class="pos-btn" @click="closeCsvModal" :disabled="importing">
              Đóng
            </button>
            <button
              v-if="!importResult"
              type="button"
              class="pos-btn pos-btn--primary"
              :disabled="importing || loading || !csvReadyCount"
              @click="confirmCsvImport"
            >
              {{ importing ? "Đang nhập…" : csvReadyCount ? `Nhập ${csvReadyCount} dòng hợp lệ` : "Xác nhận import" }}
            </button>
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
        width="720px"
        max-width="96vw"
        tone="neon"
        :busy="loading || imageBusy || confirmOpen"
        @update:is-open="closeRightPanel"
      >
        <template #body>
          <div v-if="rightPanelProduct" class="rp-mode-tabs">
            <button
              type="button"
              class="rp-mode-tab"
              :class="{ active: rightPanelMode === 'detail' }"
              :disabled="loading || imageBusy || confirmOpen"
              @click="
                draft = null;
                rightPanelMode = 'detail';
              "
            >
              Chi tiết sản phẩm
            </button>
            <button
              type="button"
              class="rp-mode-tab"
              :class="{ active: rightPanelMode === 'form' }"
              :disabled="loading || imageBusy || confirmOpen"
              @click="openFormMode"
            >
              Chỉnh sửa
            </button>
          </div>

          <!-- DETAIL VIEW -->
          <div
            v-if="rightPanelMode === 'detail' && rightPanelProduct"
            class="detail-view"
            id="rpDetailView"
          >
            <div>
              <div
                class="flex flex-center gap-8 flex-wrap"
                style="justify-content: space-between"
              >
                <h3
                  class="mono"
                  style="
                    margin: 0;
                    font-size: 18px;
                    font-weight: 800;
                    color: var(--text-ink);
                  "
                >
                  {{ rightPanelProduct.name }}
                </h3>
                <span
                  class="tag-pos"
                  :class="`tag-pos--${stockTone(rightPanelProduct.stock, rightPanelProduct.target)}`"
                  >{{
                    stockLabel(
                      rightPanelProduct.stock,
                      rightPanelProduct.active,
                      rightPanelProduct.target,
                    )
                  }}</span
                >
              </div>
              <div
                class="mono"
                style="
                  font-size: var(--fs-xs);
                  color: var(--text-dim);
                  margin-top: 3px;
                "
              >
                {{ rightPanelProduct.id }}
              </div>
            </div>
            <div class="detail-meta-list tabular">
              <div class="detail-meta-row">
                <span>Mã SKU</span><b>{{ rightPanelProduct.id }}</b>
              </div>
              <div class="detail-meta-row">
                <span>Danh mục</span><b>{{ categoryName(rightPanelProduct.category) }}</b>
              </div>
              <div class="detail-meta-row">
                <span>Giá vốn bình quân</span
                ><b class="mono">{{
                  rightPanelProduct.costKnown
                    ? formatVnd(rightPanelProduct.costPrice ?? 0)
                    : "Chưa xác định"
                }}</b>
              </div>
              <div class="detail-meta-row">
                <span>Giá bán cơ sở</span
                ><b class="mono"
                  >{{ formatBasePrice(rightPanelProduct) }}<template v-if="basePrice(rightPanelProduct) !== null"> / {{ baseUnit(rightPanelProduct) }}</template><template
                    v-if="basePrice(rightPanelProduct) !== null && rightPanelProduct.costKnown && (rightPanelProduct.costPrice ?? 0) > 0"
                  >
                    · lãi
                    {{
                      grossMarginPct(
                        basePrice(rightPanelProduct) ?? 0,
                        rightPanelProduct.costPrice ?? 0,
                      )
                    }}%</template
                  ></b
                >
              </div>
              <div class="detail-meta-row">
                <span>Tồn kho</span>
                <b class="mono"
                  >{{ rightPanelProduct.stock
                  }}<template v-if="(rightPanelProduct.reservedQuantity ?? 0) > 0">
                    (khả dụng {{ rightPanelProduct.availableStock ?? rightPanelProduct.stock }}, đang giữ
                    {{ rightPanelProduct.reservedQuantity }})</template
                  > {{ baseUnit(rightPanelProduct) }}</b
                >
                <span
                  class="tag-pos tag-pos-small"
                  :class="`tag-pos--${stockTone(rightPanelProduct.stock, rightPanelProduct.target)}`"
                  >{{
                    stockLabel(
                      rightPanelProduct.stock,
                      rightPanelProduct.active,
                      rightPanelProduct.target,
                    )
                  }}</span
                >
              </div>
              <div class="detail-meta-row">
                <span>Đơn vị</span><b>{{ baseUnit(rightPanelProduct) }}</b>
              </div>
              <div class="detail-meta-row">
                <span>Thương hiệu</span
                ><b>{{ rightPanelProduct.brand || "—" }}</b>
              </div>
              <div class="detail-meta-row">
                <span>Xuất xứ</span><b>{{ rightPanelProduct.origin || "—" }}</b>
              </div>
            </div>
            <div class="detail-hero-img">
              <img
                :src="getProductImageSrc(rightPanelProduct)"
                :alt="rightPanelProduct.name"
              />
            </div>
            <div class="detail-actions">
              <button
                type="button"
                class="pos-btn pos-btn--primary flex-1"
                @click="
                  adjustStock(
                    rightPanelProduct,
                    getStockMeta(rightPanelProduct).suggestAdd,
                  )
                "
              >
                + Nhập bổ sung nhanh
              </button>
              <button
                type="button"
                class="pos-btn"
                @click="edit(rightPanelProduct ?? undefined)"
              >
                Chỉnh sửa SKU
              </button>
            </div>
          </div>

          <!-- FORM VIEW -->
          <div
            v-if="rightPanelMode === 'form' && draft"
            class="form-view"
            id="rpFormView"
            style="display: flex; flex-direction: column; gap: 12px"
          >
            <form
              :key="editingId ?? 'new-product'"
              @submit.prevent="save"
              id="product-edit-form"
              class="pos-form-grid"
            >
              <p v-if="error" class="form-error full" role="alert">{{ error }}</p>
              <fieldset class="product-form-section">
                <legend>Thông tin</legend>
                <div class="pos-field full">
                  <label for="product-name">Tên sản phẩm *</label>
                  <input
                    type="text"
                    id="product-name"
                    v-model="draft.name"
                    required
                    class="pos-input"
                    placeholder="VD: Trà Bí Đao Wonderfarm 310ml"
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
              </fieldset>
              <fieldset class="product-form-section">
                <legend>Giá &amp; quy cách</legend>
                <div class="pos-field">
                  <label for="product-price">Giá bán cơ sở (VNĐ)</label>
                  <div style="display: flex; gap: 6px; align-items: center">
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
                      class="act-btn"
                      title="Tính giá bán = 115% giá vốn (làm tròn 100đ)"
                      @click="applyRecommendedRetailPrice"
                    >
                      115%
                    </button>
                  </div>
                  <small
                    v-if="(draft.costPrice ?? 0) > 0 && draft.price <= (draft.costPrice ?? 0)"
                    style="color: var(--coral); font-weight: 700"
                  >
                    Cảnh báo: Giá bán đang thấp hơn hoặc bằng giá vốn (bán lỗ).
                  </small>
                  <small v-else-if="(draft.costPrice ?? 0) > 0" class="text-dim">
                    Biên lãi trên giá bán:
                    {{ grossMarginPct(draft.price, draft.costPrice ?? 0) }}% · Gợi ý
                    115%: {{ formatVnd(retailPriceFromCost(draft.costPrice ?? 0)) }}
                  </small>
                </div>
                <div class="pos-field">
                  <label for="product-cost">{{
                    editingId === null
                      ? "Giá vốn ban đầu (VNĐ)"
                      : "Giá vốn bình quân (VNĐ)"
                  }}</label>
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
                  <label for="product-unit">Đơn vị cơ sở (đơn vị tồn kho)</label>
                  <input
                    type="text"
                    id="product-unit"
                    v-model="draft.unit"
                    class="pos-input"
                    placeholder="hộp / gói / chai"
                  />
                  <small class="text-dim">Tồn kho luôn được quy đổi về đơn vị này.</small>
                </div>
                <div class="pos-field full">
                  <span class="product-uom-heading">Đơn vị bán / nhập bổ sung</span>
                  <div
                    v-for="(unit, index) in (draft.units || []).filter((item) => item.multiplier !== 1)"
                    :key="unit.id || index"
                    class="uom-admin-row"
                  >
                    <input
                      v-model="unit.name"
                      :aria-label="`Tên đơn vị bổ sung ${index + 1}`"
                      class="pos-input"
                      placeholder="Tên đơn vị: lốc, vỉ, thùng..."
                    />
                    <label class="uom-admin-field">
                      <span>Quy đổi</span>
                      <input
                        v-model.number="unit.multiplier"
                        type="number"
                        min="2"
                        step="1"
                        class="pos-input mono"
                      />
                    </label>
                    <label class="uom-admin-field">
                      <span>Giá bán (VNĐ)</span>
                      <input
                        v-model.number="unit.price"
                        type="number"
                        min="0"
                        step="1"
                        class="pos-input mono"
                      />
                    </label>
                    <button
                      type="button"
                      class="pos-btn"
                      @click="removeProductUnit((draft.units || []).indexOf(unit))"
                    >
                      Bỏ
                    </button>
                  </div>
                  <div>
                    <button type="button" class="pos-btn" @click="addProductUnit">
                      + Thêm đơn vị
                    </button>
                  </div>
                  <small class="text-dim"
                    >Ví dụ: 1 lốc = 4 hộp, 1 thùng = 24 lon; giá bán mỗi đơn vị đặt riêng theo quy cách.</small
                  >
                </div>
              </fieldset>
              <fieldset class="product-form-section">
                <legend>Kho &amp; ảnh</legend>
                <div class="pos-field">
                  <label for="product-stock">{{
                    editingId === null
                      ? "Số lượng tồn kho ban đầu"
                      : "Tồn kho hiện tại"
                  }}</label>
                  <input
                    type="number"
                    id="product-stock"
                    v-model.number="draft.stock"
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
                <div class="pos-field full">
                  <label for="product-selling">Trạng thái kinh doanh</label>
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
                    <option value="1">Đang mở bán tại quầy &amp; app</option>
                    <option value="0">Tạm ngưng bán</option>
                  </select>
                </div>
                <div class="pos-field full upload-field-bottom">
                  <span class="product-uom-heading">Ảnh sản phẩm</span>
                  <div class="upload-box" :class="{ 'has-error': imageUploadError }">
                    <div class="upload-preview">
                      <img
                        width="72"
                        height="72"
                        :src="draft.imagePreviewUrl || getProductImageSrc(draft)"
                        v-if="!clearImageRequested && (draft.imagePreviewUrl || getProductImageSrc(draft))"
                        :alt="draft.name"
                      />
                    </div>
                    <div
                      style="
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        flex-wrap: wrap;
                        width: 100%;
                      "
                    >
                      <input
                        ref="imageInput"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        @change="chooseImage"
                      />
                      <span class="text-dim fs-2xs">{{
                        imageBusy
                          ? "Đang xử lý ảnh…"
                          : imageName ||
                            (draft.imagePreviewUrl || draft.imagePath
                              ? "Đã có ảnh sản phẩm"
                              : "Chưa chọn file ảnh mới")
                      }}</span>
                      <div style="display: flex; gap: 6px; flex-wrap: wrap">
                        <button
                          type="button"
                          class="pos-btn"
                          :disabled="imageBusy || loading"
                          @click="imageInput?.click()"
                          style="flex: 1"
                        >
                          Chọn ảnh tải lên
                        </button>
                        <button
                          type="button"
                          class="pos-btn"
                          :disabled="imageBusy || loading"
                          @click="clearImage"
                        >
                          Dùng ảnh mặc định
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
          <button
            type="button"
            class="pos-btn"
            :disabled="loading || imageBusy"
            @click="closeRightPanel"
          >
            {{ rightPanelMode === "form" ? "Hủy" : "Đóng" }}
          </button>
          <button
            v-if="rightPanelMode === 'form'"
            type="submit"
            form="product-edit-form"
            class="pos-btn pos-btn--primary"
            :disabled="loading || imageBusy || confirmOpen"
          >
            {{ loading ? "Đang lưu…" : "Lưu sản phẩm" }}
          </button>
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
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.rp-mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  background: var(--bg-pos);
  padding: 4px;
  border-radius: var(--radius-lg);
  border: 1.5px solid var(--line-crisp);
}
.rp-mode-tab {
  padding: 7px 10px;
  border-radius: var(--radius-md);
  border: none;
  background: transparent;
  color: var(--text-dim);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.rp-mode-tab.active {
  background: var(--surface-elev);
  color: var(--neon);
  border: 1px solid var(--line-neon-border);
}
.detail-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.detail-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.detail-hero-img {
  width: 100%;
  height: var(--component-hero-height);
  border-radius: var(--radius-lg);
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.detail-hero-img img {
  width: 100%;
  max-width: 100%;
  height: 100%;
  object-fit: scale-down;
  display: block;
  user-drag: none;
  -webkit-user-drag: none;
}
.detail-meta-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-crisp);
  border-radius: var(--radius-lg);
  padding: 12px 14px;
  font-size: var(--fs-xs);
}
.detail-meta-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
}
.detail-meta-row span {
  color: var(--text-dim);
}
.detail-meta-row b {
  color: var(--text-ink);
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
.upload-box {
  border: 1.5px dashed var(--line-bright);
  border-radius: var(--radius-lg);
  padding: 12px;
  background: var(--surface-elev);
  display: flex;
  align-items: center;
  gap: 12px;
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
.upload-box.has-error {
  border: 1.5px solid var(--coral);
  background: rgba(255, 107, 87, 0.07);
  box-shadow: 0 0 0 2px rgba(255, 107, 87, 0.12);
}
.upload-box.has-error .upload-preview {
  border-color: var(--coral);
}
.upload-preview {
  width: 72px;
  height: 72px;
  border-radius: 8px;
  border: 1.5px solid var(--line-bright);
  background: var(--bg-pos);
  overflow: hidden;
  flex-shrink: 0;
}
.upload-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  user-drag: none;
  -webkit-user-drag: none;
}

/* Desktop Right Panel: ảnh hiển thị lấp đầy phần không gian trống bên dưới thông tin */
@media (min-width: 861px) {
  #rpDetailView,
  #rpFormView {
    flex: 1 1 auto;
    min-height: 0;
  }

  #rpDetailView .detail-hero-img {
    order: 2;
    flex: 1 1 0px;
    min-height: 190px;
    margin-top: 2px;
  }

  #rpDetailView > div:nth-child(1) {
    order: 0;
  }

  #rpDetailView .detail-meta-list {
    order: 1;
  }

  #rpDetailView .detail-actions {
    order: 3;
    margin-top: 0;
  }

  #rpFormView .upload-field-bottom {
    order: 2;
    flex: 1 1 auto;
    min-height: 165px;
    display: flex;
    flex-direction: column;
  }

  #rpFormView .upload-field-bottom .upload-box {
    flex: 1 1 auto;
    align-items: stretch;
    flex-direction: column;
  }

  #rpFormView .upload-field-bottom .upload-preview {
    width: 100%;
    flex: 1 1 auto;
    min-height: 120px;
    height: auto;
  }

  #rpFormView > div:last-child {
    order: 3;
    margin-top: 0;
  }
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

@media (min-width: 861px) {
  #rpDetailView,
  #rpFormView {
    flex: 1 1 auto;
    min-height: 0;
  }

  #rpDetailView .detail-hero-img {
    order: 2;
    flex: 1 1 0px;
    min-height: var(--component-hero-height-desktop);
    margin-top: 2px;
  }

  #rpDetailView > div:nth-child(2) {
    order: 0;
  }

  #rpDetailView .detail-meta-list {
    order: 1;
  }

  #rpDetailView > div:last-child {
    order: 3;
    margin-top: 0;
  }

  #rpFormView .upload-field-bottom {
    order: 2;
    flex: 1 1 0px;
    min-height: 165px;
    display: flex;
    flex-direction: column;
  }

  #rpFormView .upload-field-bottom .upload-box {
    flex: 1 1 0px;
    align-items: stretch;
    flex-direction: column;
  }

  #rpFormView .upload-field-bottom .upload-preview {
    width: 100%;
    flex: 1 1 0px;
    min-height: 120px;
  }

  #rpFormView > div:last-child {
    order: 3;
    margin-top: 0;
  }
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

.csv-import-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(4, 6, 9, 0.76);
}
.csv-import-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(1180px, 96vw);
  max-height: 90dvh;
  min-height: 0;
  overflow: auto;
  padding: 18px;
  background: var(--surface-pos);
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-lg);
  box-shadow: var(--component-drawer-shadow);
  color: var(--text-ink);
}
.csv-import-head,
.csv-import-foot,
.csv-import-tools,
.csv-import-counts {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.csv-import-head h2 {
  margin: 0;
  font-size: var(--fs-md);
  font-weight: 800;
}
.csv-import-head p {
  margin: 4px 0 0;
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.csv-import-tools,
.csv-import-counts {
  justify-content: flex-start;
}
.csv-import-steps {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  list-style: none;
  margin: 0;
  padding: 8px 0;
  border-block: 1px solid var(--line-crisp);
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.csv-import-steps [aria-current="step"] {
  color: var(--neon);
  font-weight: 800;
}
.csv-import-panel:focus-visible,
.csv-preview-wrap:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: -2px;
}
.csv-file-name {
  color: var(--text-sub);
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
  min-width: 0;
}
.csv-preview-wrap {
  min-height: 72px;
  max-height: 52dvh;
  overflow: auto;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
}
.csv-preview-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-xs);
}
.csv-preview-table th,
.csv-preview-table td {
  padding: 9px 10px;
  text-align: left;
  border-bottom: 1px solid var(--line-crisp);
  vertical-align: top;
}
.csv-preview-table td {
  white-space: normal;
  overflow-wrap: anywhere;
}
.csv-count-ok {
  color: var(--neon);
}
.csv-count-bad,
.csv-import-error {
  color: var(--coral);
}
.csv-count-warn {
  color: var(--amber);
}
.csv-import-error {
  margin: 0;
  font-size: var(--fs-xs);
}
.csv-import-result {
  padding: 10px;
  background: var(--neon-soft);
  border-radius: var(--radius-md);
  font-size: var(--fs-xs);
}
.csv-import-foot {
  justify-content: flex-end;
  padding-top: 10px;
  border-top: 1px dashed var(--line-crisp);
}
.csv-import-foot button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@media (max-width: 600px) {
  .csv-import-backdrop {
    padding: 6px;
  }
  .csv-import-panel {
    width: 100%;
    max-height: 94dvh;
    padding: 12px;
  }
  .csv-import-tools button,
  .csv-import-foot button {
    min-height: 44px;
  }
  .csv-preview-table {
    min-width: 760px;
  }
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

#rpFormView .upload-field-bottom {
  min-height: 220px;
  flex-shrink: 0;
}
#rpFormView .upload-box {
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
}
#rpFormView .upload-preview {
  width: 100%;
  height: clamp(180px, 25vh, 260px);
  min-height: 180px;
  flex: 0 0 auto;
  box-sizing: border-box;
}
#rpFormView .upload-preview img {
  object-fit: contain;
}
@media (max-width: 860px) {
  #rpFormView .upload-field-bottom {
    min-height: 0;
  }
  #rpFormView .upload-preview {
    height: 180px;
    min-height: 180px;
  }
}
/* Product form: natural reading order; shared panel owns scrolling and footer. */
#rpFormView {
  flex: 0 0 auto;
  min-width: 0;
}
#rpFormView .pos-form-grid {
  align-items: start;
  gap: 14px 16px;
}
#rpFormView .pos-form-grid > * {
  order: 0;
  min-width: 0;
}
#rpFormView .pos-field label {
  line-height: 1.35;
  overflow-wrap: anywhere;
}
#rpFormView .upload-field-bottom {
  order: 0;
  min-height: 0;
  flex: none;
}
#rpFormView .upload-box {
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
}
#rpFormView .upload-preview {
  width: 112px;
  height: 112px;
  min-height: 112px;
  flex: 0 0 112px;
}
#rpFormView .upload-preview img {
  object-fit: contain;
}
.uom-admin-row {
  display: grid;
  grid-template-columns: minmax(120px, 1.2fr) minmax(84px, 0.7fr) minmax(116px, 1fr) auto;
  gap: 8px;
  align-items: end;
  margin: 8px 0;
}
.uom-admin-field {
  display: grid;
  gap: 4px;
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}
@media (max-width: 640px) {
  #rpFormView .pos-form-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  #rpFormView .upload-preview {
    width: 100%;
    height: 150px;
    flex: 0 0 auto;
  }
  .uom-admin-row {
    grid-template-columns: 1fr 1fr;
  }
  .uom-admin-row > input,
  .uom-admin-row > button {
    grid-column: 1 / -1;
  }
}

/* Product-only layout: retain POS shell, shared controls and modal focus contracts. */
:global(.pos-header-actions > .product-action-mobile) { display: none; }
.catalog-mobile-actions { display: grid; gap: 8px; }
.catalog-mobile-actions .pos-btn { min-height: 44px; }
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
  :global(.pos-header-actions > .product-action-desktop) { display: none; }
  :global(.pos-header-actions > .product-action-mobile) { display: inline-flex; }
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
</style>
