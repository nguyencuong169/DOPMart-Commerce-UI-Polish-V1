<script setup lang="ts">
import { watchEffect, nextTick } from "vue";
import { ref, reactive, onMounted, onUnmounted, computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useAdmin } from "../store";
import { AdminRequestError } from "../auth";
import { promotionTerms, promotionChanges, promotionDateValue, vietnamDateTimeInput } from "../utils/promotionEdit";
import { money } from "../domain";
import { printReceiptPaper } from "../utils/orderReceiptPrint";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import PosSelect from "../components/common/PosSelect.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosPagination from "../components/common/PosPagination.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import { useDialogFocus } from "../composables/useDialogFocus";
import { useToast } from "../composables/useToast";
import { focusAdminRowAction, provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { matchesAdminSearch } from "../utils/adminSearch";
import { comboSellingToggle, comboStatusDetails, type ComboStatusGroup } from "../utils/comboStatus";
import { voucherStates, voucherStatus } from "../utils/voucherStatus";
import type {
  KpiMetricItem,
  Promotion,
  PromotionUpsert,
} from "../types/admin";

type PromoView = {
  id: string;
  code: string;
  tag: string;
  occasion: string;
  scenario: string;
  targetMode: string;
  targetSku: string;
  targetCategory: string;
  name: string;
  scope: string;
  discountPct: number;
  maxDiscount: number;
  benefit: string;
  minOrder: number;
  minQty: number;
  firstOrderOnly: boolean;
  startDate: string;
  endDate: string;
  usedCount?: number;
  noShippingBenefit: boolean;
  quantityLimit: number;
  enabled: boolean;
  status: keyof typeof voucherStates;
};

type ComboItem = {
  sku: string;
  name: string;
  unit: string;
  qty: number;
  retailPrice: number;
  costPrice: number | null;
  costKnown?: boolean;
  lineGross: number;
  lineCost: number | null;
  lineDiscount: number;
  lineNet: number;
  maxBundlesBySku: number;
};

type Combo = {
  code: string;
  name: string;
  items: { sku: string; qty: number }[];
  comboPrice: number;
  startDate: string;
  endDate: string;
  dailyHours: string;
  quantitySold: number;
  allowStackPromo: boolean;
  status: ComboStatusGroup;
  statusDetails: ReturnType<typeof comboStatusDetails>;
  toggleLabel: string;
  itemsResolved?: ComboItem[];
  totalRetail?: number;
  totalDiscount?: number;
  savePct?: number;
  availableSets?: number;
};

declare global {
  interface Window {
    __refreshComboPreview?: () => void;
  }
}

const route = useRoute();
const catalog = useAdmin();
const { showToast } = useToast();

const searchQuery = useAdminHeaderSearch();
const categoryFilter = ref<string>("all");
const voucherStatusFilter = ref("all");
const comboStatusFilter = ref("all");
const promoWrites = ref(new Set<string>());
const comboWrites = ref(new Set<string>());
const promoClock = ref(Date.now());
let promoTimer: ReturnType<typeof setInterval>;
const syncPromoClock = () => { if (!document.hidden) promoClock.value = Date.now(); };
onMounted(() => {
  promoTimer = setInterval(syncPromoClock, 15_000);
  document.addEventListener("visibilitychange", syncPromoClock);
});
onUnmounted(() => {
  clearInterval(promoTimer);
  document.removeEventListener("visibilitychange", syncPromoClock);
});
const promoModule = ref<"vouchers" | "combos">("vouchers");
const period = ref<string>("today");
const drawerOpen = ref(false);
const drawerPanel = ref<HTMLElement | null>(null);
useDialogFocus(drawerOpen, drawerPanel, { onClose: closeDrawer });
const drawerTitle = ref<string>("");
type PromoPrintSlip = {
  title: string;
  code: string;
  name?: string;
  status: string;
  valueLabel: string;
  value: string;
  summary: string;
  details: { label: string; value: string }[];
  items?: ComboItem[];
  note?: string;
};
const printSlip = ref<PromoPrintSlip | null>(null);
const printPaper = ref<HTMLElement | null>(null);
type DrawerReceiptState =
  | { kind: "promo"; promo: PromoView; stampCls: string; stampText: string }
  | { kind: "combo"; combo: Combo; calc: Combo; comboGrossProfit: number | null; stampCls: string; stampText: string };
const drawerReceipt = ref<DrawerReceiptState | null>(null);
const promoEditor = ref<Promotion | null>(null);
const promoDraft = ref({
  kind: "percent" as Promotion["kind"], value: "" as string | number,
  minimum: "" as string | number, quantityLimit: "" as string | number, accountLimit: 1 as string | number,
  active: false, startsAt: "", endsAt: "",
});
const creatingPromo = ref(false);
const newCode = ref("");
type PromoInput = "code" | "value" | "minimum" | "quantityLimit" | "accountLimit" | "startsAt" | "endsAt" | "active";
const promoFieldError = ref<{field: PromoInput; message: string} | null>(null);
const promoEditorError = ref("");
const promoEditorConflict = ref(false);
const promoEditorBusy = ref(false);



const kpiItems = computed<KpiMetricItem[]>(() => {
  const activePromotions = activePromoCount.value;
  const activeCombos = comboData.value.filter((combo) => combo.status === "active").length;

  return [
    {
      id: "active-promotions",
      code: "PRM_01 // PROMO_ACTIVE",
      tag: "VOUCHER",
      label: "Khuyến mãi đang hoạt động",
      value: `${activePromotions} mã`,
      delta: "THEO TRẠNG THÁI API",
      deltaTone: "up",
      tone: "neon",
      hint: "Mã đang áp dụng",
    },
    {
      id: "active-combos",
      code: "PRM_02 // COMBO_LIVE",
      tag: "BUNDLE",
      label: "Combo đang mở bán",
      value: `${activeCombos} gói`,
      delta: "THEO TRẠNG THÁI API",
      deltaTone: "up",
      tone: "amber",
      hint: "Tổng số gói đang bán",
    },
    {
      id: "total-combos",
      code: "PRM_03 // COMBO_TOTAL",
      tag: "CATALOG",
      label: "Tổng Combo đã tạo",
      value: `${catalog.combos.length} gói`,
      delta: "BAO GỒM ĐANG BÁN & TẠM DỪNG",
      deltaTone: "sky",
      tone: "sky",
      hint: `Đã bán ${totalComboSold.value} suất`,
    },
  ];
});

// ── Combo builder dùng catalog sản phẩm thật từ API ──
const posProductsCatalog = computed(() =>
  catalog.products
    .filter((p) => p.active && p.category !== "combo")
    .map((p) => ({
      sku: p.id,
      name: p.name,
      category: p.category,
      retailPrice: p.price,
      costPrice: p.costKnown ? p.costPrice : null,
      stock: p.stock,
      unit: p.unit || "món",
    })),
);

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function mapPromotion(p: Promotion): PromoView {
  const isPercent = p.kind === "percent";
  const noShippingBenefit = p.kind === "shipping";
  const status = voucherStatus(p, promoClock.value);
  return {
    id: p.id,
    code: p.code,
    tag: p.kind.toUpperCase(),
    occasion: noShippingBenefit ? "Mã vận chuyển cũ" : isPercent ? "Giảm phần trăm" : "Giảm cố định",
    scenario: "Chương trình hệ thống",
    targetMode: "all",
    targetSku: "",
    targetCategory: "",
    name: `Mã ${p.code}`,
    scope: [p.minimum > 0 ? `Món nguyên giá tối thiểu ${formatVnd(p.minimum)}` : "Chỉ món lẻ nguyên giá DOP", p.quantityLimit > 0 ? `Tối đa ${p.quantityLimit} lượt` : p.dailyAccountGroup ? "Chưa đặt giới hạn" : "Không giới hạn lượt", ...(p.dailyAccountGroup?["1 mã khai trương/ngày/tài khoản"]:p.accountLimit?[p.accountLimit+" lượt/tài khoản"]:[])].join(" • "),
    discountPct: isPercent ? p.value : 0,
    maxDiscount: !isPercent ? p.value : 0,
    benefit:
      p.kind === "shipping"
        ? "Không áp dụng: giao nội bộ đã miễn phí"
        : isPercent
          ? `Giảm ${p.value}%${p.minimum > 0 ? ` (món nguyên giá từ ${formatVnd(p.minimum)})` : ""}`
          : `Giảm ${formatVnd(p.value)}${p.minimum > 0 ? ` (món nguyên giá từ ${formatVnd(p.minimum)})` : ""}`,
    minOrder: p.minimum,
    minQty: 1,
    firstOrderOnly: false,
    startDate: fmtDate(p.startsAt),
    endDate: fmtDate(p.endsAt),
    usedCount: p.usedCount,
    quantityLimit: p.quantityLimit,
    noShippingBenefit,
    enabled: p.active,
    status,
  };
}

const promoList = computed<PromoView[]>(() => catalog.promotions.map(mapPromotion));

const promoCount = computed(() => promoList.value.length);
const activePromoCount = computed(() => promoList.value.filter((p) => p.status === "active").length);

const comboData = computed<Combo[]>(() => catalog.combos.map((c) => {
  const statusDetails = comboStatusDetails(c, promoClock.value);
  return {
    code: c.code,
    name: c.name,
    items: c.items.map((i) => ({ sku: i.productId, qty: i.qty })),
    comboPrice: c.comboPrice,
    startDate: c.startDate ? new Date(c.startDate).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
    endDate: c.endDate ? new Date(c.endDate).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
    dailyHours: c.dailyHours ?? "",
    quantitySold: c.quantitySold,
    allowStackPromo: false,
    status: statusDetails.group,
    statusDetails,
    toggleLabel: comboSellingToggle(c).label,
    itemsResolved: c.itemsResolved,
    totalRetail: c.totalRetail,
    totalDiscount: c.totalDiscount,
    savePct: c.savePct,
    availableSets: c.availableSets,
  };
}));

const comboCount = computed(() => catalog.combos.length);
const totalComboSold = computed(() => catalog.combos.reduce((n, c) => n + c.quantitySold, 0));

function formatVnd(amount: number): string {
  return money(amount);
}

function closeDrawer() {
  if (promoEditorBusy.value) return;
  promoEditor.value = null;
  drawerReceipt.value = null;
  drawerOpen.value = false;
  printSlip.value = null;
  drawerTitle.value = "";
}

function printDrawerReceipt() {
  if (!drawerOpen.value || promoEditor.value || !printPaper.value) return;
  try {
    printReceiptPaper(printPaper.value);
  } catch {
    showToast("Không mở được hộp thoại in. Vui lòng thử lại.", "coral");
  }
}

function evaluateComboBreakdown(combo: Combo): Combo {
  if(combo.itemsResolved)return combo;
  const enriched: ComboItem[] = combo.items.flatMap((it) => {
    const prod = posProductsCatalog.value.find((p) => p.sku === it.sku);
    if(!prod)return [];
    const costPrice = prod.costPrice ?? null;
    const lineGross = prod.retailPrice * it.qty;
    const lineCost = costPrice === null ? null : costPrice * it.qty;
    const maxBundlesBySku = Math.floor(prod.stock / Math.max(1, it.qty));
    return [{
      sku: prod.sku,
      name: prod.name,
      unit: prod.unit,
      qty: it.qty,
      retailPrice: prod.retailPrice,
      costPrice,
      costKnown: costPrice !== null,
      lineGross,
      lineCost,
      lineDiscount: 0,
      lineNet: lineGross,
      maxBundlesBySku,
    }];
  });

  const totalRetail = enriched.reduce((s, x) => s + x.lineGross, 0);
  const totalDiscount = Math.max(0, totalRetail - combo.comboPrice);
  const availableSets = enriched.length
    ? Math.min(...enriched.map((x) => x.maxBundlesBySku))
    : 0;

  let allocatedSum = 0;
  const lines = enriched.map((item, idx) => {
    let lineDiscount = 0;
    if (totalRetail > 0 && totalDiscount > 0) {
      if (idx === enriched.length - 1) {
        lineDiscount = Math.max(0, totalDiscount - allocatedSum);
      } else {
        lineDiscount = Math.round((totalDiscount * item.lineGross) / totalRetail);
        allocatedSum += lineDiscount;
      }
    }
    const lineNet = Math.max(0, item.lineGross - lineDiscount);
    return { ...item, lineDiscount, lineNet };
  });

  const savePct = totalRetail > 0 ? Math.floor(totalDiscount * 100 / totalRetail) : 0;

  return {
    ...combo,
    itemsResolved: lines,
    totalRetail,
    totalDiscount,
    savePct,
    availableSets,
  } as Combo;
}

const voucherSearchResults = computed(() => promoList.value.filter((p) => {
  const typeMatches = categoryFilter.value === "all" || p.tag.toLowerCase() === categoryFilter.value;
  return typeMatches && matchesAdminSearch(searchQuery.value, p.code, p.name, p.scope, p.occasion, p.benefit, voucherStates[p.status].label);
}));
const voucherStatusOptions = computed(() => [
  { label: "Mọi trạng thái", value: "all" },
  ...Object.entries(voucherStates).map(([value, state]) => ({
    label: `${state.label} (${voucherSearchResults.value.filter((p) => p.status === value).length})`,
    value,
  })),
]);
const filteredVouchers = computed(() => voucherSearchResults.value.filter(
  (p) => voucherStatusFilter.value === "all" || p.status === voucherStatusFilter.value,
));

const comboSearchResults = computed(() => comboData.value.filter(c => {
  const calc = evaluateComboBreakdown(c);
  return matchesAdminSearch(searchQuery.value, c.code, c.name, c.dailyHours, c.statusDetails.label, calc.itemsResolved?.map(l => `${l.sku} ${l.name}`));
}));
const comboStatusOptions = computed(() => [
  { label: 'Mọi trạng thái', value: 'all' },
  ...[
    { value: 'active', label: 'Đang bán' },
    { value: 'scheduled', label: 'Theo lịch' },
    { value: 'paused', label: 'Tạm ngừng' },
    { value: 'unavailable', label: 'Chưa khả dụng' },
  ].map(o => ({ ...o, label: `${o.label} (${comboSearchResults.value.filter(c => c.status === o.value).length})` })),
]);
const filteredCombos = computed(() => comboSearchResults.value.filter(c =>
  comboStatusFilter.value === 'all' || c.status === comboStatusFilter.value,
));

const pageSize = 5;
const voucherPage = ref(1);
const comboPage = ref(1);
const voucherPages = computed(() => Math.max(1, Math.ceil(filteredVouchers.value.length / pageSize)));
const comboPages = computed(() => Math.max(1, Math.ceil(filteredCombos.value.length / pageSize)));
watch(searchQuery, () => { voucherPage.value = 1; comboPage.value = 1; });
watch([categoryFilter, voucherStatusFilter], () => { voucherPage.value = 1; });
watch(comboStatusFilter, () => { comboPage.value = 1; });
watch(voucherPages, count => { voucherPage.value = Math.min(voucherPage.value, count); });
watch(comboPages, count => { comboPage.value = Math.min(comboPage.value, count); });

const pagedVouchers = computed(() => {
  const list = filteredVouchers.value;
  const start = (Math.min(voucherPage.value, voucherPages.value) - 1) * pageSize;
  return list.slice(start, start + pageSize).map((p) => {
    const condParts: string[] = [];
    if (p.firstOrderOnly) condParts.push("Đơn đầu thành viên mới");
    if (p.minQty > 1) condParts.push(`SL ≥ ${p.minQty}`);
    if (p.minOrder > 0) condParts.push(`Đơn ≥ ${formatVnd(p.minOrder)}`);
    const conditionText = condParts.length ? condParts.join(" • ") : "Không giới hạn đơn tối thiểu";
    return { ...p, conditionText };
  });
});

const pagedCombos = computed(() => {
  const list = filteredCombos.value;
  const start = (Math.min(comboPage.value, comboPages.value) - 1) * pageSize;
  return list.slice(start, start + pageSize).map((c) => evaluateComboBreakdown(c));
});

async function togglePromoStatus(code: string) {
  // Use the persisted API record: promoList formats dates for display and must
  // never be used as the source of values for a write operation.
  const current = catalog.promotions.find((item) => item.code === code);
  if (!current || promoWrites.value.has(code) || (current.kind === "shipping" && !current.active)) return;
  promoWrites.value.add(code);
  try {
    await catalog.updatePromotion(current, { active: !current.active });
    showToast(current.active ? `Đã tạm dừng ${code}` : `Đã bật ${code}. Hiệu lực theo thời hạn và lượt dùng.`, "neon");
  } catch (error) {
    if (error instanceof AdminRequestError && error.code === "PROMOTION_CHANGED") {
      await catalog.loadPromotions().catch(() => {});
      showToast("Mã đã thay đổi ở phiên khác. Kiểm tra lại trạng thái.", "amber");
    } else if(error instanceof AdminRequestError&&error.code?.startsWith("VOUCHER_CAMPAIGN_"))showToast(error.message,"coral");
    else showToast("Không cập nhật được khuyến mãi", "coral");
  } finally {
    promoWrites.value.delete(code);
  }
}

function editPromo(code?: string) {
  if (promoEditorBusy.value) return;
  const p: Promotion | undefined = code === undefined
    ? { id: "", code: "", kind: "percent", value: 0, minimum: 0, quantityLimit: 0, accountLimit:1,
        active: false, startsAt: null, endsAt: null }
    : catalog.promotions.find(item => item.code === code);
  if (p) populatePromoEditor(p, code === undefined);
}
function populatePromoEditor(p: Promotion, creating: boolean) {
  creatingPromo.value = creating;
  newCode.value = "";
  promoEditor.value = { ...p };
  promoDraft.value = {
    ...promotionTerms(p),
    accountLimit:p.accountLimit??0,
    startsAt: vietnamDateTimeInput(p.startsAt),
    endsAt: vietnamDateTimeInput(p.endsAt),
  };
  promoFieldError.value = null;
  promoEditorError.value = "";
  promoEditorConflict.value = false;
  if (creating) promoDraft.value.value = "";
  drawerTitle.value = creating ? "Tạo voucher" : `Sửa mã ${p.code}`;
  drawerOpen.value = true;
}

async function reloadPromoEditor() {
  const p = promoEditor.value;
  if (!p || promoEditorBusy.value) return;
  promoEditorBusy.value = true;
  try {
    await catalog.loadPromotions();
    const latest = catalog.promotions.find(item => item.id === p.id);
    if (!latest) {
      promoEditorError.value = "Không còn tìm thấy mã giảm giá này.";
      return;
    }
    populatePromoEditor(latest, false);
    await nextTick();
    drawerPanel.value?.focus({ preventScroll: true });
  } catch {
    promoEditorError.value = "Không tải lại được mã. Thử lại.";
  } finally { promoEditorBusy.value = false; }
}

async function markPromoError(field: PromoInput, message: string) {
  promoFieldError.value = {field, message};
  await nextTick();
  drawerPanel.value?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
}

async function saveEditedPromo() {
  const p = promoEditor.value;
  if (!p || promoEditorBusy.value || promoEditorConflict.value || promoWrites.value.has(p.code)) return;
  promoFieldError.value = null;
  promoEditorError.value = "";
  const creating = creatingPromo.value;
  const rawCode = newCode.value.trim();
  if (creating && !/^[A-Za-z0-9_-]{1,50}$/.test(rawCode))
    return markPromoError("code", "Nhập 1–50 ký tự A–Z, số, gạch ngang hoặc gạch dưới.");
  const code = creating ? rawCode.toUpperCase() : p.code;
  const draft = promoDraft.value;
  const isPercent = draft.kind === "percent";
  function numberInput(input: number | string, min: number, max: number) {
    const raw = String(input).trim();
    const value = Number(raw);
    return /^\d+$/.test(raw) && Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
  }
  const value = numberInput(draft.value, 1, isPercent ? 100 : 100000000);
  if (value === null) return markPromoError("value", isPercent ? "Nhập phần trăm nguyên từ 1 đến 100." : "Nhập số tiền nguyên từ 1 đến 100.000.000 ₫.");
  const minimum = numberInput(draft.minimum, 0, 100000000);
  if (minimum === null) return markPromoError("minimum", "Nhập số tiền nguyên từ 0 đến 100.000.000 ₫.");
  const quantityLimit = numberInput(draft.quantityLimit, 0, 100000000);
  if (quantityLimit === null) return markPromoError("quantityLimit", "Nhập số nguyên từ 0 đến 100.000.000.");
  const accountLimit=numberInput(draft.accountLimit,0,100000000);
  if(accountLimit===null)return markPromoError("accountLimit","Nhập số lượt mỗi tài khoản: 0 trở lên.");
  let startsAt: string | null, endsAt: string | null;
  try { startsAt = promotionDateValue(draft.startsAt, p.startsAt); }
  catch { return markPromoError("startsAt", "Thời gian bắt đầu không hợp lệ."); }
  try { endsAt = promotionDateValue(draft.endsAt, p.endsAt); }
  catch { return markPromoError("endsAt", "Thời gian kết thúc không hợp lệ."); }
  if (startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt))
    return markPromoError("endsAt", "Thời gian kết thúc phải sau thời gian bắt đầu.");
  if (draft.kind === "shipping" && draft.active)
    return markPromoError("active", "Không thể bật mã phí vận chuyển vì giao nội bộ đã miễn phí.");
  if(p.dailyAccountGroup&&draft.active){
    if(quantityLimit===0)return markPromoError("quantityLimit","Voucher khai trương cần giới hạn lượt dùng lớn hơn 0.");
    if(!startsAt||(Date.parse(startsAt)+7*3600000)%86400000!==0)
      return markPromoError("startsAt","Chọn ngày khai trương bắt đầu lúc 00:00 giờ Việt Nam.");
    if(!endsAt||Date.parse(endsAt)-Date.parse(startsAt)!==3*86400000)
      return markPromoError("endsAt","Kết thúc lúc 00:00 sau đúng 3 ngày khai trương.");
  }
  const terms = { ...draft, value, minimum, quantityLimit, accountLimit, startsAt, endsAt };
  const changes = promotionChanges(p, terms);
  if (!creating && !Object.keys(changes).length) { closeDrawer(); return; }
  promoEditorBusy.value = true;
  promoWrites.value.add(p.code);
  let saved = false;
  try {
    if (creating) await catalog.createPromotion(code, terms);
    else await catalog.updatePromotion(p, changes);
    saved = true;
    showToast(`Đã lưu mã ${code}`, "neon");
  } catch (error) {
    if (creating && error instanceof AdminRequestError && error.code === "PROMOTION_EXISTS") {
      promoFieldError.value = {field:"code", message:"Mã đã tồn tại. Hãy chọn mã khác."};
      return;
    }
    promoEditorConflict.value = error instanceof AdminRequestError && error.code === "PROMOTION_CHANGED";
    promoEditorError.value = promoEditorConflict.value
      ? "Mã đã thay đổi ở phiên khác. Tải lại để xem bản mới; các chỉnh sửa chưa lưu sẽ bị bỏ."
      : error instanceof Error ? error.message : "Không lưu được mã. Thử lại.";
  } finally {
    promoEditorBusy.value = false;
    promoWrites.value.delete(p.code);
    if (promoFieldError.value?.field === "code") { await nextTick(); drawerPanel.value?.querySelector<HTMLInputElement>('#voucher-code')?.focus(); }
  }
  if (saved) closeDrawer();
}

