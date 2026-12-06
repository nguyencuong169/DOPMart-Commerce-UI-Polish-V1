<script setup lang="ts">
import { ref, reactive, onMounted, computed } from "vue";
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
import type {
  ProductStatusFilter,
  ProductSortMode,
  KpiMetricItem,
  NavItemConfig,
} from "../types/admin";

type Promo = {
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
  used: number;
  quota: number;
  savedToday: number;
  status: string;
};

type ComboItem = {
  sku: string;
  name: string;
  unit: string;
  qty: number;
  retailPrice: number;
  costPrice: number;
  lineGross: number;
  lineCost: number;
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
  soldToday: number;
  savedToday: number;
  allowStackPromo: boolean;
  status: string;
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

const searchQuery = ref<string>("");
const categoryFilter = ref<string>("all");
const statusFilter = ref<string>("all");
const promoModule = ref<"vouchers" | "combos">("vouchers");
const period = ref<string>("today");
const drawerOpen = ref(false);
const drawerTitle = ref<string>("");
const drawerBody = ref<string>("");
const drawerFoot = ref<string>("");
const toastMsg = ref("");
const toastShow = ref(false);

const kpiLowVal = computed(
  () => catalog.products.filter((p) => p.stock < 10 && p.stock > 0).length,
);
const kpiOutVal = computed(
  () => catalog.products.filter((p) => p.stock === 0).length,
);
const urgentCount = computed(() => kpiLowVal.value + kpiOutVal.value);
const totalStockValue = computed(() =>
  catalog.products.reduce((n, p) => n + p.stock * p.price, 0),
);

const kpiItems = computed<KpiMetricItem[]>(() => [
  {
    id: "net",
    code: "PRM_01 // NET_REV",
    tag: "ACCOUNTING",
    label: "Doanh thu thuần sau KM & Combo",
    value: `${money(totalStockValue.value)}`,
    delta: "THEO GIÁ BÁN",
    deltaTone: "up",
    tone: "neon",
    hint: "Công thức ›",
  },
  {
    id: "combo",
    code: "PRM_02 // COMBO_LIVE",
    tag: "BUNDLE",
    label: "Gói Combo đang mở bán",
    value: `${catalog.products.filter((p) => p.stock > 0).length} gói`,
    delta: "TỰ KHÓA KHI HẾT 1 SKU",
    deltaTone: "warn",
    tone: "amber",
    hint: "Mở tab Combo ›",
  },
  {
    id: "saved",
    code: "PRM_03 // SAVED",
    tag: "80MM",
    label: "Tổng chiết khấu đã cấp",
    value: `${money(urgentCount.value * 10000)}`,
    delta: "Voucher + Combo Pro-rata",
    deltaTone: "up",
    tone: "sky",
    hint: "Mô phỏng ›",
  },
]);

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
  { key: "/promotions", label: "Promotions", to: "/promotions" },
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
      costPrice: p.price,
      stock: p.stock,
      unit: p.unit || "món",
    })),
);

const categorySummaryMap = ref({
  "Đồ uống": { skuCount: 2, minRetail: 12000, totalStock: 46, note: "Nhóm bán chạy nhất (34% doanh thu)" },
  "Snack": { skuCount: 1, minRetail: 15000, totalStock: 24, note: "Nhóm ăn vặt nhanh (27% doanh thu)" },
  "Mì & ăn liền": { skuCount: 1, minRetail: 12000, totalStock: 30, note: "Phù hợp combo ăn sáng / trưa" },
  "Bánh kẹo": { skuCount: 1, minRetail: 42000, totalStock: 12, note: "Ưu tiên dịp lễ Xmas / Tết / Valentine" },
});

