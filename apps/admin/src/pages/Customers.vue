<script setup lang="ts">
import { watchEffect } from "vue";
import { ref, computed, nextTick, onMounted } from "vue";
import { adminRequest } from "../auth";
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
const panelMode = ref<"create" | "edit" | "receipt">("create");
const selected = ref<Customer | null>(null);
const newForm = ref({ name: "", phone: "", channel: "POS Quầy" as const });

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

function openCreate() {
  panelMode.value = "create";
  panelOpen.value = true;
  selected.value = null;
  newForm.value = { name: "", phone: "", channel: "POS Quầy" };
}

function openEdit(customer: Customer) {
  panelMode.value = "edit";
  panelOpen.value = true;
  selected.value = customer;
  newForm.value = {
    name: customer.name,
    phone: customer.phone || "",
    channel: "POS Quầy",
  };
}

async function submitEdit() {
  if (!selected.value) return;
  if (busy.value) return;
  try {
    await adminRequest(
      `/customers/${encodeURIComponent(selected.value.id)}`,
      "PATCH",
      {
        name: newForm.value.name,
        phone: newForm.value.phone,
        channel: newForm.value.channel,
      },
    );
    const idx = rows.value.findIndex((x) => x.id === selected.value!.id);
    if (idx !== -1) {
      rows.value[idx].name = newForm.value.name;
      rows.value[idx].phone = newForm.value.phone;
    }
    closePanel();
  } catch (e) {
    error.value = "Không cập nhật được thông tin khách hàng. Vui lòng thử lại.";
  }
}

function openReceipt(customer: Customer) {
  panelMode.value = "receipt";
  panelOpen.value = true;
  selected.value = customer;
}

function closePanel() {
  panelOpen.value = false;
  selected.value = null;
}

async function submitCreate() {
  const name = newForm.value.name.trim() || "Khách mới";
  const phone = newForm.value.phone.trim() || "0900 000 000";
  try {
    const created = await adminRequest<Customer>("/customers", "POST", {
      name,
      phone,
      email: "",
      channel: newForm.value.channel,
    });
    rows.value.unshift(created);
    closePanel();
  } catch (e) {
    error.value = "Không tạo được khách hàng. Kiểm tra kết nối và thử lại.";
  }
}

async function addOrders(customer: Customer, n: number) {
  if (busy.value) return;
  try {
    await adminRequest(
      `/customers/${encodeURIComponent(customer.id)}`,
      "PATCH",
      {
        _count: { orders: customer._count.orders + n },
      },
    );
    customer._count.orders += n;
    closePanel();
  } catch (e) {
    error.value = "Không cập nhật được điểm. Vui lòng thử lại.";
  }
}

