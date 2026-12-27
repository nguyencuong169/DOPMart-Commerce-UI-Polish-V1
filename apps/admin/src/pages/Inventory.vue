<script setup lang="ts">
import { watch, watchEffect, ref, onMounted, onUnmounted, computed, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { moduleActionTrigger, provideHeaderActions } from '../composables/useHeaderActions';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { vietnamPeriod, type PeriodKey } from '../composables/periodFilter';
import { adminRequest, AdminRequestError, staff } from '../auth';
import { useAdmin } from '../store';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosAlertBar from '../components/common/PosAlertBar.vue';
import PosPagination from '../components/common/PosPagination.vue';
import { adjustmentOperationId, readPendingStockAdjustment, type PendingStockAdjustment } from '../utils/inventoryAdjustment';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import type { AdminProduct } from '../domain';
import { matchesAdminSearch } from '../utils/adminSearch';
import { stockSignals } from '../utils/stockSignals';

const s = useAdmin();
const route = useRoute();
const router = useRouter();
const searchQuery = useAdminHeaderSearch();
const quickPeriod = ref<PeriodKey | 'all'>('month');
const inventoryTabs = [
  { key: 'stock', label: 'Tồn hiện tại' },
  { key: 'history', label: 'Lịch sử nhập/xuất' },
] as const;
type InventoryTab = (typeof inventoryTabs)[number]['key'];
const activeTab = ref<InventoryTab>('stock');
const tabList = ref<HTMLDivElement | null>(null);
const id = ref('');
const reorderOnly = computed(() => route.query.focus === 'reorder');
const focusedSku = computed(() => typeof route.query.sku === 'string' ? route.query.sku.trim() : '');
watch(() => route.fullPath, () => {
  if (reorderOnly.value || focusedSku.value) activeTab.value = 'stock';
});
function setStockScope(reorder: boolean, sku?: string) {
  void router.replace({ query: { ...route.query, focus: reorder ? 'reorder' : undefined, sku } });
}
const dateLabel = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

function selectTab(tab: InventoryTab) {
  activeTab.value = tab;
}

async function handleTabKey(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const first = inventoryTabs[0].key;
  const last = inventoryTabs[inventoryTabs.length - 1].key;
  const target = event.key === 'Home' ? first : event.key === 'End' ? last : activeTab.value === first ? last : first;
  selectTab(target);
  await nextTick();
  tabList.value?.querySelector<HTMLButtonElement>('#inventory-tab-' + target)?.focus();
}

function inventoryUnit(p: AdminProduct | undefined) {
  return p?.units?.find((unit) => unit.multiplier === 1)?.name?.trim() || p?.baseUnit?.trim() || p?.unit?.trim() || 'đơn vị';
}

type Movement = { id:string; productId:string; delta:number; reason:string; staffId:string | null; createdAt:string };
type MovementPage = { rows:Movement[]; total:number; page:number; pageSize:number; totalPages:number };
const movementPage = ref<MovementPage | null>(null);
const historySearch = computed(() => searchQuery.value.trim().slice(0,200));
const historyScope = computed(() => new URLSearchParams({
  q: historySearch.value,
  period: quickPeriod.value,
}).toString());
const loadedHistoryScope = ref('');
let historyRequest = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
const movements = computed(() => loadedHistoryScope.value === historyScope.value ? movementPage.value?.rows ?? [] : []);
const historyVisiblePage = computed(() => loadedHistoryScope.value === historyScope.value ? movementPage.value : null);
const historyHeading = ref<HTMLElement | null>(null);
const productsById = computed(() => new Map(s.products.map((p) => [p.id, p])));
const selectedProduct = computed(() => productsById.value.get(id.value));
function stockPriority(stock: ReturnType<typeof stockSignals>) {
  if (stock.saleState === 'unavailable') return 0;
  if (stock.needsRestock) return 1;
  return stock.active ? 2 : 3;
}
const searchableStock = computed(() => {
  const sku = focusedSku.value.toLowerCase();
  return s.products
    .filter(p => !sku || p.id.toLowerCase() === sku || p.sku?.toLowerCase() === sku)
    .filter(p => matchesAdminSearch(searchQuery.value, p.id, p.sku, p.name, p.category, inventoryUnit(p)))
    .map(product => ({ product, stock: stockSignals(product) }));
});
const reorderCount = computed(() => searchableStock.value.filter(({ stock }) => stock.needsRestock).length);
const filteredProducts = computed(() =>
  searchableStock.value
    .filter(({ stock }) => !reorderOnly.value || stock.needsRestock)
    .sort((a, b) => stockPriority(a.stock) - stockPriority(b.stock) || b.stock.shortage - a.stock.shortage),
);
const emptyStockMessage = computed(() => {
  if (!s.products.length) return 'Chưa có sản phẩm trong kho.';
  if (searchQuery.value.trim() || focusedSku.value) return 'Không có sản phẩm phù hợp với bộ lọc.';
  return 'Không có SKU đang bán cần nhập thêm.';
});
const adjustmentQuery = ref('');
const adjustmentOptions = computed(() => s.products.filter(
  p => p.id === id.value || matchesAdminSearch(adjustmentQuery.value, p.id, p.sku, p.name),
));
const receiptCreateRoute = computed(() => ({ path: '/receipts', query: { create: '1', sku: selectedProduct.value?.id } }));
const filteredMovements = computed(() => movements.value.map(m => {
  const product = productsById.value.get(m.productId);
  const date = new Date(m.createdAt);
  return { ...m, product, time: Number.isFinite(+date) ? dateLabel.format(date) : '—' };
}));
const emptyHistoryMessage = computed(() => historySearch.value.trim() ? 'Không có giao dịch khớp với bộ lọc.'
  : quickPeriod.value === 'all' ? 'Chưa có giao dịch nhập/xuất.' : 'Không có giao dịch trong thời gian đã chọn.');
const historyRange = computed(() => {
  const page = historyVisiblePage.value;
  if (!page || !page.total) return '0 giao dịch';
  const first = (page.page - 1) * page.pageSize + 1;
  const last = first + page.rows.length - 1;
  return `${first === last ? first : first + '–' + last} / ${page.total} giao dịch`;
});
const stockError = ref('');
const stockBusy = ref(false);
const historyError = ref('');
const historyBusy = ref(false);
const applying = ref(false);
const adjustModalOpen = ref(false);
const adjustError = ref('');
const statusMessage = ref('');

const pending = ref<PendingStockAdjustment | null>(null);
const pendingStorageKey = computed(() => staff.value ? 'dopmart.inventory-pending:' + staff.value.id : '');
function restorePending() {
  if (!pendingStorageKey.value) return;
  try { pending.value = readPendingStockAdjustment(sessionStorage.getItem(pendingStorageKey.value)); }
  catch { /* If the store cannot be written, apply does not send a stock mutation. */ }
}
function persistPending(attempt: PendingStockAdjustment) {
  if (!pendingStorageKey.value) throw new Error('Không xác định được phiên làm việc.');
  sessionStorage.setItem(pendingStorageKey.value, JSON.stringify(attempt));
  pending.value = attempt;
}
function clearPending() {
  pending.value = null;
  try { if (pendingStorageKey.value) sessionStorage.removeItem(pendingStorageKey.value); }
  catch { /* An old key, if retained, can only replay the same ledger operation. */ }
}

async function history(page = historyVisiblePage.value?.page ?? 1) {
  clearTimeout(searchTimer);
  const request = ++historyRequest;
  const scope = historyScope.value;
  const params = new URLSearchParams(scope);
  params.delete('period');
  if (quickPeriod.value !== 'all') {
    const { from, to } = vietnamPeriod(quickPeriod.value);
    params.set('from', from);
    params.set('to', to);
  }
  params.set('page', String(page));
  historyBusy.value = true;
  historyError.value = '';
  try {
    const result = await adminRequest<MovementPage>('/inventory/movements/worklist?' + params);
    if (request === historyRequest && historyScope.value === scope) {
      loadedHistoryScope.value = scope;
      movementPage.value = result;
    }
  } catch {
    if (request === historyRequest) historyError.value = 'Không tải được lịch sử nhập xuất. Kiểm tra kết nối và nhấn Làm mới.';
  } finally {
    if (request === historyRequest) historyBusy.value = false;
  }
}
watch(historyScope, () => {
  historyRequest++;
  clearTimeout(searchTimer);
  loadedHistoryScope.value = '';
  historyError.value = '';
  historyBusy.value = activeTab.value === 'history';
  if (activeTab.value === 'history') searchTimer = setTimeout(() => { void history(1); }, 180);
});
watch(activeTab, tab => {
  if (tab === 'history' && !historyVisiblePage.value && !historyBusy.value) void history(1);
});
async function changeHistoryPage(page: number) {
  if (historyBusy.value) return;
  await history(page);
  await nextTick();
  historyHeading.value?.focus();
}
async function loadStock() {
  if (stockBusy.value) return;
  stockBusy.value = true;
  stockError.value = '';
  try {
    await s.load();
  } catch {
    stockError.value = 'Không tải được dữ liệu kho. Vui lòng thử làm mới.';
  } finally {
    stockBusy.value = false;
  }
}
async function refreshInventory() {
  await Promise.all([loadStock(), history()]);
}
onMounted(() => { restorePending(); void refreshInventory(); });
onUnmounted(() => { historyRequest++; clearTimeout(searchTimer); });
const delta = ref<number | ''>('');
const reason = ref('');
const savingDelta = computed(() => typeof delta.value === 'number' && Number.isSafeInteger(delta.value) && delta.value !== 0
  ? delta.value : null);
const adjustmentPreview = computed(() => {
  const product = selectedProduct.value;
  if (!product || savingDelta.value === null) return null;
  const { physical: before, reserved: held } = stockSignals(product);
  const physical = before + savingDelta.value;
  return { physical, available: physical - held, held };
});
const adjustmentValidation = computed(() => {
  if (!selectedProduct.value || savingDelta.value === null) return '';
  if (Math.abs(savingDelta.value) > 1_000_000 || (adjustmentPreview.value?.physical ?? 0) > 2_147_483_647) {
    return 'Số lượng vượt giới hạn điều chỉnh.';
  }
  if ((adjustmentPreview.value?.available ?? 0) < 0) {
    return 'Không thể giảm tồn vật lý xuống thấp hơn số lượng đang giữ cho đơn hàng.';
  }
  return '';
});
const canApply = computed(() => !!pending.value || (!stockError.value && !stockBusy.value && !adjustmentValidation.value &&
  !!adjustmentPreview.value && !!reason.value.trim()));
const reconcileTrigger = ref<HTMLButtonElement | null>(null);
let adjustTrigger: HTMLElement | null = null;
function openAdjustModal() {
  adjustTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  adjustError.value = '';
  const inFocus = filteredProducts.value.length === 1 && focusedSku.value ? filteredProducts.value[0].product : undefined;
  if (pending.value) {
    id.value = pending.value.productId;
    delta.value = pending.value.delta;
    reason.value = pending.value.reason;
  } else if (inFocus) id.value = inFocus.id;
  adjustModalOpen.value = true;
}
function closeAdjustModal() {
  if (applying.value) return;
  adjustModalOpen.value = false;
  adjustError.value = '';
  adjustmentQuery.value = '';
  id.value = '';
  delta.value = '';
  reason.value = '';
  const previous = adjustTrigger;
  adjustTrigger = null;
  void nextTick(async () => {
    await nextTick();
    if (route.path !== '/inventory' || adjustModalOpen.value) return;
    (previous?.isConnected && previous !== document.body ? previous :
      reconcileTrigger.value ?? moduleActionTrigger('adjust-inventory'))?.focus({ preventScroll: true });
  });
}
async function apply() {
  if (applying.value || !canApply.value) return;
  let attempt = pending.value;
  const p = selectedProduct.value;
  if (!attempt) {
    if (!p || savingDelta.value === null) return;
    const stock = stockSignals(p);
    try {
      attempt = {
        productId: p.id, operationId: adjustmentOperationId(), delta: savingDelta.value, reason: reason.value.trim(),
        expected: { quantity: stock.physical, reservedQuantity: stock.reserved },
      };
      persistPending(attempt);
    } catch {
      adjustError.value = 'Trình duyệt chưa lưu được mã điều chỉnh. Chưa gửi yêu cầu cập nhật tồn kho.';
      return;
    }
  }

  adjustError.value = '';
  statusMessage.value = '';
  applying.value = true;
  try {
    const { productId, ...payload } = attempt;
    await adminRequest('/inventory/' + encodeURIComponent(productId) + '/movements', 'POST', payload);
    clearPending();
    statusMessage.value = `Đã xác nhận điều chỉnh tồn kho cho ${p?.name ?? productId}.`;
    applying.value = false;
    closeAdjustModal();
    await refreshInventory();
  } catch (error) {
    if (error instanceof AdminRequestError && error.code === 'ADJUSTMENT_KEY_CONFLICT') {
      clearPending();
      adjustError.value = 'Mã này đã gắn với một điều chỉnh khác. Hãy kiểm tra lịch sử và tồn kho trước khi tạo thao tác mới.';
    } else if (error instanceof AdminRequestError && (error.code === 'INVENTORY_CHANGED' || error.status === 400 || error.status === 404)) {
      clearPending();
      adjustError.value = 'Chưa ghi điều chỉnh. Tồn kho, lượng giữ hoặc SKU đã thay đổi; hãy xem lại trước khi thao tác mới.';
    } else {
      // An error after commit cannot justify applying the same delta on top of the new count.
      // Keep this exact operation across close/reload, and submit it only on explicit retry.
      adjustError.value = 'Chưa xác nhận được kết quả. Thử lại cùng mã điều chỉnh, hệ thống không ghi sổ hai lần.';
    }
    await loadStock();
  } finally {
    applying.value = false;
  }
}
const shellActions = provideHeaderActions();
watchEffect(() =>
  shellActions.setActions([
    {
      type: 'button',
      label: stockBusy.value || historyBusy.value ? 'Đang tải…' : '↻ Làm mới',
      variant: 'filter',
      disabled: stockBusy.value || historyBusy.value || applying.value,
      onClick: () => {
        void refreshInventory();
      },
    },
    ...(!pending.value ? [{
      type: 'module' as const,
      id: 'adjust-inventory',
      label: 'Điều chỉnh tồn kho',
      primary: true,
      disabled: applying.value || stockBusy.value || !!stockError.value || !s.products.length,
      onClick: openAdjustModal,
    }] : []),
  ]),
);
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-inventory-page">
    <PosAlertBar v-if="pending" tone="amber" role="status"
      message="Có điều chỉnh chưa xác nhận. Đối chiếu trước khi tạo thao tác mới.">
      <template #actions>
        <button ref="reconcileTrigger" type="button" class="pos-btn pos-btn--amber" :disabled="applying" @click="openAdjustModal">Đối chiếu điều chỉnh</button>
      </template>
    </PosAlertBar>
    <div ref="tabList" class="inventory-tabs" role="tablist" aria-label="Dữ liệu tồn kho">
      <button
        v-for="tab in inventoryTabs"
        :id="'inventory-tab-' + tab.key"
        :key="tab.key"
        type="button"
        role="tab"
        class="inventory-tab"
        :aria-selected="activeTab === tab.key"
        :aria-controls="'inventory-panel-' + tab.key"
        :tabindex="activeTab === tab.key ? 0 : -1"
        @click="selectTab(tab.key)"
        @keydown="handleTabKey"
      >{{ tab.label }}</button>
    </div>

    <p v-if="statusMessage" class="pos-inline-status" role="status">{{ statusMessage }}</p>

    <section
      v-show="activeTab === 'stock'"
      id="inventory-panel-stock"
      class="receipt-ticket pos-data-panel"
      role="tabpanel"
      aria-labelledby="inventory-tab-stock"
      tabindex="0"
      :aria-busy="stockBusy"
    >
      <div class="panel-head">
        <div>
          <h2>Tồn kho hiện tại</h2>
          <p>Khả dụng để bán đã trừ hàng đang giữ. Cần nhập dựa trên tồn vật lý.</p>
        </div>
        <div class="inventory-head-actions">
          <span class="tag-pos tag-pos--sky" aria-live="polite">{{ filteredProducts.length }} / {{ s.products.length }} SKU</span>
          <RouterLink class="pos-btn pos-btn--ghost" to="/receipts">Phiếu nhập kho</RouterLink>
        </div>
      </div>
      <div class="inventory-stock-filters" role="group" aria-label="Lọc theo mức tồn">
        <button type="button" class="pos-btn pos-btn--ghost" :aria-pressed="!reorderOnly" @click="setStockScope(false)">
          Tất cả SKU
        </button>
        <button type="button" class="pos-btn pos-btn--ghost" :aria-pressed="reorderOnly" @click="setStockScope(true, focusedSku || undefined)">
          Cần nhập <span class="mono">({{ reorderCount }})</span>
        </button>
        <button v-if="focusedSku" type="button" class="pos-btn pos-btn--ghost" @click="setStockScope(reorderOnly)">
          Bỏ lọc mã {{ focusedSku }}
        </button>
      </div>
      <PosError :message="stockError" tone="coral" />
      <PosSkeleton v-if="stockBusy && !s.products.length" :lines="2" :blocks="1" />
      <template v-else-if="!stockError || s.products.length">
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Sản phẩm</th>
              <th>Tồn vật lý</th>
              <th>Đang giữ</th>
              <th>Khả dụng</th>
              <th>Định mức</th>
              <th>Tình trạng kho</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ product: p, stock } in filteredProducts" :key="p.id">
              <td>
                <strong>{{ p.name }}</strong>
                <small class="inventory-product-unit">{{ p.sku || p.id }} · {{ inventoryUnit(p) }}</small>
              </td>
              <td class="mono">{{ stock.physical }}</td>
              <td class="mono">{{ stock.reserved }}</td>
              <td class="mono inventory-available">{{ stock.available }}</td>
              <td class="mono">{{ stock.target }}</td>
              <td>
                <div class="inventory-stock-status">
                  <span class="tag-pos" :class="'tag-pos--' + stock.saleTone">{{ stock.saleLabel }}</span>
                  <span v-if="stock.needsRestock" class="tag-pos tag-pos--amber">Cần nhập</span>
                </div>
              </td>
            </tr>
            <tr v-if="filteredProducts.length === 0">
              <td colspan="6" class="pos-empty-cell">{{ emptyStockMessage }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Tồn kho hiện tại">
        <div v-if="filteredProducts.length === 0" class="pos-mobile-empty">{{ emptyStockMessage }}</div>
        <div
          v-for="{ product: p, stock } in filteredProducts"
          :key="`m-stock-${p.id}`"
          class="pos-mobile-card"
          :class="stock.saleState === 'unavailable' ? 'pos-mobile-card--coral' : stock.needsRestock ? 'pos-mobile-card--amber' : ''"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="pos-mobile-card-title">{{ p.name }}</div>
              <div class="pos-mobile-card-sub">{{ p.sku || p.id }} · {{ inventoryUnit(p) }}</div>
            </div>
            <div class="inventory-stock-status">
              <span class="tag-pos" :class="'tag-pos--' + stock.saleTone">{{ stock.saleLabel }}</span>
              <span v-if="stock.needsRestock" class="tag-pos tag-pos--amber">Cần nhập</span>
            </div>
          </div>
          <div class="pos-mobile-card-meta inventory-quantity-grid">
            <div class="pos-mobile-card-kv">
              <span>Tồn vật lý</span>
              <b class="mono">{{ stock.physical }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Đang giữ</span>
              <b class="mono">{{ stock.reserved }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Khả dụng</span>
              <b class="mono">{{ stock.available }}</b>
            </div>
          </div>
          <small class="inventory-product-unit">Định mức: {{ stock.target }}</small>
        </div>
      </div>
      </template>
    </section>

    <section
      v-show="activeTab === 'history'"
      id="inventory-panel-history"
      class="receipt-ticket pos-data-panel"
      role="tabpanel"
      aria-labelledby="inventory-tab-history"
      tabindex="0"
      :aria-busy="historyBusy"
    >
      <div class="panel-head">
        <div>
          <h2 ref="historyHeading" tabindex="-1">Lịch sử nhập/xuất</h2>
          <p aria-live="polite">{{ historyBusy ? 'Đang tải…' : historyError ? (historyVisiblePage ? historyRange + ' · Dữ liệu cũ' : 'Chưa có dữ liệu') : historyRange }}</p>
        </div>
        <label class="inventory-period-filter">
          <span>Thời gian</span>
          <select v-model="quickPeriod" class="pos-filter-select">
            <option value="today">Hôm nay</option>
            <option value="week">7 ngày</option>
            <option value="month">Tháng này</option>
            <option value="all">Tất cả thời gian</option>
          </select>
        </label>
      </div>
      <PosError :message="historyError" tone="coral" />
      <PosPagination v-if="historyVisiblePage && historyVisiblePage.totalPages > 1" :page="historyVisiblePage.page"
        :total-pages="historyVisiblePage.totalPages" label="Phân trang lịch sử tồn kho" @update:page="changeHistoryPage" />
      <PosSkeleton v-if="historyBusy && !movements.length" :lines="2" :blocks="1" />
      <template v-else-if="!historyError || movements.length">
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Sản phẩm</th>
              <th>Biến động</th>
              <th>Lý do</th>
              <th>Nhân viên</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in filteredMovements" :key="m.id">
              <td class="mono"><time :datetime="m.createdAt">{{ m.time }}</time></td>
              <td>
                {{ m.product?.name || m.productId }}
                <small v-if="m.product" class="inventory-product-unit">{{ m.productId }} · {{ inventoryUnit(m.product) }}</small>
              </td>
              <td class="mono" :class="m.delta > 0 ? 'pos-stock-in' : 'pos-stock-out'">
                {{ m.delta > 0 ? '+' : '' }}{{ m.delta }}
              </td>
              <td>{{ m.reason }}</td>
              <td>{{ m.staffId }}</td>
            </tr>
            <tr v-if="filteredMovements.length === 0">
              <td colspan="5" class="pos-empty-cell">{{ emptyHistoryMessage }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Lịch sử nhập/xuất">
        <div v-if="filteredMovements.length === 0" class="pos-mobile-empty">{{ emptyHistoryMessage }}</div>
        <div
          v-for="m in filteredMovements"
          :key="`m-mov-${m.id}`"
          class="pos-mobile-card"
          :class="m.delta > 0 ? '' : 'pos-mobile-card--coral'"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="pos-mobile-card-title">{{ m.product?.name || m.productId }}</div>
              <div class="pos-mobile-card-sub mono"><time :datetime="m.createdAt">{{ m.time }}</time></div>
            </div>
            <span class="tag-pos mono" :class="m.delta > 0 ? 'tag-pos--neon' : 'tag-pos--coral'">
              {{ m.delta > 0 ? '+' : '' }}{{ m.delta }} <template v-if="m.product">{{ inventoryUnit(m.product) }}</template>
            </span>
          </div>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Lý do</span>
              <b>{{ m.reason || '—' }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Nhân viên</span>
              <b class="mono">{{ m.staffId || '—' }}</b>
            </div>
          </div>
        </div>
      </div>
      </template>
    </section>

    <PosModalSheet
      :is-open="adjustModalOpen"
      title="Điều chỉnh tồn kho"
      width="520px"
      tone="amber"
      :footer-actions="false"
      :busy="applying"
      @update:is-open="adjustModalOpen = $event"
      @cancel="closeAdjustModal"
    >
      <p class="inv-modal-sub">Dùng cho kiểm kê hoặc sửa sai số tồn. Số dương để tăng, số âm để giảm.</p>
      <p class="inv-modal-sub inv-modal-tip">
        Nhập hàng có giá vốn?
        <RouterLink :to="receiptCreateRoute" class="pos-btn pos-btn--ghost">Lập phiếu nhập</RouterLink>
      </p>
      <PosAlertBar v-if="pending" tone="amber" role="status"
        :message="adjustError || 'Đối chiếu thao tác trước. Thử lại không tạo lần điều chỉnh thứ hai.'" />
      <PosError v-else :message="adjustError || stockError" tone="coral" />
      <form id="inventory-adjust-form" class="pos-admin-form inv-modal-form" @submit.prevent="apply" :aria-busy="applying">
        <label class="pos-admin-field">
          <span>Tìm sản phẩm</span>
          <input v-model="adjustmentQuery" class="pos-search" type="search" placeholder="Tên sản phẩm hoặc mã SKU" :disabled="applying || !!pending" />
        </label>
        <label class="pos-admin-field">
          <span>Sản phẩm</span>
          <select v-model="id" class="pos-filter-select" required :disabled="applying || !!pending || !adjustmentOptions.length">
            <option value="">{{ adjustmentOptions.length ? 'Chọn sản phẩm' : 'Không thấy sản phẩm phù hợp' }}</option>
            <option v-for="p in adjustmentOptions" :key="p.id" :value="p.id">
              {{ p.name }} · {{ p.sku || p.id }} · {{ inventoryUnit(p) }}
            </option>
          </select>
        </label>
        <label class="pos-admin-field">
          <span>Số lượng điều chỉnh<template v-if="selectedProduct"> · {{ inventoryUnit(selectedProduct) }}</template></span>
          <input v-model.number="delta" class="pos-search" type="number" inputmode="decimal" step="1" min="-1000000" max="1000000" required :disabled="applying || !!pending" placeholder="Ví dụ: −2" />
        </label>
        <label class="pos-admin-field">
          <span>Lý do điều chỉnh</span>
          <input v-model="reason" class="pos-search" required maxlength="500" placeholder="Ví dụ: Kiểm kê thực tế ca sáng" :disabled="applying || !!pending" />
        </label>
        <div v-if="!pending && adjustmentPreview && selectedProduct" class="inv-adjust-preview" aria-live="polite">
          <strong>Trước → Sau <small>({{ inventoryUnit(selectedProduct) }})</small></strong>
          <p>Tồn vật lý: <b>{{ stockSignals(selectedProduct).physical }} → {{ adjustmentPreview.physical }}</b></p>
          <p>Khả dụng: <b>{{ stockSignals(selectedProduct).available }} → {{ adjustmentPreview.available }}</b> · Đang giữ: {{ adjustmentPreview.held }}</p>
          <p v-if="reason.trim()">Lý do: {{ reason.trim() }}</p>
          <p v-if="savingDelta !== null && savingDelta > 0" class="inv-cost-warning">
            Tăng thủ công sẽ đánh dấu SKU thiếu giá vốn.
          </p>
        </div>
        <PosError v-if="!pending" :message="adjustmentValidation" tone="coral" />
      </form>
      <template #footer>
        <PosButton :disabled="applying" @click="closeAdjustModal">{{ pending ? 'Đóng' : 'Hủy' }}</PosButton>
        <PosButton tone="amber" type="submit" form="inventory-adjust-form" :loading="applying" :disabled="!canApply">
          {{ applying ? 'Đang cập nhật…' : pending ? 'Thử lại cùng điều chỉnh' : 'Cập nhật tồn kho' }}
        </PosButton>
      </template>
    </PosModalSheet>
  </div>
</template>

<style scoped>
.inventory-tabs {
  display: flex;
  align-self: flex-start;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--line-crisp);
  background: var(--surface-pos);
}
.inventory-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 6px 14px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-sub);
  font-weight: 700;
  font-size: var(--fs-sm);
  line-height: 1.3;
}
.inventory-tab:hover { background: var(--surface-elev); color: var(--text-ink); }
.inventory-tab[aria-selected='true'] {
  background: var(--neon-soft);
  border-color: var(--line-neon-border);
  color: var(--neon);
}
.inventory-tab:focus-visible, [role='tabpanel']:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}
.inventory-head-actions {
  display: flex;
  align-items: center;
  gap: 4px 12px;
  flex-wrap: wrap;
}
.inventory-stock-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-inline: 14px;
  margin-block-end: 12px;
}
.inventory-stock-filters .pos-btn[aria-pressed='true'] {
  color: var(--neon);
  background: var(--neon-soft);
  border-color: var(--line-neon-border);
}
.inventory-product-unit {
  display: block;
  margin-top: 4px;
  color: var(--text-dim);
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
}
.inventory-period-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
}
.inventory-period-filter select { width: auto; }
.inventory-period-filter select:focus-visible { outline: 2px solid var(--neon); outline-offset: 2px; }
.inventory-available { font-weight: 700; }
.inventory-stock-status {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
}
.pos-mobile-card-head .inventory-stock-status { justify-content: flex-end; }
.pos-inventory-page .inventory-quantity-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px 8px;
}
.inventory-quantity-grid .pos-mobile-card-kv {
  display: grid;
  gap: 2px;
}
@media (max-width: 640px) {
  .inventory-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-self: stretch;
  }
  .inventory-tab { min-height: 44px; padding-inline: 6px; }
  .inventory-head-actions { width: 100%; justify-content: space-between; }
  .inventory-head-actions .pos-btn, .inventory-stock-filters .pos-btn { min-height: 44px; }
  .inventory-period-filter { width: 100%; }
  .inventory-period-filter select { flex: 1; min-height: 44px; }
}
.inv-modal-sub {
  margin: 0 0 12px;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.inv-modal-tip {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
}
.inv-modal-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.inv-modal-form .pos-admin-field {
  display: grid;
  gap: 5px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  min-width: 0;
}
.inv-modal-form .pos-search { min-height: 40px; padding-inline: 10px; }
.inv-modal-form .pos-filter-select { min-height: 40px; }
.inv-modal-form :is(input, select):focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}
.inv-adjust-preview {
  display: grid;
  gap: 2px;
  padding: 10px 12px;
  border: 1px dashed var(--line-crisp);
  border-radius: 8px;
  color: var(--text-ink);
  background: var(--surface-elev);
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
}
.inv-adjust-preview p { margin: 0; }
.inv-cost-warning { color: var(--amber); }
@media (max-width: 860px) {
  .inv-modal-tip .pos-btn { min-height: 44px; }
  .inv-modal-form input, .inv-modal-form select { min-height: 44px; font-size: 16px; }
}
.pos-error {
  background: rgba(255, 107, 87, 0.11);
  border-left: 4px solid var(--coral);
  border-radius: 8px;
  padding: 11px 14px;
  color: var(--coral);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  font-weight: 700;
  margin: 0 0 14px;
}
.pos-skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 0;
}
.skeleton-line {
  height: 10px;
  border-radius: 5px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
.skeleton-block {
  border-radius: 10px;
  background: var(--surface-elev);
  border: 1px dashed var(--line-bright);
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}
</style>