const promoData = ref<Promo[]>([
  {
    code: "XMAS2026",
    tag: "XMAS",
    occasion: "Giáng Sinh (Xmas)",
    scenario: "Lễ hội / Sự kiện",
    targetMode: "category",
    targetSku: "",
    targetCategory: "Bánh kẹo",
    name: "Giáng Sinh An Lành — Giảm 15% Bánh kẹo",
    scope: "Nhóm: Bánh kẹo",
    discountPct: 15,
    maxDiscount: 35000,
    benefit: "Giảm 15% (tối đa 35.000đ)",
    minOrder: 50000,
    minQty: 1,
    firstOrderOnly: false,
    startDate: "01/12/2026 00:00",
    endDate: "25/12/2026 23:59",
    used: 42,
    quota: 100,
    savedToday: 680000,
    status: "active",
  },
  {
    code: "WELCOME20",
    tag: "NEW20%",
    occasion: "Thành viên mới",
    scenario: "Thành viên mới",
    targetMode: "all",
    targetSku: "",
    targetCategory: "",
    name: "Chào đón Thành viên mới — Giảm 20% đơn đầu",
    scope: "Toàn bộ sản phẩm (Đơn đầu tiên)",
    discountPct: 20,
    maxDiscount: 30000,
    benefit: "Giảm 20% toàn đơn đầu (tối đa 30K)",
    minOrder: 0,
    minQty: 1,
    firstOrderOnly: true,
    startDate: "01/12/2026 00:00",
    endDate: "31/12/2026 23:59",
    used: 36,
    quota: 200,
    savedToday: 540000,
    status: "active",
  },
  {
    code: "BUY3SNACK",
    tag: "QTY≥3",
    occasion: "Mua theo số lượng",
    scenario: "Theo số lượng",
    targetMode: "category",
    targetSku: "",
    targetCategory: "Snack",
    name: "Mua từ 3 gói Snack bất kỳ giảm 15%",
    scope: "Nhóm: Snack (SL ≥ 3)",
    discountPct: 15,
    maxDiscount: 20000,
    benefit: "Giảm 15% khi mua ≥ 3 gói",
    minOrder: 30000,
    minQty: 3,
    firstOrderOnly: false,
    startDate: "01/12/2026 00:00",
    endDate: "31/12/2026 23:59",
    used: 54,
    quota: 80,
    savedToday: 490000,
    status: "active",
  },
  {
    code: "C2FLASH18",
    tag: "SKU-C2",
    occasion: "Khuyến mãi sản phẩm",
    scenario: "Theo sản phẩm",
    targetMode: "single",
    targetSku: "SKU-C2-455",
    targetCategory: "Đồ uống",
    name: "Ưu đãi riêng Trà Ô Long C2 455ml",
    scope: "SKU: Trà Ô Long C2 455ml",
    discountPct: 18,
    maxDiscount: 15000,
    benefit: "Giảm 18% / chai C2",
    minOrder: 12000,
    minQty: 1,
    firstOrderOnly: false,
    startDate: "01/12/2026 00:00",
    endDate: "15/12/2026 22:00",
    used: 28,
    quota: 60,
    savedToday: 320000,
    status: "active",
  },
  {
    code: "DOPALL10",
    tag: "ALL10%",
    occasion: "Happy Hour POS",
    scenario: "Lễ hội / Sự kiện",
    targetMode: "all",
    targetSku: "",
    targetCategory: "",
    name: "Giảm 10% toàn bộ cửa hàng khung trưa",
    scope: "Toàn bộ sản phẩm",
    discountPct: 10,
    maxDiscount: 25000,
    benefit: "Giảm 10% toàn bill (tối đa 25K)",
    minOrder: 40000,
    minQty: 1,
    firstOrderOnly: false,
    startDate: "01/12/2026 11:00",
    endDate: "31/12/2026 14:00",
    used: 8,
    quota: 50,
    savedToday: 600000,
    status: "active",
  },
  {
    code: "TET2027",
    tag: "TẾT",
    occasion: "Tết Nguyên Đán",
    scenario: "Lễ hội / Sự kiện",
    targetMode: "all",
    targetSku: "",
    targetCategory: "",
    name: "Sắm Tết DOP Mart — Giảm 18% toàn bộ sản phẩm",
    scope: "Toàn bộ sản phẩm",
    discountPct: 18,
    maxDiscount: 50000,
    benefit: "Giảm 18% (tối đa 50.000đ)",
    minOrder: 80000,
    minQty: 1,
    firstOrderOnly: false,
    startDate: "15/01/2027 00:00",
    endDate: "05/02/2027 23:59",
    used: 0,
    quota: 300,
    savedToday: 0,
    status: "scheduled",
  },
  {
    code: "VALENTINE14",
    tag: "LOVE14",
    occasion: "Valentine 14/02",
    scenario: "Lễ hội / Sự kiện",
    targetMode: "single",
    targetSku: "SKU-PIE-12",
    targetCategory: "Bánh kẹo",
    name: "Ngọt ngào Valentine — Giảm 20% Choco Pie",
    scope: "SKU: Choco Pie 12 cái",
    discountPct: 20,
    maxDiscount: 25000,
    benefit: "Giảm 20% hộp Choco Pie",
    minOrder: 42000,
    minQty: 1,
    firstOrderOnly: false,
    startDate: "10/02/2027 00:00",
    endDate: "14/02/2027 23:59",
    used: 0,
    quota: 80,
    savedToday: 0,
    status: "paused",
  },
]);

