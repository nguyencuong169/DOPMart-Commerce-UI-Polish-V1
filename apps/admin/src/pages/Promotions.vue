<script setup lang="ts">
import { watchEffect } from "vue";
import { ref, reactive, onMounted, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAdmin } from "../store";
import { money } from "../domain";
import ReceiptTicket from "../components/common/ReceiptTicket.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import PosSelect from "../components/common/PosSelect.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosPanelHead from "../components/common/PosPanelHead.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosActGroup from "../components/common/PosActGroup.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import { useToast } from "../composables/useToast";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { matchesAdminSearch } from "../utils/adminSearch";
import type {
  ProductStatusFilter,
  ProductSortMode,
  KpiMetricItem,
  NavItemConfig,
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
  enabled: boolean;
  status: string;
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
  status: string;
  availabilityReason?: string;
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
const router = useRouter();
const catalog = useAdmin();
const { showToast } = useToast();

const searchQuery = useAdminHeaderSearch();
const categoryFilter = ref<string>("all");
const statusFilter = ref<string>("all");
const promoModule = ref<"vouchers" | "combos">("vouchers");
const period = ref<string>("today");
const drawerOpen = ref(false);
const drawerTitle = ref<string>("");
const drawerBody = ref<string>("");
const drawerFoot = ref<string>("");


const kpiLowVal = computed(
  () => catalog.products.filter((p) => p.stock < 10 && p.stock > 0).length,
);
const kpiOutVal = computed(
  () => catalog.products.filter((p) => p.stock === 0).length,
);
const urgentCount = computed(() => kpiLowVal.value + kpiOutVal.value);

const kpiItems = computed<KpiMetricItem[]>(() => {
  const now = Date.now();
  const activePromotions = catalog.promotions.filter((promotion) =>
    promotion.kind !== "shipping" && promotion.active && (!promotion.startsAt || new Date(promotion.startsAt).getTime() <= now) &&
    (!promotion.endsAt || new Date(promotion.endsAt).getTime() > now),
  ).length;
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
      hint: "Mở tab Combo ›",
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
      hint: "Danh mục Combo",
    },
  ];
});

const navItems = computed(() => [
  { key: "/", label: "Tổng quan", to: "/" },
  {
    key: "/products",
    label: "Sản phẩm & Kho",
    to: "/products",
    badge: urgentCount.value,
  },
  { key: "/orders", label: "Đơn hàng", to: "/orders" },
  {
    key: "/promotions",
    label: "Khuyến mãi & Combo",
    to: "/promotions",
    badge: urgentCount.value,
  },
  { key: "/reports", label: "Báo cáo", to: "/reports" },
]);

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
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 16);
}

function mapPromotion(p: Promotion): PromoView {
  const isPercent = p.kind === "percent";
  const now = Date.now();
  const startsAt = p.startsAt ? new Date(p.startsAt).getTime() : null;
  const endsAt = p.endsAt ? new Date(p.endsAt).getTime() : null;
  const noShippingBenefit = p.kind === "shipping";
  const status = noShippingBenefit || !p.active || (endsAt !== null && endsAt <= now)
    ? "paused"
    : startsAt !== null && startsAt > now
      ? "scheduled"
      : "active";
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
    scope: [p.minimum > 0 ? `Đơn tối thiểu ${formatVnd(p.minimum)}` : "Toàn bộ đơn hàng", p.quantityLimit > 0 ? `Tối đa ${p.quantityLimit} lượt` : "Không giới hạn lượt"].join(" • "),
    discountPct: isPercent ? p.value : 0,
    maxDiscount: !isPercent ? p.value : 0,
    benefit:
      p.kind === "shipping"
        ? "Không áp dụng: giao nội bộ đã miễn phí"
        : isPercent
          ? `Giảm ${p.value}%${p.minimum > 0 ? ` (đơn từ ${formatVnd(p.minimum)})` : ""}`
          : `Giảm ${formatVnd(p.value)}${p.minimum > 0 ? ` (đơn từ ${formatVnd(p.minimum)})` : ""}`,
    minOrder: p.minimum,
    minQty: 1,
    firstOrderOnly: false,
    startDate: fmtDate(p.startsAt),
    endDate: fmtDate(p.endsAt),
    usedCount: p.usedCount,
    noShippingBenefit,
    enabled: p.active,
    status,
  };
}

const promoList = computed<PromoView[]>(() => catalog.promotions.map(mapPromotion));

const promoCount = computed(() => promoList.value.length);
const activePromoCount = computed(() => promoList.value.filter((p) => p.status === "active").length);
const pausedPromoCount = computed(() => promoList.value.filter((p) => p.status === "paused").length);

