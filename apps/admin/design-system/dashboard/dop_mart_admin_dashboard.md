# DOP MART ADMIN — KIẾN TRÚC VUE 3 + TYPESCRIPT

## Tổng quan ca trực (2026-12-20)

Đây là quy định hiện hành cho `apps/admin/src/pages/Dashboard.vue`. Bản HTML tĩnh và các ví dụ kiến trúc bên dưới là tham chiếu ngôn ngữ POS; không sao chép bố cục cũ có donut danh mục, KPI tồn kho và bảng đơn gần đây.

- Desktop: **Đơn cần xử lý (60%) | Kho cần chú ý (40%)**, sau đó **Kết quả bán hàng**. Mobile xếp dọc; 3 đơn và tối đa 3 SKU, không cuộn lồng. Dùng các component và token POS hiện có.
- Đơn: truy vấn backlog qua API có sẵn (`sort=priority` chỉ được bật ở Dashboard), tìm kiếm ở server trước phân trang. Chờ duyệt → Đã xác nhận → Đang giao; cũ hơn trước trong mỗi nhóm. Mở chi tiết hoặc danh sách xử lý; không đổi trạng thái tại đây.
- Kho: khả dụng bằng tồn vật lý trừ lượng giữ; thiếu theo định mức tính trên **tồn vật lý**, theo đơn vị kho. Khi chỉ hết khả dụng, mở đúng SKU mà không ép lọc nhập thêm. Không thay cách tính nhập kho ở màn Tồn kho.
- Bán hàng: doanh thu thuần tiền hàng và lãi gộp sau giảm giá theo kỳ; số đơn đã giao là dòng phụ. Chỉ một biểu đồ 7 ngày gần nhất (theo giờ Việt Nam), chọn được bằng bấm/chạm và bàn phím. Doanh thu không xác định hiển thị cần đối chiếu, không dùng 0. Không đổi công thức báo cáo hay quyền hiện có.
- Realtime: Dashboard và chuông dùng chung một luồng SSE Admin. Khi giao dịch ghi đơn/kho hoàn tất, server chỉ gửi tín hiệu làm mới từng phần mà vai trò được phép xem. Tab đang mở lấy lại dữ liệu, không thay kỳ/chữ tìm kiếm; tab nền dồn tín hiệu và tải lại khi quay về. Còn kiểm tra dự phòng 30 giây khi đang xem Dashboard. Không thêm bảng DB hay kết nối riêng cho chuông.

## 1. Tóm Tắt Kiến Trúc Thư Mục & Common Components Dùng Chung

```text
src/
├── assets/
│   └── styles/
│       ├── tokens.css                 # Design tokens: --bg-pos, --surface-pos, --line-neon/amber/coral/sky, thang chữ, z-index
│       ├── receipt-base.css           # Viền biên lai (.receipt-ticket), 3 cạnh viền nét đứt, lưới chấm, tabular-nums
│       └── legacy-override.css        # Ghi đè triệt để CSS cũ (theme sáng/tối cũ, margin/padding, z-index, font, overflow-x)
├── types/
│   └── admin.ts                       # Interface & Type cho Navigation, KPI, Order, ProductSKU, Chart, Toast
├── composables/
│   ├── useKeyboardShortcuts.ts        # Hỗ trợ phím tắt "/" focus tìm kiếm nhanh và "Esc" đóng Drawer/Modal/Sheet
│   ├── useResponsiveShell.ts          # Quản lý Auto-Rail (>=861px & <1260px), Sidebar mở/thu gọn, Mobile Drawer/Backdrop
│   ├── useAutoFitPageSize.ts          # Tự động tính số dòng/trang (pageSize) khớp chiều cao khung nhìn thực tế
│   └── useToast.ts                    # Quản lý thông báo Toast phản hồi tức thì
├── components/
│   └── common/
│       ├── AdminShell.vue             # Layout Admin chung: Sidebar + Auto-Rail + Mobile Drawer/Backdrop + nút đóng ✕ + Topbar (/) + Bottom Nav
│       ├── ReceiptTicket.vue          # Thẻ biên lai/thẻ thông tin (.receipt-ticket) hỗ trợ tone neon / amber / coral / sky
│       ├── KpiTicketCard.vue          # Thẻ KPI chuẩn hóa (tabular-nums, JetBrains Mono, delta badge, click action)
│       ├── PosSelect.vue              # Combobox chuẩn đồng bộ (.pos-select) với mũi tên SVG & color-scheme: dark
│       ├── PosChip.vue                # Chip bộ lọc nhanh (.pos-chip)
│       ├── PosButton.vue              # Nút chuẩn (.pos-btn--primary / --amber / ghost)
│       ├── PosModalSheet.vue          # Modal trên desktop & Bottom Sheet trên mobile (Esc & click backdrop để đóng)
│       ├── PosRightDrawer.vue         # Slide-over Right Panel cho chi tiết / đăng ký / cập nhật nhanh
│       ├── PosToast.vue               # Toast thông báo nổi dùng chung toàn hệ thống
│       └── AutoFitPagination.vue      # Thanh phân trang + chế độ AUTO fit chiều cao / chọn số dòng thủ công
├── views/
│   ├── OverviewView.vue               # Màn hình Tổng quan (Đơn cần xử lý, Kho cần chú ý, Kết quả bán hàng và biểu đồ 7 ngày)
│   ├── ProductsInventoryView.vue      # Màn hình Sản phẩm & Kho hàng (Auto-fit chiều cao, lọc/sắp xếp, Right Panel, Import/Edit CSV)
│   ├── OrdersView.vue                 # Màn hình Đơn hàng (dùng chung AdminShell, ReceiptTicket, PosChip, PosSelect, PosModalSheet)
│   ├── CustomersView.vue              # Màn hình Khách hàng (dùng chung layout & common UI components)
│   └── ReportsView.vue                # Màn hình Báo cáo (dùng chung layout & common UI components)
├── router/
│   └── index.ts                       # Vue Router gắn tất cả màn hình Admin vào AdminShell chung
├── App.vue                            # Root component gắn styles + router-view + PosToast toàn cục
└── main.ts                            # Entry point đăng ký Pinia/Router và import tokens/legacy-override
```