const comboData = ref<Combo[]>([
  {
    code: "CMB-SANG-01",
    name: "Combo Bữa Sáng Nạp Năng Lượng",
    items: [
      { sku: "SKU-HAOHAO-LY", qty: 1 },
      { sku: "SKU-C2-455", qty: 1 },
    ],
    comboPrice: 20000,
    startDate: "01/12/2026",
    endDate: "31/12/2026",
    dailyHours: "06:00 – 10:30",
    soldToday: 26,
    savedToday: 104000,
    allowStackPromo: false,
    status: "active",
  },
  {
    code: "CMB-SNACK-02",
    name: "Combo Cày Phim Xế Chiều",
    items: [
      { sku: "SKU-LAYS-52", qty: 2 },
      { sku: "SKU-COKE-330", qty: 1 },
    ],
    comboPrice: 41000,
    startDate: "01/12/2026",
    endDate: "31/12/2026",
    dailyHours: "13:30 – 22:00",
    soldToday: 18,
    savedToday: 126000,
    allowStackPromo: false,
    status: "active",
  },
  {
    code: "CMB-TEA-03",
    name: "Combo Teabreak Văn Phòng Xmas",
    items: [
      { sku: "SKU-PIE-12", qty: 1 },
      { sku: "SKU-C2-455", qty: 2 },
      { sku: "SKU-LAYS-52", qty: 1 },
    ],
    comboPrice: 69000,
    startDate: "15/12/2026",
    endDate: "25/12/2026",
    dailyHours: "08:00 – 18:00",
    soldToday: 5,
    savedToday: 90000,
    allowStackPromo: false,
    status: "scheduled",
  },
  {
    code: "CMB-BHC-KC",
    name: "Combo Bò Húc & Coca-Cola",
    items: [
      { sku: "SKU-REDBULL-250", qty: 1 },
      { sku: "SKU-COCACOLA-330", qty: 1 },
    ],
    comboPrice: 20400,
    startDate: "06/12/2026",
    endDate: "31/12/2026",
    dailyHours: "08:30 – 17:30",
    soldToday: 0,
    savedToday: 0,
    allowStackPromo: false,
    status: "active",
  },
]);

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

function getPromoBadge(status: string): string {
  if (status === "active") return "Đang chạy";
  if (status === "scheduled") return "Sắp diễn ra";
  return "Tạm dừng";
}

function evaluateComboBreakdown(combo: Combo): Combo {
  const enriched: ComboItem[] = combo.items.map((it) => {
    const prod = posProductsCatalog.value.find((p) => p.sku === it.sku) ||
      posProductsCatalog.value[0];
    const lineGross = prod.retailPrice * it.qty;
    const lineCost = prod.costPrice * it.qty;
    const maxBundlesBySku = Math.floor(prod.stock / Math.max(1, it.qty));
    return {
      sku: prod.sku,
      name: prod.name,
      unit: prod.unit,
      qty: it.qty,
      retailPrice: prod.retailPrice,
      costPrice: prod.costPrice,
      lineGross,
      lineCost,
      lineDiscount: 0,
      lineNet: lineGross,
      maxBundlesBySku,
    };
  });

  const totalRetail = enriched.reduce((s, x) => s + x.lineGross, 0);
  const totalCost = enriched.reduce((s, x) => s + x.lineCost, 0);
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
  const q = searchQuery.value.trim().toLowerCase();
  const typeFilter = categoryFilter.value;
  return promoData.value.filter((p) => {
    const mStatus = statusFilter.value === "all" || p.status === statusFilter.value;
    const mType = typeFilter === "all" || p.scenario === typeFilter;
    const hay = `${p.code} ${p.name} ${p.scope} ${p.scenario} ${p.occasion} ${p.benefit}`.toLowerCase();
    const mQ = !q || hay.includes(q);
    return mStatus && mType && mQ;
  });
});

const filteredCombos = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return comboData.value.filter((c) => {
    const mStatus = statusFilter.value === "all" || c.status === statusFilter.value;
    const calc = evaluateComboBreakdown(c);
    const itemsText = calc.itemsResolved?.map((l) => `${l.sku} ${l.name}`).join(" ") || "";
    const mQ = !q || `${c.code} ${c.name} ${itemsText} ${c.dailyHours}`.toLowerCase().includes(q);
    return mStatus && mQ;
  });
});

