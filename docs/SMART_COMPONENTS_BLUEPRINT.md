# DOP Mart Storefront — Smart Multi-state Components Blueprint

> Bản thiết kế thi công chi tiết cả **3 Đợt** cho hệ thống Smart Multi-state Components của `apps/storefront` (base commit `0dc00f83`).
> Áp dụng **`lockWidth` trên cả Desktop lẫn Mobile/Compact** (`Δwidth <= 1px`).
> Tài liệu dùng làm spec trực tiếp cho Codex / Gemini thực thi theo từng Task độc lập mà không cần scan lại repo.

---

## 1. Global Rules & Locked Contracts

### 1.1 Quy ước kỹ thuật bắt buộc
- **Vue & TypeScript:** Vue 3 `<script setup lang="ts">`, `strict` TypeScript, không dùng `any`, giữ nguyên `defineExpose({ focus })` cho các button được modal/dialog focus.
- **Pure CSS & Color Guard (`qa/storefront-color-tokens.mjs`):**
  - **CẤM** thêm raw `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()` hoặc named color mới trong mọi file `apps/storefront/src/**`.
  - Chỉ dùng token đã tồn tại:
    - Hành động & tương tác: `--commerce-action`, `--commerce-action-hover`, `--commerce-action-soft`, `--commerce-focus`, `--commerce-disabled-bg`, `--commerce-disabled-ink`, `--accent`.
    - Bề mặt & viền: `--commerce-paper`, `--commerce-neutral`, `--commerce-line`, `--commerce-control-line`, `--commerce-field-line`, `--commerce-ink`, `--commerce-muted`, `--v1-surface`, `--v1-border-strong`, `--v1-ink`, `--v1-muted`.
    - Ngữ nghĩa trạng thái: `--success`, `--commerce-success`, `--commerce-success-bg`, `--commerce-success-line`, `--error`, `--v1-error-ink`.
    - Hình học & motion: `--commerce-touch` (`44px`), `--commerce-control-radius`, `--commerce-card-radius`, `--commerce-caption-size`, `--radius-pill`, `--space-1`..`--space-6`, `--v1-quantity-hit`, `--v1-quantity-dot`, `--v1-quantity-track`, `--v1-quantity-count`, `--motion-fast` (`100ms`), `--motion-base` (`150ms`), `--motion-normal` (`200ms`), `--motion-slow` (`300ms`), `--ease-out`.
  - Mọi animation CSS bắt buộc có `@media (prefers-reduced-motion: reduce) { ... animation: none !important; transition: none !important; }`; motion JavaScript phải có `matchMedia` và dọn animation khi preference thay đổi/unmount.
  - **Seller CSS isolation:** Cấm `<style>` block và `.css` import trong `apps/storefront/src/components/seller/*.vue`.
  - **Touch target:** Mọi nút tương tác trên mobile `<768px` (và các nút `QuantitySelector` / `SmartCartButton` V1 ở mọi breakpoint) phải đạt `>= 44×44px`.
  - **Multi-design guard:** Bảo vệ hành vi riêng V1/V2/V3 bằng `__STOREFRONT_DESIGN__` (`'v1' | 'v2' | 'v3'`). Không làm hỏng giao diện V2/V3 hay `prototypes/storefront-v43/`.
  - **Không thay đổi `brief.md` invariants:**
    - Không in danh sách thành phần combo dưới ảnh trên browse card V1/V3.
    - Không tự ý sửa `commerce.cart` trước khi API xác nhận (dùng **Pending Optimistic Preview** riêng ở lớp UI, giữ nguyên `expectedQuantity` và đối soát `408/5xx`).
    - Sau khi hoàn thành toàn bộ code: chạy `npm run lint:colors -- <base> <head>`, `npm run typecheck -w @dopmart/storefront`, `npm run test -w @dopmart/storefront`, `npm run build -w @dopmart/storefront`, cập nhật `graphify-out/` và xác nhận `npm run graphify:sync-check`.

### 1.2 Chính sách `lockWidth` toàn diện (Desktop + Mobile/Compact)
- **Nguyên tắc:** Mọi button/control có thể đổi nhãn theo state (`DopAsyncButton`, `VoucherActionButton`, `AuthSubmitButton`) đều dùng **CSS Grid Label Stack**:
  - Container `.dop-action-stack` dùng `display: inline-grid; grid-template: "stack" / minmax(0, 1fr); align-items: center; justify-items: center;`.
  - Các nhãn ứng viên từ `phaseLabels` render thành `<span class="dop-action-ghost" aria-hidden="true">` cùng `grid-area: stack; visibility: hidden; height: 0; overflow: hidden; white-space: nowrap; pointer-events: none;`.
  - Nhãn + icon đang active cũng ở `grid-area: stack` → độ rộng button luôn neo bằng **nhãn dài nhất trong vòng đời** trên **cả desktop lẫn mobile/compact**, giữ `Δwidth <= 1px` mà không hardcode `px` theo từng ngôn ngữ/font.
- **Smart Add-to-Cart Morph (Desktop `>190px` & Mobile):**
  - Không để `.cart-add-btn` (`44px`) nở thành `.card-qty-stepper` (`~110px`) làm ép `.price-col` và nhảy dòng `oldPrice`.
  - Cách khóa thống nhất: trên desktop `>190px` và card 1 quy cách, `.product-bottom` vẫn giữ 2 cột hoặc dự trữ khung action cố định `inline-size: var(--v1-cart-slot-width)` (`calc(var(--v1-quantity-hit) * 2 + var(--v1-quantity-count))`), hoặc dùng layout 2 hàng cố định `grid-template-rows: auto var(--commerce-touch)` giống `.smart-cart-multi` / mobile. **Đề xuất chuẩn:** khóa slot phải `inline-size: var(--v1-cart-slot-width)` ở `min-width: 768px` (trong container `>220px`) và giữ 2 hàng cố định ở mobile/`<=220px` để không tăng chiều cao card desktop nhưng đảm bảo `.price-col` **0px dịch chuyển** khi morph.

### 1.3 Locked Contracts — CẤM THAY ĐỔI signature
| File | Symbols / Signatures bị khóa (giữ nguyên 100%) |
|---|---|
| `apps/storefront/src/stores/commerce.ts` | `commerce`, `cartCount`, `wishlistCount`, `wishlistPending`, `checkoutState`, `useCommerceStore` |
| `apps/storefront/src/stores/deals.ts` | `dealsState` (`walletBusy`, `mutationError`, `mutationUncertain`, `saved`, `offers`, `partnerOffers`, `walletLoading`, `partnerLoading`), `loadSavedVouchers()`, `loadPartnerVouchers(force?)`, `saveVoucher(code)`, `removeSavedVoucher(code)`, `savePartnerVoucher(id)`, `removePartnerVoucher(id)`, `voucherIssue(code)`, `partnerVoucherIssue(offer)`, `usableSavedCodes`, `walletCodes`, `partnerWalletCodes` |
| `apps/storefront/src/stores/auth.ts` | `showNotificationPreferences`, `auth`, `loadProfile()`, `loadAddresses()`, `useAuthStore` |
| `apps/storefront/src/services/customer.ts` | `remote`, `connected`, `sessionReady`, `expiredSession`, `checkoutOwner`, `profileReady`, `busy`, `error`, `sessionRevision()`, `matchesStoredSession()`, `restoreSession()`, `refreshProfile()`, `request<T>(...)`, `register(...)`, `login(...)`, `acceptSession(...)`, `logout()` |
| `apps/storefront/src/runtime/storefront.ts` | `personalCartRead`, `personalCartStatus`, `personalCartSession()`, `retryPersonalCart()`, `reloadRemoteCart(background?)`, `reloadRemoteWishlist()`, `actions` (`addToCart`, `changeCart`, `removeCartItem`, `toggleWish`, `toggleCartItemCheck`, `toggleAllCartChecks`, `selectOnlyCartItem`, `proceedToCheckout`, `switchView`, `showToast`), guard `expectedQuantity` + đối soát `408/5xx` |
| `apps/storefront/src/composables/useBrowseBasket.ts` | `useBrowseBasket()` returning `{ lines, blocked, route, add, step, forGroup, target }` |
| `apps/storefront/src/composables/useVoucherCardAction.ts` | `useVoucherCardAction()` returning `{ active, checking, problem, key, save, check, use }` |
| `apps/storefront/src/composables/useCartTotals.ts` | `useCartTotals(useLiveGuestStock?)` |
| `apps/storefront/src/utils/voucherProgress.ts` | `PromoThreshold`, `VoucherProgressState`, `isDopVoucherEligible`, `promoBenefitText`, `normalizePromoThresholds`, `computeVoucherProgress` |
| `apps/storefront/src/utils/productPurchase.ts` | `purchasePlan(...)` |
| `apps/storefront/src/types/index.ts` | `Product`, `ProductUnit`, `CartItem`, `PartnerStoreSummary`, `PartnerStorePublic`, `Coupon`, `UserProfile`, `Address` |