const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([
  {type:'button',label:busy.value?'Đang tải…':'↻ Làm mới',variant:'filter',disabled:busy.value,onClick:()=>{void load();}},
  {
    type: "button",
    label: "+ Thêm khách",
    variant: "primary",
    onClick: openCreate,
    class: "pos-action-primary",
  },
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
        <p>{{ hasFilters && rows.length ? 'Thử tìm bằng tên, email hoặc bỏ lọc theo hạng.' : 'Thêm khách hàng để bắt đầu tích điểm.' }}</p>
        <button v-if="hasFilters && rows.length" type="button" class="act-btn" @click="clearFilters">Bỏ bộ lọc</button>
        <button v-else type="button" class="act-btn act-btn--go" @click="openCreate">Thêm khách</button>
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
              @click="openReceipt(x)"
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
                  <button type="button" class="act-btn act-btn--go" @click.stop="openReceipt(x)">
                    Xem phiếu 80mm
                  </button>
                  <button type="button" class="act-btn" @click.stop="addOrders(x, 20)">
                    +20 điểm
                  </button>
                  <button type="button" class="act-btn" @click.stop="openEdit(x)">Sửa</button>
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
          @click="openReceipt(x)"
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
            <button type="button" class="act-btn act-btn--go" @click.stop="openReceipt(x)">Xem phiếu</button>
            <button type="button" class="act-btn" @click.stop="addOrders(x, 20)">+20 điểm</button>
            <button type="button" class="act-btn" @click.stop="openEdit(x)">
              Sửa
            </button>
          </div>
        </div>
      </div>

      <div class="table-foot-summary">
        <span>Tích điểm · 100 điểm = 10.000đ · VIP và thân thiết: 2×</span>
        <span style="color: var(--neon)"
          >Tổng đơn lọc:
          <b
            >{{ filtered.reduce((s, x) => s + x._count.orders, 0) }} đơn</b
          ></span
        >
      </div>
    </section>

    <PosRightPanel
      v-model:is-open="panelOpen"
      :title="
        panelMode === 'create'
          ? 'Thêm hội viên POS'
          : panelMode === 'edit'
            ? 'Sửa thông tin khách hàng'
            : `Phiếu 80MM // ${selected?.id}`
      "
      tone="neon"
      @update:is-open="closePanel"
    >
      <template #body>
        <div v-if="panelMode === 'create'">
          <div class="pos-field">
            <label for="newCustName">Họ tên khách hàng</label>
            <input
              id="newCustName"
              v-model="newForm.name"
              type="text"
              class="pos-input"
              placeholder="Hoàng Nam"
            />
          </div>
          <div class="pos-field">
            <label for="newCustPhone">Số điện thoại</label>
            <input
              id="newCustPhone"
              v-model="newForm.phone"
              type="text"
              class="pos-input mono"
              placeholder="0909 887 654"
            />
          </div>
          <div class="pos-field">
            <label for="newCustChannel">Kênh mua sắm</label>
            <select
              id="newCustChannel"
              v-model="newForm.channel"
              class="pos-input"
            >
              <option>POS Quầy</option>
              <option>DOP App</option>
              <option>GrabFood</option>
            </select>
          </div>
        </div>
        <div v-else-if="panelMode === 'edit' && selected">
          <div class="pos-field">
            <label for="editCustName">Họ tên khách hàng</label>
            <input
              id="editCustName"
              v-model="newForm.name"
              type="text"
              class="pos-input"
              placeholder="Hoàng Nam"
            />
          </div>
          <div class="pos-field">
            <label for="editCustPhone">Số điện thoại</label>
            <input
              id="editCustPhone"
              v-model="newForm.phone"
              type="text"
              class="pos-input mono"
              placeholder="0909 887 654"
            />
          </div>
          <div class="pos-field">
            <label for="editCustChannel">Kênh mua sắm</label>
            <select
              id="editCustChannel"
              v-model="newForm.channel"
              class="pos-input"
            >
              <option>POS Quầy</option>
              <option>DOP App</option>
              <option>GrabFood</option>
            </select>
          </div>
        </div>
        <div v-else-if="selected" class="receipt-80mm">
          <div class="r80-store-head">
            <div class="r80-logo-badge">DOP MART SYSTEM</div>
            <div style="font-size: 10px; color: #334155; font-weight: 700">
              QUẦY POS_01 (80MM) • 128 NGUYỄN TRÃI
            </div>
          </div>
          <div class="r80-title">Phiếu tích điểm hội viên</div>
          <div
            class="r80-status-stamp"
            :class="`r80-status-stamp--${tierOf(selected._count.orders)}`"
          >
            <span>Hạng thành viên</span>
            <span>{{ tierLabel(tierOf(selected._count.orders)) }}</span>
          </div>
          <div class="r80-meta-grid">
            <div class="r80-meta-row">
              <span>Mã hội viên:</span><b>{{ selected.id }}</b>
            </div>
            <div class="r80-meta-row">
              <span>Họ tên:</span><b>{{ selected.name }}</b>
            </div>
            <div class="r80-meta-row">
              <span>Số điện thoại:</span><b>{{ selected.phone || "—" }}</b>
            </div>
            <div class="r80-meta-row">
              <span>Email:</span><b>{{ selected.email || "—" }}</b>
            </div>
          </div>
          <div class="r80-item">
            <span>Chi tiêu tích lũy</span
            ><b>{{ selected._count.orders }} đơn</b>
          </div>
          <div class="r80-item">
            <span>Điểm khả dụng</span
            ><b>{{ selected._count.orders * 100 }} điểm</b>
          </div>
          <div class="r80-grand-total">
            <span>Ưu đãi quy đổi</span
            ><b
              >{{
                (selected._count.orders * 10000).toLocaleString("vi-VN")
              }}đ</b
            >
          </div>
          <div class="r80-foot-note">
            <span>★ SMALL MONEY - BIG HAPPY ★</span>
          </div>
        </div>
      </template>
      <template #foot>
        <template v-if="panelMode === 'create'">
          <button type="button" class="pos-btn" @click="closePanel">Hủy</button>
          <button
            type="button"
            class="pos-btn pos-btn--neon"
            @click="submitCreate"
          >
            Lưu hội viên
          </button>
        </template>
        <template v-else-if="panelMode === 'edit'">
          <button type="button" class="pos-btn" @click="closePanel">Hủy</button>
          <button
            type="button"
            class="pos-btn pos-btn--neon"
            @click="submitEdit"
          >
            Cập nhật
          </button>
        </template>
        <template v-else>
          <button type="button" class="pos-btn" @click="closePanel">
            Đóng
          </button>
          <button
            type="button"
            class="pos-btn pos-btn--neon"
            @click="
              selected && addOrders(selected, 20);
              closePanel();
            "
          >
            +20 điểm
          </button>
        </template>
      </template>
    </PosRightPanel>
  </div>
</template>

<style scoped>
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
  margin-top: 10px;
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
.r80-status-stamp--vip {
  color: #92400e;
  background: rgba(251, 191, 36, 0.16);
}
.r80-status-stamp--reg {
  color: #166534;
  background: rgba(74, 222, 128, 0.18);
}
.r80-status-stamp--new {
  color: #075985;
  background: rgba(56, 189, 248, 0.16);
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
  margin-bottom: 10px;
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
.pos-input:focus-visible {
  outline: 2px solid var(--neon);
  outline-offset: 2px;
}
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
  .pos-input {
    min-height: 44px;
    font-size: 16px;
  }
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
  .r80-meta-row {
    flex-wrap: wrap;
    gap: 4px;
  }
}
</style>
