<script setup lang="ts">
import { watchEffect, ref, onMounted, computed, nextTick } from 'vue';
import { provideHeaderActions } from '../composables/useHeaderActions';
import { useAdminHeaderSearch } from '../composables/useAdminHeaderSearch';
import { inPeriod, type PeriodKey } from '../composables/periodFilter';
import { adminRequest } from '../auth';
import { useAdmin } from '../store';
import PosError from '../components/common/PosError.vue';
import PosModalSheet from '../components/common/PosModalSheet.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import type { AdminProduct } from '../domain';
import { matchesAdminSearch } from '../utils/adminSearch';

const s = useAdmin();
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

const movements = ref<{
  id: string;
  productId: string;
  delta: number;
  reason: string;
  staffId: string;
  createdAt: string;
}[]>([]);
const productsById = computed(() => new Map(s.products.map((p) => [p.id, p])));
const selectedProduct = computed(() => productsById.value.get(id.value));
const filteredProducts = computed(() =>
  s.products.filter((p) => matchesAdminSearch(searchQuery.value, p.id, p.sku, p.name, p.category, inventoryUnit(p))),
);
const filteredMovements = computed(() =>
  movements.value.flatMap((m) => {
    const product = productsById.value.get(m.productId);
    const period = quickPeriod.value;
    if (period !== 'all' && !inPeriod(m.createdAt, period)) return [];
    const date = new Date(m.createdAt);
    const time = Number.isFinite(+date) ? dateLabel.format(date) : '—';
    if (!matchesAdminSearch(searchQuery.value, m.productId, product?.name, m.reason, m.staffId, m.delta, time)) return [];
    return [{ ...m, product, time }];
  }),
);
const emptyHistoryMessage = computed(() => {
  if (!movements.value.length) return 'Chưa có giao dịch nhập/xuất.';
  if (searchQuery.value.trim()) return 'Không có giao dịch khớp với bộ lọc.';
  return 'Không có giao dịch trong thời gian đã chọn.';
});
const stockError = ref('');
const stockBusy = ref(false);
const historyError = ref('');
const historyBusy = ref(false);
const applying = ref(false);
const adjustModalOpen = ref(false);
const adjustError = ref('');
const statusMessage = ref('');