---

## 2. File-by-File Implementation Specs

---

### ĐỢT 1 — Nền tảng State Machine, Optimistic Preview & Base Controls

#### 1.1 `CREATE` `apps/storefront/src/composables/useAsyncAction.ts`
- **Files cần đọc kèm:**
  - `apps/storefront/src/composables/useTransientConfirmation.ts`
- **TypeScript Contracts:**
```ts
import { computed, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue';

export type AsyncActionPhase =
  | 'idle'
  | 'pending'
  | 'waiting'
  | 'checking'
  | 'success'
  | 'redirecting'
  | 'next'
  | 'retry'
  | 'recovery'
  | 'error';

export interface AsyncActionOptions<T> {
  mode?: 'pending' | 'checking' | 'waiting';
  successHoldMs?: number;
  redirectAfterSuccess?: boolean;
  isUncertain?: (err: unknown) => boolean;
  formatError?: (err: unknown) => string;
  onSuccess?: (result: T) => void | Promise<void>;
  onError?: (err: unknown, uncertain: boolean) => void;
  guard?: () => boolean;
  contextKey?: () => string | number;
  announce?: Partial<Record<AsyncActionPhase, string>>;
}

export interface AsyncActionController {
  phase: Ref<AsyncActionPhase>;
  busy: ComputedRef<boolean>;
  errorMessage: Ref<string>;
  uncertain: Ref<boolean>;
  announcement: ComputedRef<string>;
  run<T>(work: () => Promise<T>, options?: AsyncActionOptions<T>): Promise<T | undefined>;
  setPhase(next: AsyncActionPhase): void;
  reset(): void;
}

export function useAsyncAction(
  initialPhase: AsyncActionPhase = 'idle',
): AsyncActionController;
```
- **Logic chi tiết:**
  - **Synchronous latch:** `let latched = false;` khóa ngay trước `await` đầu tiên (chặn double-click / double-Enter cùng tick).
  - `busy = computed(() => ['pending', 'waiting', 'checking', 'redirecting'].includes(phase.value))`.
  - **Context freshness guard:** Nếu caller truyền `contextKey()`, lưu `snapshot = contextKey()` trước `await`; sau khi `work()` resolve/reject, nếu `contextKey() !== snapshot` thì bỏ qua mọi cập nhật state/timer (tránh race condition khi user đổi tài khoản hoặc route).
  - **Success hold:** Khi thành công và `successHoldMs > 0` (mặc định `800ms`), giữ `phase = 'success'`; nếu `redirectAfterSuccess` bật thì chuyển sang `phase = 'redirecting'`; ngược lại trả về `'idle'` (hoặc do caller đặt `'next'`). Tôn trọng `prefers-reduced-motion: reduce` (có thể rút `successHoldMs` tối đa `200ms` nếu caller không override).
  - **Error / Uncertain classification:** Mặc định `uncertain` là `true` khi `(err as { status?: number })?.status` là `undefined`, `408`, hoặc `>= 500`. Nếu `uncertain` → `phase = 'recovery'`, ngược lại → `phase = 'retry'`.
  - **Cleanup:** `onScopeDispose` xóa toàn bộ `setTimeout` đang chờ và mở `latched = false`.
- **Pure CSS Spec:** Không có CSS.

---

#### 1.2 `CREATE` `apps/storefront/src/composables/useCartActionScope.ts`
- **Files cần đọc kèm:**
  - `apps/storefront/src/runtime/storefront.ts` (chỉ đọc dòng 170–245 về `remoteMutation` & `personalCartSession`)
  - `apps/storefront/src/stores/commerce.ts`
- **TypeScript Contracts:**
```ts
import type { ComputedRef } from 'vue';

export type CartPendingSide = 'add' | 'dec' | 'inc' | 'remove' | null;

export interface CartLineActionState {
  busy: boolean;
  side: CartPendingSide;
  optimisticQty: number | null;
  error: string;
}

export interface CartActionScope {
  pendingCount: ComputedRef<number>;
  getLineState(lineKey: string): CartLineActionState;
  displayQty(lineKey: string, confirmedQty: number): number;
  runLineMutation(
    lineKey: string,
    opts: {
      side: Exclude<CartPendingSide, null>;
      confirmedQty: number;
      nextQty?: number;
      work: () => Promise<boolean | void>;
      errorMessage?: string;
    },
  ): Promise<boolean>;
  clearLineError(lineKey: string): void;
  resetAll(): void;
}

export function useCartActionScope(): CartActionScope;
```
- **Logic chi tiết:**
  - **Tách UI lock theo `lineKey`** (`productId:unitId` hoặc `productId`) thay vì chỉ phụ thuộc `customer.busy` để UI vẫn xác định đúng dòng/nút nào đang chạy. (Vẫn tương thích khi `remoteMutation` trong `storefront.ts` giữ mutex toàn cục ở tầng network — lớp UI không làm sập hay disable sai các dòng khác ngoài vùng cần thiết khi guest/group mode hỗ trợ song song.)
  - **Pending Optimistic Preview (KHÔNG sửa `commerce.cart`):**
    - Trước `await work()`: ghi `optimisticQty = nextQty ?? null`, `side`, `busy = true`, xóa `error`.
    - `displayQty(lineKey, confirmedQty)` trả về `state.optimisticQty ?? confirmedQty`.
    - Khi `work()` trả `false` hoặc throw (và còn khớp `personalCartSession()`): **rollback tự động** bằng cách set `optimisticQty = null`, `busy = false`, `side = null`, và gán `error = opts.errorMessage ?? 'Chưa cập nhật được số lượng.'`.
    - Khi `work()` thành công (hoặc session đổi): xóa `optimisticQty = null`, `busy = false`, `side = null` để số liệu `commerce.cart` (authoritative từ server) tiếp quản.
  - Theo dõi `personalCartSession()` bằng `watch`: đổi phiên/logout tự động `resetAll()`.
  - Lưu state trong `reactive<Record<string, CartLineActionState>>({})` ở module singleton để `ProductCard`, `CartPage`, `CartListContent`, `ProductDetailPage` nhìn thấy cùng một preview nhất quán cho cùng `lineKey`.
- **Pure CSS Spec:** Không có CSS.

---

#### 1.3 `MODIFY` `apps/storefront/src/components/common/DopAsyncButton.vue`

> **Motion V1 (GSAP):** Giữ nguyên native button, phase/business guards, measuring grid và live region. Chỉ animate lớp `.dop-action-copy` bằng timeline 220ms, `power2.out`, `y: 6 → 0`, `autoAlpha: 0.60 → 1` để label vẫn đọc được và tránh nhấp nháy khi request nhanh; tên accessible không biến mất ở frame đầu; lỗi/retry rung ngang 3–4px một lần. CSS spinner/pulse/sweep độc lập vẫn biểu thị trạng thái chờ. Không thêm transition vào copy, không animate width/height/position hoặc trì hoãn cập nhật phase. GSAP tải chunk riêng sau mount V1 chỉ khi cho phép motion; dùng chung một matchMedia/loader, mỗi phase mới revert tween cũ và timeline hoàn tất tự clearProps transform/opacity/visibility; tiến độ cùng phase đang chạy không restart. Cleanup khi unmount hoặc chuyển reduced motion. V2/V3 không kích hoạt GSAP.
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/common/DopAsyncButton.vue`
  - `apps/storefront/src/assets/styles/theme/v1-form-controls.css` (dòng 31–78)
- **TypeScript Contracts (mở rộng backward-compatible):**
```ts
import type { AsyncActionPhase } from '../../composables/useAsyncAction';