### Danh sách Common Components dùng chung cho TẤT CẢ các trang Admin:
1. **`AdminShell.vue`**: Khung vỏ Admin chung gồm Sidebar (`248px`), Auto-Rail (`74px` khi `861px–1259px`, hover mở tạm thời), Mobile Drawer (`<= 860px`) kèm backdrop mờ, nút đóng `✕`, phím `Esc`, Topbar có ô tìm kiếm nhanh (phím `/`), chip trạng thái `POS_01`, hồ sơ quản trị viên và Mobile Bottom Nav.
2. **`ReceiptTicket.vue`**: Khung biên lai chuẩn với cạnh trái `4px solid` và 3 cạnh còn lại `1.5px dashed` (`neon`, `amber`, `coral`, `sky`), tự động giãn chiều cao khi bật `fitHeight`.
3. **`KpiTicketCard.vue`**: Hiển thị mã KPI `JetBrains Mono`, tiêu đề, giá trị `tabular-nums`, badge tăng giảm hoặc cảnh báo.
4. **`PosSelect.vue` & `PosChip.vue` & `PosButton.vue`**: Bộ điều khiển form, bộ lọc và nút bấm đồng bộ token, không dùng combobox/nút mặc định rời rạc ở từng trang.
5. **`PosModalSheet.vue` & `PosRightDrawer.vue` & `PosToast.vue`**: Hộp thoại/Bottom Sheet, ngăn trượt bên phải và thông báo trạng thái dùng chung.
6. **`AutoFitPagination.vue`**: Thanh phân trang hỗ trợ chế độ `AUTO` co giãn theo chiều cao màn hình hoặc chọn số dòng thủ công.

---

## 2. Các File CSS Cũ Đã Ghi Đè / Cập Nhật

- **`src/assets/styles/legacy-override.css`** (import cuối cùng trong `main.ts` sau style cũ/framework cũ nếu có):
  - Ghi đè biến nền sáng/tối cũ (`--bg`, `--surface`, `body.light-theme`, `.card-3d`, `.sidebar`, `.topbar`) để ép đồng nhất hệ token `#090C10` / `#10151D` / `#4ADE80` / `#FBBF24` / `#FF6B57` / `#38BDF8`.
  - Ghi đè font chữ cũ sang `"Be Vietnam Pro"` và `"JetBrains Mono"` với `font-variant-numeric: tabular-nums`.
  - Ghi đè `overflow-x: hidden` trên `html, body, .pos-shell, .pos-main` và chuẩn hóa thang `z-index` (Topbar `22`, Sidebar `30`, Bottom Nav `45`, Drawer Backdrop `55`, Mobile Drawer/Bottom Menu/Right Panel/Modal `60–75`, Toast `85`) để không bị che khuất hoặc xung đột lớp.

---

## 3. Code Hoàn Chỉnh (Typed Đầy Đủ)

### 3.1. `src/types/admin.ts`

```typescript
export type TicketTone = 'neon' | 'amber' | 'coral' | 'sky';

export type OrderStatus = 'done' | 'go' | 'wait';

export type ProductStatusFilter = 'all' | 'urgent' | 'low' | 'out' | 'active';

export type ProductSortMode = 'urgent_first' | 'stock_asc' | 'price_desc' | 'name_asc';

export interface NavItemConfig {
  key: string;
  label: string;
  to: string;
  badge?: number | string;
  badgeTone?: 'amber' | 'coral' | 'neon';
}

export interface KpiMetricItem {
  id: string;
  code: string;
  tag: string;
  label: string;
  value: string;
  delta: string;
  deltaTone?: 'up' | 'warn' | 'coral' | 'sky';
  tone?: TicketTone;
  hint?: string;
}

export interface OrderRecord {
  id: string;
  code: string;
  customer: string;
  productsSummary: string;
  itemsCountLabel: string;
  productKey: string;
  totalAmount: number;
  totalFormatted: string;
  status: OrderStatus;
  statusLabel: string;
  createdAtText: string;
}

export interface ProductSkuItem {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  stock: number;
  target: number;
  selling: boolean;
  imagePath?: string;
}

export interface ProductStockMeta {
  stock: number;
  target: number;
  pct: number;
  isOut: boolean;
  isLow: boolean;
  suggestAdd: number;
}

export interface ToastMessageItem {
  id: number;
  text: string;
  tone?: TicketTone;
}
```

### 3.2. `src/assets/styles/tokens.css` & `src/assets/styles/legacy-override.css`

```css
/* src/assets/styles/tokens.css */
:root {
  --font-sans: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;

  --bg-pos: #090C10;
  --surface-pos: #10151D;
  --surface-elev: #151C27;
  --surface-pill: #1A2331;

  --line-crisp: #2A3546;
  --line-bright: #3F4E66;
  --line-neon: rgba(74, 222, 128, 0.28);
  --line-neon-hover: rgba(74, 222, 128, 0.64);
  --line-amber: rgba(251, 191, 36, 0.28);
  --line-amber-hover: rgba(251, 191, 36, 0.64);
  --line-coral: rgba(255, 107, 87, 0.28);
  --line-coral-hover: rgba(255, 107, 87, 0.64);
  --line-sky: rgba(56, 189, 248, 0.28);
  --line-sky-hover: rgba(56, 189, 248, 0.64);

  --text-ink: #FFFFFF;
  --text-sub: #D8E1F0;
  --text-dim: #9AA7BD;

  --neon: #4ADE80;
  --neon-soft: rgba(74, 222, 128, 0.14);
  --neon-border: rgba(74, 222, 128, 0.42);

  --amber: #FBBF24;
  --amber-soft: rgba(251, 191, 36, 0.14);
  --amber-border: rgba(251, 191, 36, 0.44);

  --coral: #FF6B57;
  --coral-soft: rgba(255, 107, 87, 0.14);
  --coral-border: rgba(255, 107, 87, 0.44);

  --sky: #38BDF8;
  --sky-soft: rgba(56, 189, 248, 0.14);
  --sky-border: rgba(56, 189, 248, 0.42);

  --fs-2xl: 24px;
  --fs-xl: 22px;
  --fs-lg: 15px;
  --fs-md: 14px;
  --fs-sm: 13px;
  --fs-xs: 12px;
  --fs-2xs: 11px;

  --sidebar-w: 248px;
  --sidebar-rail-w: 74px;
  --bottom-nav-h: 66px;

  --z-topbar: 22;
  --z-sidebar: 30;
  --z-bottom-nav: 45;
  --z-backdrop: 55;
  --z-overlay: 65;
  --z-toast: 85;
}
```