function openPromoCoupon(code: string) {
  const p = promoList.value.find((item) => item.code === code);
  if (!p) return;
  const isActive = p.status === "active";
  const stampCls = isActive ? "r80-status-stamp--done" : p.status === "scheduled" ? "r80-status-stamp--go" : "r80-status-stamp--wait";
  const stampText = voucherStates[p.status].label.toLocaleUpperCase("vi");
  printSlip.value = {
    title: "PHIẾU KHUYẾN MÃI BÁN LẺ",
    code: p.code,
    status: stampText,
    valueLabel: p.noShippingBenefit ? "VOUCHER VẬN CHUYỂN CŨ" : "MỨC GIẢM",
    value: p.noShippingBenefit ? "Không áp dụng" : p.tag === "PERCENT" ? p.discountPct + "%" : formatVnd(p.maxDiscount),
    summary: p.noShippingBenefit ? "Giao nội bộ đã miễn phí."
      : p.minOrder > 0 ? "Món nguyên giá tối thiểu " + formatVnd(p.minOrder) : "Không yêu cầu giá trị đơn tối thiểu",
    details: [
      { label: "Bắt đầu", value: p.startDate || "Không giới hạn" },
      { label: "Kết thúc", value: p.endDate || "Không hết hạn" },
      { label: "Lượt đã dùng", value: String(p.usedCount ?? "—") },
      { label: "Giới hạn sử dụng", value: p.quantityLimit > 0 ? p.quantityLimit + " lượt" : "Không giới hạn lượt" },
    ],
  };
  promoEditor.value = null;
  drawerTitle.value = `BIÊN LAI 80MM // ${p.code}`;
  drawerReceipt.value = { kind: "promo", promo: p, stampCls, stampText };
  drawerOpen.value = true;
}