async function history() {
  if (historyBusy.value) return;
  historyBusy.value = true;
  historyError.value = '';
  try {
    movements.value = await adminRequest('/inventory/movements');
  } catch (e) {
    historyError.value = 'Không tải được lịch sử nhập xuất. Kiểm tra kết nối và nhấn Làm mới.';
  } finally {
    historyBusy.value = false;
  }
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
onMounted(refreshInventory);
const delta = ref(0);
const reason = ref('');

function openAdjustModal() {
  adjustError.value = '';
  adjustModalOpen.value = true;
}
function closeAdjustModal() {
  if (applying.value) return;
  adjustModalOpen.value = false;
  adjustError.value = '';
  id.value = '';
  delta.value = 0;
  reason.value = '';
}
async function apply() {
  if (applying.value) return;
  adjustError.value = '';
  const p = s.products.find((p) => p.id === id.value);
  if (!p || !Number.isSafeInteger(delta.value) || delta.value === 0 || p.stock + delta.value < 0) {
    adjustError.value = 'Số lượng hoặc sản phẩm không hợp lệ';
    return;
  }
  applying.value = true;
  try {
    await s.adjust(p.id, delta.value, reason.value);
    statusMessage.value = `Đã cập nhật tồn kho cho "${p.name}".`;
    adjustModalOpen.value = false;
    id.value = '';
    delta.value = 0;
    reason.value = '';
    await history();
  } catch (e) {
    adjustError.value = `Cập nhật tồn kho "${p.name}" thất bại. Thử lại hoặc kiểm tra kết nối.`;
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
    {
      type: 'button',
      label: '+ Điều chỉnh tồn kho',
      variant: 'primary',
      disabled: applying.value,
      onClick: openAdjustModal,
    },
  ]),
);
</script>
<template>
  <div class="pos-workspace pos-simple-page pos-inventory-page">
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
          <p>Số lượng tính theo đơn vị kho của từng SKU.</p>
        </div>
        <div class="inventory-head-actions">
          <span class="tag-pos tag-pos--sky" aria-live="polite">{{ filteredProducts.length }} / {{ s.products.length }} SKU</span>
          <RouterLink class="inventory-receipt-link" to="/receipts">Phiếu nhập kho →</RouterLink>
        </div>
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
              <th>Cảnh báo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filteredProducts" :key="p.id">
              <td>
                <strong>{{ p.name }}</strong>
                <small class="inventory-product-unit">{{ p.sku || p.id }} · {{ inventoryUnit(p) }}</small>
              </td>
              <td class="mono">{{ p.stock }}</td>
              <td class="mono">{{ p.reservedQuantity ?? 0 }}</td>
              <td class="mono inventory-available">{{ p.availableStock ?? p.stock }}</td>
              <td class="mono">{{ p.target }}</td>
              <td>
                <span
                  class="tag-pos"
                  :class="p.stock === 0 ? 'tag-pos--coral' : p.stock < p.target ? 'tag-pos--amber' : 'tag-pos--neon'"
                >
                  {{ p.stock === 0 ? 'Hết hàng' : p.stock < p.target ? 'Tồn thấp' : 'Bình thường' }}
                </span>
              </td>
            </tr>
            <tr v-if="filteredProducts.length === 0">
              <td colspan="6" class="pos-empty-cell">{{ searchQuery.trim() ? 'Không có sản phẩm phù hợp.' : 'Chưa có sản phẩm trong kho' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pos-mobile-list" aria-label="Tồn kho hiện tại">
        <div v-if="filteredProducts.length === 0" class="pos-mobile-empty">{{ searchQuery.trim() ? 'Không có sản phẩm phù hợp.' : 'Chưa có sản phẩm trong kho' }}</div>
        <div
          v-for="p in filteredProducts"
          :key="`m-stock-${p.id}`"
          class="pos-mobile-card"
          :class="p.stock === 0 ? 'pos-mobile-card--coral' : p.stock < p.target ? 'pos-mobile-card--amber' : ''"
        >
          <div class="pos-mobile-card-head">
            <div>
              <div class="pos-mobile-card-title">{{ p.name }}</div>
              <div class="pos-mobile-card-sub">{{ p.sku || p.id }} · {{ inventoryUnit(p) }}</div>
            </div>
            <span
              class="tag-pos"
              :class="p.stock === 0 ? 'tag-pos--coral' : p.stock < p.target ? 'tag-pos--amber' : 'tag-pos--neon'"
            >
              {{ p.stock === 0 ? 'Hết hàng' : p.stock < p.target ? 'Tồn thấp' : 'Bình thường' }}
            </span>
          </div>
          <div class="pos-mobile-card-meta inventory-quantity-grid">
            <div class="pos-mobile-card-kv">
              <span>Tồn vật lý</span>
              <b class="mono">{{ p.stock }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Đang giữ</span>
              <b class="mono">{{ p.reservedQuantity ?? 0 }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Khả dụng</span>
              <b class="mono">{{ p.availableStock ?? p.stock }}</b>
            </div>
          </div>
          <small class="inventory-product-unit">Định mức: {{ p.target }}</small>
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
          <h2>Lịch sử nhập/xuất</h2>
          <p><span aria-live="polite">{{ filteredMovements.length }} / {{ movements.length }} giao dịch</span> · Tối đa 100 giao dịch gần nhất</p>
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
      <p class="inv-modal-sub">
        Nhập số dương để tăng tồn, số âm để giảm tồn. Tăng tồn thủ công sẽ đánh dấu SKU thiếu giá vốn.
        Dùng Phiếu nhập kho để nhập lô có giá vốn và tự cập nhật giá bán (115%).
      </p>
      <PosError :message="adjustError" tone="coral" />
      <form class="pos-admin-form inv-modal-form" @submit.prevent="apply" :aria-busy="applying">
        <label class="pos-admin-field">
          <span>Sản phẩm</span>
          <select v-model="id" required :disabled="applying">
            <option value="">Chọn sản phẩm</option>
            <option v-for="p in s.products" :key="p.id" :value="p.id">
              {{ p.name }} · {{ p.sku || p.id }} · tồn {{ p.stock }} {{ inventoryUnit(p) }}
            </option>
          </select>
        </label>
        <label class="pos-admin-field">
          <span>Điều chỉnh (+ nhập, − xuất)<template v-if="selectedProduct"> · {{ inventoryUnit(selectedProduct) }}</template></span>
          <input v-model.number="delta" type="number" step="1" required :disabled="applying" />
        </label>
        <label class="pos-admin-field">
          <span>Lý do điều chỉnh</span>
          <input v-model="reason" required placeholder="Ví dụ: Kiểm kê thực tế ca sáng" :disabled="applying" />
        </label>
        <div class="pos-admin-form-actions inv-modal-actions">
          <button type="button" class="pos-btn pos-btn--ghost" :disabled="applying" @click="closeAdjustModal">Hủy</button>
          <button class="pos-btn pos-btn--amber" type="submit" :disabled="applying">
            {{ applying ? 'Đang cập nhật…' : 'Cập nhật tồn kho' }}
          </button>
        </div>
      </form>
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
.inventory-receipt-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  color: var(--neon);
  font-size: var(--fs-xs);
  text-underline-offset: 3px;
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
  .inventory-receipt-link { min-height: 44px; }
  .inventory-period-filter { width: 100%; }
  .inventory-period-filter select { flex: 1; min-height: 44px; }
}
.inv-modal-sub {
  margin: 0 0 12px;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}
.inv-modal-form {
  grid-template-columns: minmax(0, 1fr);
}
.inv-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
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