```css
/* src/assets/styles/legacy-override.css — Ghi đè toàn bộ CSS cũ */
*,
*::before,
*::after {
  box-sizing: border-box;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

html,
body,
#app {
  margin: 0;
  padding: 0;
  min-height: 100%;
  width: 100%;
  max-width: 100%;
  background-color: var(--bg-pos) !important;
  background-image: radial-gradient(#1B2330 1px, transparent 1px) !important;
  background-size: 18px 18px !important;
  color: var(--text-sub) !important;
  font-family: var(--font-sans) !important;
  font-size: var(--fs-md);
  line-height: 1.5;
  overflow-x: hidden !important;
}

.mono,
.tabular {
  font-variant-numeric: tabular-nums;
  font-feature-settings: "tnum" 1;
}

.mono {
  font-family: var(--font-mono);
}

.receipt-ticket {
  background: rgba(16, 21, 29, 0.96);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 11px;
  padding: 15px 18px;
  min-width: 0;
  transition: border-color 0.16s ease, transform 0.16s ease;
}

.receipt-ticket:hover {
  transform: translateY(-2px);
  border-top-color: var(--line-neon-hover);
  border-right-color: var(--line-neon-hover);
  border-bottom-color: var(--line-neon-hover);
}

.receipt-ticket--amber {
  border-top-color: var(--line-amber);
  border-right-color: var(--line-amber);
  border-bottom-color: var(--line-amber);
  border-left-color: var(--amber);
}

.receipt-ticket--amber:hover {
  border-top-color: var(--line-amber-hover);
  border-right-color: var(--line-amber-hover);
  border-bottom-color: var(--line-amber-hover);
}

.receipt-ticket--coral {
  border-top-color: var(--line-coral);
  border-right-color: var(--line-coral);
  border-bottom-color: var(--line-coral);
  border-left-color: var(--coral);
}

.receipt-ticket--coral:hover {
  border-top-color: var(--line-coral-hover);
  border-right-color: var(--line-coral-hover);
  border-bottom-color: var(--line-coral-hover);
}

.receipt-ticket--sky {
  border-top-color: var(--line-sky);
  border-right-color: var(--line-sky);
  border-bottom-color: var(--line-sky);
  border-left-color: var(--sky);
}

.receipt-ticket--sky:hover {
  border-top-color: var(--line-sky-hover);
  border-right-color: var(--line-sky-hover);
  border-bottom-color: var(--line-sky-hover);
}
```

### 3.3. Composables Dùng Chung (`src/composables/`)

```typescript
// src/composables/useToast.ts
import { ref } from 'vue';
import type { ToastMessageItem, TicketTone } from '../types/admin';

const toastState = ref<ToastMessageItem | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let seq = 1;

export function useToast() {
  function showToast(text: string, tone: TicketTone = 'neon', durationMs = 2200) {
    toastState.value = { id: seq++, text, tone };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastState.value = null;
    }, durationMs);
  }

  return { toastState, showToast };
}
```

```typescript
// src/composables/useKeyboardShortcuts.ts
import { onMounted, onUnmounted } from 'vue';

interface ShortcutHandlers {
  onFocusSearch?: () => void;
  onEscape?: () => void;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  function onKeyDown(e: KeyboardEvent) {
    const active = document.activeElement as HTMLElement | null;
    const isTypingTarget =
      !!active &&
      (['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName) || active.isContentEditable);

    if (e.key === '/' && !isTypingTarget && handlers.onFocusSearch) {
      e.preventDefault();
      handlers.onFocusSearch();
    } else if (e.key === 'Escape' && handlers.onEscape) {
      handlers.onEscape();
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeyDown));
  onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
}
```

```typescript
// src/composables/useResponsiveShell.ts
import { ref, onMounted, onUnmounted } from 'vue';

export function useResponsiveShell() {
  const isMobile = ref<boolean>(typeof window !== 'undefined' ? window.innerWidth <= 860 : false);
  const isAutoRail = ref<boolean>(
    typeof window !== 'undefined' ? window.innerWidth > 860 && window.innerWidth < 1260 : false
  );
  const isCollapsedManual = ref<boolean>(false);
  const isDrawerOpen = ref<boolean>(false);

  function syncLayout() {
    if (typeof window === 'undefined') return;
    const w = window.innerWidth;
    isMobile.value = w <= 860;
    if (!isMobile.value) {
      isDrawerOpen.value = false;
      isAutoRail.value = !isCollapsedManual.value && w < 1260;
    } else {
      isAutoRail.value = false;
    }
  }

  function openDrawer() {
    isDrawerOpen.value = true;
  }

  function closeDrawer() {
    isDrawerOpen.value = false;
  }

  function toggleSidebar() {
    if (isMobile.value) {
      isDrawerOpen.value = !isDrawerOpen.value;
      return;
    }
    isCollapsedManual.value = !isCollapsedManual.value;
    syncLayout();
  }

  onMounted(() => {
    syncLayout();
    window.addEventListener('resize', syncLayout);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', syncLayout);
  });

  return {
    isMobile,
    isAutoRail,
    isCollapsedManual,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleSidebar
  };
}
```

```typescript
// src/composables/useAutoFitPageSize.ts
import { ref, onMounted, onUnmounted, type Ref } from 'vue';

export function useAutoFitPageSize(
  containerRef: Ref<HTMLElement | null>,
  defaultSize = 5
) {
  const pageSize = ref<number>(defaultSize);
  const isAutoFit = ref<boolean>(true);

  function computeFitSize(): number {
    const el = containerRef.value;
    if (!el || typeof window === 'undefined') return defaultSize;

    const mobile = window.innerWidth <= 860;
    const rowHeight = mobile ? 168 : 94;
    const rect = el.getBoundingClientRect();
    const bottomReserve = mobile ? 84 : 28;
    const usableHeight = Math.max(rowHeight, window.innerHeight - rect.top - bottomReserve - 135);
    return Math.max(3, Math.min(20, Math.floor(usableHeight / rowHeight)));
  }

  function recalculate() {
    if (!isAutoFit.value) return;
    pageSize.value = computeFitSize();
  }

  function setManualPageSize(size: number) {
    isAutoFit.value = false;
    pageSize.value = Math.max(1, size);
  }

  function enableAutoFit() {
    isAutoFit.value = true;
    recalculate();
  }

  onMounted(() => {
    recalculate();
    window.addEventListener('resize', recalculate);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', recalculate);
  });

  return { pageSize, isAutoFit, recalculate, setManualPageSize, enableAutoFit };
}
```

### 3.4. Common UI Components Dùng Chung (`src/components/common/`)