async function toggleComboStatus(code: string) {
  const combo = catalog.combos.find(item => item.code === code);
  if (!combo || comboWrites.value.has(code)) return;
  comboWrites.value.add(code);
  const { opening, status: nextStatus } = comboSellingToggle(combo);
  try {
    const updated = await catalog.updateComboSellingStatus(combo.id, nextStatus);
    const status = comboStatusDetails(updated);
    showToast(opening ? `Đã bật bán · ${status.label}` : 'Đã tắt bán combo', opening && status.group !== 'active' ? 'amber' : 'neon');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Không cập nhật được combo', 'coral', 5500);
  } finally {
    comboWrites.value.delete(code);
  }
}

function openComboReceipt(code: string) {
  const c = comboData.value.find((item) => item.code === code);
  if (!c) return;
  const calc = evaluateComboBreakdown(c);
  const comboCostKnown = Boolean(calc.itemsResolved?.length) && calc.itemsResolved!.every((line) => line.lineCost !== null);
  const comboGrossProfit = comboCostKnown
    ? calc.comboPrice - calc.itemsResolved!.reduce((sum, line) => sum + (line.lineCost ?? 0), 0)
    : null;
  const isActive = c.status === "active";
  const stampCls = isActive ? "r80-status-stamp--done" : c.status === "scheduled" ? "r80-status-stamp--go" : "r80-status-stamp--wait";
  const stampText = c.statusDetails.label.toLocaleUpperCase("vi");
  printSlip.value = {
    title: "CHI TIẾT GÓI COMBO BÁN LẺ",
    code: c.code,
    name: c.name,
    status: stampText,
    valueLabel: "GIÁ BÁN COMBO",
    value: formatVnd(calc.comboPrice),
    summary: "Tiết kiệm " + formatVnd(calc.totalDiscount ?? 0) + " (" + (calc.savePct ?? 0) + "%)",
    details: [
      { label: "Bắt đầu", value: c.startDate || "Không giới hạn" },
      { label: "Kết thúc", value: c.endDate || "Không hết hạn" },
      { label: "Khung giờ bán", value: c.dailyHours || "Cả ngày" },
      { label: "Suất khả dụng", value: calc.availableSets == null ? "—" : calc.availableSets + " suất" },
      { label: "Tổng giá lẻ", value: formatVnd(calc.totalRetail ?? 0) },
    ],
    items: calc.itemsResolved ?? [],
    note: comboGrossProfit === null ? "Chưa đủ dữ liệu giá vốn để tính lãi gộp"
      : "Lãi gộp ước tính: " + formatVnd(comboGrossProfit) + " / suất",
  };
  promoEditor.value = null;
  drawerTitle.value = `BILL_COMBO_80MM // ${c.code}`;
  drawerReceipt.value = { kind: "combo", combo: c, calc, comboGrossProfit, stampCls, stampText };
  drawerOpen.value = true;
}