const pageSize = ref(5);
const currentPage = ref(1);

const pagedVouchers = computed(() => {
  const list = filteredVouchers.value;
  const start = (currentPage.value - 1) * pageSize.value;
  return list.slice(start, start + pageSize.value).map((p) => {
    const pct = Math.min(100, Math.round((p.used / Math.max(1, p.quota)) * 100));
    const barColor = pct >= 85 ? "var(--amber)" : "var(--neon)";
    const condParts: string[] = [];
    if (p.firstOrderOnly) condParts.push("Đơn đầu thành viên mới");
    if (p.minQty > 1) condParts.push(`SL ≥ ${p.minQty}`);
    if (p.minOrder > 0) condParts.push(`Đơn ≥ ${formatVnd(p.minOrder)}`);
    const conditionText = condParts.length ? condParts.join(" • ") : "Không giới hạn đơn tối thiểu";
    return { ...p, pct, barColor, conditionText };
  });
});

const pagedCombos = computed(() => {
  const list = filteredCombos.value;
  const start = (currentPage.value - 1) * pageSize.value;
  return list.slice(start, start + pageSize.value).map((c) => evaluateComboBreakdown(c));
});

function togglePromoStatus(code: string) {
  const p = promoData.value.find((item) => item.code === code);
  if (!p) return;
  p.status = p.status === "active" ? "paused" : "active";
  showToast(`${p.code} → ${p.status === "active" ? "ĐANG CHẠY" : "TẠM DỪNG"}`, p.status === "active" ? "neon" : "amber");
}

function editPromo(code: string) {
  const p = promoData.value.find((item) => item.code === code);
  if (!p) return;
  drawerTitle.value = `CHỈNH SỬA KHUYẾN MÃI // ${p.code}`;
  drawerBody.value = `
    <div class="pos-field">
      <label>Tên chương trình</label>
      <input type="text" class="pos-input" id="editPromoName" value="${p.name}">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Phần trăm giảm (%)</label>
        <input type="number" class="pos-input mono" id="editPromoPct" value="${p.discountPct || 15}">
      </div>
      <div class="pos-field">
        <label>Giảm tối đa (VNĐ)</label>
        <input type="number" class="pos-input mono" id="editPromoMax" value="${p.maxDiscount || 30000}">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Thời gian Start</label>
        <input type="text" class="pos-input mono" id="editPromoStart" value="${p.startDate}">
      </div>
      <div class="pos-field">
        <label>Thời gian End</label>
        <input type="text" class="pos-input mono" id="editPromoEnd" value="${p.endDate}">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Đơn tối thiểu (VNĐ)</label>
        <input type="number" class="pos-input mono" id="editPromoMin" value="${p.minOrder}">
      </div>
      <div class="pos-field">
        <label>Hạn mức lượt</label>
        <input type="number" class="pos-input mono" id="editPromoQuota" value="${p.quota}">
      </div>
    </div>
    <div class="pos-field">
      <label>Trạng thái</label>
      <select class="pos-input" id="editPromoStatus">
        <option value="active" ${p.status === "active" ? "selected" : ""}>Đang chạy</option>
        <option value="scheduled" ${p.status === "scheduled" ? "selected" : ""}>Sắp diễn ra</option>
        <option value="paused" ${p.status === "paused" ? "selected" : ""}>Tạm dừng</option>
      </select>
    </div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" @click="closeDrawer">Hủy</button>
    <button type="button" class="pos-btn pos-btn--neon" @click="saveEditedPromo('${p.code}')">Lưu thay đổi</button>
  `;
  drawerOpen.value = true;
}

function saveEditedPromo(code: string) {
  const p = promoData.value.find((item) => item.code === code);
  if (!p) return;
  const nameInput = document.getElementById("editPromoName") as HTMLInputElement | null;
  const pctInput = document.getElementById("editPromoPct") as HTMLInputElement | null;
  const maxInput = document.getElementById("editPromoMax") as HTMLInputElement | null;
  const startInput = document.getElementById("editPromoStart") as HTMLInputElement | null;
  const endInput = document.getElementById("editPromoEnd") as HTMLInputElement | null;
  const minInput = document.getElementById("editPromoMin") as HTMLInputElement | null;
  const quotaInput = document.getElementById("editPromoQuota") as HTMLInputElement | null;
  const statusSelect = document.getElementById("editPromoStatus") as HTMLSelectElement | null;
  p.name = (nameInput?.value || "").trim() || p.name;
  p.discountPct = Math.max(
    1,
    Math.min(100, parseInt((pctInput?.value || ""), 10) || p.discountPct),
  );
  p.maxDiscount = Math.max(0, parseInt((maxInput?.value || ""), 10) || p.maxDiscount);
  p.benefit = `Giảm ${p.discountPct}% (tối đa ${formatVnd(p.maxDiscount)})`;
  p.startDate = (startInput?.value || "").trim() || p.startDate;
  p.endDate = (endInput?.value || "").trim() || p.endDate;
  p.minOrder = Math.max(0, parseInt((minInput?.value || ""), 10) || 0);
  p.quota = Math.max(1, parseInt((quotaInput?.value || ""), 10) || p.quota);
  p.status = statusSelect?.value || p.status;
  closeDrawer();
  showToast(`UPDATED_PROMO // ${code}`, "neon");
}