```vue
<!-- src/components/common/ReceiptTicket.vue -->
<script setup lang="ts">
import type { TicketTone } from '../../types/admin';

withDefaults(
  defineProps<{
    tone?: TicketTone;
    fitHeight?: boolean;
    clickable?: boolean;
  }>(),
  {
    tone: 'neon',
    fitHeight: false,
    clickable: false
  }
);

const emit = defineEmits<{
  (e: 'click', ev: MouseEvent): void;
}>();
</script>

<template>
  <section
    class="receipt-ticket"
    :class="[
      tone !== 'neon' ? `receipt-ticket--${tone}` : '',
      fitHeight ? 'receipt-ticket--fit' : '',
      clickable ? 'receipt-ticket--clickable' : ''
    ]"
    @click="clickable && emit('click', $event)"
  >
    <slot />
  </section>
</template>

<style scoped>
.receipt-ticket--fit {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 340px;
}
.receipt-ticket--clickable {
  cursor: pointer;
}
</style>
```

```vue
<!-- src/components/common/KpiTicketCard.vue -->
<script setup lang="ts">
import ReceiptTicket from './ReceiptTicket.vue';
import type { KpiMetricItem } from '../../types/admin';

defineProps<{
  item: KpiMetricItem;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
}>();
</script>

<template>
  <ReceiptTicket :tone="item.tone || 'neon'" clickable @click="emit('select', item.id)">
    <div class="kpi-code mono">
      <span>{{ item.code }}</span>
      <span>{{ item.tag }}</span>
    </div>
    <p class="kpi-label">{{ item.label }}</p>
    <div class="kpi-val mono">{{ item.value }}</div>
    <div class="kpi-foot">
      <span class="kpi-delta mono" :class="`kpi-delta--${item.deltaTone || 'up'}`">
        {{ item.delta }}
      </span>
      <span v-if="item.hint" class="kpi-hint">{{ item.hint }}</span>
    </div>
  </ReceiptTicket>
</template>

<style scoped>
.kpi-code {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  margin-bottom: 4px;
}
.kpi-label {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-sub);
}
.kpi-val {
  font-size: var(--fs-xl);
  font-weight: 800;
  color: var(--text-ink);
  margin: 6px 0 10px;
  letter-spacing: -0.02em;
}
.kpi-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--fs-xs);
}
.kpi-delta {
  padding: 2px 8px;
  border-radius: 5px;
  font-size: var(--fs-2xs);
  font-weight: 800;
}
.kpi-delta--up {
  background: var(--neon-soft);
  color: var(--neon);
  border: 1px solid var(--neon-border);
}
.kpi-delta--warn {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber-border);
}
.kpi-delta--coral {
  background: var(--coral-soft);
  color: var(--coral);
  border: 1px solid var(--coral-border);
}
.kpi-delta--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px solid var(--sky-border);
}
.kpi-hint {
  color: var(--text-dim);
}
</style>
```

```vue
<!-- src/components/common/PosSelect.vue & PosChip.vue & PosModalSheet.vue & PosToast.vue -->
<!-- PosSelect.vue -->
<script setup lang="ts">
export interface SelectOption {
  label: string;
  value: string | number;
}

defineProps<{
  modelValue: string | number;
  options: SelectOption[];
  ariaLabel?: string;
  compact?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: string): void;
}>();
</script>

<template>
  <select
    class="pos-select"
    :class="{ 'pos-select--compact': compact }"
    :value="modelValue"
    :aria-label="ariaLabel"
    @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <option v-for="opt in options" :key="String(opt.value)" :value="opt.value">
      {{ opt.label }}
    </option>
  </select>
</template>

<style scoped>
.pos-select {
  appearance: none;
  -webkit-appearance: none;
  color-scheme: dark;
  background-color: var(--surface-pos);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239AA7BD' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px 14px;
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 8px 32px 8px 12px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
  outline: none;
  min-height: 35px;
}
.pos-select:focus {
  border-color: var(--neon);
}
.pos-select--compact {
  min-height: 31px;
  padding: 4px 28px 4px 10px;
}
.pos-select option {
  background-color: #10151D;
  color: #FFFFFF;
}
</style>
```