const refreshing = ref(false);
async function loadPromotions(notify = false) {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await Promise.all([catalog.load(), catalog.loadCombos(), catalog.loadPromotions()]);
    if (notify) showToast("Đã làm mới khuyến mãi và combo", "neon");
  } catch {
    showToast("Không tải được danh sách khuyến mãi", "coral");
  } finally {
    refreshing.value = false;
  }
}

// Provide header actions for AdminShell


onMounted(() => {
  loadPromotions();
});
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([
  {type:'module',id:'create-voucher',label:'Tạo voucher',primary:true,onClick:()=>editPromo()},
  {type:'button',label:refreshing.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:refreshing.value,onClick:()=>{void loadPromotions(true);}}]));
</script>
<template>

    <!-- MODULE SWITCHER -->
    <div class="module-switch-bar">
      <div class="module-tabs">
        <button
          type="button"
          class="module-tab-btn"
          :class="{ active: promoModule === 'vouchers' }"
          :aria-pressed="promoModule === 'vouchers'"
          @click="promoModule = 'vouchers'"
        >
          <span>Mã giảm giá</span>
          <span class="m-pill">{{ promoCount }}</span>
        </button>
        <button
          type="button"
          class="module-tab-btn"
          :class="{ active: promoModule === 'combos' }"
          :aria-pressed="promoModule === 'combos'"
          @click="promoModule = 'combos'"
        >
          <span>Ưu đãi trong combo</span>
          <span class="m-pill">{{ comboCount }}</span>
        </button>
      </div>
      <RouterLink v-if="promoModule === 'combos'" class="pos-btn pos-btn--primary" to="/combos">Quản lý combo bán</RouterLink>
    </div>

    <details class="promo-insights">
      <summary>Chỉ số khuyến mãi và combo</summary>
      <section class="pos-kpis" aria-label="Chỉ số khuyến mãi và combo">
        <KpiTicketCard v-for="kpi in kpiItems" :key="kpi.id" :item="kpi" :interactive="false" />
      </section>
    </details>

    <!-- VOUCHER VIEW -->
    <section
      v-if="promoModule === 'vouchers'"
      class="receipt-ticket receipt-ticket--full-height"
      id="promoSection"
    >
      <PosPanelHead
        title="Chương trình mã giảm giá"
        subtitle="Dùng khi thanh toán · Lượt dùng không tính đơn đã hủy"
        :tagLabel="`HIỂN THỊ ${filteredVouchers.length} / ${promoCount} MÃ`"
        tagTone="neon"
      />

      <div class="filter-toolbar voucher-filter-toolbar">
        <PosSelect
          v-model="voucherStatusFilter"
          :options="voucherStatusOptions"
          aria-label="Trạng thái voucher"
        />
        <PosSelect
          v-model="categoryFilter"
          :options="[
            { label: 'Mọi loại mã', value: 'all' },
            { label: 'Giảm theo phần trăm', value: 'percent' },
            { label: 'Giảm theo số tiền', value: 'fixed' },
            { label: 'Mã vận chuyển cũ', value: 'shipping' },
          ]"
          aria-label="Loại mã voucher"
        />
        <PosPagination v-if="voucherPages > 1" v-model:page="voucherPage" :total-pages="voucherPages" label="Phân trang voucher" />
      </div>

      <!-- DESKTOP TABLE WITH OVERFLOW + STICKY HEADER -->
      <div class="pos-table-wrap">
        <table class="pos-table" id="promoTable">
          <thead>
            <tr>
              <th>Mã &amp; Sự kiện</th>
              <th>Chương trình &amp; Phạm vi</th>
              <th>Mức giảm &amp; Điều kiện</th>
              <th>Trạng thái &amp; hiệu lực</th>
              <th>Lượt dùng</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody id="promoBody">
            <tr
              v-for="p in pagedVouchers"
              :key="p.code"
              class="promo-row"
            >
              <td class="mono" style="white-space: nowrap;">
                <div class="promo-box" style="min-width: 0;">
                  <div class="promo-thumb">{{ p.tag }}</div>
                  <div>
                    <div style="font-weight: 800; color: var(--neon);">
                      {{ p.code }}
                    </div>
                    <div
                      style="font-size: var(--fs-2xs); color: var(--amber);"
                    >
                      {{ p.occasion }}
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <div class="promo-title">{{ p.name }}</div>
                <div class="promo-meta">{{ p.scope }}</div>
              </td>
              <td>
                <div
                  style="font-weight: 700; color: var(--text-ink);"
                >
                  {{ p.benefit }}
                </div>
                <div
                  class="mono"
                  style="font-size: var(--fs-2xs); color: var(--text-dim);"
                >
                  {{ p.conditionText }}
                </div>
              </td>
              <td
                class="mono"
                style="white-space: nowrap; font-size: var(--fs-2xs);"
              >
                <div style="color: var(--text-sub);">
                  <PosStatusTag
                    :label="voucherStates[p.status].label"
                    :tone="voucherStates[p.status].tone"
                  />
                </div>
                <div class="promo-meta">{{ p.startDate ? `Từ ${p.startDate}` : 'Không giới hạn ngày bắt đầu' }}</div>
                <div class="promo-meta">{{ p.endDate ? `Đến ${p.endDate}` : 'Không có ngày hết hạn' }}</div>
              </td>
              <td>
                <span v-if="p.usedCount !== undefined" class="mono">{{ p.usedCount }}{{ p.quantityLimit > 0 ? ` / ${p.quantityLimit}` : "" }} lượt</span>
                <span v-else class="promo-meta">Chưa ghi nhận</span>
              </td>
              <td style="white-space: nowrap;">
                <div class="act-group">
                  <button
                    type="button"
                    class="act-btn act-btn--go"
                    :disabled="promoWrites.has(p.code) || (p.noShippingBenefit && !p.enabled)"
                    @click.stop="togglePromoStatus(p.code)"
                  >
                    {{ p.enabled ? 'Tạm dừng' : 'Bật lại' }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    :data-admin-row-focus="`voucher:edit:${p.code}`" @click.stop="editPromo(p.code)"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    :data-admin-row-focus="`voucher:print:${p.code}`" @click.stop="openPromoCoupon(p.code)"
                  >
                    Tem 80mm
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="pagedVouchers.length === 0">
              <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-dim);">
                {{ refreshing ? "Đang tải mã giảm giá…" : "Không có mã giảm giá phù hợp." }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mobile-cards-list" id="mobilePromoList">
        <p v-if="!pagedVouchers.length && !refreshing" class="pos-empty-cell">Không có mã giảm giá phù hợp.</p>
        <div
          v-for="p in pagedVouchers"
          :key="p.code"
          class="m-promo-card"
          @click="focusAdminRowAction($event, `voucher:print:${p.code}`); openPromoCoupon(p.code)"
        >
          <div class="m-promo-top">
            <span class="mono" style="font-weight: 800; color: var(--neon);">
              {{ p.code }} • {{ p.occasion }}
            </span>
            <PosStatusTag :label="voucherStates[p.status].label" :tone="voucherStates[p.status].tone" />
          </div>
          <div>
            <div class="promo-title">{{ p.name }}</div>
            <div class="promo-meta">{{ p.scope }} • {{ p.benefit }}</div>
            <div
              class="mono"
              style="font-size: var(--fs-2xs); color: var(--text-dim); margin-top: 3px;"
            >
              {{ p.startDate ? `Từ ${p.startDate}` : 'Không giới hạn ngày bắt đầu' }} ·
              {{ p.endDate ? `Đến ${p.endDate}` : 'Không có ngày hết hạn' }}
              <div>{{ p.usedCount === undefined ? 'Chưa ghi nhận lượt dùng' : `Đã dùng ${p.usedCount}${p.quantityLimit > 0 ? ` / ${p.quantityLimit}` : ''} lượt` }}</div>
            </div>
          </div>
          <div class="m-promo-foot" @click.stop>
            <button
              type="button"
              class="act-btn"
              :data-admin-row-focus="`voucher:edit:${p.code}`" @click.stop="editPromo(p.code)"
            >
              Sửa mã
            </button>
            <button type="button" class="act-btn" :data-admin-row-focus="`voucher:print:${p.code}`" @click.stop="openPromoCoupon(p.code)">Tem 80mm</button>
            <button
              type="button"
              class="act-btn act-btn--go"
              :disabled="promoWrites.has(p.code) || (p.noShippingBenefit && !p.enabled)"
                    @click.stop="togglePromoStatus(p.code)"
            >
              {{ p.enabled ? 'Tạm dừng' : 'Bật lại' }}
            </button>
          </div>
        </div>
      </div>

    </section>

    <!-- COMBO VIEW -->
    <section
      v-else
      class="receipt-ticket receipt-ticket--amber receipt-ticket--full-height"
      id="comboSection"
    >
      <PosPanelHead
        title="Mức giảm trong combo"
        subtitle="Xem mức giảm từng món, lịch bán và suất khả dụng. Quản lý cấu hình gói tại trang Combo bán."
        :tagLabel="`HIỂN THỊ ${filteredCombos.length} / ${comboCount} COMBO`"
        tagTone="amber"
      />

      <div class="filter-toolbar">
        <PosSelect v-model="comboStatusFilter" :options="comboStatusOptions" aria-label="Trạng thái combo" />
        <PosPagination v-if="comboPages > 1" v-model:page="comboPage" :total-pages="comboPages" label="Phân trang combo" />
      </div>

      <!-- DESKTOP TABLE WITH OVERFLOW + STICKY HEADER -->
      <div class="pos-table-wrap">
        <table class="pos-table" id="comboTable">
          <thead>
            <tr>
              <th>Mã Combo</th>
              <th>Tên gói &amp; Thành phần SKU</th>
              <th>Giá lẻ → Giá Combo</th>
              <th>Hiệu lực</th>
              <th>Suất khả dụng</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody id="comboBody">
            <tr
              v-for="c in pagedCombos"
              :key="c.code"
              class="promo-row"
            >
              <td class="mono">
                <div style="font-weight: 800; color: var(--amber);">
                  {{ c.code }}
                </div>
                <div
                  style="font-size: var(--fs-2xs); color: var(--text-dim);"
                >
                  {{ c.items.length }} món • Đã bán {{ c.quantitySold }} suất
                </div>
              </td>
              <td>
                <div class="promo-title">{{ c.name }}</div>
                <div style="margin-top: 4px;">
                  <span
                    v-for="(item, idx) in (c.itemsResolved || [])"
                    :key="idx"
                    class="combo-item-chip"
                  >
                    <b>x{{ item.qty }}</b> {{ item.name }}
                    <span style="color: var(--neon);">
                      (-{{ formatVnd(item.lineDiscount) }})
                    </span>
                  </span>
                </div>
              </td>
              <td class="mono">
                <div
                  style="font-size: var(--fs-2xs); color: var(--text-dim); text-decoration: line-through;"
                >
                  Lẻ: {{ formatVnd(c.totalRetail ?? 0) }}
                </div>
                <div
                  style="font-weight: 800; color: var(--neon); font-size: var(--fs-sm);"
                >
                  Combo: {{ formatVnd(c.comboPrice) }}
                </div>
                <div
                  style="font-size: var(--fs-2xs); color: var(--amber);"
                >
                  Tiết kiệm {{ formatVnd(c.totalDiscount ?? 0) }}
                  (-{{ c.savePct ?? 0 }}%)
                </div>
              </td>
              <td
                class="mono"
                style="font-size: var(--fs-2xs);"
              >
                <div style="color: var(--text-ink); font-weight: 700;">
                  {{ c.dailyHours || 'Cả ngày' }}
                </div>
                <div style="color: var(--text-dim);">
                  {{ c.startDate ? `Từ ${c.startDate}` : 'Không giới hạn ngày bắt đầu' }}
                  <br />{{ c.endDate ? `Đến ${c.endDate}` : 'Không có ngày hết hạn' }}
                </div>
              </td>
              <td class="mono">
                <span
                  class="tag-pos"
                  :class="
                    (c.availableSets || 0) > 5
                      ? 'tag-pos--neon'
                      : 'tag-pos--amber'
                  "
                >
                  {{ (c.availableSets || 0) }} suất
                </span>
              </td>
              <td>
                <PosStatusTag :label="c.statusDetails.label" :tone="c.statusDetails.tone" />
              </td>
              <td>
                <div class="act-group">
                  <button
                    type="button"
                    class="act-btn act-btn--go"
                    :disabled="comboWrites.has(c.code)"
                    @click.stop="toggleComboStatus(c.code)"
                  >
                    {{ c.toggleLabel }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    :data-admin-row-focus="`promo-combo:print:${c.code}`" @click.stop="openComboReceipt(c.code)"
                  >
                    Bill 80mm
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="pagedCombos.length === 0">
              <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-dim);">
                Chưa có gói Combo phù hợp bộ lọc.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mobile-cards-list" id="mobileComboList">
        <p v-if="!pagedCombos.length && !refreshing" class="pos-empty-cell">Không có combo phù hợp.</p>
        <div
          v-for="c in pagedCombos"
          :key="c.code"
          class="m-promo-card"
          style="border-left-color: var(--amber);"
          @click="focusAdminRowAction($event, `promo-combo:print:${c.code}`); openComboReceipt(c.code)"
        >
          <div class="m-promo-top">
            <span class="mono" style="font-weight: 800; color: var(--amber);">
              {{ c.code }}{{ c.dailyHours ? ` • ${c.dailyHours}` : "" }}
            </span>
            <PosStatusTag :label="c.statusDetails.label" :tone="c.statusDetails.tone" size="sm" />
          </div>
          <div>
            <div class="promo-title">{{ c.name }}</div>
            <div class="promo-meta">{{ c.startDate ? `Từ ${c.startDate}` : 'Không giới hạn ngày bắt đầu' }} · {{ c.endDate ? `Đến ${c.endDate}` : 'Không có ngày hết hạn' }}</div>
            <div class="promo-meta">
              {{
                (c.itemsResolved || [])
                  .map((i) => i.name + " (x" + i.qty + ")")
                  .join(" + ")
              }}
            </div>
            <div
              class="mono"
              style="font-size: var(--fs-xs); color: var(--neon); margin-top: 4px;"
            >
              Combo {{ formatVnd(c.comboPrice) }}
              (Gốc {{ formatVnd(c.totalRetail ?? 0) }} • -{{ c.savePct ?? 0 }}%)
            </div>
          </div>
          <div class="m-promo-foot" @click.stop>
            <span
              class="mono"
              style="font-size: var(--fs-2xs); color: var(--text-dim);"
            >
              Còn {{ c.availableSets ?? 0 }} suất · Đã bán {{ c.quantitySold }}
            </span>
            <button type="button" class="act-btn" :disabled="comboWrites.has(c.code)" @click.stop="toggleComboStatus(c.code)">
              {{ c.toggleLabel }}
            </button>
            <button
              type="button"
              class="act-btn act-btn--go"
              :data-admin-row-focus="`promo-combo:print:${c.code}`" @click.stop="openComboReceipt(c.code)"
            >
              Xem phân bổ 80mm
            </button>
          </div>
        </div>
      </div>

    </section>

  <!-- RIGHT DRAWER PANEL -->
  <Teleport to="body">
    <div
      class="pos-drawer-backdrop"
      :class="{ open: drawerOpen }"
      :inert="!drawerOpen"
      :aria-hidden="!drawerOpen || undefined"
      @click.self="closeDrawer"
    >
      <aside ref="drawerPanel" class="pos-right-panel" :class="{ 'pos-right-panel--voucher': promoEditor }" role="dialog" aria-modal="true" aria-labelledby="panelTitle" tabindex="-1">
        <div class="pos-panel-head">
          <h3 id="panelTitle">{{ drawerTitle }}</h3>
          <button type="button" class="act-btn" aria-label="Đóng bảng" :disabled="promoEditorBusy" @click="closeDrawer">✕</button>
        </div>
        <div v-if="promoEditor" class="pos-panel-body">
          <form id="voucher-editor" class="promo-editor" novalidate @submit.prevent="saveEditedPromo" @input="promoFieldError = null">
            <p v-if="promoEditorError" class="promo-form-error" role="alert">{{ promoEditorError }}</p>
            <fieldset :disabled="promoEditorBusy || promoEditorConflict">
              <div v-if="creatingPromo" class="pos-field">
                <label for="voucher-code">Mã voucher</label>
                <input id="voucher-code" name="code" v-model="newCode" class="pos-input" maxlength="50"
                  autocomplete="off" autocapitalize="characters" spellcheck="false"
                  aria-describedby="voucher-code-help" :aria-invalid="promoFieldError?.field === 'code'">
                <small id="voucher-code-help" class="promo-form-hint">Tối đa 50 ký tự A–Z, 0–9, dấu gạch ngang hoặc gạch dưới.</small>
                <small v-if="promoFieldError?.field === 'code'" class="promo-form-error" role="alert">{{ promoFieldError.message }}</small>
              </div>
              <div class="pos-field">
                <label for="editPromoKind">Loại mã</label>
                <select id="editPromoKind" v-model="promoDraft.kind" class="pos-input">
                  <option value="percent">Giảm theo phần trăm</option>
                  <option value="fixed">Giảm theo số tiền</option>
                  <option v-if="promoEditor.kind === 'shipping'" value="shipping">Mã vận chuyển cũ</option>
                </select>
              </div>
              <div class="promo-edit-grid promo-edit-grid--amounts">
                <div class="pos-field">
                  <label for="editPromoValue">{{ promoDraft.kind === 'percent' ? 'Mức giảm (%)' : 'Mức giảm (₫)' }}</label>
                  <input id="editPromoValue" name="value" v-model="promoDraft.value" class="pos-input"
                    type="number" inputmode="numeric" step="1"
                    :aria-invalid="promoFieldError?.field === 'value'" :aria-describedby="promoFieldError?.field === 'value' ? 'promo-value-error' : undefined">
                  <small v-if="promoFieldError?.field === 'value'" class="promo-form-error" id="promo-value-error" role="alert">{{ promoFieldError.message }}</small>
                </div>
                <div class="pos-field">
                  <label for="editPromoMin">Món nguyên giá tối thiểu (₫)</label>
                  <input id="editPromoMin" name="minimum" v-model="promoDraft.minimum" class="pos-input"
                    type="number" inputmode="numeric" step="1"
                    :aria-invalid="promoFieldError?.field === 'minimum'" :aria-describedby="promoFieldError?.field === 'minimum' ? 'promo-minimum-error' : undefined">
                  <small v-if="promoFieldError?.field === 'minimum'" class="promo-form-error" id="promo-minimum-error" role="alert">{{ promoFieldError.message }}</small>
                </div>
                <div class="pos-field">
                  <label for="editPromoQuantityLimit">Giới hạn lượt dùng</label>
                  <input id="editPromoQuantityLimit" name="quantityLimit" v-model="promoDraft.quantityLimit" class="pos-input"
                    type="number" inputmode="numeric" step="1"
                    :aria-invalid="promoFieldError?.field === 'quantityLimit'" :aria-describedby="promoFieldError?.field === 'quantityLimit' ? 'promo-quantityLimit-error promo-limit-hint' : 'promo-limit-hint'">
                  <small class="promo-form-hint" id="promo-limit-hint">{{ promoEditor.dailyAccountGroup ? "Bắt buộc > 0 khi bật. Mỗi tài khoản chỉ được dùng một mã trong nhóm khai trương mỗi ngày." : "0 = không giới hạn" }}</small>
                  <small v-if="promoFieldError?.field === 'quantityLimit'" class="promo-form-error" id="promo-quantityLimit-error" role="alert">{{ promoFieldError.message }}</small>
                </div>
              </div>
              <div v-if="!promoEditor.dailyAccountGroup" class="pos-field">
                <label for="editPromoAccountLimit">Lượt mỗi tài khoản</label>
                <input id="editPromoAccountLimit" name="accountLimit" v-model="promoDraft.accountLimit" class="pos-input" type="number" min="0" step="1" inputmode="numeric" />
                <small class="promo-form-hint">Mặc định 1 lượt/mã. 0 = không giới hạn.</small>
                <small v-if="promoFieldError?.field==='accountLimit'" class="promo-form-error" role="alert">{{promoFieldError.message}}</small>
              </div>
              <p class="promo-form-hint" id="promo-schedule-hint">{{ promoEditor.dailyAccountGroup ? "Khai trương: lịch chung 3 ngày, bắt đầu 00:00 ngày đầu và kết thúc 00:00 ngày thứ tư (UTC+7). Bỏ trống chỉ khi tạm dừng." : "Lịch áp dụng · Giờ Việt Nam (UTC+7). Bỏ trống nếu không giới hạn." }}</p>
              <div class="promo-edit-grid">
                <div class="pos-field">
                  <label for="editPromoStart">Bắt đầu</label>
                  <input id="editPromoStart" name="startsAt" v-model="promoDraft.startsAt" class="pos-input"
                    type="datetime-local" step="60"
                    :aria-invalid="promoFieldError?.field === 'startsAt'" :aria-describedby="promoFieldError?.field === 'startsAt' ? 'promo-startsAt-error promo-schedule-hint' : 'promo-schedule-hint'">
                  <small v-if="promoFieldError?.field === 'startsAt'" class="promo-form-error" id="promo-startsAt-error" role="alert">{{ promoFieldError.message }}</small>
                </div>
                <div class="pos-field">
                  <label for="editPromoEnd">Kết thúc</label>
                  <input id="editPromoEnd" name="endsAt" v-model="promoDraft.endsAt" class="pos-input"
                    type="datetime-local" step="60"
                    :aria-invalid="promoFieldError?.field === 'endsAt'" :aria-describedby="promoFieldError?.field === 'endsAt' ? 'promo-endsAt-error promo-schedule-hint' : 'promo-schedule-hint'">
                  <small v-if="promoFieldError?.field === 'endsAt'" class="promo-form-error" id="promo-endsAt-error" role="alert">{{ promoFieldError.message }}</small>
                </div>
              </div>
              <div class="pos-field">
                <label for="editPromoActive">Trạng thái</label>
                <select id="editPromoActive" name="active" v-model="promoDraft.active" class="pos-input"
                  :aria-invalid="promoFieldError?.field === 'active'" :aria-describedby="promoFieldError?.field === 'active' ? 'promo-active-error' : undefined">
                  <option :value="true">Đã bật</option>
                  <option :value="false">Tạm dừng</option>
                </select>
                <small v-if="promoDraft.kind === 'shipping'" class="promo-form-hint">Giao nội bộ đã miễn phí. Không thể bật mã vận chuyển.</small>
                <small v-if="promoFieldError?.field === 'active'" class="promo-form-error" id="promo-active-error" role="alert">{{ promoFieldError.message }}</small>
              </div>
            </fieldset>
          </form>
        </div>
        <div v-else-if="drawerReceipt" class="pos-panel-body">
          <div class="thermal-paper-wrap">
            <div v-if="drawerReceipt.kind === 'promo'" class="receipt-80mm">
              <div class="r80-store-head">
                <div class="r80-logo-badge">DOP MART SYSTEM</div>
                <div class="r80-store-sub">QUẦY POS_01 (80MM)</div>
              </div>
              <div class="r80-title">PHIẾU KHUYẾN MÃI BÁN LẺ</div>
              <div class="r80-status-stamp" :class="drawerReceipt.stampCls">
                <span>TRẠNG THÁI MÃ</span>
                <span>{{ drawerReceipt.stampText }}</span>
              </div>
              <div class="r80-meta-grid">
                <div class="r80-meta-row"><span>Mã voucher:</span><b>{{ drawerReceipt.promo.code }} ({{ drawerReceipt.promo.occasion }})</b></div>
                <div class="r80-meta-row"><span>Bắt đầu:</span><b>{{ drawerReceipt.promo.startDate }}</b></div>
                <div class="r80-meta-row"><span>Kết thúc:</span><b>{{ drawerReceipt.promo.endDate }}</b></div>
                <div class="r80-meta-row"><span>Lượt đã dùng:</span><b>{{ drawerReceipt.promo.usedCount ?? "—" }}<template v-if="drawerReceipt.promo.quantityLimit > 0"> / {{ drawerReceipt.promo.quantityLimit }}</template></b></div>
              </div>
              <div class="r80-item">
                <span>{{ drawerReceipt.promo.name }}<br><small style="color:#475569;">{{ drawerReceipt.promo.scope }}</small></span>
                <b>{{ drawerReceipt.promo.benefit }}</b>
              </div>
              <div class="r80-grand-total">
                <span>ĐIỀU KIỆN ÁP DỤNG</span>
                <span>{{ drawerReceipt.promo.firstOrderOnly ? "ĐƠN ĐẦU TV MỚI" : drawerReceipt.promo.minQty > 1 ? `SL ≥ ${drawerReceipt.promo.minQty} • ${formatVnd(drawerReceipt.promo.minOrder)}` : formatVnd(drawerReceipt.promo.minOrder) }}</span>
              </div>
              <div class="r80-foot-note">
                <span>★ SMALL MONEY - BIG HAPPINESS ★</span>
              </div>
            </div>
            <div v-else class="receipt-80mm">
              <div class="r80-store-head">
                <div class="r80-logo-badge">DOP MART SYSTEM</div>
                <div class="r80-store-sub">QUẦY POS_01 (80MM)</div>
              </div>
              <div class="r80-title">CHI TIẾT GÓI COMBO BÁN LẺ</div>
              <div class="r80-status-stamp" :class="drawerReceipt.stampCls">
                <span>TRẠNG THÁI COMBO</span>
                <span>{{ drawerReceipt.stampText }}</span>
              </div>
              <div class="r80-meta-grid">
                <div class="r80-meta-row"><span>Mã / Tên gói:</span><b>{{ drawerReceipt.combo.code }}</b></div>
                <div class="r80-meta-row"><span>Khung giờ bán:</span><b>{{ drawerReceipt.combo.dailyHours }}</b></div>
                <div class="r80-meta-row"><span>Hiệu lực ngày:</span><b>{{ drawerReceipt.combo.startDate }} → {{ drawerReceipt.combo.endDate }}</b></div>
                <div class="r80-meta-row"><span>Suất khả dụng kho:</span><b>{{ drawerReceipt.calc.availableSets }} suất</b></div>
              </div>
              <div v-for="(l, idx) in drawerReceipt.calc.itemsResolved ?? []" :key="idx" class="r80-item">
                <span>
                  <b>{{ l.name }}</b> (x{{ l.qty }})<br>
                  <small style="color:#475569;">Gốc: {{ formatVnd(l.lineGross) }} • Giảm món: -{{ formatVnd(l.lineDiscount) }}</small>
                </span>
                <b>{{ formatVnd(l.lineNet) }}</b>
              </div>
              <div class="r80-item" style="border-bottom:none;padding-bottom:2px;">
                <span>Tổng giá lẻ gốc:</span>
                <span>{{ formatVnd(drawerReceipt.calc.totalRetail ?? 0) }}</span>
              </div>
              <div class="r80-item" style="padding-top:2px;">
                <span>Tiết kiệm gói Combo (-{{ drawerReceipt.calc.savePct ?? 0 }}%):</span>
                <b>-{{ formatVnd(drawerReceipt.calc.totalDiscount ?? 0) }}</b>
              </div>
              <div class="r80-grand-total">
                <span>GIÁ BÁN COMBO</span>
                <span>{{ formatVnd(drawerReceipt.calc.comboPrice) }}</span>
              </div>
              <div class="r80-foot-note">
                <span style="font-size:10px;color:#475569;">{{ drawerReceipt.comboGrossProfit === null ? "Chưa đủ dữ liệu giá vốn để tính lãi gộp" : `Lãi gộp ước tính: ${formatVnd(drawerReceipt.comboGrossProfit)} / suất` }}</span>
                <span>★ SMALL MONEY - BIG HAPPINESS ★</span>
              </div>
            </div>
          </div>
        </div>
        <div v-if="promoEditor" class="pos-panel-foot">
          <button type="button" class="pos-btn" :disabled="promoEditorBusy" @click="closeDrawer">Hủy</button>
          <button v-if="promoEditorConflict" type="button" class="pos-btn pos-btn--primary" :disabled="promoEditorBusy" @click="reloadPromoEditor">Tải lại mã</button>
          <button v-else type="submit" form="voucher-editor" class="pos-btn pos-btn--primary" :disabled="promoEditorBusy">{{ promoEditorBusy ? "Đang lưu…" : creatingPromo ? "Tạo voucher" : "Lưu thay đổi" }}</button>
        </div>
        <div v-else-if="drawerReceipt" class="pos-panel-foot">
          <button v-if="drawerReceipt.kind === 'promo'" type="button" class="pos-btn" @click="editPromo(drawerReceipt.promo.code)">Sửa mã</button>
          <button type="button" class="pos-btn" @click="closeDrawer">Đóng</button>
          <button type="button" class="pos-btn pos-btn--neon" @click="printDrawerReceipt">{{ drawerReceipt.kind === 'promo' ? 'In tem 80mm' : 'In tem Combo 80mm' }}</button>
        </div>
      </aside>
    </div>
  </Teleport>

  <!-- Only the isolated print renderer clones this template; the existing drawer is unchanged. -->
  <div v-if="printSlip" hidden>
    <article ref="printPaper" class="promo-print-paper">
      <header class="promo-print-head">
        <strong>DOP MART SYSTEM</strong>
        <div>QUẦY POS_01 · 128 NGUYỄN TRÃI</div>
      </header>
      <div class="promo-print-identity">
        <div class="promo-print-title">{{ printSlip.title }}</div>
        <div class="promo-print-code">{{ printSlip.code }}</div>
        <strong v-if="printSlip.name">{{ printSlip.name }}</strong>
        <span class="promo-print-status">{{ printSlip.status }}</span>
      </div>
      <div class="promo-print-benefit">
        <div class="promo-print-title">{{ printSlip.valueLabel }}</div>
        <strong class="promo-print-value">{{ printSlip.value }}</strong>
        <div>{{ printSlip.summary }}</div>
      </div>
      <dl class="promo-print-details">
        <div v-for="detail in printSlip.details" :key="detail.label">
          <dt>{{ detail.label }}</dt>
          <dd>{{ detail.value }}</dd>
        </div>
      </dl>
      <section v-if="printSlip.items?.length" class="promo-print-items">
        <div class="promo-print-title">SẢN PHẨM TRONG COMBO</div>
        <div v-for="(item, index) in printSlip.items" :key="index" class="promo-print-item">
          <strong class="promo-print-item-name">{{ item.name }}</strong>
          <div class="promo-print-item-price"><span>×{{ item.qty }}</span><strong>{{ formatVnd(item.lineNet) }}</strong></div>
          <div class="promo-print-small">Giá gốc: {{ formatVnd(item.lineGross) }} · Giảm: {{ formatVnd(item.lineDiscount) }}</div>
        </div>
      </section>
      <footer class="promo-print-foot">
        <div v-if="printSlip.note" class="promo-print-small">{{ printSlip.note }}</div>
        <strong>SMALL MONEY · BIG HAPPINESS</strong>
      </footer>
    </article>
  </div>

  <!-- TOAST -->
  
</template>

<style scoped>
.module-switch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.module-tabs {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-neon);
  border-radius: 10px;
  padding: 4px;
  gap: 4px;
}
.module-tab-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  padding: 8px 14px;
  border-radius: 7px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}