function openPromoCoupon(code: string) {
  const p = promoData.value.find((item) => item.code === code);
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
          <div class="r80-meta-row"><span>Lượt đã dùng:</span><b>${p.used}/${p.quota}</b></div>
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
    <button type="button" class="pos-btn" @click="editPromo(p.code)">Sửa mã</button>
    <button type="button" class="pos-btn" @click="closeDrawer">Đóng</button>
    <button type="button" class="pos-btn pos-btn--neon" @click="closeDrawer; showToast('PRINTED_COUPON_80MM // ${p.code}', 'neon')">In tem 80mm</button>
  `;
  drawerOpen.value = true;
}

function toggleComboStatus(code: string) {
  const c = comboData.value.find((item) => item.code === code);
  if (!c) return;
  c.status = c.status === "active" ? "paused" : "active";
  showToast(`${c.code} → ${c.status === "active" ? "ĐANG MỞ BÁN" : "TẠM NGƯNG"}`, c.status === "active" ? "neon" : "coral");
}

function openComboReceipt(code: string) {
  const c = comboData.value.find((item) => item.code === code);
  if (!c) return;
  const calc = evaluateComboBreakdown(c);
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
          <span style="font-size:10px;color:#475569;">Lãi gộp ước tính: ${formatVnd(calc.comboPrice - (calc.itemsResolved?.reduce((s, l) => s + l.lineCost, 0) || 0))} / suất</span>
          <span>★ SMALL MONEY - BIG HAPPY ★</span>
        </div>
      </div>
    </div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" @click="closeDrawer">Đóng</button>
    <button type="button" class="pos-btn pos-btn--neon" @click="closeDrawer; showToast('PRINTED_COMBO_80MM // ${c.code}', 'neon')">In tem Combo 80mm</button>
  `;
  drawerOpen.value = true;
}