```vue
<!-- src/components/common/AdminShell.vue -->
<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import type { NavItemConfig } from '../../types/admin';
import { useResponsiveShell } from '../../composables/useResponsiveShell';
import { useKeyboardShortcuts } from '../../composables/useKeyboardShortcuts';

const props = withDefaults(
  defineProps<{
    navItems: NavItemConfig[];
    searchPlaceholder?: string;
    searchValue?: string;
    terminalCode?: string;
    cashierName?: string;
    cashierRole?: string;
  }>(),
  {
    searchPlaceholder: 'Tìm mã đơn #DM, sản phẩm, khách hàng...',
    searchValue: '',
    terminalCode: 'POS_01 // ADMIN',
    cashierName: 'Cường',
    cashierRole: 'ADMIN_01'
  }
);

const emit = defineEmits<{
  (e: 'update:searchValue', val: string): void;
  (e: 'quickAction'): void;
}>();

const router = useRouter();
const route = useRoute();
const searchInputRef = ref<HTMLInputElement | null>(null);

const { isMobile, isAutoRail, isCollapsedManual, isDrawerOpen, openDrawer, closeDrawer, toggleSidebar } =
  useResponsiveShell();

useKeyboardShortcuts({
  onFocusSearch: () => searchInputRef.value?.focus(),
  onEscape: () => closeDrawer()
});

function navigateTo(to: string) {
  closeDrawer();
  router.push(to);
}
</script>

<template>
  <div
    class="pos-shell"
    :class="{
      'pos-shell--rail': !isMobile && (isAutoRail || isCollapsedManual),
      'pos-shell--mobile': isMobile
    }"
  >
    <!-- Mobile Drawer Backdrop -->
    <div
      v-if="isMobile && isDrawerOpen"
      class="pos-backdrop"
      @click="closeDrawer"
    />

    <!-- Sidebar / Mobile Drawer -->
    <aside
      class="pos-sidebar"
      :class="{
        'pos-sidebar--rail': !isMobile && (isAutoRail || isCollapsedManual),
        'pos-sidebar--drawer-open': isMobile && isDrawerOpen
      }"
      aria-label="Điều hướng Admin DOP Mart"
    >
      <div class="pos-brand">
        <div class="pos-brand-mark mono">D</div>
        <div class="pos-brand-text">
          <b>DOP Mart</b>
          <small class="mono">{{ terminalCode }}</small>
        </div>
        <button
          v-if="isMobile"
          type="button"
          class="pos-close-x mono"
          aria-label="Đóng menu"
          @click="closeDrawer"
        >
          ✕
        </button>
      </div>

      <nav class="pos-nav">
        <button
          v-for="item in navItems"
          :key="item.key"
          type="button"
          class="pos-nav-link"
          :class="{ active: route.path === item.to }"
          @click="navigateTo(item.to)"
        >
          <span class="pos-nav-dot mono">•</span>
          <span class="pos-nav-label">{{ item.label }}</span>
          <span
            v-if="item.badge !== undefined && Number(item.badge) > 0"
            class="pos-nav-badge mono"
          >
            {{ item.badge }}
          </span>
        </button>
      </nav>

      <div class="pos-side-foot">
        <b>DOP Mart • Small Money, Big Happiness</b>
        <span>Auto-Rail &amp; Drawer đồng bộ</span>
      </div>
    </aside>

    <!-- Main Area -->
    <div class="pos-main">
      <header class="pos-topbar">
        <div class="pos-topbar-left">
          <button
            type="button"
            class="pos-shell-btn"
            aria-label="Mở hoặc thu gọn điều hướng"
            @click="isMobile ? openDrawer() : toggleSidebar()"
          >
            ☰
          </button>

          <div class="pos-search-box">
            <input
              ref="searchInputRef"
              type="text"
              class="pos-search"
              :value="searchValue"
              :placeholder="searchPlaceholder"
              @input="emit('update:searchValue', ($event.target as HTMLInputElement).value)"
            />
            <span class="pos-kbd mono">/</span>
          </div>
        </div>

        <div class="pos-topbar-right">
          <slot name="topbar-actions">
            <button type="button" class="pos-action-primary" @click="emit('quickAction')">
              + Tạo đơn POS
            </button>
          </slot>

          <div class="pos-cashier">
            <div class="pos-cashier-av mono">{{ cashierName.charAt(0) }}</div>
            <div class="pos-cashier-meta">
              <b>{{ cashierName }}</b>
              <span class="mono">{{ cashierRole }}</span>
            </div>
          </div>
        </div>
      </header>

      <main class="pos-content">
        <slot />
      </main>

      <!-- Mobile Bottom Navigation -->
      <nav v-if="isMobile" class="pos-bottom-nav" aria-label="Điều hướng nhanh di động">
        <button
          v-for="item in navItems.slice(0, 4)"
          :key="item.key"
          type="button"
          class="pos-bnav-btn"
          :class="{ active: route.path === item.to }"
          @click="navigateTo(item.to)"
        >
          <span>{{ item.label }}</span>
        </button>
        <button type="button" class="pos-bnav-btn" @click="openDrawer">
          <span>Menu</span>
        </button>
      </nav>
    </div>
  </div>
</template>

<style scoped>
.pos-shell {
  display: grid;
  grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
  min-height: 100vh;
  width: 100%;
  transition: grid-template-columns 0.2s ease;
}
.pos-shell--rail {
  grid-template-columns: var(--sidebar-rail-w) minmax(0, 1fr);
}
.pos-shell--mobile {
  grid-template-columns: minmax(0, 1fr);
}
.pos-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-backdrop);
  background: rgba(3, 5, 8, 0.78);
}
.pos-sidebar {
  background: rgba(11, 15, 21, 0.98);
  border-right: 1.5px dashed var(--line-bright);
  padding: 18px 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  position: sticky;
  top: 0;
  height: 100vh;
  z-index: var(--z-sidebar);
}
.pos-sidebar--rail {
  width: var(--sidebar-rail-w);
}
.pos-sidebar--rail:hover {
  position: fixed;
  left: 0;
  top: 0;
  width: var(--sidebar-w);
  box-shadow: 14px 0 36px rgba(0, 0, 0, 0.8);
}
.pos-sidebar--rail:not(:hover) .pos-brand-text,
.pos-sidebar--rail:not(:hover) .pos-nav-label,
.pos-sidebar--rail:not(:hover) .pos-nav-badge,
.pos-sidebar--rail:not(:hover) .pos-side-foot {
  display: none;
}
.pos-shell--mobile .pos-sidebar {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  height: 100vh;
  width: min(276px, 84vw);
  z-index: var(--z-overlay);
  transform: translateX(-104%);
  transition: transform 0.22s ease;
}
.pos-sidebar--drawer-open {
  transform: translateX(0) !important;
}
.pos-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed var(--line-crisp);
}
.pos-brand-mark {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--neon-soft);
  border: 1.5px solid var(--neon);
  color: var(--neon);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  flex-shrink: 0;
}
.pos-brand-text b {
  display: block;
  color: var(--text-ink);
  font-size: var(--fs-md);
}
.pos-brand-text small {
  color: var(--neon);
  font-size: var(--fs-2xs);
  font-weight: 700;
}
.pos-close-x {
  margin-left: auto;
  width: 30px;
  height: 30px;
  border-radius: 7px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  cursor: pointer;
}
.pos-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pos-nav-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1.5px solid transparent;
  background: transparent;
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.pos-nav-link:hover {
  background: var(--surface-elev);
  color: var(--text-ink);
}
.pos-nav-link.active {
  background: var(--neon-soft);
  color: var(--neon);
  border-color: var(--neon-border);
  font-weight: 700;
}
.pos-nav-badge {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 5px;
  font-size: var(--fs-2xs);
  font-weight: 800;
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber-border);
}
.pos-side-foot {
  margin-top: auto;
  padding: 12px;
  border-radius: 9px;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-crisp);
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.pos-side-foot b {
  display: block;
  color: var(--text-ink);
  margin-bottom: 2px;
}
.pos-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pos-topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-topbar);
  background: rgba(11, 15, 21, 0.96);
  border-bottom: 1.5px solid var(--line-crisp);
  padding: 10px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.pos-topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 260px;
  max-width: 520px;
}
.pos-shell-btn {
  padding: 7px 11px;
  border-radius: 8px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  cursor: pointer;
  font-weight: 700;
}
.pos-search-box {
  position: relative;
  flex: 1 1 auto;
}
.pos-search {
  width: 100%;
  background: var(--surface-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 8px;
  padding: 8px 34px 8px 12px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  outline: none;
}
.pos-search:focus {
  border-color: var(--neon);
}
.pos-kbd {
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface-pill);
  border: 1px solid var(--line-bright);
  font-size: var(--fs-2xs);
  color: var(--text-sub);
}
.pos-topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.pos-action-primary {
  padding: 8px 13px;
  border-radius: 8px;
  border: 1.5px solid var(--neon);
  background: var(--neon);
  color: #07110A;
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 800;
  cursor: pointer;
}
.pos-cashier {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 5px;
  border-radius: 8px;
  background: var(--surface-pos);
  border: 1.5px solid var(--line-crisp);
}
.pos-cashier-av {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--neon);
  color: #07110A;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--fs-xs);
}
.pos-cashier-meta b {
  display: block;
  font-size: var(--fs-xs);
  color: var(--text-ink);
  line-height: 1.15;
}
.pos-cashier-meta span {
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}
.pos-content {
  padding: 18px 22px 44px;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pos-shell--mobile .pos-content {
  padding: 14px 14px calc(var(--bottom-nav-h) + 24px);
}
.pos-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-bottom-nav);
  min-height: var(--bottom-nav-h);
  padding: 6px 10px calc(6px + env(safe-area-inset-bottom, 0px));
  background: rgba(10, 14, 20, 0.98);
  border-top: 1.5px dashed var(--line-bright);
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 6px;
}
.pos-bnav-btn {
  flex: 1 1 0;
  min-height: 44px;
  border-radius: 8px;
  border: 1px solid var(--line-crisp);
  background: var(--surface-pos);
  color: var(--text-sub);
  font-family: var(--font-sans);
  font-size: var(--fs-2xs);
  font-weight: 700;
  cursor: pointer;
}
.pos-bnav-btn.active {
  color: var(--neon);
  border-color: var(--neon-border);
  background: var(--neon-soft);
}
</style>
```