const props = withDefaults(defineProps<{
  label: string;
  mobileLabel?: string;
  phase?: AsyncActionPhase;
  variant?: 'primary' | 'outline' | 'danger' | 'ghost';
  type?: 'submit' | 'button' | 'reset';
  disabled?: boolean;
  icon?: 'arrow' | 'key' | 'none' | 'search' | 'cart' | 'plus' | 'trash' | 'copy' | 'refresh';
  iconOnly?: boolean;
  describedBy?: string;
  /** Default true on non-iconOnly buttons when phaseLabels is provided; reserves widest label width on BOTH desktop & mobile. */
  lockWidth?: boolean;
  /** Optional map of candidate labels across lifecycle phases to reserve width via CSS grid stack. */
  phaseLabels?: Partial<Record<AsyncActionPhase, string>>;
  /** Emits an external polite status region (sr-only) outside the disabled button so screen readers announce updates reliably. */
  live?: boolean;
  liveText?: string;
  spinnerPosition?: 'start' | 'end';
}>(), {
  phase: 'idle',
  variant: 'primary',
  type: 'button',
  icon: 'arrow',
  lockWidth: true,
  live: false,
  spinnerPosition: 'start',
});

const emit = defineEmits<{ click: [event: MouseEvent] }>();
defineSlots<{ default?(): unknown; icon?(): unknown }>();
defineExpose({ focus: (options?: FocusOptions) => button.value?.focus(options) });
```
- **Logic chi tiết:**
  - **Không sửa/xóa** prop cũ (`label`, `mobileLabel`, `phase`, `variant`, `type`, `disabled`, `icon`, `iconOnly`, `describedBy`).
  - `locked = computed(() => props.disabled || ['pending', 'waiting', 'checking', 'success', 'redirecting'].includes(props.phase))`.
  - `isBusy = computed(() => ['pending', 'waiting', 'checking', 'redirecting'].includes(props.phase))`.
  - Icon mapping: `pending | checking | redirecting` → `LoaderCircle`; `success` → `Check`; `waiting` → `KeyRound`; `retry` → `RotateCw` (trừ `icon === 'key'`); `recovery` → `Search`; `error` → `AlertCircle`.
  - **Sửa lỗi remount DOM gây mất nhịp screen reader:** **BỎ** `:key="phase+label"` trên `.dop-action-copy`. Giữ ổn định node `.dop-action-stack > .dop-action-copy` và dùng class/data-attribute transition (`data-phase`).
  - **Click guard:** Trong handler `onClick(event: MouseEvent)`, nếu `locked.value` thì `event.preventDefault(); return;`; ngược lại `emit('click', event)`.
  - **`live` announcement:** Khi `props.live === true`, bọc button trong `<span class="dop-async-wrap">` (dùng `display: contents` để không ảnh hưởng layout flex/grid của parent!) kèm `<span class="dop-field-sr-only" role="status" aria-live="polite">{{ liveText ?? (isBusy || phase === 'success' || phase === 'error' ? label : '') }}</span>` đặt **bên ngoài** `<button>` (nhiều screen reader bỏ qua cập nhật bên trong button đang `disabled`).
  - **`phaseLabels` + `lockWidth`:** Khi `lockWidth && !iconOnly && phaseLabels` có giá trị, render danh sách `<span class="dop-action-ghost" aria-hidden="true">` chứa mỗi nhãn duy nhất (cộng thêm slot icon placeholder cùng chiều rộng `18px + gap: 8px`) cùng `grid-area: stack` để khóa cứng width ở cả desktop lẫn mobile.
- **Vùng cần sửa:** Thay toàn bộ nội dung `<script setup>` + `<template>` trong `DopAsyncButton.vue`; giữ nguyên chữ ký `defineExpose({ focus })`.

---

#### 1.4 `MODIFY` `apps/storefront/src/assets/styles/theme/v1-form-controls.css`
- **Files cần đọc kèm:**
  - `apps/storefront/src/assets/styles/theme/v1-form-controls.css` (dòng 31–78)
- **Pure CSS Spec (chỉ sửa/bổ sung block `.dop-async-button` dòng 31–74, giữ nguyên `.dop-field` và `.dop-search-field`):**
  - `.dop-async-wrap { display: contents; }`
  - `.dop-action-stack { display: inline-grid; grid-template: "stack" / minmax(0, 1fr); align-items: center; justify-items: center; min-width: 0; }`
  - `.dop-action-copy { grid-area: stack; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; white-space: nowrap; }`
  - `.dop-action-ghost { grid-area: stack; display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 0; overflow: hidden; visibility: hidden; white-space: nowrap; pointer-events: none; }`
  - `.dop-action-ghost-icon { width: 18px; flex: none; }`
  - Trạng thái mới `redirecting` và `error`:
    - `html[data-storefront-design="v1"] .dop-async-button.dop-action-primary[data-phase="redirecting"]:disabled` → dùng `--commerce-success` / `--success` + `--commerce-paper` (`opacity: 1`).
    - `html[data-storefront-design="v1"] .dop-async-button[data-phase="error"]:not(:disabled)` → dùng `--v1-error-ink` / `--error` + nền `color-mix(in srgb, var(--error) 9%, var(--commerce-paper))`.
    - `.dop-async-button[data-phase="redirecting"] .dop-action-icon { animation: dop-action-spin 800ms linear infinite; }`
    - `.dop-async-button[data-phase="redirecting"]::after` dùng cùng shimmer bar `dop-action-sweep`.
  - Cập nhật `@media (prefers-reduced-motion: reduce)` để bao gồm thêm `.dop-async-button[data-phase="redirecting"]`.
  - **Không thêm** bất kỳ raw color literal nào.

---

#### 1.5 `MODIFY` `apps/storefront/src/components/common/QuantitySelector.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/common/QuantitySelector.vue`
  - `apps/storefront/src/assets/styles/theme/v1-common.css` (dòng 415–475)
- **TypeScript Contracts:**
```ts
import type { CartPendingSide } from '../../composables/useCartActionScope';