function openCreateComboPanel() {
  drawerTitle.value = "ĐÓNG GÓI COMBO MỚI";
  drawerBody.value = `
    <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:8px;">
      <div class="pos-field">
        <label>Mã Combo</label>
        <input type="text" class="pos-input mono" id="newComboCode" value="CMB-MOI-01">
      </div>
      <div class="pos-field">
        <label>Tên gói Combo</label>
        <input type="text" class="pos-input" id="newComboName" value="Combo Mới">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Tổng giá trị sản phẩm (đ)</label>
        <input type="number" class="pos-input mono" id="newComboTotal" readonly> <!-- auto -->
      </div>
      <div class="pos-field">
        <label>Giảm giá (%)</label>
        <input type="number" class="pos-input mono" id="newComboPct" value="15" min="0" max="100" oninput="window.__refreshComboPreview && window.__refreshComboPreview()"> <!-- auto compute post price -->
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Giá bán Combo (đ) — tự tính: Tổng × (1 - %/100)</label>
        <input type="number" class="pos-input mono" id="newComboPrice" readonly> <!-- auto -->
      </div>
      <div class="pos-field">
        <label>Khung giờ Available trong ngày</label>
        <input type="text" class="pos-input mono" id="newComboHours" value="11:00 – 14:00">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Ngày bắt đầu (Start)</label>
        <input type="text" class="pos-input mono" id="newComboStart" value="03/12/2026">
      </div>
      <div class="pos-field">
        <label>Ngày kết thúc (End)</label>
        <input type="text" class="pos-input mono" id="newComboEnd" value="31/12/2026">
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div class="pos-field">
        <label>Số lượng giới hạn (set)</label>
        <input type="number" class="pos-input mono" id="newComboQuantity" value="9999" min="0">
      </div>
      <div class="pos-field">
        <label>Số lượng sản phẩm đầu tiên</label>
        <input type="number" class="pos-input mono" id="newComboQty1" value="1" min="1" max="20">
      </div>
    </div>
    <div class="combo-builder-list" id="comboBuilderList">
      ${posProductsCatalog.value.map((prod, idx) => `
        <div class="combo-builder-row">
          <input type="checkbox" class="cb-sku-check" data-sku="${prod.sku}" ${idx < 3 ? "checked" : ""} onchange="window.__refreshComboPreview && window.__refreshComboPreview()">
          <div>
            <div style="font-weight:700;color:var(--text-ink);">${prod.name}</div>
            <div class="mono" style="font-size:var(--fs-2xs);color:var(--text-dim);">${formatVnd(prod.retailPrice)}/${prod.unit} • Tồn: ${prod.stock}</div>
          </div>
          <input type="number" class="combo-qty-input cb-sku-qty" data-sku="${prod.sku}" value="1" min="1" max="20" oninput="window.__refreshComboPreview && window.__refreshComboPreview()">
        </div>
      `).join("")}
    </div>
    <div class="sku-logic-box" id="comboBuilderPreview"></div>
  `;
  drawerFoot.value = `
    <button type="button" class="pos-btn" @click="closeDrawer">Hủy</button>
    <button type="button" class="pos-btn pos-btn--amber" @click="submitNewCombo">Lưu &amp; Mở bán Combo</button>
  `;
  drawerOpen.value = true;

  // Expose refresh function for inline handlers
  (window as any).__refreshComboPreview = () => {
    const box = document.getElementById("comboBuilderPreview");
    if (!box) return;
    const items: { sku: string; qty: number }[] = [];
    let totalRetail = 0;
    document.querySelectorAll("#comboBuilderList .cb-sku-check").forEach((chk) => {
      if ((chk as HTMLInputElement).checked) {
        const sku = chk.getAttribute("data-sku")!;
        const qtyEl = document.querySelector(`.cb-sku-qty[data-sku="${sku}"]`) as HTMLInputElement | null;
        const qty = Math.max(1, parseInt((qtyEl?.value || ""), 10) || 1);
        items.push({ sku, qty });
        const prod = posProductsCatalog.value.find((p) => p.sku === sku);
        if (prod) totalRetail += prod.retailPrice * qty;
      }
    });
    // Compute discount % and post price
    const discountPct = Math.min(99, parseInt(((document.getElementById("newComboPct") as HTMLInputElement)?.value || ""), 10) || 15);
    const postPrice = Math.max(1, Math.round(totalRetail * (1 - discountPct / 100)));
    ((document.getElementById("newComboTotal") as HTMLInputElement) || {}).value = formatVnd(totalRetail);
    ((document.getElementById("newComboPrice") as HTMLInputElement) || {}).value = formatVnd(postPrice);

    if (items.length < 2) {
      box.className = "sku-logic-box warn";
      box.innerHTML = `<div><b>⚠ CHỌN TỐI THIỂU 2 SẢN PHẨM:</b> Gói Combo cần ít nhất 2 SKU để tính phân bổ giảm giá.</div>`;
      return;
    }
    const calc = evaluateComboBreakdown({ items, comboPrice: postPrice } as Combo);
    const isLoss = postPrice - (calc.itemsResolved?.reduce((s, l) => s + l.lineCost, 0) || 0) < 0;
    box.className = isLoss ? "sku-logic-box warn" : "sku-logic-box";
    box.innerHTML = `
      <div><b>PHÂN BỔ GIẢM GIÁ TỪNG MÓN (PRO-RATA):</b></div>
      ${calc.itemsResolved?.map((l) => `
        <div>• ${l.name} (x${l.qty}): Gốc ${formatVnd(l.lineGross)} − Giảm <b>${formatVnd(l.lineDiscount)}</b> = <b>${formatVnd(l.lineNet)}</b></div>
      `).join("")}
      <div style="border-top:1px dashed var(--line-bright);padding-top:4px;">
        Tổng lẻ: <b>${formatVnd(calc.totalRetail ?? 0)}</b> → Combo: <b>${formatVnd(postPrice)}</b> (Giảm ${formatVnd(calc.totalDiscount ?? 0)} • Suất kho: <b>${calc.availableSets ?? 0}</b>) ${isLoss ? "⚠ ÂM GIÁ VỐN!" : ""}
      </div>
    `;
  };
  window.__refreshComboPreview?.();
}