.module-tab-btn.active {
  background: var(--neon);
  color: #07100a;
}
.module-tab-btn .m-pill {
  font-size: var(--fs-2xs);
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(9, 12, 16, 0.22);
  color: inherit;
}

.promo-insights {
  color: var(--text-sub);
  border: 1px dashed var(--line-crisp);
  border-radius: 8px;
}
.promo-insights summary {
  padding: 10px 12px;
  cursor: pointer;
  font-size: var(--fs-xs);
  font-weight: 700;
}
.promo-insights[open] .pos-kpis {
  padding: 0 12px 12px;
  box-sizing: border-box;
}
@media (min-width: 375px) and (max-width: 860px) {
  .filter-toolbar.voucher-filter-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1.14fr) minmax(0, 1fr);
  }
  .voucher-filter-toolbar > .pos-page-nav { grid-column: 1 / -1; }
  .voucher-filter-toolbar > .pos-select { width: 100%; }
}
@media (max-width: 860px) {
  .module-switch-bar :is(.pos-btn, .module-tab-btn) { min-height: 44px; }
  .promo-insights summary {
    min-height: 44px;
    padding-block: 12px;
    box-sizing: border-box;
  }
}

.pos-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  margin-bottom: 4px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-wrap: wrap;
}
.panel-head h2 {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--text-ink);
  letter-spacing: 0.02em;
}
.panel-head p {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-dim);
}