const props = withDefaults(defineProps<{
  modelValue: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  label?: string;
  card?: boolean;
  decreaseLabel?: string;
  increaseLabel?: string;
  increaseDisabled?: boolean;
  increaseTitle?: string;
  marketPick?: boolean;
  /** Shows spinner & aria-busy strictly on the pressed side without dimming the other icon unfairly. */
  pendingSide?: Extract<CartPendingSide, 'dec' | 'inc'> | null;
  /** Visual preview quantity shown immediately before server acknowledgement. */
  displayValue?: number | null;
  /** Optional hook to keep keyboard focus inside the stepper when one side becomes disabled. */
  retainFocus?: boolean;
}>(), {
  min: 1,
  max: Infinity,
  label: 'Số lượng',
  pendingSide: null,
  displayValue: null,
  retainFocus: true,
});
const emit = defineEmits<{
  'update:modelValue': [value: number];
  step: [delta: number, event: MouseEvent];
}>();
```
- **Logic chi tiết:**
  - `shownQty = computed(() => props.displayValue ?? props.modelValue)`.
  - `isBusy = computed(() => props.pendingSide === 'dec' || props.pendingSide === 'inc')`.
  - Chặn double-click: trong `change(delta, event)`, kiểm tra `if (props.disabled || isBusy.value || (delta > 0 && props.increaseDisabled)) return;`.
  - Icon: Khi `pendingSide === 'dec'` hiện `<LoaderCircle :size="15" class="dop-action-icon dop-qty-spinner" aria-hidden="true" />` ở nút giảm; khi `pendingSide === 'inc'` hiện spinner ở nút tăng.
  - Accessibility: gắn `:aria-busy="pendingSide === 'dec' || undefined"` và `:aria-busy="pendingSide === 'inc' || undefined"` riêng từng nút; gắn `:data-optimistic="displayValue != null && displayValue !== modelValue ? 'true' : undefined"` lên `<output aria-live="polite">`.
  - Focus retention nội bộ: nếu `props.retainFocus` và `props.disabled`/`increaseDisabled` đổi làm mất focus từ nút vừa bấm (`document.activeElement === document.body`), chuyển focus sang nút còn enabled bên trong cùng stepper (sử dụng `ref` cho root, nút `-` và `+`).
  - **Giữ nguyên** toàn bộ CSS class `.card-qty-stepper`, `.purchase-quantity`, `.card-qty-btn`, `.card-qty-btn--plus`, `.card-qty-value`.
- **Pure CSS Spec (bổ sung cuối block quantity trong `apps/storefront/src/assets/styles/theme/v1-common.css`):**
  - `.storefront-layout :is(.purchase-quantity, .card-qty-stepper) .dop-qty-spinner { animation: dop-action-spin 800ms linear infinite; }`
  - `.storefront-layout :is(.purchase-quantity, .card-qty-stepper) output[data-optimistic="true"] { opacity: 0.72; }`
  - `.storefront-layout :is(.purchase-quantity, .card-qty-stepper) output { min-width: var(--v1-quantity-count); font-variant-numeric: tabular-nums; }` (không giật khi nhảy `9 → 10`).

---

#### 1.6 `MODIFY` `apps/storefront/src/components/common/CartReadNotice.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/common/CartReadNotice.vue`
- **Logic chi tiết:**
  - Thay `<button type="button" class="purchase-btn purchase-btn-primary" :disabled="disabled" @click="$emit('retry')">Tải lại giỏ hàng</button>` bằng `<DopAsyncButton>` với:
    - `variant="primary"`, `icon="refresh"`, `lock-width`, `live`
    - `:phase="phase === 'loading' ? 'checking' : 'recovery'"`
    - `:phase-labels="{ checking: 'Đang tải lại…', recovery: 'Tải lại giỏ hàng' }"`
    - `:label="phase === 'loading' ? 'Đang tải lại…' : 'Tải lại giỏ hàng'"`
    - Giữ nguyên prop `phase`, `hasSnapshot`, `disabled` và emit `retry`.
- **Vùng cần sửa:** Import `DopAsyncButton` và thay dòng button cuối template (`L25-26`).

---

### ĐỢT 2 — 3 Smart Buttons Chuyên Biệt

#### 2.1 `CREATE` `apps/storefront/src/components/common/SmartCartButton.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/ProductCard.vue` (dòng 290–355 & 465–535)
  - `apps/storefront/src/components/common/QuantitySelector.vue`
- **TypeScript Contracts:**
```ts
import type { CartPendingSide } from '../../composables/useCartActionScope';

const props = withDefaults(defineProps<{
  mode: 'add' | 'stepper' | 'summary' | 'unavailable';
  productName: string;
  quantity: number;
  optimisticQty?: number | null;
  max?: number;
  min?: number;
  disabled?: boolean;
  increaseDisabled?: boolean;
  busy?: boolean;
  pendingSide?: CartPendingSide;
  confirmed?: boolean;
  disabledReason?: string;
  addLabel?: string;
  addCaption?: string;
  summaryText?: string;
  summaryFull?: string;
  hasUnits?: boolean;
  smartMulti?: boolean;
  unitBadgeCount?: number;
  forGroup?: boolean;
  marketPick?: boolean;
  stagePlusIcon?: boolean;
  expanded?: boolean;
  variant?: 'card' | 'inline' | 'rail';
}>(), {
  max: Infinity,
  min: 0,
  busy: false,
  pendingSide: null,
  confirmed: false,
  addLabel: 'Thêm vào giỏ',
  variant: 'card',
});

const emit = defineEmits<{
  add: [event: MouseEvent];
  step: [delta: number, event: MouseEvent];
  openUnits: [event: MouseEvent];
}>();

defineSlots<{ 'add-icon'?(): unknown }>();
defineExpose({ focus: (options?: FocusOptions) => void });
```
- **Logic chi tiết:**
  - **Morph states:**
    - `mode === 'summary'` → `<button type="button" class="card-unit-summary smart-cart-slot" :aria-expanded="expanded" :disabled="disabled || busy" @click="emit('openUnits', $event)">` (chỉ cho multi-unit V1 đã có quy cách khác trong giỏ).
    - `mode === 'stepper'` (`quantity > 0` hoặc `optimisticQty > 0`) → `<QuantitySelector :card="variant === 'card'" :model-value="quantity" :display-value="optimisticQty" :min="min" :max="max" :pending-side="pendingSide === 'dec' || pendingSide === 'inc' ? pendingSide : null" :disabled="disabled" :increase-disabled="increaseDisabled" :market-pick="marketPick" @step="(d, e) => emit('step', d, e)" />`.
    - `mode === 'add' | 'unavailable'` → `<button class="cart-add-btn smart-cart-slot">` (ở `variant === 'card'`/`'rail'` dùng circle `44px` với icon + `aria-live` ngoài button; ở `variant === 'inline'` dùng `DopAsyncButton` với `lockWidth` + `phaseLabels: { idle: addLabel, pending: 'Đang thêm…', success: 'Đã thêm' }`).
  - **Focus continuity:** Khi `mode` chuyển `add → stepper` hoặc `stepper → add` sau thao tác bàn phím (`event.detail === 0`), component tự giữ focus vào nút còn hiệu lực (`+` → `−` → `cart-add-btn` / `card-unit-summary`) trong `nextTick()`.
  - **Scope `aria-busy`:** Đặt `aria-busy` trực tiếp lên button/stepper, KHÔNG đẩy lên thẻ `<article>` cha.
  - **Không dùng `scaleX` méo chữ:** Morph animation dùng `opacity` + `clip-path: inset(...)` + `translateY` nhẹ trên track `::before` để số lượng luôn sắc nét trong lúc chuyển đổi.
- **Pure CSS Spec (bổ sung vào `apps/storefront/src/assets/styles/components/product-cards.css`):**
  - `.storefront-layout { --v1-cart-slot-width: calc(var(--v1-quantity-hit) * 2 + var(--v1-quantity-count)); }`
  - **Khóa width cả desktop `>190px` lẫn mobile/compact:**
    - `@media (min-width: 768px)` trong `@container commerce-card (min-width: 191px)`: `.commerce-product-card .product-bottom:has(> .smart-cart-control) { grid-template-columns: minmax(0, 1fr) var(--v1-cart-slot-width); }` và căn phải `.smart-cart-control` (`justify-self: end;`) → `.price-col` **không bao giờ bị co lại** khi nút tròn morph sang stepper `[- 1 +]`.
    - `@media (max-width: 767px)` và `@container commerce-card (max-width: 190px)`: giữ layout 2 hàng cố định `grid-template-rows: auto var(--commerce-touch)` đã được test ở V1.
  - Transition: `@keyframes smart-cart-reveal { from { opacity: 0; clip-path: inset(0 30% 0 30% round 9999px); } to { opacity: 1; clip-path: inset(0 0 0 0 round 9999px); } }` duration `var(--motion-base)` easing `var(--ease-out)`. Disabled dưới `prefers-reduced-motion: reduce`.

---

#### 2.2 `CREATE` `apps/storefront/src/components/deals/VoucherActionButton.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/deals/VoucherCard.vue`
  - `apps/storefront/src/composables/useVoucherCardAction.ts`
- **TypeScript Contracts:**
```ts
import type { AsyncActionPhase } from '../../composables/useAsyncAction';

const props = withDefaults(defineProps<{
  target: { code: string; id?: string };
  issuer?: string;
  isSaved: boolean;
  forGroup?: boolean;
  context?: 'deals' | 'wallet';
  busy?: boolean;
  saving?: boolean;
  checking?: boolean;
  problem?: { message: string; uncertain: boolean };
  disabled?: boolean;
  className?: string;
}>(), { context: 'deals', forGroup: false });