const comboData = computed<Combo[]>(() => catalog.combos.map((c) => ({
  code: c.code,
  name: c.name,
  items: c.items.map((i) => ({ sku: i.productId, qty: i.qty })),
  comboPrice: c.comboPrice,
  startDate: c.startDate ? new Date(c.startDate).toLocaleDateString("vi-VN") : "",
  endDate: c.endDate ? new Date(c.endDate).toLocaleDateString("vi-VN") : "",
  dailyHours: c.dailyHours ?? "",
  quantitySold: c.quantitySold,
  allowStackPromo: false,
  status: c.availabilityReason === "available" ? "active" : c.availabilityReason === "scheduled" ? "scheduled" : "paused",
  availabilityReason: c.availabilityReason,
  itemsResolved: c.itemsResolved,
  totalRetail: c.totalRetail,
  totalDiscount: c.totalDiscount,
  savePct: c.savePct,
  availableSets: c.availableSets,
})));

const comboCount = computed(() => catalog.combos.length);
const activeComboCount = computed(() => comboData.value.filter((c) => c.status === "active").length);
const scheduledComboCount = computed(() => comboData.value.filter((c) => c.status === "scheduled").length);
const totalComboSold = computed(() => catalog.combos.reduce((n, c) => n + c.quantitySold, 0));

function formatVnd(amount: number): string {
  return money(amount);
}

function goOrders() {
  router.push("/orders");
}

function closeDrawer() {
  drawerOpen.value = false;
  drawerTitle.value = "";
  drawerBody.value = "";
  drawerFoot.value = "";
}

function handleDrawerAction(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const button = target.closest<HTMLButtonElement>('button[data-drawer-action]');
  if (!button || button.disabled) return;
  const code = button.dataset.code || '';
  switch (button.dataset.drawerAction) {
    case 'close': closeDrawer(); break;
    case 'edit-promo': void editPromo(code); break;
    case 'save-promo': void saveEditedPromo(code); break;
    case 'print': if (drawerOpen.value) window.print(); break;
  }
}

function getPromoBadge(status: string): string {
  if (status === "active") return "Đang chạy";
  if (status === "scheduled") return "Sắp diễn ra";
  return "Tạm dừng";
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

  const savePct = totalRetail > 0 ? Math.round((totalDiscount / totalRetail) * 100) : 0;

  return {
    ...combo,
    itemsResolved: lines,
    totalRetail,
    totalDiscount,
    savePct,
    availableSets,
  } as Combo;
}

const filteredVouchers = computed(() => {
  const typeFilter = categoryFilter.value;
  return promoList.value.filter((p) => {
    const mStatus = statusFilter.value === "all" || p.status === statusFilter.value;
    const mType = typeFilter === "all" || p.scenario === typeFilter;
    const mQ = matchesAdminSearch(searchQuery.value, p.code, p.name, p.scope, p.scenario, p.occasion, p.benefit);
    return mStatus && mType && mQ;
  });
});

const filteredCombos = computed(() => {
  return comboData.value.filter((c) => {
    const mStatus = statusFilter.value === "all" || c.status === statusFilter.value;
    const calc = evaluateComboBreakdown(c);
    const mQ = matchesAdminSearch(searchQuery.value, c.code, c.name, c.dailyHours, c.status, calc.itemsResolved?.map((l) => `${l.sku} ${l.name}`));
    return mStatus && mQ;
  });
});

const pageSize = ref(5);
const currentPage = ref(1);
watch([searchQuery, categoryFilter, statusFilter, promoModule], () => { currentPage.value = 1; });