### 3.5. Trang Đích `ProductsInventoryView.vue` & Router + Entry (`main.ts`, `App.vue`, `router/index.ts`)

```vue
<!-- src/views/ProductsInventoryView.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue';
import AdminShell from '../components/common/AdminShell.vue';
import ReceiptTicket from '../components/common/ReceiptTicket.vue';
import KpiTicketCard from '../components/common/KpiTicketCard.vue';
import PosSelect from '../components/common/PosSelect.vue';
import { useAutoFitPageSize } from '../composables/useAutoFitPageSize';
import { useToast } from '../composables/useToast';
import type {
  NavItemConfig,
  ProductSkuItem,
  ProductStockMeta,
  ProductStatusFilter,
  ProductSortMode,
  KpiMetricItem
} from '../types/admin';

const { showToast } = useToast();
const catalogCardRef = ref<HTMLElement | null>(null);
const { pageSize, isAutoFit, setManualPageSize, enableAutoFit } = useAutoFitPageSize(catalogCardRef, 5);

const searchQuery = ref<string>('');
const categoryFilter = ref<string>('all');
const statusFilter = ref<ProductStatusFilter>('all');
const sortMode = ref<ProductSortMode>('urgent_first');
const currentPage = ref<number>(1);

const products = ref<ProductSkuItem[]>([
  { id: 1, sku: 'SKU-CHOCO-12', name: 'Bánh Choco Pie Hộp 12 cái', category: 'Bánh kẹo', price: 48000, unit: 'hộp', stock: 4, target: 12, selling: true },
  { id: 2, sku: 'SKU-LAYS-52', name: "Snack Khoai Tây Lay's Classic 52g", category: 'Snack', price: 14000, unit: 'gói', stock: 8, target: 20, selling: true },
  { id: 3, sku: 'SKU-C2-455', name: 'Trà Ô Long C2 Chai 455ml', category: 'Đồ uống', price: 12000, unit: 'chai', stock: 6, target: 15, selling: true },
  { id: 4, sku: 'SKU-LAVIE-500', name: 'Nước Suối Lavie 500ml', category: 'Đồ uống', price: 6000, unit: 'chai', stock: 15, target: 30, selling: true },
  { id: 5, sku: 'SKU-HAOHAO-75', name: 'Mì Hảo Hảo Tôm Chua Cay 75g', category: 'Mì & ăn liền', price: 4500, unit: 'gói', stock: 0, target: 40, selling: true },
  { id: 6, sku: 'SKU-COMBO-TB', name: 'Combo Teabreak Văn Phòng', category: 'Combo', price: 89000, unit: 'set', stock: 14, target: 16, selling: true }
]);

function getStockMeta(p: ProductSkuItem): ProductStockMeta {
  const stock = Math.max(0, Number(p.stock) || 0);
  const target = Math.max(1, Number(p.target) || 1);
  const pct = Math.min(100, Math.round((stock / target) * 100));
  const isOut = stock === 0 || !p.selling;
  const isLow = stock > 0 && pct < 50;
  const suggestAdd = Math.max(12, target - stock + 12);
  return { stock, target, pct, isOut, isLow, suggestAdd };
}

function formatVnd(amount: number): string {
  return (Number(amount) || 0).toLocaleString('vi-VN') + 'đ';
}

const urgentCount = computed(
  () => products.value.filter((p) => getStockMeta(p).isLow || getStockMeta(p).isOut).length
);
const outCount = computed(() => products.value.filter((p) => getStockMeta(p).isOut).length);
const totalStockValue = computed(() =>
  products.value.reduce((sum, p) => sum + (Number(p.price) || 0) * (Number(p.stock) || 0), 0)
);

const navItems = computed<NavItemConfig[]>(() => [
  { key: 'overview', label: 'Tổng quan', to: '/' },
  { key: 'products', label: 'Sản phẩm & Kho', to: '/products', badge: urgentCount.value },
  { key: 'orders', label: 'Đơn hàng', to: '/orders' },
  { key: 'customers', label: 'Khách hàng', to: '/customers' },
  { key: 'reports', label: 'Báo cáo', to: '/reports' }
]);

const kpiItems = computed<KpiMetricItem[]>(() => [
  {
    id: 'all',
    code: 'KPI_01 // SKU',
    tag: 'CATALOG',
    label: 'Tổng mã sản phẩm',
    value: `${products.value.length} SKU`,
    delta: 'ĐANG VẬN HÀNH',
    deltaTone: 'up',
    tone: 'neon',
    hint: 'Xem tất cả ›'
  },
  {
    id: 'urgent',
    code: 'KPI_02 // LOW',
    tag: 'REPLENISH',
    label: 'Tồn thấp / Hết hàng',
    value: `${urgentCount.value} mã`,
    delta: 'CẦN NHẬP THÊM',
    deltaTone: 'warn',
    tone: 'amber',
    hint: 'Lọc ngay ›'
  },
  {
    id: 'out',
    code: 'KPI_03 // OUT',
    tag: 'ALERT',
    label: 'Mã hàng hết sạch',
    value: `${outCount.value} mã`,
    delta: 'ƯU TIÊN CAO',
    deltaTone: 'coral',
    tone: 'coral',
    hint: 'Kiểm tra ›'
  },
  {
    id: 'val',
    code: 'KPI_04 // VAL',
    tag: 'VNĐ',
    label: 'Giá trị tồn kho ước tính',
    value: formatVnd(totalStockValue.value),
    delta: 'THEO GIÁ BÁN',
    deltaTone: 'sky',
    tone: 'sky',
    hint: 'Real-time'
  }
]);

const filteredProducts = computed<ProductSkuItem[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = products.value.filter((p) => {
    const m = getStockMeta(p);
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchCat = categoryFilter.value === 'all' || p.category === categoryFilter.value;

    let matchStatus = true;
    if (statusFilter.value === 'urgent') matchStatus = m.isLow || m.isOut;
    else if (statusFilter.value === 'low') matchStatus = m.isLow && !m.isOut;
    else if (statusFilter.value === 'out') matchStatus = m.isOut;
    else if (statusFilter.value === 'active') matchStatus = p.selling && m.stock > 0;

    return matchSearch && matchCat && matchStatus;
  });

  return [...list].sort((a, b) => {
    const ma = getStockMeta(a);
    const mb = getStockMeta(b);
    if (sortMode.value === 'urgent_first') {
      const sa = mb.isOut ? 2 : mb.isLow ? 1 : 0;
      const sb = ma.isOut ? 2 : ma.isLow ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return ma.pct - mb.pct;
    }
    if (sortMode.value === 'stock_asc') return ma.pct - mb.pct;
    if (sortMode.value === 'price_desc') return b.price - a.price;
    if (sortMode.value === 'name_asc') return a.name.localeCompare(b.name, 'vi');
    return 0;
  });
});

const totalPages = computed(() => Math.max(1, Math.ceil(filteredProducts.value.length / pageSize.value)));
const pagedProducts = computed(() => {
  const safePage = Math.min(currentPage.value, totalPages.value);
  const start = (safePage - 1) * pageSize.value;
  return filteredProducts.value.slice(start, start + pageSize.value);
});

function quickRestock(prodId: number, qty: number) {
  const found = products.value.find((x) => x.id === prodId);
  if (!found) return;
  found.stock += qty;
  if (found.stock > 0) found.selling = true;
  showToast(`RESTOCK // +${qty} ${found.unit} ${found.sku}`, 'neon');
}

