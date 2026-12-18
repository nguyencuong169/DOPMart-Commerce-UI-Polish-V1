<script setup lang="ts">
import { watchEffect } from "vue";
import { ref, computed, nextTick, onMounted } from "vue";
import { adminRequest } from "../auth";
import { money } from "../domain";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import PosRightPanel from "../components/common/PosRightPanel.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { matchesAdminSearch } from "../utils/adminSearch";

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  _count: { orders: number };
};

const rows = ref<Customer[]>([]);
const searchQuery = useAdminHeaderSearch();
const error = ref("");
const busy = ref(false);
type CustomerTier = "all" | "vip" | "reg" | "new";
const activeTier = ref<CustomerTier>("all");
const tierOptions: { key: CustomerTier; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "vip", label: "VIP" },
  { key: "reg", label: "Thân thiết" },
  { key: "new", label: "Mới" },
];
const hasFilters = computed(() => activeTier.value !== "all" || !!searchQuery.value.trim());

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

function tierOf(orders: number): "vip" | "reg" | "new" {
  if (orders >= 10) return "vip";
  if (orders >= 3) return "reg";
  return "new";
}

function tierLabel(t: string) {
  if (t === "vip") return "VIP";
  if (t === "reg") return "Thân thiết";
  return "Mới";
}

function tierTone(t: string) {
  if (t === "vip") return "amber";
  if (t === "reg") return "neon";
  return "sky";
}

const searchMatches = computed(() => rows.value.filter((customer) =>
  matchesAdminSearch(searchQuery.value, customer.id, customer.name, customer.email, customer.phone, tierLabel(tierOf(customer._count.orders))),
));
const filtered = computed(() => searchMatches.value.filter((customer) =>
  activeTier.value === "all" || tierOf(customer._count.orders) === activeTier.value,
));
const tierCounts = computed(() => {
  const counts = { all: searchMatches.value.length, vip: 0, reg: 0, new: 0 };
  for (const customer of searchMatches.value) counts[tierOf(customer._count.orders)]++;
  return counts;
});

const vipCount = computed(
  () => rows.value.filter((x) => tierOf(x._count.orders) === "vip").length,
);
const regCount = computed(
  () => rows.value.filter((x) => tierOf(x._count.orders) === "reg").length,
);
const totalOrders = computed(() =>
  rows.value.reduce((s, x) => s + x._count.orders, 0),
);
const topCustomer = computed(() => {
  const best = [...rows.value].sort(
    (a, b) => b._count.orders - a._count.orders,
  )[0];
  return best ? best.name : "—";
});

async function load() {
  busy.value = true;
  error.value = "";
  try {
    rows.value = await adminRequest<Customer[]>("/customers");
  } catch (e) {
    error.value =
      "Không tải được danh sách khách hàng. Kiểm tra kết nối và nhấn Làm mới.";
  } finally {
    busy.value = false;
  }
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

onMounted(() => {
  load();
});
</script>

<template>
  <div class="pos-page-wrap">
    <PosSkeleton v-if="busy" :lines="4" :blocks="1" />
    <PosError v-if="error && !busy" :message="error" tone="coral" />

    <dl v-if="rows.length" class="customer-overview" aria-label="Tổng quan khách hàng">
      <div><dt>Khách đã đăng ký</dt><dd>{{ rows.length }}</dd></div>
      <div><dt>VIP &amp; thân thiết</dt><dd>{{ vipCount + regCount }}</dd></div>
      <div><dt>Đơn hàng</dt><dd>{{ totalOrders }} <small>· TB {{ Math.round(totalOrders / Math.max(rows.length, 1)) }} đơn/khách</small></dd></div>
    </dl>

    <section class="receipt-ticket receipt-ticket--full-height" aria-labelledby="customers-list-title">
      <div class="panel-head">
        <h2 id="customers-list-title">Danh sách khách hàng</h2>
        <span class="tag-pos tag-pos--neon" aria-live="polite">Hiện {{ filtered.length }}/{{ rows.length }} khách</span>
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
            :aria-pressed="activeTier === tier.key"
            @click="activeTier = tier.key"
          >{{ tier.label }} ({{ tierCounts[tier.key] }})</button>
        </div>
        <span v-if="rows.length" class="customer-loyalty-note">Nhiều đơn nhất: <b>{{ topCustomer }}</b></span>
      </div>

      <div v-if="!filtered.length && !busy && !error" class="customer-empty">
        <h3>{{ hasFilters && rows.length ? 'Không tìm thấy khách phù hợp' : 'Chưa có khách hàng' }}</h3>
        <p>{{ hasFilters && rows.length ? 'Thử tìm bằng tên, email hoặc bỏ lọc theo hạng.' : 'Khi có khách đăng ký, hồ sơ và đơn của họ sẽ xuất hiện tại đây.' }}</p>
        <button v-if="hasFilters && rows.length" type="button" class="act-btn" @click="clearFilters">Bỏ bộ lọc</button>
      </div>

      <div v-if="filtered.length" class="pos-table-wrap" role="region" aria-label="Bảng khách hàng" tabindex="0">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Mã &amp; Khách hàng</th>
              <th>Email</th>
              <th>SĐT</th>
              <th>Đơn hàng</th>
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
                {{ x._count.orders }}
              </td>
              <td>
                <PosStatusTag
                  :label="tierLabel(tierOf(x._count.orders))"
                  :tone="tierTone(tierOf(x._count.orders))"
                />
              </td>
              <td style="white-space: nowrap">
                <div class="act-group customer-row-actions">
                  <PosButton tone="primary" @click="openPanel(x, 'orders')">Lịch sử đơn</PosButton>
                  <PosButton @click="openPanel(x, 'profile')">Hồ sơ</PosButton>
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
              :label="tierLabel(tierOf(x._count.orders))"
              :tone="tierTone(tierOf(x._count.orders))"
              size="sm"
            />
          </div>
          <div style="font-size: var(--fs-xs); color: var(--text-sub)">
            {{ x.phone || "—" }} • {{ x.email || "—" }}
          </div>
          <div class="m-card-foot">
            <span class="mono" style="font-weight: 800; color: var(--neon)"
              >{{ x._count.orders }} đơn</span
            >
            <PosButton tone="primary" @click="openPanel(x, 'orders')">Lịch sử đơn</PosButton>
            <PosButton @click="openPanel(x, 'profile')">Hồ sơ</PosButton>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>Hạng khách dựa trên số đơn đã ghi nhận.</span>
        <span style="color: var(--neon)"
          >Tổng đơn lọc:
          <b
            >{{ filtered.reduce((s, x) => s + x._count.orders, 0) }} đơn</b
          ></span
        >
      </div>
    </section>

    <PosRightPanel
      :is-open="panelOpen"
      :title="panelMode === 'orders' ? 'Lịch sử đơn' : 'Hồ sơ khách hàng'"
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
              <PosButton v-if="historyError" @click="loadHistory(history?.page ?? 1)">Thử lại</PosButton>
              <PosSkeleton v-if="historyBusy && !history" :lines="3" :blocks="1" />
              <p v-else-if="history && !history.rows.length">Khách hàng này chưa có đơn hàng.</p>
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
              <div class="customer-history-meta"><dt>Số đơn</dt><dd>{{ selected._count.orders }}</dd></div>
              <div class="customer-history-meta"><dt>Hạng</dt><dd>{{ tierLabel(tierOf(selected._count.orders)) }}</dd></div>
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
@media (max-width: 480px) {
}
</style>