const pagedVouchers = computed(() => {
  const list = filteredVouchers.value;
  const start = (currentPage.value - 1) * pageSize.value;
  return list.slice(start, start + pageSize.value).map((p) => {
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
  const start = (currentPage.value - 1) * pageSize.value;
  return list.slice(start, start + pageSize.value).map((c) => evaluateComboBreakdown(c));
});

async function togglePromoStatus(code: string) {
  // Use the persisted API record: promoList formats dates for display and must
  // never be used as the source of values for a write operation.
  const current = catalog.promotions.find((item) => item.code === code);
  if (!current || (current.kind === "shipping" && !current.active)) return;
  try {
    await catalog.updatePromotion(code, {
      kind: current.kind,
      value: current.value,
      minimum: current.minimum,
      active: !current.active,
      startsAt: current.startsAt,
      endsAt: current.endsAt,
      quantityLimit: current.quantityLimit,
    });
    await catalog.loadPromotions();
    showToast(`${code} → ${current.active ? "TẠM DỪNG" : "ĐANG CHẠY"}`, "neon");
  } catch {
    showToast("Không cập nhật được khuyến mãi", "coral");
  }
}

async function editPromo(code: string) {
  const p = catalog.promotions.find((item) => item.code === code);
  if (!p) return;
  const isPercent = p.kind === "percent";
  drawerTitle.value = `CHỈNH SỬA KHUYẾN MÃI // ${p.code}`;
  drawerBody.value = `
    <div class="pos-field">
      <label>Loại khuyến mãi</label>
      <select class="pos-input" id="editPromoKind">
        <option value="percent" ${p.kind === "percent" ? "selected" : ""}>Giảm phần trăm (%)</option>
        <option value="fixed" ${p.kind === "fixed" ? "selected" : ""}>Giảm cố định (VNĐ)</option>
        ${p.kind === "shipping" ? '<option value="shipping" selected>Mã vận chuyển cũ</option>' : ''}
      </select>
      ${p.kind === "shipping" ? "<small>Giao nội bộ đã miễn phí. Mã vận chuyển chỉ có thể lưu ở trạng thái ngừng hoạt động.</small>" : ""}
    </div>
    <div class="promo-edit-grid">
      <div class="pos-field">
        <label>Giá trị giảm</label>
        <input type="number" class="pos-input mono" id="editPromoValue" value="${p.value}">
      </div>
      <div class="pos-field">
        <label>Đơn tối thiểu (VNĐ)</label>
        <input type="number" min="0" step="1" class="pos-input mono" id="editPromoMin" value="${p.minimum}">
      </div>
      <div class="pos-field">
        <label>Giới hạn lượt sử dụng (0 = không giới hạn)</label>
        <input type="number" min="0" step="1" class="pos-input mono" id="editPromoQuantityLimit" value="${p.quantityLimit}">
      </div>
    </div>
    <div class="promo-edit-grid">
      <div class="pos-field">
        <label>Thời gian Start</label>
        <input type="datetime-local" step="60" class="pos-input mono" id="editPromoStart" value="${toLocalDateTimeInput(p.startsAt)}">
      </div>
      <div class="pos-field">
        <label>Thời gian End</label>
        <input type="datetime-local" step="60" class="pos-input mono" id="editPromoEnd" value="${toLocalDateTimeInput(p.endsAt)}">
      </div>
    </div>
    <div class="pos-field">
      <label>Trạng thái</label>
      <select class="pos-input" id="editPromoActive">
        <option value="true" ${p.active && p.kind !== "shipping" ? "selected" : ""}>Hoạt động</option>
        <option value="false" ${!p.active || p.kind === "shipping" ? "selected" : ""}>Ngừng hoạt động</option>
      </select>
    </div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" data-drawer-action="close">Hủy</button>
    <button type="button" class="pos-btn pos-btn--neon" data-drawer-action="save-promo" data-code="${p.code}">Lưu thay đổi</button>
  `;
  drawerOpen.value = true;
}

async function saveEditedPromo(code: string) {
  const p = catalog.promotions.find((item) => item.code === code);
  if (!p) return;
  const kindSelect = document.getElementById("editPromoKind") as HTMLSelectElement | null;
  const valueInput = document.getElementById("editPromoValue") as HTMLInputElement | null;
  const minInput = document.getElementById("editPromoMin") as HTMLInputElement | null;
  const quantityLimitInput = document.getElementById("editPromoQuantityLimit") as HTMLInputElement | null;
  const startInput = document.getElementById("editPromoStart") as HTMLInputElement | null;
  const endInput = document.getElementById("editPromoEnd") as HTMLInputElement | null;
  const activeSelect = document.getElementById("editPromoActive") as HTMLSelectElement | null;
  const kind = (kindSelect?.value || p.kind) as "fixed" | "percent" | "shipping";
  const value = Math.max(0, parseInt((valueInput?.value || "0"), 10) || p.value);
  const minimum = Number(minInput?.value ?? p.minimum);
  if (minInput?.value === "" || !Number.isSafeInteger(minimum) || minimum < 0) {
    showToast("Đơn tối thiểu phải là số nguyên không âm", "coral");
    return;
  }
  const quantityLimitRaw = quantityLimitInput?.value.trim() ?? String(p.quantityLimit);
  const quantityLimit = Number(quantityLimitRaw);
  if (quantityLimitRaw === "" || !Number.isSafeInteger(quantityLimit) || quantityLimit < 0) {
    showToast("Giới hạn lượt sử dụng phải là số nguyên không âm", "coral");
    return;
  }
  const startValue = (startInput?.value || "").trim();
  const endValue = (endInput?.value || "").trim();
  const startDate = startValue ? new Date(startValue) : null;
  const endDate = endValue ? new Date(endValue) : null;
  if ((startValue && (!startDate || !Number.isFinite(startDate.getTime()))) ||
      (endValue && (!endDate || !Number.isFinite(endDate.getTime())))) {
    showToast("Thời gian khuyến mãi không hợp lệ", "coral");
    return;
  }
  if (startDate && endDate && startDate >= endDate) {
    showToast("Thời gian kết thúc phải sau thời gian bắt đầu", "coral");
    return;
  }
  const startsAt = startDate ? startDate.toISOString() : null;
  const endsAt = endDate ? endDate.toISOString() : null;
  const active = (activeSelect?.value || String(p.active)) === "true";
  if (kind === "shipping" && active) {
    showToast("Không thể kích hoạt mã vận chuyển vì giao nội bộ đã miễn phí.", "amber");
    return;
  }
  try {
    await catalog.updatePromotion(code, { kind, value, minimum, quantityLimit, active, startsAt, endsAt });
    await catalog.loadPromotions();
    closeDrawer();
    showToast(`UPDATED_PROMO // ${code}`, "neon");
  } catch {
    showToast("Không lưu được khuyến mãi", "coral");
  }
}

function openPromoCoupon(code: string) {
  const p = promoList.value.find((item) => item.code === code);
  if (!p) return;
  const isActive = p.status === "active";
  const stampCls = isActive ? "r80-status-stamp--done" : p.status === "scheduled" ? "r80-status-stamp--go" : "r80-status-stamp--wait";
  const stampText = isActive ? "● ĐANG CHẠY" : p.status === "scheduled" ? "◷ SẮP DIỄN RA" : "❚❚ TẠM DỪNG";
  drawerTitle.value = `BIÊN LAI 80MM // ${p.code}`;
  drawerBody.value = `
    <div class="thermal-paper-wrap">
      <div class="receipt-80mm">
        <div class="r80-store-head">
          <div class="r80-logo-badge">DOP MART SYSTEM</div>
          <div class="r80-store-sub">QUẦY POS_01 (80MM) • 128 NGUYỄN TRÃI</div>
        </div>
        <div class="r80-title">PHIẾU KHUYẾN MÃI BÁN LẺ</div>
        <div class="r80-status-stamp ${stampCls}">
          <span>TRẠNG THÁI MÃ</span>
          <span>${stampText}</span>
        </div>
        <div class="r80-meta-grid">
          <div class="r80-meta-row"><span>Mã voucher:</span><b>${p.code} (${p.occasion})</b></div>
          <div class="r80-meta-row"><span>Bắt đầu:</span><b>${p.startDate}</b></div>
          <div class="r80-meta-row"><span>Kết thúc:</span><b>${p.endDate}</b></div>
          <div class="r80-meta-row"><span>Lượt đã dùng:</span><b>Chưa ghi nhận trên hệ thống</b></div>
        </div>
        <div class="r80-item">
          <span>${p.name}<br><small style="color:#475569;">${p.scope}</small></span>
          <b>${p.benefit}</b>
        </div>
        <div class="r80-grand-total">
          <span>ĐIỀU KIỆN ÁP DỤNG</span>
          <span>${p.firstOrderOnly ? "ĐƠN ĐẦU TV MỚI" : p.minQty > 1 ? `SL ≥ ${p.minQty} • ${formatVnd(p.minOrder)}` : formatVnd(p.minOrder)}</span>
        </div>
        <div class="r80-foot-note">
          <span>★ SMALL MONEY - BIG HAPPY ★</span>
        </div>
      </div>
    </div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" data-drawer-action="edit-promo" data-code="${p.code}">Sửa mã</button>
    <button type="button" class="pos-btn" data-drawer-action="close">Đóng</button>
    <button type="button" class="pos-btn pos-btn--neon" data-drawer-action="print">In tem 80mm</button>
  `;
  drawerOpen.value = true;
}

async function toggleComboStatus(code: string) {
  const c=catalog.combos.find(item=>item.code===code);if(!c)return;
  const status=c.isActive&&c.status==='active'?'paused':'active';
  try{await catalog.updateCombo(c.id,{status,isActive:true});showToast('Đã cập nhật combo','neon');}
  catch{showToast('Không cập nhật được combo','coral');}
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
  const stampText = isActive ? "● ĐANG MỞ BÁN" : c.status === "scheduled" ? "◷ THEO KHUNG GIỜ" : "❚❚ TẠM NGƯNG";
  drawerTitle.value = `BILL_COMBO_80MM // ${c.code}`;
  drawerBody.value = `
    <div class="thermal-paper-wrap">
      <div class="receipt-80mm">
        <div class="r80-store-head">
          <div class="r80-logo-badge">DOP MART SYSTEM</div>
          <div class="r80-store-sub">QUẦY POS_01 (80MM) • 128 NGUYỄN TRÃI</div>
        </div>
        <div class="r80-title">CHI TIẾT GÓI COMBO BÁN LẺ</div>
        <div class="r80-status-stamp ${stampCls}">
          <span>TRẠNG THÁI COMBO</span>
          <span>${stampText}</span>
        </div>
        <div class="r80-meta-grid">
          <div class="r80-meta-row"><span>Mã / Tên gói:</span><b>${c.code}</b></div>
          <div class="r80-meta-row"><span>Khung giờ bán:</span><b>${c.dailyHours}</b></div>
          <div class="r80-meta-row"><span>Hiệu lực ngày:</span><b>${c.startDate} → ${c.endDate}</b></div>
          <div class="r80-meta-row"><span>Suất khả dụng kho:</span><b>${calc.availableSets} suất</b></div>
        </div>
        ${calc.itemsResolved?.map((l) => `
          <div class="r80-item">
            <span>
              <b>${l.name}</b> (x${l.qty})<br>
              <small style="color:#475569;">Gốc: ${formatVnd(l.lineGross)} • Giảm món: -${formatVnd(l.lineDiscount)}</small>
            </span>
            <b>${formatVnd(l.lineNet)}</b>
          </div>
        `).join("")}
        <div class="r80-item" style="border-bottom:none;padding-bottom:2px;">
          <span>Tổng giá lẻ gốc:</span>
          <span>${formatVnd(calc.totalRetail ?? 0)}</span>
        </div>
        <div class="r80-item" style="padding-top:2px;">
          <span>Tiết kiệm gói Combo (-${calc.savePct ?? 0}%):</span>
          <b>-${formatVnd(calc.totalDiscount ?? 0)}</b>
        </div>
        <div class="r80-grand-total">
          <span>GIÁ BÁN COMBO</span>
          <span>${formatVnd(calc.comboPrice)}</span>
        </div>
        <div class="r80-foot-note">
          <span style="font-size:10px;color:#475569;">${comboGrossProfit === null ? "Chưa đủ dữ liệu giá vốn để tính lãi gộp" : `Lãi gộp ước tính: ${formatVnd(comboGrossProfit)} / suất`}</span>
          <span>★ SMALL MONEY - BIG HAPPY ★</span>
        </div>
      </div>
    </div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" @click="closeDrawer">Đóng</button>
    <button type="button" class="pos-btn pos-btn--neon" data-drawer-action="print">In tem Combo 80mm</button>
  `;
  drawerOpen.value = true;
}

function openCreateComboPanel() {
  void router.push({path:'/combos',query:{create:'1'}});
}

const refreshing = ref(false);
async function loadPromotions() {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await catalog.load();
    await catalog.loadCombos();
    await catalog.loadPromotions();
    showToast(`Tải ${catalog.promotions.length} chương trình KM`, "neon");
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
watchEffect(()=>shellActions.setActions([{type:'button',label:refreshing.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:refreshing.value,onClick:()=>{void loadPromotions();}}]));
</script>
<template>

    <!-- MODULE SWITCHER -->
    <div class="module-switch-bar">
      <div class="module-tabs">
        <button
          type="button"
          class="module-tab-btn"
          :class="{ active: promoModule === 'vouchers' }"
          @click="promoModule = 'vouchers'"
        >
          <span>MÃ GIẢM GIÁ &amp; LỄ HỘI</span>
          <span class="m-pill">{{ promoCount }}</span>
        </button>
        <button
          type="button"
          class="module-tab-btn"
          :class="{ active: promoModule === 'combos' }"
          @click="promoModule = 'combos'"
        >
          <span>GÓI COMBO POS (NHÓM SP)</span>
          <span class="m-pill">{{ comboCount }}</span>
        </button>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="tag-pos tag-pos--sky">PRO-RATA PRICING // PHÂN BỔ GIẢM GIÁ TỪNG MÓN</span></div>
    </div>

    <!-- ALERT BAR -->
    <PosAlertBar tone="amber">
      <template #message>
        <span>
          <b>Logic Combo &amp; Khuyến mãi:</b>
          Gói Combo phân bổ tiền giảm theo tỷ trọng giá từng SKU để trừ kho
          &amp; in bill <b>80mm</b> chuẩn xác • Tự bật/tắt theo khung giờ
          <b>Available</b>.
        </span>
      </template>
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button
            type="button"
            class="act-btn act-btn--go"
            @click="promoModule = 'combos'"
          >
            Xem bill Combo mẫu
          </button>
          <button
            type="button"
            class="act-btn"
            @click="promoModule = 'combos'"
          >
            Đóng gói Combo mới
          </button>
        </div>
      </template>
    </PosAlertBar>

    <!-- KPI STRIP -->
    <section class="pos-kpis" aria-label="Chỉ số khuyến mãi & combo">
      <KpiTicketCard
        v-for="kpi in kpiItems"
        :key="kpi.id"
        :item="kpi"
        @select="
          (id) => {
            if (id === 'combo') promoModule = 'combos';
          }
        "
      />
    </section>

    <!-- VOUCHER VIEW -->
    <section
      v-if="promoModule === 'vouchers'"
      class="receipt-ticket receipt-ticket--full-height"
      id="promoSection"
    >
      <PosPanelHead
        title="Danh sách chương trình khuyến mãi"
        subtitle="Giảm phần trăm hoặc theo số tiền • Lượt dùng không tính đơn đã hủy"
        :tagLabel="`HIỂN THỊ ${filteredVouchers.length} / ${promoCount} MÃ`"
        tagTone="neon"
      />

      <div class="filter-toolbar">
        <div class="pos-mini-tabs" id="promoStatusTabs">
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'all' }"
            @click="statusFilter = 'all'"
          >
            Tất cả (<span id="pcnt-all">{{ promoCount }}</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'active' }"
            @click="statusFilter = 'active'"
          >
            Đang chạy (<span id="pcnt-active">{{ activePromoCount }}</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'paused' }"
            @click="statusFilter = 'paused'"
          >
            Tạm dừng (<span id="pcnt-paused">{{ pausedPromoCount }}</span>)
          </button>
        </div>

        <PosSelect
          :model-value="categoryFilter"
          :options="[
            { label: 'Kịch bản: Tất cả', value: 'all' },
            { label: 'Lễ hội / Sự kiện', value: 'Lễ hội / Sự kiện' },
            { label: 'Thành viên mới', value: 'Thành viên mới' },
            { label: 'Theo số lượng', value: 'Theo số lượng' },
            { label: 'Theo sản phẩm', value: 'Theo sản phẩm' },
          ]"
          @update:model-value="
            (val) => (categoryFilter = val as string)
          "
        />
      </div>

      <!-- DESKTOP TABLE WITH OVERFLOW + STICKY HEADER -->
      <div class="pos-table-wrap">
        <table class="pos-table" id="promoTable">
          <thead>
            <tr>
              <th>Mã &amp; Sự kiện</th>
              <th>Chương trình &amp; Phạm vi</th>
              <th>Mức giảm &amp; Điều kiện</th>
              <th>Hiệu lực (Start – End)</th>
              <th>Lượt dùng</th>
              <th>Trạng thái</th>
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
                  S: {{ p.startDate }}
                </div>
                <div style="color: var(--text-dim);">E: {{ p.endDate }}</div>
              </td>
              <td>
                <span class="mono">{{ p.usedCount ?? "—" }}</span>
              </td>
              <td style="white-space: nowrap;">
                <PosStatusTag
                  :label="
                    p.noShippingBenefit ? 'Không áp dụng' : p.status === 'active' ? 'Đang chạy' :
                    p.status === 'scheduled' ? 'Sắp diễn ra' : 'Tạm dừng'
                  "
                  :tone="
                    p.status === 'active' ? 'neon' :
                    p.status === 'scheduled' ? 'sky' : 'amber'
                  "
                />
              </td>
              <td style="white-space: nowrap;">
                <div class="act-group">
                  <button
                    type="button"
                    class="act-btn act-btn--go"
                    :disabled="p.noShippingBenefit && !p.enabled"
                    @click.stop="togglePromoStatus(p.code)"
                  >
                    {{ p.enabled ? 'Tạm dừng' : 'Kích hoạt' }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    @click.stop="editPromo(p.code)"
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    @click.stop="openPromoCoupon(p.code)"
                  >
                    Tem 80mm
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="pagedVouchers.length === 0">
              <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-dim);">
                Không có chương trình khuyến mãi phù hợp.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mobile-cards-list" id="mobilePromoList">
        <div
          v-for="p in pagedVouchers"
          :key="p.code"
          class="m-promo-card"
          @click="openPromoCoupon(p.code)"
        >
          <div class="m-promo-top">
            <span class="mono" style="font-weight: 800; color: var(--neon);">
              {{ p.code }} • {{ p.occasion }}
            </span>
            <span
              class="tag-pos"
              :class="
                `tag-pos--${
                  p.status === 'active' ? 'neon' : p.status === 'scheduled' ? 'sky' : 'amber'
                }`
              "
            >
              {{ p.noShippingBenefit ? 'Không áp dụng' : p.status === 'active' ? 'Đang chạy' : p.status === 'scheduled' ? 'Sắp diễn ra' : 'Tạm dừng' }}
            </span>
          </div>
          <div>
            <div class="promo-title">{{ p.name }}</div>
            <div class="promo-meta">{{ p.scope }} • {{ p.benefit }}</div>
            <div
              class="mono"
              style="font-size: var(--fs-2xs); color: var(--text-dim); margin-top: 3px;"
            >
              {{ p.startDate }} → {{ p.endDate }}
              (Lượt dùng: {{ p.usedCount ?? '—' }})
            </div>
          </div>
          <div class="m-promo-foot" @click.stop>
            <button
              type="button"
              class="act-btn"
              @click.stop="editPromo(p.code)"
            >
              Sửa mã
            </button>
            <button
              type="button"
              class="act-btn act-btn--go"
              :disabled="p.noShippingBenefit && !p.enabled"
                    @click.stop="togglePromoStatus(p.code)"
            >
              {{ p.enabled ? 'Tạm dừng' : 'Kích hoạt' }}
            </button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span id="footPromoSummary">
          Doanh thu thuần = Doanh thu gộp − Chiết khấu KM • In tách dòng trên
          biên lai 80mm
        </span>
        <span style="color: var(--neon);">
          SỐ MÃ KHUYẾN MÃI ĐANG ÁP DỤNG: <b id="footPromoTotal">{{ activePromoCount }}</b>
        </span>
      </div>
    </section>

    <!-- COMBO VIEW -->
    <section
      v-else
      class="receipt-ticket receipt-ticket--amber receipt-ticket--full-height"
      id="comboSection"
    >
      <PosPanelHead
        title="Danh sách gói combo sản phẩm"
        subtitle="Gộp nhiều SKU thành gói Combo • Phân bổ tiền giảm từng món • Khung giờ Available &amp; Tồn kho khả dụng"
        :tagLabel="`HIỂN THỊ ${filteredCombos.length} / ${comboCount} COMBO`"
        tagTone="amber"
      />

      <div class="filter-toolbar">
        <div class="pos-mini-tabs" id="comboStatusTabs">
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'all' }"
            @click="statusFilter = 'all'"
          >
            Tất cả (<span id="ccnt-all">{{ comboCount }}</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'active' }"
            @click="statusFilter = 'active'"
          >
            Đang mở bán (<span id="ccnt-active">{{ activeComboCount }}</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'scheduled' }"
            @click="statusFilter = 'scheduled'"
          >
            Theo khung giờ (<span id="ccnt-scheduled">{{ scheduledComboCount }}</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'paused' }"
            @click="statusFilter = 'paused'"
          >
            Tạm ngưng (<span id="ccnt-paused">{{ comboCount - activeComboCount - scheduledComboCount }}</span>)
          </button>
        </div>

        <button
          type="button"
          class="act-btn act-btn--go"
          @click="openCreateComboPanel()"
        >
          + Tạo gói Combo mới
        </button>
      </div>

      <!-- DESKTOP TABLE WITH OVERFLOW + STICKY HEADER -->
      <div class="pos-table-wrap">
        <table class="pos-table" id="comboTable">
          <thead>
            <tr>
              <th>Mã Combo</th>
              <th>Tên gói &amp; Thành phần SKU</th>
              <th>Giá lẻ → Giá Combo</th>
              <th>Thời gian Available</th>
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
              <td class="mono" style="white-space: nowrap;">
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
              <td class="mono" style="white-space: nowrap;">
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
                style="white-space: nowrap; font-size: var(--fs-2xs);"
              >
                <div style="color: var(--text-ink); font-weight: 700;">
                  ⏰ {{ c.dailyHours }}
                </div>
                <div style="color: var(--text-dim);">
                  {{ c.startDate }} → {{ c.endDate }}
                </div>
              </td>
              <td class="mono" style="white-space: nowrap;">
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
              <td style="white-space: nowrap;">
                <span
                  class="tag-pos"
                  :class="
                    `tag-pos--${
                      c.status === 'active'
                        ? 'neon'
                        : c.status === 'scheduled'
                        ? 'sky'
                        : 'amber'
                    }`
                  "
                >
                  {{ c.status === 'active' ? 'Đang mở bán' : c.status === 'scheduled' ? 'Theo khung giờ' : 'Tạm ngưng' }}
                </span>
              </td>
              <td style="white-space: nowrap;">
                <div class="act-group">
                  <button
                    type="button"
                    class="act-btn act-btn--go"
                    @click.stop="toggleComboStatus(c.code)"
                  >
                    {{ c.status === 'active' ? 'Tạm ngưng' : 'Mở bán' }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    @click.stop="openComboReceipt(c.code)"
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
        <div
          v-for="c in pagedCombos"
          :key="c.code"
          class="m-promo-card"
          style="border-left-color: var(--amber);"
          @click="openComboReceipt(c.code)"
        >
          <div class="m-promo-top">
            <span class="mono" style="font-weight: 800; color: var(--amber);">
              {{ c.code }} • {{ c.dailyHours }}
            </span>
            <span
              class="tag-pos"
              :class="
                `tag-pos--${
                  c.status === 'active'
                    ? 'neon'
                    : c.status === 'scheduled'
                    ? 'sky'
                    : 'amber'
                }`
              "
            >
              {{ c.status === 'active' ? 'Đang mở bán' : c.status === 'scheduled' ? 'Theo khung giờ' : 'Tạm ngưng' }}
            </span>
          </div>
          <div>
            <div class="promo-title">{{ c.name }}</div>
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
              Còn {{ c.availableSets }} suất
            </span>
            <button
              type="button"
              class="act-btn act-btn--go"
              @click.stop="openComboReceipt(c.code)"
            >
              Xem phân bổ 80mm
            </button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>
          Suất Combo khả dụng = MIN(Tồn kho từng SKU / Số lượng trong Combo) •
          Tự phân bổ giá từng món trên Bill 80mm
        </span>
        <span style="color: var(--amber);">
          SỐ SUẤT COMBO ĐÃ BÁN (LŨY KẾ):
          <b id="footComboSold">{{ totalComboSold }}</b>
        </span>
      </div>
    </section>

  <!-- RIGHT DRAWER PANEL -->
  <Teleport to="body">
    <div
      class="pos-drawer-backdrop"
      :class="{ open: drawerOpen }"
      @click.self="closeDrawer"
    >
      <aside class="pos-right-panel" role="dialog" aria-modal="true">
        <div class="pos-panel-head">
          <h3 id="panelTitle">{{ drawerTitle }}</h3>
          <button type="button" class="act-btn" @click="closeDrawer">✕</button>
        </div>
        <div class="pos-panel-body" v-html="drawerBody"></div>
        <div class="pos-panel-foot" v-html="drawerFoot" @click="handleDrawerAction"></div>
      </aside>
    </div>
  </Teleport>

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

.pos-alert-bar {
  background: rgba(251, 191, 36, 0.09);
  border-top: 1.5px dashed var(--line-amber);
  border-right: 1.5px dashed var(--line-amber);
  border-bottom: 1.5px dashed var(--line-amber);
  border-left: 4px solid var(--amber);
  border-radius: 10px;
  padding: 11px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-sub);
  margin-bottom: 4px;
}
.pos-alert-bar b {
  color: var(--text-ink);
  font-weight: 800;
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
.pos-mini-tabs {
  display: inline-flex;
  background: var(--bg-pos);
  border: 1.5px dashed var(--line-crisp);
  border-radius: 8px;
  padding: 3px;
  gap: 3px;
  flex-wrap: wrap;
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
.table-foot-summary {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1.5px dashed var(--line-crisp);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--text-dim);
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
:deep(.promo-edit-grid) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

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
  :deep(.pos-input),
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
  .pos-mini-tab,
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
  .pos-mini-tabs {
    width: 100%;
  }
  .m-promo-foot > .act-btn {
    flex: 1 1 calc(50% - 8px);
  }
}
@media (max-width: 480px) {
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
  }
  :deep(.promo-edit-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<style scoped>
@media print {
  @page { size: 80mm auto; margin: 3mm; }
  :global(html), :global(body) { background: #fff !important; margin: 0 !important; }
  :global(body *) { visibility: hidden !important; }
  :global(.pos-drawer-backdrop), :global(.pos-right-panel), :global(.pos-panel-body), :global(.thermal-paper-wrap), :global(.receipt-80mm), :global(.receipt-80mm *) { visibility: visible !important; }
  :global(.pos-drawer-backdrop) { display: block !important; position: static !important; inset: auto !important; background: transparent !important; }
  :global(.pos-right-panel) { display: block !important; position: static !important; width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; padding: 0 !important; overflow: visible !important; transform: none !important; border: 0 !important; background: transparent !important; }
  :global(.pos-panel-head), :global(.pos-panel-foot) { display: none !important; }
  :global(.pos-panel-body), :global(.thermal-paper-wrap) { display: block !important; overflow: visible !important; }
  :global(.receipt-80mm) { width: 80mm !important; max-width: 80mm !important; margin: 0 auto !important; padding: 3mm !important; box-shadow: none !important; border: 0 !important; break-inside: avoid; }
}
</style>