function restockUrgentAll() {
  let updated = 0;
  products.value.forEach((p) => {
    const m = getStockMeta(p);
    if (m.isLow || m.isOut) {
      p.stock += m.suggestAdd;
      p.selling = true;
      updated++;
    }
  });
  showToast(
    updated > 0 ? `RESTOCK_ALL // ĐÃ NHẬP BỔ SUNG ${updated} MÃ` : 'RESTOCK_ALL // KHÔNG CÓ MÃ CẦN GẤP',
    'neon'
  );
}

function handleKpiSelect(id: string) {
  if (id === 'all' || id === 'urgent' || id === 'out') {
    statusFilter.value = id;
    currentPage.value = 1;
  }
}
</script>

<template>
  <AdminShell
    v-model:search-value="searchQuery"
    :nav-items="navItems"
    search-placeholder="Tìm tên sản phẩm, mã SKU, danh mục..."
  >
    <div class="head-row">
      <div>
        <h1>Quản lý sản phẩm &amp; Kho hàng</h1>
        <p>Tự động fit chiều cao danh mục, kiểm soát tồn kho &amp; thao tác nhanh tại quầy</p>
      </div>
      <div class="head-actions">
        <button type="button" class="btn-ghost" @click="enableAutoFit">
          Fit chiều cao: {{ isAutoFit ? `AUTO (${pageSize})` : `THỦ CÔNG (${pageSize})` }}
        </button>
        <button type="button" class="btn-neon mono" @click="restockUrgentAll">
          + Nhập mã cần gấp
        </button>
      </div>
    </div>

    <!-- Cảnh báo ngoại lệ cần xử lý ngay -->
    <div v-if="urgentCount > 0" class="alert-strip">
      <span>
        Cần xử lý ngay: <strong class="mono">{{ urgentCount }} mã hàng</strong> dưới ngưỡng tồn kho hoặc hết hàng.
      </span>
      <button type="button" class="btn-amber mono" @click="restockUrgentAll">
        Nhập bổ sung ngay
      </button>
    </div>

    <!-- 4 KPI Cards -->
    <section class="kpi-grid">
      <KpiTicketCard v-for="kpi in kpiItems" :key="kpi.id" :item="kpi" @select="handleKpiSelect" />
    </section>

    <!-- Catalog & Stock Ticket -->
    <div ref="catalogCardRef" style="display:flex;flex:1 1 auto;min-height:0;">
      <ReceiptTicket tone="neon" fit-height style="width:100%;">
        <div class="ticket-head">
          <div>
            <h2 class="mono">[DANH_MUC_SAN_PHAM_VA_TON_KHO]</h2>
            <p>Hiển thị {{ pagedProducts.length }} / {{ filteredProducts.length }} SKU</p>
          </div>

          <div class="toolbar-controls">
            <PosSelect
              v-model="categoryFilter"
              aria-label="Lọc theo danh mục"
              :options="[
                { label: 'Danh mục: Tất cả', value: 'all' },
                { label: 'Đồ uống', value: 'Đồ uống' },
                { label: 'Snack', value: 'Snack' },
                { label: 'Bánh kẹo', value: 'Bánh kẹo' },
                { label: 'Mì & ăn liền', value: 'Mì & ăn liền' },
                { label: 'Combo', value: 'Combo' }
              ]"
            />

            <PosSelect
              v-model="sortMode"
              aria-label="Sắp xếp sản phẩm"
              :options="[
                { label: 'Sắp xếp: Ưu tiên nhập gấp', value: 'urgent_first' },
                { label: 'Tồn kho: Thấp đến cao', value: 'stock_asc' },
                { label: 'Giá bán: Cao đến thấp', value: 'price_desc' },
                { label: 'Tên sản phẩm: A → Z', value: 'name_asc' }
              ]"
            />
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm &amp; SKU</th>
                <th>Danh mục</th>
                <th>Giá bán</th>
                <th>Mức tồn kho</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in pagedProducts" :key="p.id">
                <td>
                  <div class="prod-name">{{ p.name }}</div>
                  <div class="prod-sku mono">{{ p.sku }}</div>
                </td>
                <td><span class="badge-sky mono">{{ p.category }}</span></td>
                <td class="mono prod-price">{{ formatVnd(p.price) }} / {{ p.unit }}</td>
                <td>
                  <div class="stock-line mono">
                    <span>{{ getStockMeta(p).stock }} / {{ getStockMeta(p).target }} {{ p.unit }}</span>
                    <span>{{ getStockMeta(p).pct }}%</span>
                  </div>
                  <div class="meter-bg">
                    <div
                      class="meter-fill"
                      :style="{
                        width: `${getStockMeta(p).pct}%`,
                        background: getStockMeta(p).isOut
                          ? 'var(--coral)'
                          : getStockMeta(p).isLow
                            ? 'var(--amber)'
                            : 'var(--neon)'
                      }"
                    />
                  </div>
                </td>
                <td>
                  <button
                    type="button"
                    class="btn-row mono"
                    @click="quickRestock(p.id, getStockMeta(p).suggestAdd)"
                  >
                    +{{ getStockMeta(p).suggestAdd }} {{ p.unit }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="pagination-row">
          <div class="page-size-box">
            <span>Số dòng/trang:</span>
            <PosSelect
              :model-value="pageSize"
              compact
              aria-label="Số SKU mỗi trang"
              :options="[
                { label: '5 SKU', value: 5 },
                { label: '8 SKU', value: 8 },
                { label: '12 SKU', value: 12 }
              ]"
              @update:model-value="setManualPageSize(Number($event))"
            />
          </div>

          <div class="page-nav">
            <button
              type="button"
              class="btn-row mono"
              :disabled="currentPage <= 1"
              @click="currentPage = Math.max(1, currentPage - 1)"
            >
              ‹ Trước
            </button>
            <span class="mono">Trang {{ currentPage }} / {{ totalPages }}</span>
            <button
              type="button"
              class="btn-row mono"
              :disabled="currentPage >= totalPages"
              @click="currentPage = Math.min(totalPages, currentPage + 1)"
            >
              Sau ›
            </button>
          </div>
        </div>
      </ReceiptTicket>
    </div>
  </AdminShell>