const emit = defineEmits<{
  save: [];
  use: [];
  check: [];
  stateChange: [phase: AsyncActionPhase];
}>();
```
- **Logic chi tiết:**
  - Tái sử dụng `useTransientConfirmation(800)` (bỏ code `confirmed`, `ownSave`, `setTimeout` lặp trong `VoucherCard.vue`).
  - State machine & nhãn cố định (`lockWidth: true` trên cả desktop & mobile):
    - `phaseLabels` (`context === 'deals'`):
      - `idle`: `'Lưu mã'`
      - `pending`: `'Đang lưu…'`
      - `success`: `'Đã lưu'`
      - `next`: `forGroup ? 'Mở giỏ nhóm' : 'Sử dụng'`
      - `checking`: `'Đang kiểm tra…'`
      - `recovery`: `'Kiểm tra lại'`
      - `retry`: `'Thử lại'`
    - `phaseLabels` (`context === 'wallet'`):
      - `next`: `'Chọn mã'`
      - `checking`: `'Đang kiểm tra…'`
      - `recovery`: `'Kiểm tra lại'`
  - **Double-click guard:** Khóa trong `press()` nếu `props.busy || props.saving || props.checking || confirmed.value`.
  - **Inline error:** Render `<p v-if="problem && !saving && !checking" :id="messageId" class="voucher-action-error dop-action-status" role="alert" data-tone="error">{{ problem.message }}</p>` và truyền `:described-by="problem ? messageId : undefined"` vào `DopAsyncButton`.
  - Bật `:live="true"` trên `DopAsyncButton` để thông báo chuyển trạng thái `Đang lưu… → Đã lưu → Sử dụng`.
- **Pure CSS Spec:**
  - Dùng lại `.btn-save-code` / `.dop-async-button` (KHÔNG thêm `min-width` hardcode `76px` ở `deals.css` — để CSS Grid Label Stack tự quyết định width đồng đều giữa các thẻ trong cùng `voucher-strip`).
  - Trên `.voucher-strip`, đặt `align-items: center` và tránh `flex-shrink: 1` bóp méo nút.

---

#### 2.3 `CREATE` `apps/storefront/src/components/common/AuthSubmitButton.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/pages/LoginPage.vue` (dòng 82–135 & 1035–1095)
  - `apps/storefront/src/components/common/DopAsyncButton.vue`
- **TypeScript Contracts:**
```ts
import type { AsyncActionPhase } from '../../composables/useAsyncAction';

export type AuthButtonMode = 'login' | 'register' | 'passkey';
export type AuthButtonState =
  | 'idle'
  | 'submitting'
  | 'created'
  | 'waiting'
  | 'checking'
  | 'success'
  | 'redirecting'
  | 'retry'
  | 'recovery';

const props = withDefaults(defineProps<{
  mode: AuthButtonMode;
  state: AuthButtonState;
  /** Real destination copy, e.g. "Đang chuyển đến thanh toán…" (derived from redirectPath). */
  redirectLabel?: string;
  disabled?: boolean;
  describedBy?: string;
}>(), { redirectLabel: 'Đang chuyển hướng…' });

const emit = defineEmits<{ click: [event: MouseEvent] }>();
defineExpose({ focus: (options?: FocusOptions) => void });
```
- **Logic chi tiết:**
  - Ánh xạ `state → DopAsyncButton.phase`:
    - `submitting | created` → `'pending'`
    - `waiting` → `'waiting'`
    - `checking` → `'checking'`
    - `success` → `'success'`
    - `redirecting` → `'redirecting'`
    - `retry` → `'retry'`
    - `recovery` → `'recovery'`
    - `idle` → `'idle'`
  - **`phaseLabels` + `lockWidth: true` trên cả Desktop & Mobile:**
    - `mode === 'login'`: `{ idle: 'Đăng nhập', pending: 'Đang xác thực…', success: 'Thành công', redirecting: props.redirectLabel, retry: 'Thử lại', recovery: 'Thử đăng nhập' }`.
    - `mode === 'register'`: `{ idle: 'Tạo tài khoản', pending: 'Đang tạo tài khoản…', success: 'Hoàn tất', redirecting: props.redirectLabel, retry: 'Thử lại', recovery: 'Thử đăng nhập' }` (nếu `state === 'created'` truyền `label = 'Đã tạo · Đang đăng nhập…'`).
    - `mode === 'passkey'`: `{ idle: 'Đăng nhập bằng Passkey', pending: 'Đang kiểm tra Passkey…', waiting: 'Xác thực trên thiết bị…', success: 'Thành công', redirecting: props.redirectLabel, retry: 'Thử lại Passkey' }`.
  - **Variant & Icon:** `passkey` dùng `variant="outline" icon="key"`; `login`/`register` dùng `variant="primary" icon="arrow"`.
  - **`type`:** `login`/`register` dùng `type="submit"`; `passkey` dùng `type="button"`.
  - **`live: true`:** Tích hợp sẵn announcement bên ngoài button.
- **Pure CSS Spec:** Kế thừa hoàn toàn `.dop-async-button`, `.btn-pill-primary.commerce-auth-submit` và `.purchase-btn-outline.v1-passkey-submit` (không tạo palette mới).

---

#### 2.4 `MODIFY` Các consumer của 3 Smart Buttons
1. **`apps/storefront/src/components/ProductCard.vue`**
   - **Đọc kèm:** `ProductCard.vue` dòng 285–355 & 465–535.
   - **Block sửa:**
     - Thay toàn bộ block `smartSummary` / `QuantitySelector` / `div.card-qty-stepper` (V2 fallback) / `button.cart-add-btn` (`L469-532`) bằng **1 `<SmartCartButton>` duy nhất** bọc trong `.smart-cart-control`.
     - Nối `useCartActionScope()` theo `lineKey = displayUnit.value?.id ? `${product.id}:${displayUnit.value.id}` : product.id` để truyền `optimisticQty` và `pendingSide`.
     - Chuyển `:aria-busy` khỏi thẻ `<article>` gốc (chỉ giữ `loading || undefined` trên `<article>`).
     - Giữ nguyên logic `unavailable`, `stockNotice`, `unitPicker` dialog, `ComboArtwork`, `ProductArtworkImage`, `wish-btn`.
2. **`apps/storefront/src/components/deals/VoucherCard.vue`**
   - **Đọc kèm:** `VoucherCard.vue`.
   - **Block sửa:** Xóa `confirmed`, `ownSave`, `timer`, `watch`, `phase`, `label`, `press` (`L25-46`) và thay `<DopAsyncButton>` + `<p.voucher-action-error>` (`L63-66`) bằng `<VoucherActionButton>` ở nhánh V1 (giữ nhánh `!v1` nguyên vẹn nếu V2 còn dùng hoặc đồng bộ dùng `VoucherActionButton` khi test pass).
3. **`apps/storefront/src/components/deals/PartnerVoucherOffers.vue`**
   - **Đọc kèm:** `PartnerVoucherOffers.vue`.
   - **Block sửa:** Giữ nguyên `availablePartnerVouchers`, `useVoucherCardAction()`, và chỉ đảm bảo V1/V3 truyền `for-group` nếu cần.
4. **`apps/storefront/src/components/PartnerMarket.vue`**
   - **Đọc kèm:** `PartnerMarket.vue` dòng 127–190 & 390–415.
   - **Block sửa:** Thay `<button class="cart-add-btn market-card-add">` thô (`L400-412`, đang hiện `…`) trong slot `#purchase` bằng `<SmartCartButton mode="add" :busy="addingSku === prod.id" :pending-side="addingSku === prod.id ? 'add' : null" :disabled-reason="dishUnavailable(st, prod)" :confirmed="dishBasket(prod).quantity > 0" :quantity="dishBasket(prod).quantity" market-pick @add="quickAddDish(st, prod)" />`. Giữ nguyên hàm `quickAddDish` và fresh-offer guard.
5. **`apps/storefront/src/pages/LoginPage.vue`**
   - **Đọc kèm:** `LoginPage.vue` dòng 82–135, 320–360, 1035–1095.
   - **Block sửa:**
     - Thêm `'redirecting'` vào `PasswordPhase` & `PasskeyPhase`.
     - Computed `redirectDestinationLabel` suy từ `redirectPath.value` (`/checkout` → `'Đang chuyển đến thanh toán…'`, `/deals...` → `'Đang chuyển đến ưu đãi…'`, `/prepaid...` → `'Đang chuyển đến thẻ trả trước…'`, `/rao-vat...` → `'Đang chuyển đến bảng tin…'`, mặc định `'Đang chuyển đến tài khoản…'`).
     - Trong `completeAuthentication()` (`L325-340`), sau hold `success` `200ms`, set phase `'redirecting'` rồi mới `finishLogin()` / `router.replace(...)`.
     - Thay 2 `<DopAsyncButton>` ở form V1 (`L1037-1090`) bằng `<AuthSubmitButton>` (và bọc submit V2/V3 `stageForms` qua `submitLatch` + `AuthSubmitButton`).
     - Giữ nguyên toàn bộ `useFieldValidation`, `autocomplete`, `advanceField`, `passkey`, và `guestRecovery`.
