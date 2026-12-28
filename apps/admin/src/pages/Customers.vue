<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onUnmounted, watch, watchEffect } from "vue";
import { adminRequest } from "../auth";
import { money } from "../domain";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import PosRightPanel from "../components/common/PosRightPanel.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import PosPagination from "../components/common/PosPagination.vue";

type CustomerTier = "all" | "vip" | "reg" | "under3";
type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  orderCount: number;
  completedCount: number;
  tier: Exclude<CustomerTier, "all">;
};
type CustomerWorklist = {
  rows: Customer[];
  summary: { registered: number; regularOrVip: number; orderCount: number; completedCount: number; topCustomer: string | null };
  tierCounts: Record<CustomerTier, number>;
  total: number;
  totalOrders: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
const searchQuery = useAdminHeaderSearch();
const normalizedSearch = computed(() => searchQuery.value.trim().slice(0, 200));
const error = ref("");
const busy = ref(true);
const snapshot = ref<CustomerWorklist | null>(null);
const activeTier = ref<CustomerTier>("all");
const activePage = ref(1);
const listHeading = ref<HTMLElement | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let worklistRequest = 0;
const tierOptions: { key: CustomerTier; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "vip", label: "VIP" },
  { key: "reg", label: "Thân thiết" },
  { key: "under3", label: "0–2 đơn" },
];
const hasFilters = computed(() => activeTier.value !== "all" || !!normalizedSearch.value);
const filtered = computed(() => snapshot.value?.rows ?? []);
const visibleRange = computed(() => {
  const data = snapshot.value;
  if (!data || !data.rows.length) return "0";
  const offset = (data.page - 1) * data.pageSize;
  return data.rows.length === 1 ? String(offset + 1) : `${offset + 1}–${offset + data.rows.length}`;
});

function clearFilters() {
  searchQuery.value = "";
  activeTier.value = "all";
  void nextTick(() => document.getElementById("customer-tier-all")?.focus());
}
const panelOpen = ref(false);
const panelMode = ref<"orders" | "profile">("orders");
const selected = ref<Customer | null>(null);
type CustomerOrder = { id: string; status: string; total: number; createdAt: string };
type CustomerOrderPage = { page: number; pageSize: number; total: number; rows: CustomerOrder[] };
const history = ref<CustomerOrderPage | null>(null);
const historyBusy = ref(false);
const historyError = ref("");
const requestedHistoryPage = ref(1);
let historyRequest = 0;
const historyPages = computed(() => Math.max(1, Math.ceil((history.value?.total ?? 0) / (history.value?.pageSize ?? 20))));
const orderStatuses = {
  pending: { label: "Chờ duyệt", tone: "amber" },
  confirmed: { label: "Đã xác nhận", tone: "sky" },
  shipping: { label: "Đang giao", tone: "sky" },
  cancelled: { label: "Đã hủy", tone: "coral" },
  completed: { label: "Đã giao", tone: "neon" },
} as const;
function orderStatus(value: string) {
  return orderStatuses[value as keyof typeof orderStatuses] ?? { label: "Chưa xác định", tone: "sky" as const };
}
const orderTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});

function tierLabel(tier: Customer["tier"]) {
  if (tier === "under3") return "0–2 đơn đã giao";
  return tier === "vip" ? "VIP" : "Thân thiết";
}

function tierTone(tier: Customer["tier"]) {
  if (tier === "vip") return "amber";
  if (tier === "reg") return "neon";
  return "sky";
}

async function load(page = activePage.value) {
  clearTimeout(searchTimer);
  activePage.value = page;
  const request = ++worklistRequest;
  const query = new URLSearchParams({ q: normalizedSearch.value, tier: activeTier.value, page: String(page) });
  busy.value = true;
  error.value = "";
  snapshot.value = null;
  try {
    const result = await adminRequest<CustomerWorklist>("/customers/worklist?" + query);
    if (request === worklistRequest) {
      activePage.value = result.page;
      snapshot.value = result;
    }
  } catch {
    if (request === worklistRequest) error.value = "Không tải được danh sách khách hàng. Kiểm tra kết nối và nhấn Làm mới.";
  } finally {
    if (request === worklistRequest) busy.value = false;
  }
}