</template>

<style scoped>
.head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.head-row h1 {
  margin: 0;
  font-size: var(--fs-2xl);
  font-weight: 800;
  color: var(--text-ink);
}
.head-row p {
  margin: 2px 0 0;
  font-size: var(--fs-sm);
  color: var(--text-dim);
}
.head-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.btn-ghost {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
  cursor: pointer;
}
.btn-neon {
  padding: 8px 13px;
  border-radius: 8px;
  border: 1.5px solid var(--neon);
  background: var(--neon);
  color: #07110A;
  font-size: var(--fs-xs);
  font-weight: 800;
  cursor: pointer;
}
.btn-amber {
  padding: 6px 11px;
  border-radius: 7px;
  border: 1.5px solid var(--amber-border);
  background: var(--amber-soft);
  color: var(--amber);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
}
.alert-strip {
  background: rgba(255, 107, 87, 0.09);
  border-top: 1.5px dashed var(--line-coral);
  border-right: 1.5px dashed var(--line-coral);
  border-bottom: 1.5px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  border-radius: 10px;
  padding: 11px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: var(--fs-sm);
}
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.ticket-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1.5px dashed var(--line-crisp);
  flex-wrap: wrap;
}
.ticket-head h2 {
  margin: 0;
  font-size: var(--fs-lg);
  color: var(--neon);
}
.ticket-head p {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.toolbar-controls {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.table-wrap {
  width: 100%;
  overflow-x: auto;
  flex: 1 1 auto;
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
  color: var(--text-dim);
  padding: 0 10px 10px;
  border-bottom: 1.5px solid var(--line-crisp);
}
td {
  padding: 11px 10px;
  border-bottom: 1.5px dashed var(--line-crisp);
  vertical-align: middle;
}
.prod-name {
  font-weight: 700;
  color: var(--text-ink);
}
.prod-sku {
  font-size: var(--fs-2xs);
  color: var(--text-dim);
}
.prod-price {
  font-weight: 800;
  color: var(--text-ink);
  white-space: nowrap;
}
.badge-sky {
  padding: 3px 8px;
  border-radius: 5px;
  font-size: var(--fs-2xs);
  font-weight: 800;
  background: var(--sky-soft);
  color: var(--sky);
  border: 1px solid var(--sky-border);
}
.stock-line {
  display: flex;
  justify-content: space-between;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-ink);
  margin-bottom: 5px;
}
.meter-bg {
  height: 7px;
  border-radius: 4px;
  background: var(--bg-pos);
  border: 1px solid var(--line-crisp);
  overflow: hidden;
}
.meter-fill {
  height: 100%;
  border-radius: 3px;
}
.btn-row {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1.5px solid var(--neon-border);
  background: var(--neon-soft);
  color: var(--neon);
  font-size: var(--fs-2xs);
  font-weight: 800;
  cursor: pointer;
}
.pagination-row {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1.5px dashed var(--line-crisp);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: var(--fs-xs);
}
.page-size-box,
.page-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (max-width: 1020px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 540px) {
  .kpi-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
```

```typescript
// src/router/index.ts
import { createRouter, createWebHistory } from 'vue-router';
import ProductsInventoryView from '../views/ProductsInventoryView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/products' },
    { path: '/products', name: 'products', component: ProductsInventoryView },
    { path: '/orders', name: 'orders', component: ProductsInventoryView },
    { path: '/customers', name: 'customers', component: ProductsInventoryView },
    { path: '/reports', name: 'reports', component: ProductsInventoryView }
  ]
});
```

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { useToast } from './composables/useToast';

const { toastState } = useToast();
</script>

<template>
  <router-view />
  <div v-if="toastState" class="global-toast mono">
    {{ toastState.text }}
  </div>
</template>

<style scoped>
.global-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: var(--z-toast);
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  border-radius: 9px;
  padding: 10px 15px;
  color: var(--text-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
}
</style>
```

```typescript
// src/main.ts
import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import './assets/styles/tokens.css';
import './assets/styles/legacy-override.css';

createApp(App).use(router).mount('#app');
```

I have summarized the Vue 3 + TypeScript folder architecture, common component set, legacy CSS override strategy, and core implementation files. Feel free to share any existing Vue files or additional Admin pages you want wired into `AdminShell.vue` next.