.filter-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
/* TABLE WITH OVERFLOW + STICKY HEADER (fixes detector findings) */
.pos-table-wrap {
  width: 100%;
  flex: 1;
  overflow-x: auto;
}
.pos-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
  overflow-x: auto;
}
.pos-table th {
  text-align: left;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  text-transform: uppercase;
  padding: 0 10px 10px;
  border-bottom: 1.5px dashed var(--line-crisp);
  white-space: nowrap;
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}
.pos-table td {
  padding: 11px 10px;
  border-bottom: 1px dashed var(--line-crisp);
  color: var(--text-sub);
  font-weight: 600;
  vertical-align: middle;
}
/* Keep the status and both row actions visible on standard desktop screens. */
#comboTable {
  table-layout: fixed;
  min-width: 740px;
}
#comboTable th,
#comboTable td {
  box-sizing: border-box;
  padding-inline: 8px;
  white-space: normal;
  overflow-wrap: anywhere;
}
#comboTable th:nth-child(1) { width: 14%; }
#comboTable th:nth-child(2) { width: 25%; }
#comboTable th:nth-child(3) { width: 14%; }
#comboTable th:nth-child(4) { width: 13%; }
#comboTable th:nth-child(5) { width: 8%; }
#comboTable th:nth-child(6) { width: 15%; }
#comboTable th:nth-child(7) { width: 11%; }
#comboTable .combo-item-chip {
  display: inline-block;
  max-width: 100%;
  box-sizing: border-box;
}
#comboTable td:nth-child(6) :deep(.tag-pos) {
  white-space: normal;
}
#comboTable .act-group {
  display: grid;
  align-items: stretch;
}
#comboTable .act-btn { white-space: nowrap; }
.pos-table tbody tr {
  cursor: pointer;
  transition: background-color 0.14s ease;
}
.pos-table tbody tr:hover,
.pos-table tbody tr:focus-visible {
  background: rgba(74, 222, 128, 0.04);
}