watch([normalizedSearch, activeTier], ([query], [previousQuery]) => {
  activePage.value = 1;
  worklistRequest++;
  clearTimeout(searchTimer);
  snapshot.value = null;
  error.value = "";
  busy.value = true;
  if (query !== previousQuery) searchTimer = setTimeout(() => { void load(1); }, 180);
  else void load(1);
});

async function changePage(page: number) {
  if (busy.value || page === activePage.value) return;
  await load(page);
  await nextTick();
  listHeading.value?.focus();
}

function initials(name: string) {
  const parts = (name || "K").trim().split(/\s+/);
  return parts
    .slice(-2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

async function loadHistory(page = 1) {
  const customer = selected.value;
  if (!customer || historyBusy.value) return;
  requestedHistoryPage.value = page;
  const request = ++historyRequest;
  historyBusy.value = true;
  historyError.value = "";
  try {
    const result = await adminRequest<CustomerOrderPage>(
      `/customers/${encodeURIComponent(customer.id)}/orders?page=${page}`,
    );
    if (request === historyRequest) history.value = result;
  } catch {
    if (request === historyRequest) historyError.value = "Không tải được lịch sử đơn. Vui lòng thử lại.";
  } finally {
    if (request === historyRequest) historyBusy.value = false;
  }
}
function openPanel(customer: Customer, mode: "orders" | "profile") {
  selected.value = customer;
  panelMode.value = mode;
  panelOpen.value = true;
  if (mode === "orders") void loadHistory();
}
function closePanel() {
  historyRequest++;
  panelOpen.value = false;
  selected.value = null;
  history.value = null;
  historyError.value = "";
  historyBusy.value = false;
}
const shellActions = provideHeaderActions();
watchEffect(() => shellActions.setActions([
  { type: "button", label: busy.value ? "Đang tải…" : "↻ Làm mới", variant: "filter", disabled: busy.value, onClick: () => { void load(); } },
]));

onMounted(() => { void load(); });
onUnmounted(() => {
  clearTimeout(searchTimer);
  worklistRequest++;
  historyRequest++;
});
</script>

<template>
  <div class="pos-page-wrap">
    <PosSkeleton v-if="busy" :lines="4" :blocks="1" />
    <PosError v-if="error && !busy" :message="error" tone="coral" />

    <dl v-if="snapshot" class="customer-overview" aria-label="Tổng quan khách hàng">
      <div><dt>Khách đã đăng ký</dt><dd>{{ snapshot.summary.registered }}</dd></div>
      <div><dt>VIP &amp; thân thiết</dt><dd>{{ snapshot.summary.regularOrVip }}</dd></div>
      <div><dt>Đơn đã ghi nhận</dt><dd>{{ snapshot.summary.orderCount }} <small>· {{ snapshot.summary.completedCount }} đã giao</small></dd></div>
    </dl>

    <section class="receipt-ticket receipt-ticket--full-height" aria-labelledby="customers-list-title">
      <div class="panel-head">
        <h2 id="customers-list-title" ref="listHeading" tabindex="-1">Danh sách khách hàng</h2>
        <span class="tag-pos tag-pos--neon" aria-live="polite">{{ busy ? "Đang tải…" : snapshot ? `${visibleRange} / ${snapshot.total} khách` : "Chưa có dữ liệu" }}</span>
      </div>

      <div class="filter-toolbar">
        <div class="pos-mini-tabs" role="group" aria-label="Lọc theo hạng khách hàng">
          <button
            v-for="tier in tierOptions"
            :id="`customer-tier-${tier.key}`"
            :key="tier.key"
            type="button"
            class="pos-mini-tab"
            :class="{ active: activeTier === tier.key }"
            :aria-label="tier.key === 'under3' ? `0–2 đơn đã giao${snapshot ? ` (${snapshot.tierCounts.under3})` : ''}` : undefined"
            :aria-pressed="activeTier === tier.key"
            @click="activeTier = tier.key"
          >{{ tier.label }} {{ snapshot ? `(${snapshot.tierCounts[tier.key]})` : "" }}</button>
        </div>
        <span v-if="snapshot?.summary.topCustomer" class="customer-loyalty-note">Đã giao nhiều nhất: <b>{{ snapshot.summary.topCustomer }}</b></span>
        <div v-if="snapshot && snapshot.totalPages > 1" class="customer-top-pagination">
          <PosPagination :page="snapshot.page" :total-pages="snapshot.totalPages" label="Phân trang danh sách khách hàng" @update:page="changePage" />
        </div>
      </div>

      <div v-if="!filtered.length && !busy && !error" class="customer-empty">
        <h3>{{ hasFilters && snapshot?.summary.registered ? 'Không tìm thấy khách phù hợp' : 'Chưa có khách hàng' }}</h3>
        <p>{{ hasFilters && snapshot?.summary.registered ? 'Thử tìm bằng tên, email, số điện thoại hoặc bỏ lọc theo hạng.' : 'Khi có khách đăng ký, hồ sơ và đơn của họ sẽ xuất hiện tại đây.' }}</p>
        <button v-if="hasFilters && snapshot?.summary.registered" type="button" class="act-btn" @click="clearFilters">Bỏ bộ lọc</button>
      </div>

      <div v-if="filtered.length" class="pos-table-wrap" role="region" aria-label="Bảng khách hàng" tabindex="0">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Mã &amp; Khách hàng</th>
              <th>Email</th>
              <th>SĐT</th>
              <th>Đơn ghi nhận</th>
              <th>Hạng</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="x in filtered"
              :key="x.id"
            >
              <td>
                <div class="cust-identity">
                  <div class="cust-avatar">{{ initials(x.name) }}</div>
                  <div>
                    <div style="font-weight: 800; color: var(--text-ink)">
                      {{ x.name }}
                    </div>
                    <div
                      class="mono"
                      style="font-size: var(--fs-2xs); color: var(--neon)"
                    >
                      {{ x.id }}
                    </div>
                  </div>
                </div>
              </td>
              <td
                class="mono"
                style="font-size: var(--fs-xs); color: var(--text-sub)"
              >
                {{ x.email || "—" }}
              </td>
              <td
                class="mono"
                style="font-size: var(--fs-xs); color: var(--text-sub)"
              >
                {{ x.phone || "—" }}
              </td>
              <td class="mono" style="font-weight: 800; color: var(--text-ink)">
                {{ x.orderCount }}<small class="customer-order-count">{{ x.completedCount }} đã giao</small>
              </td>
              <td>
                <PosStatusTag
                  :label="tierLabel(x.tier)"
                  :tone="tierTone(x.tier)"
                />
              </td>
              <td style="white-space: nowrap">
                <div class="act-group customer-row-actions">
                  <PosButton tone="primary" :data-admin-row-focus="`customer:orders:${x.id}`" @click="openPanel(x, 'orders')">Lịch sử đơn</PosButton>
                  <PosButton :data-admin-row-focus="`customer:profile:${x.id}`" @click="openPanel(x, 'profile')">Hồ sơ</PosButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="filtered.length" class="mobile-cards-list">
        <div
          v-for="x in filtered"
          :key="x.id"
          class="m-cust-card"
        >
          <div class="m-card-top">
            <span class="mono" style="font-weight: 800; color: var(--text-ink)"
              >{{ x.id }} • {{ x.name }}</span
            >
            <PosStatusTag
              :label="tierLabel(x.tier)"
              :tone="tierTone(x.tier)"
              size="sm"
            />
          </div>
          <div style="font-size: var(--fs-xs); color: var(--text-sub)">
            {{ x.phone || "—" }} • {{ x.email || "—" }}
          </div>
          <div class="m-card-foot">
            <span class="mono" style="font-weight: 800; color: var(--neon)"
              >{{ x.orderCount }} đơn · {{ x.completedCount }} đã giao</span
            >
            <PosButton tone="primary" :data-admin-row-focus="`customer:orders:${x.id}`" @click="openPanel(x, 'orders')">Lịch sử đơn</PosButton>
            <PosButton :data-admin-row-focus="`customer:profile:${x.id}`" @click="openPanel(x, 'profile')">Hồ sơ</PosButton>
          </div>
        </div>
      </div>

      <div v-if="snapshot" class="table-foot-summary">
        <span>Xếp hạng theo số đơn do DOP Mart giao: thân thiết từ 3, VIP từ 10.</span>
        <span class="customer-filtered-orders">Đơn ghi nhận theo lọc: <b>{{ snapshot.totalOrders }} đơn</b></span>
        <PosPagination v-if="snapshot.totalPages > 1" class="customer-footer-pagination" :page="snapshot.page" :total-pages="snapshot.totalPages"
          label="Phân trang danh sách khách hàng" @update:page="changePage" />
      </div>
    </section>

    <PosRightPanel
      :is-open="panelOpen"
      :title="panelMode === 'orders' ? 'Lịch sử đơn DOP Mart' : 'Hồ sơ khách hàng'"
      tone="neon"
      width="480px"
      @update:is-open="open => { if (!open) closePanel(); }"
    >
      <template #body>
        <template v-if="selected">
          <div class="customer-panel-identity">
            <strong>{{ selected.name }}</strong>
            <span class="mono">{{ selected.id }}</span>
          </div>
          <template v-if="panelMode === 'orders'">
            <div :aria-busy="historyBusy">
              <PosError :message="historyError" tone="coral" />
              <PosButton v-if="historyError" @click="loadHistory(requestedHistoryPage)">Thử lại</PosButton>
              <PosSkeleton v-if="historyBusy && !history" :lines="3" :blocks="1" />
              <p v-else-if="history && !history.rows.length">Khách hàng này chưa có đơn do DOP Mart xử lý.</p>
              <ol v-else-if="history" class="customer-history-list">
                <li v-for="order in history.rows" :key="order.id">
                  <div class="customer-history-top">
                    <strong class="mono">{{ order.id }}</strong>
                    <PosStatusTag :label="orderStatus(order.status).label" :tone="orderStatus(order.status).tone" />
                  </div>
                  <div class="customer-history-meta">
                    <time :datetime="order.createdAt">{{ orderTime.format(new Date(order.createdAt)) }}</time>
                    <b class="mono">{{ money(order.total) }}</b>
                  </div>
                </li>
              </ol>
              <nav v-if="history && historyPages > 1" class="customer-history-nav" aria-label="Phân trang lịch sử đơn">
                <PosButton :disabled="historyBusy || history.page <= 1" @click="loadHistory(history.page - 1)">Trang trước</PosButton>
                <span class="mono" aria-live="polite">{{ history.page }} / {{ historyPages }}</span>
                <PosButton :disabled="historyBusy || history.page >= historyPages" @click="loadHistory(history.page + 1)">Trang sau</PosButton>
              </nav>
            </div>
          </template>
          <template v-else>
            <dl class="customer-history-list">
              <div class="customer-history-meta"><dt>Email</dt><dd>{{ selected.email || 'Chưa có' }}</dd></div>
              <div class="customer-history-meta"><dt>Số điện thoại</dt><dd>{{ selected.phone || 'Chưa có' }}</dd></div>
              <div class="customer-history-meta"><dt>Đơn đã ghi nhận</dt><dd>{{ selected.orderCount }}</dd></div>
              <div class="customer-history-meta"><dt>Đơn đã giao</dt><dd>{{ selected.completedCount }}</dd></div>
              <div class="customer-history-meta"><dt>Hạng</dt><dd>{{ tierLabel(selected.tier) }}</dd></div>
            </dl>
            <p class="customer-profile-note">Hồ sơ chỉ đọc. Admin chưa hỗ trợ chỉnh hồ sơ hoặc cấp điểm tại đây.</p>
          </template>
        </template>
      </template>
      <template #foot><PosButton @click="closePanel">Đóng</PosButton></template>
    </PosRightPanel>
  </div>
</template>

<style scoped>
.customer-top-pagination { display: none; }
.customer-order-count { display: block; color: var(--text-sub); white-space: nowrap; font-size: var(--fs-2xs); }
.customer-filtered-orders { color: var(--neon); }
.customer-panel-identity { display: grid; gap: 4px; overflow-wrap: anywhere; }
.customer-panel-identity strong { color: var(--text-ink); font-size: var(--fs-md); }
.customer-panel-identity span, .customer-profile-note { color: var(--text-sub); font-size: var(--fs-xs); }
.customer-history-list { display: grid; gap: 10px; padding: 0; margin: 4px 0 12px; list-style: none; }
.customer-history-list li { display: grid; gap: 8px; padding: 10px; background: var(--surface-elev); border: 1px dashed var(--line-crisp); border-radius: 8px; }
.customer-history-top, .customer-history-meta, .customer-history-nav { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
.customer-history-top strong, .customer-history-meta dd { overflow-wrap: anywhere; min-width: 0; }
.customer-history-meta { color: var(--text-sub); font-size: var(--fs-xs); }
.customer-history-meta dd { margin: 0; color: var(--text-ink); }
@media (max-width: 860px) {
  .m-card-foot :deep(.pos-btn), .customer-history-nav :deep(.pos-btn) { min-height: 44px; }
}

.pos-page-wrap {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  padding-bottom: 0;
  gap: 10px;
}
.pos-page-wrap > .receipt-ticket--full-height {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  margin: 0;
}
.pos-page-wrap .pos-table-wrap,
.pos-page-wrap .mobile-cards-list {
  flex: 1 1 auto;
  min-height: 0;
  overscroll-behavior: contain;
}
.pos-page-wrap .pos-table-wrap {
  overflow: auto;
  scrollbar-width: auto;
  scrollbar-color: var(--line-bright) var(--surface-pos);
}
.pos-page-wrap .mobile-cards-list {
  overflow-y: auto;
  padding-bottom: 4px;
}
.pos-page-wrap .table-foot-summary {
  flex: 0 0 auto;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.panel-head h2 {
  margin: 0;
  color: var(--text-ink);
  font-size: var(--fs-sm);
}
.customer-overview {
  display: flex;
  align-items: center;
  gap: 5px 16px;
  flex: 0 0 auto;
  flex-wrap: wrap;
  margin: 0;
  padding: 8px 12px;
  border: 1px solid var(--line-crisp);
  border-radius: var(--radius-md);
  background: var(--surface-pos);
  font-size: var(--fs-xs);
}
.customer-overview > div {
  display: inline-flex;
  gap: 4px 7px;
  align-items: baseline;
  flex-wrap: wrap;
}
.customer-overview dt, .customer-overview small, .customer-loyalty-note { color: var(--text-dim); }
.customer-overview dd { margin: 0; color: var(--text-ink); font-weight: 800; }
.customer-overview small { font-weight: 500; }
.customer-loyalty-note { font-size: var(--fs-xs); overflow-wrap: anywhere; }
.customer-loyalty-note b { color: var(--text-sub); }
.customer-row-actions { flex-wrap: wrap; }
.cust-identity {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cust-avatar {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--surface-elev);
  border: 1.5px dashed var(--line-bright);
  color: var(--neon);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.act-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.mobile-cards-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-cust-card {
  background: var(--surface-elev);
  border-top: 1.5px dashed var(--line-bright);
  border-right: 1.5px dashed var(--line-bright);
  border-bottom: 1.5px dashed var(--line-bright);
  border-left: 4px solid var(--neon);
  border-radius: 10px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.m-card-top,
.m-card-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.m-card-top > span:first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.m-card-foot {
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
}
.m-card-foot > span {
  margin-right: auto;
}
.m-card-foot > .act-btn {
  min-height: 44px;
}
.customer-empty {
  display: grid;
  align-content: center;
  justify-items: center;
  flex: 1 1 auto;
  gap: 8px;
  min-height: 120px;
  padding: 16px;
  text-align: center;
  color: var(--text-dim);
}
.customer-empty h3, .customer-empty p { margin: 0; }
.customer-empty h3 { font-size: var(--fs-sm); color: var(--text-ink); }
.customer-empty p { font-size: var(--fs-xs); }
.pos-table th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--bg-pos);
}
.pos-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: auto;
  overflow-y: hidden;
}
@media (max-width: 860px) {
  .customer-top-pagination { display: block; width: 100%; }
  .table-foot-summary :deep(.customer-footer-pagination) { display: none; }
  .pos-page-wrap {
    gap: 12px;
    height: auto;
    overflow: visible;
    flex: 0 0 auto;
  }
  .pos-page-wrap > .receipt-ticket--full-height {
    height: auto;
    overflow: visible;
    flex: 0 0 auto;
  }
  .pos-table-wrap {
    display: none;
  }
  .mobile-cards-list {
    display: flex;
    overflow: visible;
    flex: 0 0 auto;
    padding-bottom: 0;
  }
  .customer-empty .act-btn { min-height: 44px; }
  .m-card-foot > span { flex-basis: 100%; }
  .m-card-foot > .act-btn { flex: 1 0 auto; justify-content: center; }
}
@media (max-width: 640px) {
  .filter-toolbar {
    gap: 8px;
  }
  .pos-mini-tabs {
    width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .pos-mini-tabs::-webkit-scrollbar {
    display: none;
  }
  .pos-mini-tab {
    min-height: 44px;
    flex: 0 0 auto;
  }
}
</style>