6. **`apps/storefront/src/pages/ProductDetailPage.vue`**
   - **Đọc kèm:** `ProductDetailPage.vue` dòng 580–620 & 1030–1065.
   - **Block sửa:** Thay `pdp25-mobile-add` (V1 mobile `<button>` thô ở `L1035`) và `QuantitySelector` (`L1031`) bằng `<SmartCartButton variant="rail" ... />`; kết nối `useCartActionScope()` để hiển thị `pendingSide` riêng cho nút `+`/`−`. Giữ nguyên `addBundle()`, `pairAttempt`, `mobilePurchase()`.
7. **`apps/storefront/src/pages/AccountPage.vue`**
   - **Đọc kèm:** `AccountPage.vue` dòng 1595–1628.
   - **Block sửa:** Bổ sung `lock-width` + `phase-labels` cho cặp nút `Chọn mã` và `Bỏ lưu` trên ví voucher V1 (`customer216-voucher-actions`) để hết giật width khi chuyển `'Chọn mã' ↔ 'Đang kiểm tra…' ↔ 'Kiểm tra lại'` và `'Bỏ lưu' ↔ 'Đang bỏ lưu…'`. Giữ nguyên `changeWalletRow` / `chooseWalletRow` / `removalProblems`.

---

### ĐỢT 3 — Smart Cards & Phụ trợ

#### 3.1 `CREATE` `apps/storefront/src/components/common/VoucherProgressMeter.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/utils/voucherProgress.ts`
  - `apps/storefront/src/pages/CartPage.vue` (dòng 710–740)
- **TypeScript Contracts:**
```ts
import type { VoucherProgressState } from '../../utils/voucherProgress';

const props = withDefaults(defineProps<{
  progress: VoucherProgressState | null;
  appliedCode?: string | null;
  excludedNote?: string;
  compact?: boolean;
  disabled?: boolean;
  showQuickPick?: boolean;
}>(), { compact: false, showQuickPick: false });

const emit = defineEmits<{ pick: [code: string] }>();
```
- **Logic chi tiết:**
  - 4 trạng thái trực quan qua `data-state`: `'hidden' | 'excluded' | 'tracking' | 'unlocked'`.
  - Khi `progress.unlocked && appliedCode !== progress.code && showQuickPick`, hiện nút chọn mã (`purchase-text-link`).
  - `role="status"` + `aria-live="polite"` chỉ bọc dòng label.
- **Pure CSS Spec:** Hợp nhất `.cart-voucher-progress*` (`CartPage.vue`) và `.mini-voucher-progress*` (`CartListContent.vue`) thành `.dop-voucher-meter` dùng `--commerce-neutral`, `--commerce-line`, `--commerce-action`, `--commerce-success`, `--commerce-success-bg`, `--commerce-success-line`, `transition: width var(--motion-normal) var(--ease-out)`.

---

#### 3.2 `CREATE` `apps/storefront/src/components/cart/SmartCartItemCard.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/pages/CartPage.vue` (dòng 440–540)
  - `apps/storefront/src/components/CartListContent.vue` (dòng 100–130)
- **TypeScript Contracts:**
```ts
import type { RouteLocationRaw } from 'vue-router';
import type { Product } from '../../types';
import type { CartPendingSide } from '../../composables/useCartActionScope';

export interface SmartCartItemView {
  id: string;
  productId: string;
  name: string;
  product: Product;
  unitId?: string;
  unitName?: string;
  unitPrice: number;
  oldUnitPrice?: number | null;
  qty: number;
  optimisticQty?: number | null;
  lineTotal: number;
  stock: number;
  maxLimit: number;
  checked: boolean;
}

const props = withDefaults(defineProps<{
  item: SmartCartItemView;
  to: RouteLocationRaw;
  variant?: 'full' | 'compact' | 'group';
  selectable?: boolean;
  editable?: boolean;
  removable?: boolean;
  busy?: boolean;
  pendingSide?: CartPendingSide;
  removing?: boolean;
  stockReview?: boolean;
  sharedStockNote?: string | null;
  error?: string;
  v2?: boolean;
  v3?: boolean;
}>(), {
  variant: 'full',
  selectable: false,
  editable: true,
  removable: true,
});

const emit = defineEmits<{
  toggleCheck: [];
  changeQty: [next: number];
  step: [delta: number, event: MouseEvent];
  remove: [];
  fixStock: [targetQty: number];
}>();

defineSlots<{ 'meta-extra'?(): unknown; 'actions-extra'?(): unknown }>();
```
- **Logic chi tiết:**
  - Trạng thái gốc qua `data-state`: `'ready' | 'unchecked' | 'updating' | 'removing' | 'stock-review' | 'error'`.
  - Tái dùng `CatalogProductArtwork`, `CartProductName`, `QuantitySelector` (đã có `pendingSide` & `displayValue` — đảm bảo **44px** ở cả `compact` drawer!) và `DopAsyncButton` (`icon="trash"`, `icon-only`, `variant="ghost"`, `phase="pending"` khi `removing`).
  - Khi `stockReview === true`: hiện cảnh báo `cart25-stock--review` + nút 1-chạm `Giảm còn {{ item.stock }}` (hoặc `Cập nhật số lượng` ở V2) và ẩn tạm `lineTotal` ở V1 giống hợp đồng `brief.md`.
  - Khi `error` có giá trị: hiện inline alert nhỏ bên dưới dòng hàng (`role="alert"`), không làm sập toàn bảng.
  - **Không** tự sửa `commerce.cart` — chỉ emit về page/parent.
- **Pure CSS Spec:** Giữ nguyên các class bố cục `.cart25-row`, `.cart25-product`, `.cart25-quantity`, `.cart25-line-total`, `.cart25-trash` khi `variant === 'full' | 'group'` để **100% tương thích** `cart-workspace.css` và các E2E test sẵn có. Ở `variant === 'compact'` thêm `.smart-cart-row--compact` và transition collapse nhẹ (`opacity` + `transform`) khi `data-state="removing"`.

---

#### 3.3 `CREATE` `apps/storefront/src/components/combo/SmartComboCard.vue`
- **Files cần đọc kèm:**
  - `apps/storefront/src/components/ProductCard.vue`
  - `apps/storefront/src/components/common/ComboArtwork.vue`
- **TypeScript Contracts:**
```ts
import type { Product } from '../../types';
import type { ShelfBadgeContext } from '../../utils/productCardDisplay';

export interface ComboStateMeta {
  loadingContents?: boolean;
  contentsError?: boolean;
  missingCount?: number;
  savingsAmount?: number;
}

const props = withDefaults(defineProps<{
  combo: Product;
  meta?: ComboStateMeta;
  loading?: boolean;
  eager?: boolean;
  previewOnly?: boolean;
  shelfContext?: ShelfBadgeContext;
}>(), { shelfContext: 'default' });

const emit = defineEmits<{
  wish: [id: string];
  retryContents: [];
}>();
```
- **Logic chi tiết:**
  - Composition bọc trực tiếp `<ProductCard :product="combo" ... />` (không fork code `ProductCard`).
  - Trạng thái trực quan qua `data-combo-state`: `'loading-art' | 'ready' | 'partial-out' | 'sold-out' | 'content-error'`.
  - **Tuân thủ tuyệt đối `brief.md`:** Trên browse card V1/V3 **không** in danh sách chữ các món con dưới ảnh; chỉ dùng `ComboArtwork` (2/3/4 packshot + `+N món`). Khi `contentsError === true` mới hiện 1 dòng retry ngắn có `DopAsyncButton` `variant="ghost"`. Khi `partial-out` hiển thị badge cảnh báo ngắn gọn không che packshot.
- **Pure CSS Spec:** Scope `.smart-combo-card`, giữ nền `--commerce-paper` cho media của combo như `product-cards.css`, không thêm tile thứ 2 trong V3.