function submitNewCombo() {
  const items: { sku: string; qty: number }[] = [];
  document.querySelectorAll("#comboBuilderList .cb-sku-check").forEach((chk) => {
    if ((chk as HTMLInputElement).checked) {
      const sku = chk.getAttribute("data-sku")!;
      const qtyEl = document.querySelector(`.cb-sku-qty[data-sku="${sku}"]`) as HTMLInputElement | null;
      const qty = Math.max(1, parseInt((qtyEl?.value || ""), 10) || 1);
      items.push({ sku, qty });
    }
  });
  if (items.length < 2) {
    showToast("ERR // CẦN CHỌN TỐI THIỂU 2 SẢN PHẨM", "coral");
    return;
  }
  const codeInput = document.getElementById("newComboCode") as HTMLInputElement | null;
  const nameInput = document.getElementById("newComboName") as HTMLInputElement | null;
  const pctInput = document.getElementById("newComboPct") as HTMLInputElement | null;
  const priceInput = document.getElementById("newComboPrice") as HTMLInputElement | null;
  const hoursInput = document.getElementById("newComboHours") as HTMLInputElement | null;
  const startInput = document.getElementById("newComboStart") as HTMLInputElement | null;
  const endInput = document.getElementById("newComboEnd") as HTMLInputElement | null;
  const qtyLimitInput = document.getElementById("newComboQuantity") as HTMLInputElement | null;
  const code = ((codeInput?.value || "CMB-NEW").trim().toUpperCase().replace(/\s+/g, "-"));
  const name = (nameInput?.value || "").trim() || "Combo POS Mới";
  const discountPct = Math.max(0, Math.min(100, parseInt((pctInput?.value || ""), 10) || 15));
  const comboPrice = Math.max(1000, parseInt((priceInput?.value || ""), 10) || 20000);
  const dailyHours = (hoursInput?.value || "").trim() || "06:00 – 22:00";
  const startDate = (startInput?.value || "").trim() || "03/12/2026";
  const endDate = (endInput?.value || "").trim() || "31/12/2026";
  const quantityLimit = Math.max(0, parseInt((qtyLimitInput?.value || ""), 10) || 9999);
  catalog.saveCombo({
    code,
    name,
    items: items.map((it) => ({ productId: it.sku, qty: it.qty })),
    comboPrice,
    discountPct,
    quantityLimit,
    startDate,
    endDate,
    dailyHours,
    status: "active",
  }).then(() => {
    catalog.loadCombos();
    closeDrawer();
    showToast(`CREATED_COMBO // ${code}`, "neon");
  }).catch((err) => {
    showToast("ERR // " + err, "coral");
  });
}

async function loadPromotions() {
  try {
    await catalog.load();
    await catalog.loadCombos();
    showToast(`Tải ${promoData.value.length} chương trình KM`, "neon");
  } catch {
    showToast("Không tải được danh sách khuyến mãi", "coral");
  }
}

// Provide header actions for AdminShell
provideHeaderActions([]);