.promo-box {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 150px;
}
.promo-thumb {
  width: 44px;
  height: 44px;
  border-radius: 9px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-bright);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 800;
  color: var(--neon);
  flex-shrink: 0;
}
.promo-title {
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
}
.promo-meta {
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.combo-item-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  padding: 2px 7px;
  margin: 2px 4px 2px 0;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
  color: var(--text-sub);
}
.quota-wrap {
  min-width: 118px;
}
.quota-top {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-sub);
  margin-bottom: 4px;
}
.quota-meter {
  height: 6px;
  border-radius: 4px;
  background: var(--bg-pos);
  border: 1px dashed var(--line-crisp);
  overflow: hidden;
}
.quota-fill {
  height: 100%;
  border-radius: 3px;
}
.act-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.mobile-cards-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-promo-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--neon);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.m-promo-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.m-promo-top > span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.m-promo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
}
.m-promo-foot > .act-btn {
  min-height: 44px;
}

/* RECEIPT TICKET VARIANTS */
.receipt-ticket {
  background: rgba(16, 21, 29, 0.96);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 11px;
  padding: 16px 18px;
  transition: border-color 0.16s ease, transform 0.16s ease;
  min-height: auto;
  display: flex;
  flex-direction: column;
}
.receipt-ticket--amber {
  border-top-color: var(--line-amber);
  border-right-color: var(--line-amber);
  border-bottom-color: var(--line-amber);
  border-left-color: var(--amber);
}
.receipt-ticket--full-height {
  flex: 1;
  min-height: 440px;
}
.receipt-ticket:hover {
  border-top-color: var(--neon);
  border-right-color: var(--neon);
  border-bottom-color: var(--neon);
}
.receipt-ticket--amber:hover {
  border-top-color: var(--amber);
  border-right-color: var(--amber);
  border-bottom-color: var(--amber);
}