---

#### 3.4 `MODIFY` Các consumer Đợt 3
1. **`apps/storefront/src/pages/CartPage.vue`**
   - **Block sửa:**
     - Thay `<article v-for="item in sellerGroup.lines" class="cart25-row">` (`L440-535`) bằng `<SmartCartItemCard variant="full" ... />`, giữ nguyên `sellerCartGroups`, `toggleAll`, `removeLines` (undo toast 8s), `changeQty`, và nối `useCartActionScope()` cho `pendingSide` + `optimisticQty` từng dòng.
     - Thay block `.cart-voucher-progress` (`L712-737`) bằng `<VoucherProgressMeter :progress="voucherProgress" :applied-code="checkoutDraft.voucher" :show-quick-pick="!v2" :disabled="busy" @pick="chooseCheckoutVoucher" />`.
2. **`apps/storefront/src/components/CartListContent.vue`**
   - **Block sửa:**
     - Thay `.mini-voucher-progress` (`L83-99`) bằng `<VoucherProgressMeter compact ... />`.
     - Thay `.cart-row` + `.qty-box-sm` (`30×30px`, `L102-119`) bằng `<SmartCartItemCard variant="compact" ... />` → tự động có `QuantitySelector` `44px`, chặn double-click và `pendingSide`.
     - Thay CTA `.cart-order-cta` bằng `<DopAsyncButton>` (`icon="arrow"`, `lock-width`).
3. **`apps/storefront/src/pages/GroupOrderPage.vue`**
   - **Block sửa:** Chỉ nâng cấp dòng item của chính viewer (`.gs-own-member .cart25-row`, `L1066-1090`) sang `<SmartCartItemCard variant="group" :selectable="false" ... />` (giữ nguyên toàn bộ selector `.gs-own-member .cart25-row`, `setQuantity`, focus management, permission và realtime sync).
4. **`apps/storefront/src/components/deals/PartnerVoucherChooser.vue`**
   - **Block sửa:** Thay nút gỡ mã và nút chọn voucher đang nối text `' · Đang kiểm tra…'` bằng `<DopAsyncButton>` với `lock-width` + `phase-labels`.

---

### KIỂM THỬ CUỐN CHIẾU & MA TRẬN GATE (Chạy ngay trong từng Phase)

> **Nguyên tắc:** Không dồn test mới xuống cuối. Mỗi Phase chỉ được phép sang Phase kế tiếp sau khi **tất cả test mới + hồi quy của chính Phase đó đều PASS**.

| Phase | Test mới tạo & chạy ngay tại Phase đó | Test hồi quy / Lệnh Gate bắt buộc | Tiêu chí PASS cứng |
|---|---|---|---|
| **Phase 1** *(Nền tảng)* | `apps/storefront/tests/useAsyncAction.test.ts` + `apps/storefront/tests/useCartActionScope.test.ts` | `npm run typecheck -w @dopmart/storefront`, `npm run test -w @dopmart/storefront`, `node qa/storefront-color-tokens.mjs --self-test` + kiểm tra `git diff` 0 raw color mới | Double-click latch chỉ chạy `work()` 1 lần; đổi `contextKey()` bỏ qua response cũ; timer cleanup sạch khi dispose; `optimisticQty` hiển thị tạm & rollback về `confirmedQty` khi `false`/reject; 2 `lineKey` giữ `pendingSide` độc lập |
| **Phase 2** *(3 Smart Buttons)* | Tạo `apps/storefront/tests/e2e/smart-components.spec.ts` (nhóm test Buttons: `VoucherActionButton`, `AuthSubmitButton`, `SmartCartButton`, `ProductCard`, `PartnerMarket`, `ProductDetailPage`) | `npm run typecheck -w @dopmart/storefront`, `npm run test -w @dopmart/storefront`, `node qa/storefront-color-tokens.mjs --self-test`, `npm run build -w @dopmart/storefront`, Playwright: `smart-components.spec.ts`, `v1-partner-voucher-wallet.spec.ts`, `auth-v1-reliability.spec.ts`, `account-v1-reliability.spec.ts` | `VoucherActionButton` & `AuthSubmitButton` giữ **`Δwidth <= 1px`** cả desktop (`1440/768`) lẫn mobile (`390/320`); `ProductCard` `.price-col` không dịch chuyển (`<= 1px`) khi morph `add → stepper`; focus đi xuyên suốt `add → + → − → add`; `pendingSide` chỉ xoay spinner ở đúng nút vừa bấm |
| **Phase 3** *(Smart Cards & Phụ trợ)* | Mở rộng `apps/storefront/tests/e2e/smart-components.spec.ts` (nhóm test Cards: `SmartCartItemCard`, `CartListContent`, `VoucherProgressMeter`, `SmartComboCard`) | `npm run typecheck -w @dopmart/storefront`, `npm run test -w @dopmart/storefront`, `node qa/storefront-color-tokens.mjs --self-test`, `npm run build -w @dopmart/storefront`, Playwright: `smart-components.spec.ts`, `group-checkout-v1-workspace.spec.ts`, `v1-pro-max-wave45.spec.ts` | Mock `PUT /commerce/cart/:id` delay `400ms` + trả `409` → số lượng tăng tạm ngay và rollback về số cũ kèm lỗi inline; mini-cart `CartListContent` nút `−/+ >= 44×44px` & chặn double-click; undo toast 8s giữ nguyên; combo card V1/V3 không lộ danh sách text món con; `scrollWidth <= innerWidth + 1` |
| **Phase 4** *(Final Gate & Graphify)* | Không viết dồn test mới — chỉ rà soát coverage thiếu (nếu có) | Chạy full: `npm run typecheck -w @dopmart/storefront`, `npm run test -w @dopmart/storefront`, `node qa/storefront-color-tokens.mjs --self-test` + diff 0 raw colors, `npm run build -w @dopmart/storefront`, full Playwright nhóm trên, `$py = (Get-Content graphify-out/.graphify_python).Trim(); & $py -m graphify update .; npm run graphify:sync-check` | 100% PASS, `0` lỗi console, `0` raw color mới, `graphify-out/` đồng bộ với source code |

#### Chi tiết file test mới
1. **`CREATE` `apps/storefront/tests/useAsyncAction.test.ts`** *(tạo tại Phase 1)*
   - State transitions: `idle → pending → success → idle`, `idle → pending → success → redirecting`, `idle → pending → recovery` (status `undefined | 408 | 500`), `idle → pending → retry` (status `400`).
   - Synchronous double-click latch (`work` chỉ chạy đúng 1 lần khi gọi 3 lần cùng tick).
   - `contextKey()` đổi giữa chừng bỏ qua state update cũ.
   - Timer cleanup khi scope dispose.
2. **`CREATE` `apps/storefront/tests/useCartActionScope.test.ts`** *(tạo tại Phase 1)*
   - `displayQty()` trả `optimisticQty` trong khi pending và rollback về `confirmedQty` + set `error` khi `work` trả `false` hoặc reject.
   - 2 `lineKey` khác nhau giữ `pendingSide` độc lập.
   - `resetAll()` dọn sạch khi phiên đổi.
3. **`CREATE` `apps/storefront/tests/e2e/smart-components.spec.ts`** *(tạo phần Buttons tại Phase 2, mở rộng phần Cards tại Phase 3)*
   - Chạy trên `320px`, `390px`, `768px`, `1440px` (`?ui=v1`, `reducedMotion: 'reduce'` + `'no-preference'`).
   - Phase 2: đo `Δwidth <= 1px` của `VoucherActionButton` (`Lưu mã → Đang lưu… → Đã lưu → Sử dụng → Đang kiểm tra…`) và `AuthSubmitButton` (`Đăng nhập → Đang xác thực… → Thành công → Đang chuyển…`); đo `.price-col` không dịch chuyển khi morph ở `ProductCard`; kiểm tra focus `add → + → − → add`; kiểm tra `pendingSide` chỉ xoay đúng nút vừa bấm.
   - Phase 3: optimistic preview + rollback `409` trên `CartPage`; nút `−/+ >= 44×44px` & chặn double-click trên `CartListContent`; undo toast `8s`; combo V1/V3 không lộ text danh sách món con; `scrollWidth <= innerWidth + 1` và không lỗi console.