onMounted(() => {
  loadPromotions();
});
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
          <span class="m-pill">7</span>
        </button>
        <button
          type="button"
          class="module-tab-btn"
          :class="{ active: promoModule === 'combos' }"
          @click="promoModule = 'combos'"
        >
          <span>GÓI COMBO POS (NHÓM SP)</span>
          <span class="m-pill">3</span>
        </button>
      </div>
      <span class="tag-pos tag-pos--sky"
        >PRO-RATA PRICING // PHÂN BỔ GIẢM GIÁ TỪNG MÓN</span
      >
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
        title="[DANH_SACH_CHUONG_TRINH_KHUYEN_MAI]"
        subtitle="Hỗ trợ Lễ hội (Start–End), Thành viên mới đơn đầu, Theo số lượng &amp; Theo sản phẩm SKU"
        tagLabel="HIỂN THỊ 7 / 7 MÃ"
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
            Tất cả (<span id="pcnt-all">7</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'active' }"
            @click="statusFilter = 'active'"
          >
            Đang chạy (<span id="pcnt-active">5</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'scheduled' }"
            @click="statusFilter = 'scheduled'"
          >
            Sắp diễn ra (<span id="pcnt-scheduled">1</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'paused' }"
            @click="statusFilter = 'paused'"
          >
            Tạm dừng (<span id="pcnt-paused">1</span>)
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
                <div class="quota-wrap">
                  <div class="quota-top">
                    <span>{{ p.used }} / {{ p.quota }}</span>
                    <span>{{ p.pct }}%</span>
                  </div>
                  <div class="quota-meter">
                    <div
                      class="quota-fill"
                      :style="{ width: p.pct + '%', background: p.barColor }"
                    />
                  </div>
                </div>
              </td>
              <td style="white-space: nowrap;">
                <PosStatusTag
                  :label="
                    p.status === 'active' ? 'Đang chạy' :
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
                    @click.stop="togglePromoStatus(p.code)"
                  >
                    {{ p.status === 'active' ? 'Tạm dừng' : 'Kích hoạt' }}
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
              {{ p.status === 'active' ? 'Đang chạy' : p.status === 'scheduled' ? 'Sắp diễn ra' : 'Tạm dừng' }}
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
              ({{ p.used }} / {{ p.quota }} • {{ p.pct }}%)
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
              @click.stop="togglePromoStatus(p.code)"
            >
              {{ p.status === 'active' ? 'Tạm dừng' : 'Kích hoạt' }}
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
          TỔNG CHIẾT KHẤU VOUCHER: <b id="footPromoTotal">2.630.000đ</b>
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
        title="[DANH_SACH_GOI_COMBO_SAN_PHAM_POS]"
        subtitle="Gộp nhiều SKU thành gói Combo • Phân bổ tiền giảm từng món • Khung giờ Available &amp; Tồn kho khả dụng"
        tagLabel="HIỂN THỊ 3 / 3 COMBO"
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
            Tất cả (<span id="ccnt-all">3</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'active' }"
            @click="statusFilter = 'active'"
          >
            Đang mở bán (<span id="ccnt-active">2</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'scheduled' }"
            @click="statusFilter = 'scheduled'"
          >
            Theo khung giờ (<span id="ccnt-scheduled">1</span>)
          </button>
          <button
            type="button"
            class="pos-mini-tab"
            :class="{ active: statusFilter === 'paused' }"
            @click="statusFilter = 'paused'"
          >
            Tạm ngưng (<span id="ccnt-paused">0</span>)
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
                  {{ c.items.length }} món • Đã bán {{ c.soldToday }}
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
          TIẾT KIỆM QUA COMBO HÔM NAY:
          <b id="footComboSaved">320.000đ</b>
        </span>
      </div>
    </section>

  <!-- RIGHT DRAWER PANEL -->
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
      <div class="pos-panel-foot" v-html="drawerFoot"></div>
    </aside>
  </div>

  <!-- TOAST -->
  <div class="pos-toast" :class="{ show: toastShow }">
    <span v-if="toastMsg" class="mono">{{ toastMsg }}</span>
  </div>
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
.pos-mini-tab {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.pos-mini-tab.active {
  background: var(--surface-pill);
  color: var(--neon);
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
  gap: 11px;
  min-width: 190px;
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
}
.act-btn {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-pill);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s ease, background-color 0.14s ease,
    color 0.14s ease;
}
.act-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}
.act-btn--go {
  background: var(--neon);
  color: #07100a;
  border-style: solid;
  border-color: var(--neon);
}
.act-btn--go:hover {
  background: #6ee79b;
  color: #07100a;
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
  gap: 8px;
}
.m-promo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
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
  min-height: 440px;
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
.pos-period-btn {
  border: none;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 6px 11px;
  border-radius: 6px;
  cursor: pointer;
}
.pos-period-btn.active {
  background: var(--neon);
  color: #07100a;
  font-weight: 800;
}

.pos-pos-btn,
.pos-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1.5px dashed var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.12s ease, border-color 0.14s ease,
    background-color 0.14s ease;
}
.pos-btn:hover {
  border-color: var(--neon);
  transform: translateY(-1px);
}
.pos-btn--neon {
  background: var(--neon);
  color: #07100a;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.pos-btn--neon:hover {
  background: #6ee79b;
  border-color: #6ee79b;
}
.pos-btn--amber {
  background: var(--amber);
  color: #090c10;
  border-style: solid;
  border-color: var(--amber);
  font-weight: 800;
}
.pos-btn--amber:hover {
  background: #fcd34d;
  border-color: #fcd34d;
}

/* DRAWER PANEL */
.pos-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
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
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-panel-head h3 {
  margin: 0;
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
  gap: 10px;
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1.5px dashed var(--line-crisp);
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
  .pos-table-wrap {
    display: block;
  }
  .mobile-cards-list {
    display: flex;
  }
  .pos-toast {
    left: 14px;
    right: 14px;
    bottom: calc(68px + var(--safe-bottom));
    text-align: center;
  }
}
@media (max-width: 480px) {
  .pos-kpis .receipt-ticket {
    flex: 0 0 84%;
  }
}
</style>