.tag-pos {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.tag-pos--neon {
  background: var(--neon-soft);
  color: var(--neon);
  border: 1px dashed var(--line-neon);
}
.tag-pos--amber {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px dashed var(--line-amber);
}
.tag-pos--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px dashed rgba(56, 189, 248, 0.45);
}

.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}
/* DRAWER PANEL */
.pos-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: rgba(4, 6, 9, 0.78);
  display: none;
  justify-content: flex-end;
}
.pos-drawer-backdrop.open {
  display: flex;
}
.pos-right-panel {
  width: 100%;
  max-width: 490px;
  height: 100%;
  background: var(--surface-pos);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  padding: 20px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  transform: translateX(100%);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
}
.pos-drawer-backdrop.open .pos-right-panel {
  transform: translateX(0);
}
.pos-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-panel-head h3 {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 800;
  color: var(--neon);
}
.pos-panel-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pos-panel-foot {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1.5px dashed var(--line-crisp);
}
.promo-edit-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.pos-right-panel--voucher { overflow: hidden; }
.pos-right-panel--voucher > :is(.pos-panel-head, .pos-panel-foot) { flex-shrink: 0; }
.pos-right-panel--voucher > .pos-panel-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.promo-editor fieldset {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  border: 0;
  min-inline-size: 0;
}
.promo-editor .pos-input { box-sizing: border-box; min-width: 0; min-height: 44px; }
.promo-editor .pos-input[aria-invalid="true"] { border-color: var(--coral); }
.promo-form-hint, .promo-form-error { margin: 4px 0 0; display: block; font-size: var(--fs-xs); }
.promo-form-hint { color: var(--text-sub); }
.promo-form-error { color: var(--coral); }
.promo-editor > .promo-form-error { margin: 0 0 12px; }

/* 80MM THERMAL RECEIPT */
.thermal-paper-wrap {
  margin-top: 8px;
  padding: 0 2px;
}
.receipt-80mm {
  position: relative;
  background: #f8fafc;
  color: #0f172a;
  padding: 22px 18px 24px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
  border-left: 1px solid #cbd5e1;
  border-right: 1px solid #cbd5e1;
}
.receipt-80mm::before,
.receipt-80mm::after {
  content: "";
  position: absolute;
  left: -1px;
  right: -1px;
  height: 7px;
  background-size: 12px 7px;
  background-repeat: repeat-x;
}
.receipt-80mm::before {
  top: -7px;
  background-image: linear-gradient(135deg, transparent 50%, #f8fafc 50%),
    linear-gradient(225deg, transparent 50%, #f8fafc 50%);
  background-position: 0 0, 6px 0;
}
.receipt-80mm::after {
  bottom: -7px;
  background-image: linear-gradient(45deg, transparent 50%, #f8fafc 50%),
    linear-gradient(315deg, transparent 50%, #f8fafc 50%);
  background-position: 0 0, 6px 0;
}
.r80-store-head {
  text-align: center;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed #64748b;
}
.r80-logo-badge {
  display: inline-block;
  background: #0f172a;
  color: #4ade80;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.06em;
  padding: 3px 10px;
  border-radius: 4px;
  margin-bottom: 6px;
}
.r80-store-sub {
  font-size: 10px;
  color: #334155;
  font-weight: 700;
}
.r80-title {
  text-align: center;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #090c10;
  margin: 12px 0 8px;
}
.r80-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 0 10px;
  margin-bottom: 6px;
  border-bottom: 1px dashed #94a3b8;
  font-size: 11px;
  color: #1e293b;
}
.r80-meta-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
.r80-status-stamp {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 10px 0 8px;
  padding: 7px 10px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  border: 1.5px dashed currentColor;
}
.r80-status-stamp--wait {
  color: #92400e;
  background: rgba(251, 191, 36, 0.16);
}
.r80-status-stamp--go {
  color: #075985;
  background: rgba(56, 189, 248, 0.16);
}
.r80-status-stamp--done {
  color: #166534;
  background: rgba(74, 222, 128, 0.18);
}
.r80-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dotted #cbd5e1;
}
.r80-grand-total {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  margin: 10px 0 12px;
  border-top: 1.5px solid #0f172a;
  border-bottom: 1.5px solid #0f172a;
  font-size: 13px;
  font-weight: 800;
}
.r80-foot-note {
  text-align: center;
  padding-top: 6px;
  font-size: 10.5px;
  font-weight: 800;
  color: #0f172a;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pos-field {
  margin-bottom: 4px;
}
.pos-field label {
  display: block;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
  margin-bottom: 5px;
}
.pos-input {
  width: 100%;
  background: var(--bg-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 9px 11px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  outline: none;
}
.pos-input:focus {
  border-color: var(--neon);
}
.combo-builder-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  background: rgba(9, 12, 16, 0.65);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 10px;
}
.combo-builder-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 68px;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-crisp);
  font-size: var(--fs-xs);
}
.combo-builder-row input[type="checkbox"] {
  accent-color: var(--neon);
  width: 15px;
  height: 15px;
  cursor: pointer;
}
.combo-qty-input {
  width: 100%;
  height: 28px;
  background: var(--bg-pos);
  border: 1px solid var(--line-bright);
  border-radius: 6px;
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  text-align: center;
}
.sku-logic-box {
  background: rgba(9, 12, 16, 0.78);
  border: 1.5px dashed var(--line-neon);
  border-radius: 9px;
  padding: 11px 12px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--text-sub);
  display: flex;
  flex-direction: column;
  gap: 6px;
  line-height: 1.5;
}
.sku-logic-box b {
  color: var(--neon);
  font-weight: 800;
}
.sku-logic-box.warn {
  border-color: var(--line-coral);
}
.sku-logic-box.warn b {
  color: var(--coral);
}

.pos-toast {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 80;
  background: var(--surface-elev);
  color: var(--neon);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 14px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 800;
  transform: translateY(130%);
  opacity: 0;
  pointer-events: none;
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.pos-toast.show {
  transform: translateY(0);
  opacity: 1;
}

@media (max-width: 1180px) {
  .pos-table th,
  .pos-table td {
    padding: 8px 5px;
  }
  .promo-box {
    min-width: 120px;
  }
  .promo-thumb {
    width: 36px;
    height: 36px;
  }
  .quota-wrap {
    min-width: 88px;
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
  .receipt-ticket--full-height {
    min-height: 0;
  }
  .pos-table-wrap {
    display: none;
  }
  .mobile-cards-list {
    display: flex;
  }
  .pos-drawer-backdrop {
    align-items: flex-end;
  }
  .pos-right-panel {
    width: 100%;
    max-width: 100%;
    height: auto;
    max-height: 90dvh;
    border-left-width: 1.5px;
    border-left-style: dashed;
    border-top: 4px solid var(--neon);
    border-radius: 16px 16px 0 0;
    padding: 16px 16px calc(20px + env(safe-area-inset-bottom, 0px));
    transform: translateY(100%);
  }
  .pos-drawer-backdrop.open .pos-right-panel {
    transform: translateY(0);
  }
  .pos-panel-head .act-btn {
    min-width: 44px;
    min-height: 44px;
  }
  .pos-panel-foot :deep(button),
  .pos-panel-foot > button {
    flex: 1 1 auto;
    min-height: 44px;
  }
  .pos-input,
  :deep(.combo-qty-input) {
    min-height: 44px;
    font-size: 16px;
  }
  .pos-toast {
    left: 14px;
    right: 14px;
    bottom: calc(var(--bottom-nav-h, 66px) + env(safe-area-inset-bottom, 0px) + 12px);
    text-align: center;
  }
}
@media (max-width: 640px) {
  .module-tab-btn,
  .m-promo-foot > .act-btn {
    min-height: 44px;
  }
}
@media (max-width: 600px) {
  .module-tabs {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .module-tab-btn {
    justify-content: center;
    padding: 8px 8px;
    font-size: var(--fs-2xs);
    text-align: center;
  }
  .tag-pos--sky {
    white-space: normal;
  }
  .m-promo-foot > .act-btn {
    flex: 1 1 calc(50% - 8px);
  }
}
@media (max-width: 480px) {
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
  }
  .promo-edit-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .promo-edit-grid--amounts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .promo-edit-grid--amounts > :last-child { grid-column: 1 / -1; }
}
</style>