---

## 3. Ready-to-Use Prompts Cuốn Chiếu Cho Codex (Mỗi Phase 1 Chat Mới)

> Mở **1 thread Codex mới cho mỗi Phase** để context luôn sạch, chạy xong Gate nào PASS chắc Gate đó mới sang Phase tiếp theo.

### Prompt Phase 1 — Đợt 1: Nền tảng + Unit Tests
```text
DOP Mart Storefront (Windows, PowerShell 5.1 — không dùng `&&`/`||`, dùng `;` và kiểm tra `$LASTEXITCODE`).
Chỉ đọc: @docs/SMART_COMPONENTS_BLUEPRINT.md (mục 1.1 → 1.6 và mục KIỂM THỬ — Phase 1) + @AGENTS.md (Storefront color contract).
Triển khai Phase 1:
- Code: `useAsyncAction.ts`, `useCartActionScope.ts`, `DopAsyncButton.vue`, `v1-form-controls.css`, `QuantitySelector.vue`, `v1-common.css`, `CartReadNotice.vue`.
- Test mới: `apps/storefront/tests/useAsyncAction.test.ts` và `apps/storefront/tests/useCartActionScope.test.ts`.
Ràng buộc: không sửa mục 1.3 (Locked Contracts); `lockWidth` dùng CSS Grid Label Stack cả desktop & mobile; bỏ `:key` remount ở `DopAsyncButton`; 0 raw color literals; không commit/push.
Gate 1 (bắt buộc PASS mới hoàn tất Phase 1):
1. `npm run typecheck -w @dopmart/storefront`
2. `npm run test -w @dopmart/storefront` (gồm cả 2 file test mới)
3. `node qa/storefront-color-tokens.mjs --self-test` + kiểm tra `git diff` 0 raw color mới
Chỉ báo: danh sách file đã tạo/sửa + PASS/FAIL từng mục Gate 1 + blocker (nếu có). Không in lại code.
```

### Prompt Phase 2 — Đợt 2: 3 Smart Buttons + E2E Buttons
```text
DOP Mart Storefront (Windows, PowerShell 5.1 — không dùng `&&`/`||`, dùng `;` và kiểm tra `$LASTEXITCODE`).
Phase 1 đã hoàn tất và PASS Gate 1.
Chỉ đọc: @docs/SMART_COMPONENTS_BLUEPRINT.md (mục 1.2, 1.3, 2.1 → 2.4 và mục KIỂM THỬ — Phase 2) + @AGENTS.md (Storefront color contract).
Triển khai Phase 2:
- Code: `SmartCartButton.vue`, `product-cards.css`, `ProductCard.vue`, `PartnerMarket.vue`, `ProductDetailPage.vue`, `VoucherActionButton.vue`, `VoucherCard.vue`, `PartnerVoucherOffers.vue`, `AuthSubmitButton.vue`, `LoginPage.vue`, `AccountPage.vue`.
- Test mới: tạo `apps/storefront/tests/e2e/smart-components.spec.ts` (nhóm test Buttons: `Δwidth <= 1px` cả desktop & mobile, `.price-col <= 1px` khi morph, focus `add → + → − → add`, `pendingSide` đúng nút).
Ràng buộc: không sửa Locked Contracts; giữ `--v1-cart-slot-width` cho card `>190px` (không dùng `scaleX` méo chữ); giữ nguyên guard tồn kho, unit picker, `addBundle()`, `quickAddDish()`, `passkey`, `useFieldValidation`; 0 raw color literals; không commit/push.
Gate 2 (bắt buộc PASS):
1. `npm run typecheck -w @dopmart/storefront`
2. `npm run test -w @dopmart/storefront`
3. `node qa/storefront-color-tokens.mjs --self-test` + kiểm tra `git diff` 0 raw color mới
4. `npm run build -w @dopmart/storefront`
5. `Push-Location apps/storefront; npx playwright test tests/e2e/smart-components.spec.ts tests/e2e/v1-partner-voucher-wallet.spec.ts tests/e2e/auth-v1-reliability.spec.ts tests/e2e/account-v1-reliability.spec.ts --reporter=list; Pop-Location`
Chỉ báo: danh sách file + PASS/FAIL từng mục Gate 2 + blocker (nếu có). Không in lại code.
```

### Prompt Phase 3 — Đợt 3: Smart Cards + E2E Cards
```text
DOP Mart Storefront (Windows, PowerShell 5.1 — không dùng `&&`/`||`, dùng `;` và kiểm tra `$LASTEXITCODE`).
Phase 1 & 2 đã hoàn tất và PASS Gate 1–2.
Chỉ đọc: @docs/SMART_COMPONENTS_BLUEPRINT.md (mục 1.1, 1.3, 3.1 → 3.4 và mục KIỂM THỬ — Phase 3) + @AGENTS.md (Storefront color contract).
Triển khai Phase 3:
- Code: `VoucherProgressMeter.vue`, `SmartCartItemCard.vue`, `SmartComboCard.vue`, tích hợp vào `CartPage.vue`, `CartListContent.vue`, `GroupOrderPage.vue`, `PartnerVoucherChooser.vue`.
- Test mở rộng: thêm nhóm test Cards vào `apps/storefront/tests/e2e/smart-components.spec.ts` (optimistic preview + rollback `409`, mini-cart `44×44px` & chặn double-click, undo toast 8s, combo V1/V3 không lộ text danh sách món con, `scrollWidth <= innerWidth + 1`).
Ràng buộc: không sửa Locked Contracts; giữ selector `.gs-own-member .cart25-row`; nâng `.qty-box-sm` của `CartListContent.vue` lên `QuantitySelector` 44px; 0 raw color literals; không commit/push.
Gate 3 (bắt buộc PASS):
1. `npm run typecheck -w @dopmart/storefront`
2. `npm run test -w @dopmart/storefront`
3. `node qa/storefront-color-tokens.mjs --self-test` + kiểm tra `git diff` 0 raw color mới
4. `npm run build -w @dopmart/storefront`
5. `Push-Location apps/storefront; npx playwright test tests/e2e/smart-components.spec.ts tests/e2e/group-checkout-v1-workspace.spec.ts tests/e2e/v1-pro-max-wave45.spec.ts --reporter=list; Pop-Location`
Chỉ báo: danh sách file + PASS/FAIL từng mục Gate 3 + blocker (nếu có). Không in lại code.
```

### Prompt Phase 4 — Final Verification Gate & Graphify Sync
```text
DOP Mart Storefront (Windows, PowerShell 5.1 — không dùng `&&`/`||`, dùng `;` và kiểm tra `$LASTEXITCODE`).
Phase 1, 2, 3 đã hoàn tất và PASS Gate 1–3.
Chỉ đọc: @docs/SMART_COMPONENTS_BLUEPRINT.md (mục 1.1 & ma trận Gate) + @AGENTS.md (Storefront color contract + Graphify).
Không viết dồn test mới trừ khi phát hiện thiếu case trong ma trận Gate.
Chạy full Final Gate:
1. `npm run typecheck -w @dopmart/storefront`
2. `npm run test -w @dopmart/storefront`
3. `node qa/storefront-color-tokens.mjs --self-test` + kiểm tra 0 raw color mới trong `git diff`
4. `npm run build -w @dopmart/storefront`
5. `Push-Location apps/storefront; npx playwright test tests/e2e/smart-components.spec.ts tests/e2e/v1-partner-voucher-wallet.spec.ts tests/e2e/auth-v1-reliability.spec.ts tests/e2e/account-v1-reliability.spec.ts tests/e2e/group-checkout-v1-workspace.spec.ts tests/e2e/v1-pro-max-wave45.spec.ts --reporter=list; Pop-Location`
6. `$py = (Get-Content graphify-out/.graphify_python).Trim(); & $py -m graphify update .; npm run graphify:sync-check`
Không sửa code nếu không lỗi; không commit/push. Dừng báo rõ nếu gặp lỗi ngoài phạm vi hoặc xung đột Locked Contract.
Chỉ xuất bảng: `Mục kiểm tra | PASS/FAIL | Ghi chú ngắn`. Không in lại code.
```
