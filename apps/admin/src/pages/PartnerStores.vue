<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watchEffect } from "vue";
import { useRouter } from "vue-router";
import PartnerRevenuePanel from "../components/PartnerRevenuePanel.vue";
import KpiTicketCard from "../components/common/KpiTicketCard.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosButton from "../components/common/PosButton.vue";
import PosError from "../components/common/PosError.vue";
import PosModalSheet from "../components/common/PosModalSheet.vue";
import PosRightPanel from "../components/common/PosRightPanel.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import { AdminRequestError, staff } from "../auth";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useConfirmDialog } from "../composables/useConfirmDialog";
import { focusAdminRowAction, provideHeaderActions } from "../composables/useHeaderActions";
import { useToast } from "../composables/useToast";
import { money, type AdminProduct } from "../domain";
import { useAdmin } from "../store";
import type {
  KpiMetricItem,
  PartnerStoreAdmin,
  PartnerStoreStatus,
  PartnerStoreTone,
} from "../types/admin";
import { matchesAdminSearch } from "../utils/adminSearch";
import { baseSaleUnit, stockUnitName } from "../utils/baseSaleUnit";
import { resolveAdminProductImageUrl } from "../utils/productImage";
import { stockSignals } from "../utils/stockSignals";

const router = useRouter();
const s = useAdmin();
const { showToast } = useToast();
const searchQuery = useAdminHeaderSearch();
const {
  confirmOpen,
  confirmTitle,
  confirmMessage,
  confirmTone,
  askConfirm,
  finishConfirm,
} = useConfirmDialog();

const mayManage = computed(() =>
  ["SUPER_ADMIN", "STORE_MANAGER", "PRODUCT_MANAGER"].includes(staff.value?.role ?? ""),
);

const maySeeRevenue = computed(() => ["SUPER_ADMIN", "STORE_MANAGER"].includes(staff.value?.role ?? ""));
const revenueRefresh = ref(0);

type StatusFilter = "ALL" | PartnerStoreStatus;
const statusFilter = ref<StatusFilter>("ALL");
const busy = ref(false);
const loadingInitial = ref(false);
const error = ref("");
const conflictNotice = ref("");

const panelOpen = ref(false);
const panelMode = ref<"detail" | "form">("detail");
const editing = ref(false);
const selectedId = ref<string | null>(null);
const originalStatus = ref<PartnerStoreStatus>("ACTIVE");
const slugTouched = ref(false);
const formError = ref("");
const deleteImpact = ref<{ id: string; name: string; count: number; status: PartnerStoreStatus } | null>(null);

const nameInputRef = ref<HTMLInputElement | null>(null);
const idInputRef = ref<HTMLInputElement | null>(null);
const hoursInputRef = ref<HTMLInputElement | null>(null);
const sortInputRef = ref<HTMLInputElement | null>(null);

const form = reactive({
  id: "",
  name: "",
  tagline: "",
  description: "",
  ownerName: "",
  contactInfo: "",
  themeTone: "orange" as PartnerStoreTone,
  status: "ACTIVE" as PartnerStoreStatus,
  dailyHours: "",
  sortOrder: 10,
});

const fieldErrors = reactive({
  id: "",
  name: "",
  dailyHours: "",
  sortOrder: "",
});

const toneOptions: { value: PartnerStoreTone; label: string; swatchClass: string }[] = [
  { value: "orange", label: "Cam ấm (Bếp & món nóng)", swatchClass: "tone-swatch--orange" },
  { value: "green", label: "Xanh thảo mộc (Sữa hạt & thanh mát)", swatchClass: "tone-swatch--green" },
  { value: "navy", label: "Xanh đêm DOP (Đặc sản chọn lọc)", swatchClass: "tone-swatch--navy" },
  { value: "purple", label: "Tím chiều (Bánh ngọt & trà chiều)", swatchClass: "tone-swatch--purple" },
  { value: "community", label: "Nâu cà phê (Gian hàng đồng nghiệp)", swatchClass: "tone-swatch--community" },
];

function toneLabel(tone: string): string {
  return toneOptions.find((item) => item.value === tone)?.label.split(" (")[0] ?? "Cam ấm";
}

function slugifyVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function onNameInput() {
  fieldErrors.name = "";
  if (!editing.value && !slugTouched.value) {
    form.id = slugifyVi(form.name);
    fieldErrors.id = "";
  }
}

function onSlugInput() {
  slugTouched.value = true;
  fieldErrors.id = "";
}

const selectedStore = computed<PartnerStoreAdmin | null>(() =>
  selectedId.value ? s.partnerStores.find((item) => item.id === selectedId.value) ?? null : null,
);

const productsByStore = computed(() => {
  const map = new Map<string, AdminProduct[]>();
  for (const product of s.products) {
    if (!product.partnerStoreId) continue;
    const list = map.get(product.partnerStoreId) ?? [];
    list.push(product);
    map.set(product.partnerStoreId, list);
  }
  return map;
});

function linkedProducts(storeId: string): AdminProduct[] {
  return productsByStore.value.get(storeId) ?? [];
}

function effectiveTotalProducts(store: PartnerStoreAdmin): number {
  const local = linkedProducts(store.id).length;
  return Math.max(store.totalProducts, local);
}

const openNowCount = computed(() => s.partnerStores.filter((st) => st.isOpenNow).length);
const pausedOrOutsideCount = computed(
  () => s.partnerStores.filter((st) => st.status === "PAUSED" || (st.status === "ACTIVE" && !st.isOpenNow)).length,
);
const totalLinkedSkus = computed(() =>
  s.partnerStores.reduce((sum, st) => sum + effectiveTotalProducts(st), 0),
);

const kpiItems = computed<KpiMetricItem[]>(() => [
  {
    id: "ALL",
    code: "Gian hàng",
    tag: "Tổng số",
    label: "Gian hàng trong hệ thống",
    value: `${s.partnerStores.length}`,
    delta: "",
    deltaTone: "sky",
    tone: "sky",
    hint: "Xem tất cả gian hàng ›",
  },
  {
    id: "ACTIVE",
    code: "Trạng thái",
    tag: "Nhận đơn",
    label: "Đang mở nhận đơn ngay",
    value: `${openNowCount.value}`,
    delta: "",
    deltaTone: "up",
    tone: "neon",
    hint: "Lọc gian hàng đang mở ›",
  },
  {
    id: "PAUSED",
    code: "Tạm dừng",
    tag: "Khóa đơn",
    label: "Tạm nghỉ / Ngoài khung giờ",
    value: `${pausedOrOutsideCount.value}`,
    delta: "",
    deltaTone: "warn",
    tone: "amber",
    hint: "Lọc gian hàng tạm nghỉ ›",
  },
  {
    id: "SKUS",
    code: "Liên kết",
    tag: "SKU",
    label: "Sản phẩm gắn gian hàng",
    value: `${totalLinkedSkus.value}`,
    delta: "",
    deltaTone: "sky",
    tone: "sky",
    hint: "Mở trên Sản phẩm & Kho ›",
  },
]);

function handleKpiSelect(id: string) {
  if (id === "SKUS") {
    void router.push({ path: "/products", query: { store: "partner_all" } });
    return;
  }
  if (id === "ALL" || id === "ACTIVE" || id === "PAUSED") {
    statusFilter.value = id;
  }
}

const statusTabs = computed(() => [
  { value: "ALL" as const, label: "Tất cả", count: s.partnerStores.length },
  { value: "PENDING" as const, label: "Chờ duyệt", count: s.partnerStores.filter(st => st.status === "PENDING").length },
  {
    value: "ACTIVE" as const,
    label: "Đang hoạt động",
    count: s.partnerStores.filter((st) => st.status === "ACTIVE").length,
  },
  {
    value: "PAUSED" as const,
    label: "Tạm nghỉ",
    count: s.partnerStores.filter((st) => st.status === "PAUSED").length,
  },
  {
    value: "ARCHIVED" as const,
    label: "Lưu trữ",
    count: s.partnerStores.filter((st) => st.status === "ARCHIVED").length,
  },
]);

const filteredStores = computed(() =>
  s.partnerStores.filter((st) => {
    if (statusFilter.value !== "ALL" && st.status !== statusFilter.value) return false;
    return matchesAdminSearch(
      searchQuery.value,
      st.id,
      st.name,
      st.tagline,
      st.ownerName,
      st.contactInfo,
      st.dailyHours ?? "",
    );
  }),
);

function availabilityMeta(store: PartnerStoreAdmin): {
  label: string;
  tone: "neon" | "amber" | "coral" | "sky";
  sub: string;
} {
  if (store.status === "PENDING") {
    return { label: "Chờ duyệt hồ sơ", tone: "amber", sub: "Chưa hiển thị cho khách" };
  }
  if (store.status === "ARCHIVED") {
    return { label: "Đã lưu trữ", tone: "sky", sub: "Ẩn khỏi Storefront" };
  }
  if (store.status === "PAUSED") {
    return { label: "Đang tạm nghỉ", tone: "amber", sub: "Khóa thêm giỏ & đặt mua" };
  }
  if (store.status === "ACTIVE" && store.availability === "paused") {
    return { label: "Chủ quầy tạm nghỉ", tone: "amber", sub: "Chủ quầy có thể mở bán lại" };
  }
  if (!store.isOpenNow) {
    return { label: "Ngoài giờ mở bán", tone: "amber", sub: "Tự mở lại theo khung giờ" };
  }
  return { label: "Đang nhận đơn", tone: "neon", sub: "Khách có thể đặt ngay" };
}

function productPriceText(product: AdminProduct): string {
  const base = baseSaleUnit(product);
  const price = base?.price ?? product.price;
  return `${money(price)} / ${stockUnitName(product)}`;
}

async function refreshAll(notify = false, force = false) {
  if (!force && busy.value) return;
  busy.value = true;
  if (!s.partnerStores.length) loadingInitial.value = true;
  error.value = "";
  conflictNotice.value = "";
  if (notify) revenueRefresh.value++;
  try {
    await Promise.all([s.loadPartnerStores(), s.load({ skipPartnerStores: true })]);
    if (notify) showToast("Đã cập nhật danh sách gian hàng & SKU liên kết", "neon");
  } catch (e) {
    error.value =
      e instanceof Error
        ? `Không tải được danh sách gian hàng: ${e.message}`
        : "Không tải được danh sách gian hàng. Vui lòng thử lại.";
  } finally {
    busy.value = false;
    loadingInitial.value = false;
  }
}

onMounted(() => {
  void refreshAll(false);
});

function clearFieldErrors() {
  fieldErrors.id = "";
  fieldErrors.name = "";
  fieldErrors.dailyHours = "";
  fieldErrors.sortOrder = "";
  formError.value = "";
}

function resetFormValues() {
  form.id = "";
  form.name = "";
  form.tagline = "";
  form.description = "";
  form.ownerName = "";
  form.contactInfo = "";
  form.themeTone = "orange";
  form.status = "ACTIVE";
  form.dailyHours = "";
  form.sortOrder = Math.max(10, (s.partnerStores.length + 1) * 10);
  slugTouched.value = false;
  clearFieldErrors();
}

function openDetail(store: PartnerStoreAdmin, event?: MouseEvent) {
  if (busy.value) return;
  if (event) focusAdminRowAction(event, `partner-store:view:${store.id}`);
  selectedId.value = store.id;
  editing.value = false;
  clearFieldErrors();
  panelMode.value = "detail";
  panelOpen.value = true;
}

function startCreate() {
  if (!mayManage.value || busy.value) return;
  resetFormValues();
  editing.value = false;
  selectedId.value = null;
  panelMode.value = "form";
  panelOpen.value = true;
  void nextTick(() => nameInputRef.value?.focus());
}

function startEdit(store: PartnerStoreAdmin) {
  if (!mayManage.value || busy.value || store.selfManaged) return;
  clearFieldErrors();
  editing.value = true;
  selectedId.value = store.id;
  originalStatus.value = store.status;
  slugTouched.value = true;
  form.id = store.id;
  form.name = store.name;
  form.tagline = store.tagline;
  form.description = store.description;
  form.ownerName = store.ownerName;
  form.contactInfo = store.contactInfo;
  form.themeTone = store.themeTone;
  form.status = store.status;
  form.dailyHours = store.dailyHours ?? "";
  form.sortOrder = store.sortOrder;
  panelMode.value = "form";
  panelOpen.value = true;
  void nextTick(() => nameInputRef.value?.focus());
}

function closePanel() {
  if (busy.value || confirmOpen.value) return;
  panelOpen.value = false;
  clearFieldErrors();
}

function validateForm(): HTMLInputElement | null {
  clearFieldErrors();
  if (!form.name.trim()) {
    fieldErrors.name = "Vui lòng nhập tên gian hàng.";
    return nameInputRef.value;
  }
  const slug = form.id.trim().toLowerCase();
  if (!editing.value) {
    if (!slug || slug.length < 2 || slug.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      fieldErrors.id = "Mã gian hàng gồm 2–64 ký tự chữ thường không dấu, số và dấu gạch ngang (ví dụ: bep-nha-may).";
      return idInputRef.value;
    }
  }
  const hours = form.dailyHours.trim();
  if (hours && !/^([01]\d|2[0-3]):[0-5]\d\s*[-–—]\s*([01]\d|2[0-3]):[0-5]\d$/.test(hours)) {
    fieldErrors.dailyHours = "Nhập đúng định dạng HH:MM - HH:MM (ví dụ: 08:30 - 17:30) hoặc để trống nếu mở cả ngày.";
    return hoursInputRef.value;
  }
  if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0 || form.sortOrder > 100000) {
    fieldErrors.sortOrder = "Thứ tự hiển thị phải là số nguyên từ 0 đến 100.000.";
    return sortInputRef.value;
  }
  return null;
}

async function saveForm() {
  if (!mayManage.value || busy.value || confirmOpen.value) return;
  const firstInvalid = validateForm();
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }
  if (
    editing.value &&
    originalStatus.value === "ACTIVE" &&
    (form.status === "PAUSED" || form.status === "ARCHIVED")
  ) {
    const count = selectedStore.value ? effectiveTotalProducts(selectedStore.value) : 0;
    const confirmed = await askConfirm(
      form.status === "ARCHIVED" ? "Lưu trữ gian hàng?" : "Tạm nghỉ nhận đơn gian hàng?",
      form.status === "ARCHIVED"
        ? `Gian hàng “${form.name.trim()}” và ${count} SKU liên kết sẽ ẩn khỏi Storefront. Bạn vẫn có thể khôi phục sau.`
        : `Gian hàng “${form.name.trim()}” sẽ tạm khóa thêm giỏ và thanh toán đối với ${count} SKU liên kết trên Storefront.`,
      "amber",
    );
    if (!confirmed) return;
  }

  busy.value = true;
  formError.value = "";
  conflictNotice.value = "";
  try {
    const payload = {
      name: form.name.trim(),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      ownerName: form.ownerName.trim(),
      contactInfo: form.contactInfo.trim(),
      themeTone: form.themeTone,
      status: form.status,
      dailyHours: form.dailyHours.trim() ? form.dailyHours.trim() : null,
      sortOrder: form.sortOrder,
    };
    if (editing.value && selectedId.value) {
      const saved = await s.updatePartnerStore(selectedId.value, {
        ...payload,
        expectedStatus: originalStatus.value,
      });
      await s.load().catch(() => undefined);
      selectedId.value = saved.id;
      originalStatus.value = saved.status;
      panelMode.value = "detail";
      showToast(`Đã cập nhật gian hàng // ${saved.name}`, "neon");
    } else {
      const saved = await s.createPartnerStore({
        id: form.id.trim().toLowerCase(),
        ...payload,
      });
      selectedId.value = saved.id;
      panelMode.value = "detail";
      showToast(`Đã tạo gian hàng // ${saved.name}`, "neon");
    }
  } catch (e) {
    if (e instanceof AdminRequestError && e.status === 409) {
      await refreshAll(false, true).catch(() => undefined);
      formError.value = e.message;
    } else {
      formError.value = e instanceof Error ? e.message : "Lưu thông tin gian hàng thất bại.";
    }
  } finally {
    busy.value = false;
  }
}

async function toggleStoreStatus(store: PartnerStoreAdmin, targetStatus: PartnerStoreStatus) {
  if (!mayManage.value || busy.value || confirmOpen.value) return;
  const count = effectiveTotalProducts(store);
  const meta =
    store.status === "PENDING" && targetStatus === "ACTIVE"
      ? {
          title: "Duyệt mở gian hàng?",
          message: `Cho phép “${store.name}” mở gian hàng. Chủ gian hàng tự quản lý hàng hóa, tồn kho, voucher và giao đơn.`,
          tone: "neon" as const,
        }
      : targetStatus === "PAUSED"
      ? {
          title: "Tạm nghỉ nhận đơn?",
          message: `Tạm nghỉ gian hàng “${store.name}”? ${count} SKU liên kết (và các combo chứa món của quầy) sẽ ngừng nhận đơn mới ngay lập tức trên Storefront, tồn kho vật lý được giữ nguyên.`,
          tone: "amber" as const,
        }
      : targetStatus === "ARCHIVED"
        ? {
            title: "Lưu trữ gian hàng?",
            message: `Lưu trữ gian hàng “${store.name}”? Gian hàng và ${count} SKU liên kết sẽ ẩn khỏi Storefront cho tới khi mở lại.`,
            tone: "coral" as const,
          }
        : {
            title: "Kích hoạt lại gian hàng?",
            message: `Kích hoạt lại “${store.name}”? Gian hàng chỉ nhận đơn trong giờ mở bán và khi chủ quầy không tạm nghỉ.`,
            tone: "neon" as const,
          };

  if (!(await askConfirm(meta.title, meta.message, meta.tone)) || busy.value) return;
  busy.value = true;
  error.value = "";
  conflictNotice.value = "";
  try {
    const updated = await s.updatePartnerStoreStatus(store.id, targetStatus, store.status);
    await s.load().catch(() => undefined);
    if (selectedId.value === store.id) {
      originalStatus.value = updated.status;
    }
    const availability = availabilityMeta(updated);
    const action = updated.status === "ACTIVE"
      ? (store.status === "PENDING" ? "Đã duyệt gian hàng" : "Đã kích hoạt lại")
      : updated.status === "PAUSED" ? "Đã tạm nghỉ" : "Đã lưu trữ";
    const detail = updated.status === "ACTIVE" ? ` · ${availability.label}` : "";
    showToast(`${action} // ${updated.name}${detail}`, updated.isOpenNow ? "neon" : "amber");
  } catch (e) {
    if (e instanceof AdminRequestError && e.status === 409) {
      await s.loadPartnerStores().catch(() => undefined);
      conflictNotice.value = e.message;
    } else {
      error.value = e instanceof Error ? e.message : "Không đổi được trạng thái gian hàng.";
    }
  } finally {
    busy.value = false;
  }
}

async function requestDeleteStore(store: PartnerStoreAdmin) {
  if (!mayManage.value || busy.value || confirmOpen.value || deleteImpact.value || store.selfManaged) return;
  const count = effectiveTotalProducts(store);
  if (count > 0) {
    deleteImpact.value = {
      id: store.id,
      name: store.name,
      count,
      status: store.status,
    };
    return;
  }
  const ok = await askConfirm(
    "Xác nhận xóa gian hàng",
    `Xóa vĩnh viễn gian hàng “${store.name}” (${store.id})? Gian hàng hiện không còn sản phẩm liên kết.`,
    "coral",
  );
  if (!ok || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await s.deletePartnerStore(store.id);
    if (selectedId.value === store.id) {
      panelOpen.value = false;
      selectedId.value = null;
    }
    showToast(`Đã xóa gian hàng // ${store.name}`, "neon");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Không thể xóa gian hàng.";
  } finally {
    busy.value = false;
  }
}

function goToStoreProducts(storeId: string) {
  deleteImpact.value = null;
  panelOpen.value = false;
  void router.push({ path: "/products", query: { store: storeId } });
}

async function pauseFromDeleteModal() {
  if (!deleteImpact.value) return;
  const target = s.partnerStores.find((st) => st.id === deleteImpact.value?.id);
  deleteImpact.value = null;
  if (target && target.status !== "PAUSED") {
    await toggleStoreStatus(target, "PAUSED");
  }
}

const shellActions = provideHeaderActions();
watchEffect(() =>
  shellActions.setActions([
    {
      type: "button",
      label: busy.value ? "Đang tải…" : "↻ Làm mới",
      variant: "filter",
      disabled: busy.value,
      onClick: () => {
        void refreshAll(true);
      },
    },
    ...(mayManage.value
      ? [
          {
            type: "module" as const,
            id: "create-partner-store",
            label: "Thêm gian hàng",
            primary: true,
            disabled: busy.value,
            onClick: startCreate,
          },
        ]
      : []),
  ]),
);
</script>

<template>
  <div class="pos-workspace pos-simple-page pos-partner-stores-page">
    <PosError :message="error" tone="coral" />
    <PosAlertBar v-if="conflictNotice" tone="amber" role="status">{{ conflictNotice }}</PosAlertBar>
    <PosSkeleton v-if="loadingInitial && !s.partnerStores.length" :lines="3" :blocks="2" />

    <section v-if="!loadingInitial || s.partnerStores.length" class="pos-kpis partner-kpis" aria-label="Chỉ số gian hàng liên kết">
      <KpiTicketCard
        v-for="kpi in kpiItems"
        :key="kpi.id"
        :item="kpi"
        @select="handleKpiSelect"
      />
    </section>

    <PartnerRevenuePanel v-if="maySeeRevenue" :refresh-key="revenueRefresh" />

    <section
      v-if="!loadingInitial || s.partnerStores.length"
      class="receipt-ticket pos-data-panel"
      :aria-busy="busy"
      aria-label="Danh sách gian hàng liên kết"
    >
      <div class="panel-head partner-panel-head">
        <div>
          <h2>Danh sách gian hàng liên kết</h2>
          <p>Duyệt hồ sơ và theo dõi trạng thái nhận đơn. Quầy tự vận hành tự quản hàng hóa, tồn kho và giao đơn.</p>
        </div>
        <div class="act-group">
          <span class="tag-pos tag-pos--sky">{{ filteredStores.length }} / {{ s.partnerStores.length }} QUẦY</span>
        </div>
      </div>

      <div class="partner-filter-bar" role="group" aria-label="Lọc trạng thái gian hàng">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          type="button"
          class="act-btn"
          :class="{ 'act-btn--primary': statusFilter === tab.value }"
          :aria-pressed="statusFilter === tab.value"
          @click="statusFilter = tab.value"
        >
          {{ tab.label }} · {{ tab.count }}
        </button>
      </div>

      <!-- DESKTOP TABLE -->
      <div class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Gian hàng</th>
              <th>Chủ quầy &amp; Liên hệ</th>
              <th>Khung giờ &amp; Nhận đơn</th>
              <th>SKU liên kết</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="st in filteredStores"
              :key="st.id"
              class="partner-row"
              @click="openDetail(st, $event)"
            >
              <td>
                <div class="partner-identity">
                  <span class="tone-swatch" :class="`tone-swatch--${st.themeTone}`" :title="toneLabel(st.themeTone)" />
                  <div class="partner-identity-text">
                    <button
                      type="button"
                      class="partner-name-btn"
                      :data-admin-row-focus="`partner-store:view:${st.id}`"
                      @click.stop="openDetail(st)"
                    >
                      {{ st.name }}
                    </button>
                    <div class="partner-sub-row">
                      <span class="mono partner-slug">{{ st.id }}</span>
                      <span v-if="st.selfManaged" class="tag-pos tag-pos--sky">Tự vận hành</span>
                      <span v-if="st.tagline" class="partner-tagline">· {{ st.tagline }}</span>
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <div class="partner-contact">
                  <strong>{{ st.ownerName || (st.selfManaged ? "Có tài khoản chủ quầy" : "Chưa gán chủ quầy") }}</strong>
                  <small>{{ st.contactInfo || "Chưa có thông tin liên hệ" }}</small>
                </div>
              </td>
              <td>
                <div class="partner-hours-cell">
                  <PosStatusTag
                    :label="availabilityMeta(st).label"
                    :tone="availabilityMeta(st).tone"
                    size="sm"
                  />
                  <small class="mono">{{ st.dailyHours ? `${st.dailyHours} (VN)` : "Mở xuyên ngày" }}</small>
                </div>
              </td>
              <td>
                <div class="partner-sku-cell">
                  <small v-if="st.selfManaged">{{ st.activeProducts }} đang bán / {{ effectiveTotalProducts(st) }} SKU</small>
                  <button v-else
                    type="button"
                    class="act-btn partner-sku-link"
                    :aria-label="`Xem ${effectiveTotalProducts(st)} SKU của ${st.name}`"
                    @click.stop="goToStoreProducts(st.id)"
                  >
                    {{ st.activeProducts }} đang bán / {{ effectiveTotalProducts(st) }} SKU ›
                  </button>
                  <small v-if="!st.selfManaged && st.outOfStockProducts > 0" class="partner-stock-warn partner-stock-warn--coral">
                    {{ st.outOfStockProducts }} mã hết hàng
                  </small>
                  <small v-else-if="!st.selfManaged && st.lowStockProducts > 0" class="partner-stock-warn partner-stock-warn--amber">
                    {{ st.lowStockProducts }} mã dưới định mức
                  </small>
                </div>
              </td>
              <td class="nowrap" @click.stop>
                <div class="act-group">
                  <button
                    v-if="mayManage && st.status === 'ACTIVE'"
                    type="button"
                    class="act-btn act-btn--amber"
                    :disabled="busy"
                    @click="toggleStoreStatus(st, 'PAUSED')"
                  >
                    Tạm nghỉ
                  </button>
                  <button
                    v-else-if="mayManage"
                    type="button"
                    class="act-btn act-btn--go"
                    :disabled="busy"
                    @click="toggleStoreStatus(st, 'ACTIVE')"
                  >
                    {{ st.status === "PENDING" ? "Duyệt mở" : "Mở bán" }}
                  </button>
                  <button
                    v-if="mayManage && !st.selfManaged"
                    type="button"
                    class="act-btn act-btn--primary"
                    :disabled="busy"
                    :data-admin-row-focus="`partner-store:edit:${st.id}`"
                    @click="startEdit(st)"
                  >
                    Sửa
                  </button>
                  <button
                    v-if="mayManage && !st.selfManaged"
                    type="button"
                    class="act-btn act-btn--coral"
                    :disabled="busy"
                    :aria-label="`Xóa gian hàng ${st.name}`"
                    @click="requestDeleteStore(st)"
                  >
                    Xóa
                  </button>
                  <button
                    v-if="!mayManage"
                    type="button"
                    class="act-btn"
                    @click="openDetail(st)"
                  >
                    Xem
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredStores.length === 0">
              <td colspan="5" class="pos-empty-cell">
                {{
                  searchQuery.trim() || statusFilter !== "ALL"
                    ? "Không có gian hàng phù hợp bộ lọc."
                    : "Chưa có gian hàng liên kết nào."
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- MOBILE TOUCH CARDS -->
      <div class="pos-mobile-list" aria-label="Danh sách gian hàng trên thiết bị di động">
        <div v-if="filteredStores.length === 0" class="pos-mobile-empty">
          {{
            searchQuery.trim() || statusFilter !== "ALL"
              ? "Không có gian hàng phù hợp bộ lọc."
              : "Chưa có gian hàng liên kết nào."
          }}
        </div>
        <div
          v-for="st in filteredStores"
          :key="`m-${st.id}`"
          class="pos-mobile-card partner-mobile-card"
          @click="openDetail(st, $event)"
        >
          <div class="pos-mobile-card-head">
            <div class="partner-identity">
              <span class="tone-swatch" :class="`tone-swatch--${st.themeTone}`" />
              <div>
                <div class="pos-mobile-card-title">{{ st.name }}</div>
                <div class="pos-mobile-card-sub mono">{{ st.id }}</div>
                <span v-if="st.selfManaged" class="tag-pos tag-pos--sky">Tự vận hành</span>
              </div>
            </div>
            <PosStatusTag
              :label="availabilityMeta(st).label"
              :tone="availabilityMeta(st).tone"
              size="sm"
            />
          </div>
          <p v-if="st.tagline" class="partner-mobile-tagline">{{ st.tagline }}</p>
          <div class="pos-mobile-card-meta">
            <div class="pos-mobile-card-kv">
              <span>Chủ quầy</span>
              <b>{{ st.ownerName || "—" }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Khung giờ</span>
              <b class="mono">{{ st.dailyHours || "Cả ngày" }}</b>
            </div>
            <div class="pos-mobile-card-kv">
              <span>Sản phẩm</span>
              <b>{{ st.activeProducts }} / {{ effectiveTotalProducts(st) }} SKU</b>
            </div>
          </div>
          <div class="pos-mobile-card-actions partner-mobile-actions" @click.stop>
            <button v-if="st.selfManaged" type="button" class="act-btn" :data-admin-row-focus="`partner-store:view:${st.id}`" @click="openDetail(st)">Xem hồ sơ</button>
            <button
              v-else type="button"
              class="act-btn"
              @click="goToStoreProducts(st.id)"
            >
              Xem SKU ({{ effectiveTotalProducts(st) }})
            </button>
            <button
              v-if="mayManage && st.status === 'ACTIVE'"
              type="button"
              class="act-btn act-btn--amber"
              :disabled="busy"
              @click="toggleStoreStatus(st, 'PAUSED')"
            >
              Tạm nghỉ
            </button>
            <button
              v-else-if="mayManage"
              type="button"
              class="act-btn act-btn--go"
              :disabled="busy"
              @click="toggleStoreStatus(st, 'ACTIVE')"
            >
              {{ st.status === "PENDING" ? "Duyệt mở" : "Mở bán" }}
            </button>
            <button
              v-if="mayManage && !st.selfManaged"
              type="button"
              class="act-btn act-btn--primary"
              :disabled="busy"
              @click="startEdit(st)"
            >
              Sửa
            </button>
            <button
              v-if="mayManage && !st.selfManaged"
              type="button"
              class="act-btn act-btn--coral"
              :disabled="busy"
              @click="requestDeleteStore(st)"
            >
              Xóa
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>

  <!-- RIGHT PANEL: DETAIL & FORM -->
  <Teleport to="body">
    <PosRightPanel
      :is-open="panelOpen"
      :title="
        panelMode === 'form'
          ? editing
            ? `Cập nhật · ${form.name || selectedStore?.name || 'Gian hàng'}`
            : 'Thêm gian hàng liên kết'
          : selectedStore?.name || 'Chi tiết gian hàng'
      "
      width="640px"
      max-width="96vw"
      tone="neon"
      :busy="busy || confirmOpen"
      @update:is-open="closePanel"
    >
      <template #body>
        <!-- DETAIL MODE -->
        <div v-if="panelMode === 'detail' && selectedStore" class="partner-detail-view">
          <section class="partner-detail-hero">
            <div class="partner-detail-badges">
              <PosStatusTag
                :label="availabilityMeta(selectedStore).label"
                :tone="availabilityMeta(selectedStore).tone"
              />
              <span class="partner-tone-chip">
                <span class="tone-swatch" :class="`tone-swatch--${selectedStore.themeTone}`" />
                Sân khấu: {{ toneLabel(selectedStore.themeTone) }}
              </span>
              <span v-if="selectedStore.selfManaged" class="tag-pos tag-pos--sky">Tự vận hành</span>
              <span class="mono partner-detail-id">Mã: {{ selectedStore.id }}</span>
            </div>
            <p v-if="selectedStore.tagline" class="partner-detail-tagline">{{ selectedStore.tagline }}</p>
            <p v-if="selectedStore.description" class="partner-detail-desc">{{ selectedStore.description }}</p>

            <dl class="partner-detail-grid">
              <div>
                <dt>Người phụ trách / Chủ quầy</dt>
                <dd>{{ selectedStore.ownerName || "Chưa cập nhật" }}</dd>
              </div>
              <div>
                <dt>Liên hệ công khai</dt>
                <dd>{{ selectedStore.contactInfo || "Chưa cập nhật" }}</dd>
              </div>
              <div v-if="selectedStore.operationsContact">
                <dt>Liên hệ vận hành (không công khai)</dt>
                <dd>{{ selectedStore.operationsContact }}</dd>
              </div>
              <div>
                <dt>Khung giờ nhận đơn (UTC+7)</dt>
                <dd class="mono">{{ selectedStore.dailyHours || "Mở xuyên ngày" }}</dd>
              </div>
              <div>
                <dt>Thứ tự ưu tiên kệ</dt>
                <dd class="mono">#{{ selectedStore.sortOrder }}</dd>
              </div>
            </dl>
          </section>

          <PosAlertBar v-if="selectedStore.selfManaged" tone="sky">
            Chủ quầy trực tiếp nhập hàng, quản lý sản phẩm, voucher và giao đơn. DOP chỉ duyệt hồ sơ và theo dõi doanh thu.
          </PosAlertBar>
          <section v-else class="partner-detail-skus" aria-labelledby="partner-skus-heading">
            <div class="partner-detail-skus-head">
              <div>
                <h3 id="partner-skus-heading">
                  Sản phẩm ký gửi / liên kết ({{ linkedProducts(selectedStore.id).length }})
                </h3>
                <p>Gán hoặc gỡ SKU tại màn hình Sản phẩm &amp; Kho.</p>
              </div>
              <PosButton @click="goToStoreProducts(selectedStore.id)">
                Mở trên Sản phẩm &amp; Kho ›
              </PosButton>
            </div>

            <div v-if="!linkedProducts(selectedStore.id).length" class="partner-empty-skus">
              Chưa có sản phẩm nào gắn với gian hàng này. Mở <b>Sản phẩm &amp; Kho</b> để chọn gian hàng cho SKU.
            </div>

            <ul v-else class="partner-sku-list">
              <li v-for="prod in linkedProducts(selectedStore.id)" :key="prod.id" class="partner-sku-item">
                <div class="partner-sku-thumb">
                  <img
                    v-if="resolveAdminProductImageUrl(prod.imagePath)"
                    :src="resolveAdminProductImageUrl(prod.imagePath)"
                    :alt="prod.name"
                    loading="lazy"
                  />
                  <span v-else class="mono">SKU</span>
                </div>
                <div class="partner-sku-info">
                  <strong>{{ prod.name }}</strong>
                  <small class="mono">{{ prod.id }} · {{ productPriceText(prod) }}</small>
                </div>
                <div class="partner-sku-stock">
                  <span class="mono">Khả dụng: {{ stockSignals(prod).available }}</span>
                  <PosStatusTag
                    :label="prod.active ? stockSignals(prod).stockLabel : 'Ngừng bán'"
                    :tone="prod.active ? stockSignals(prod).stockTone : 'sky'"
                    size="sm"
                  />
                </div>
              </li>
            </ul>
          </section>
        </div>

        <!-- FORM MODE -->
        <form
          v-else-if="panelMode === 'form'"
          id="partner-store-form"
          class="partner-form"
          novalidate
          @submit.prevent="saveForm"
        >
          <PosError v-if="formError" :message="formError" tone="coral" />

          <div class="partner-form-grid">
            <label class="partner-field">
              <span>Tên gian hàng *</span>
              <input
                ref="nameInputRef"
                v-model="form.name"
                type="text"
                maxlength="120"
                :disabled="busy"
                placeholder="Ví dụ: Bếp Nhà Mây"
                :aria-invalid="!!fieldErrors.name || undefined"
                required
                @input="onNameInput"
              />
              <small v-if="fieldErrors.name" class="field-error" role="alert">{{ fieldErrors.name }}</small>
            </label>

            <label class="partner-field">
              <span>Mã gian hàng (slug URL) *</span>
              <input
                ref="idInputRef"
                v-model="form.id"
                type="text"
                maxlength="64"
                class="mono"
                :disabled="busy"
                :readonly="editing"
                placeholder="bep-nha-may"
                :aria-invalid="!!fieldErrors.id || undefined"
                required
                @input="onSlugInput"
              />
              <small v-if="fieldErrors.id" class="field-error" role="alert">{{ fieldErrors.id }}</small>
              <small v-else class="field-hint">
                {{ editing ? "Mã định danh cố định cho URL /products?store=…" : "Dùng trên đường dẫn kệ hàng Storefront." }}
              </small>
            </label>
          </div>

          <label class="partner-field">
            <span>Khẩu hiệu / Mô tả ngắn trên thẻ gian hàng</span>
            <input
              v-model="form.tagline"
              type="text"
              maxlength="180"
              :disabled="busy"
              placeholder="Ví dụ: Cơm nhà & đồ ăn vặt thủ công chuẩn bị mới mỗi sáng"
            />
          </label>

          <div class="partner-form-grid">
            <label class="partner-field">
              <span>Người phụ trách / Chủ quầy</span>
              <input
                v-model="form.ownerName"
                type="text"
                maxlength="120"
                :disabled="busy"
                placeholder="Ví dụ: Chị Mây · Khối Vận hành"
              />
            </label>

            <label class="partner-field">
              <span>Thông tin liên hệ / Điểm giao nhận</span>
              <input
                v-model="form.contactInfo"
                type="text"
                maxlength="180"
                :disabled="busy"
                placeholder="Ví dụ: Tầng 5 · Ext 204 / Zalo nội bộ"
              />
            </label>
          </div>

          <div class="partner-form-grid">
            <label class="partner-field">
              <span>Khung giờ nhận đơn hằng ngày (UTC+7)</span>
              <input
                ref="hoursInputRef"
                v-model="form.dailyHours"
                type="text"
                maxlength="32"
                class="mono"
                :disabled="busy"
                placeholder="08:30 - 17:30 (để trống = mở cả ngày)"
                :aria-invalid="!!fieldErrors.dailyHours || undefined"
                @input="fieldErrors.dailyHours = ''"
              />
              <small v-if="fieldErrors.dailyHours" class="field-error" role="alert">{{ fieldErrors.dailyHours }}</small>
              <small v-else class="field-hint">Ngoài khung giờ này, Storefront tự động khóa đặt món.</small>
            </label>

            <label class="partner-field">
              <span>Thứ tự ưu tiên hiển thị</span>
              <input
                ref="sortInputRef"
                v-model.number="form.sortOrder"
                type="number"
                min="0"
                max="100000"
                step="1"
                class="mono"
                :disabled="busy"
                :aria-invalid="!!fieldErrors.sortOrder || undefined"
                @input="fieldErrors.sortOrder = ''"
              />
              <small v-if="fieldErrors.sortOrder" class="field-error" role="alert">{{ fieldErrors.sortOrder }}</small>
              <small v-else class="field-hint">Số nhỏ đứng trước trên trang Cộng đồng &amp; Trang chủ V2.</small>
            </label>
          </div>

          <div class="partner-form-grid">
            <label class="partner-field">
              <span>Tông màu sân khấu (Storefront V2)</span>
              <select v-model="form.themeTone" :disabled="busy">
                <option v-for="opt in toneOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </label>

            <label class="partner-field">
              <span>Trạng thái vận hành</span>
              <select v-model="form.status" :disabled="busy">
                <option value="ACTIVE">Đang mở bán (nhận đơn)</option>
                <option value="PAUSED">Tạm nghỉ nhận đơn</option>
                <option v-if="editing" value="ARCHIVED">Lưu trữ (ẩn khỏi Storefront)</option>
              </select>
            </label>
          </div>

          <label class="partner-field">
            <span>Giới thiệu chi tiết gian hàng</span>
            <textarea
              v-model="form.description"
              rows="3"
              maxlength="1500"
              :disabled="busy"
              placeholder="Giới thiệu nguồn nguyên liệu, lịch ra món hoặc lưu ý giao nhận nội bộ…"
            />
          </label>
        </form>
      </template>

      <template #foot>
        <template v-if="panelMode === 'detail' && selectedStore">
          <button type="button" class="pos-btn" :disabled="busy" @click="closePanel">Đóng</button>
          <button
            v-if="mayManage && selectedStore.status === 'ACTIVE'"
            type="button"
            class="pos-btn pos-btn--amber"
            :disabled="busy"
            @click="toggleStoreStatus(selectedStore, 'PAUSED')"
          >
            Tạm nghỉ nhận đơn
          </button>
          <button
            v-else-if="mayManage"
            type="button"
            class="pos-btn"
            :disabled="busy"
            @click="toggleStoreStatus(selectedStore, 'ACTIVE')"
          >
            {{ selectedStore.status === "PENDING" ? "Duyệt mở gian hàng" : "Mở bán lại" }}
          </button>
          <button
            v-if="mayManage && selectedStore.selfManaged && selectedStore.status !== 'ARCHIVED'"
            type="button"
            class="pos-btn pos-btn--coral"
            :disabled="busy"
            @click="toggleStoreStatus(selectedStore, 'ARCHIVED')"
          >
            Lưu trữ
          </button>
          <button
            v-if="mayManage && !selectedStore.selfManaged"
            type="button"
            class="pos-btn pos-btn--primary"
            :disabled="busy"
            @click="startEdit(selectedStore)"
          >
            Sửa gian hàng
          </button>
        </template>
        <template v-else-if="panelMode === 'form'">
          <button
            type="button"
            class="pos-btn"
            :disabled="busy"
            @click="editing && selectedStore ? (panelMode = 'detail') : closePanel()"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="partner-store-form"
            class="pos-btn pos-btn--primary"
            :disabled="busy"
          >
            {{ busy ? "Đang lưu…" : editing ? "Lưu cập nhật" : "Tạo gian hàng" }}
          </button>
        </template>
      </template>
    </PosRightPanel>
  </Teleport>

  <!-- LINKED SKU DELETE GUARD MODAL -->
  <PosModalSheet
    :is-open="!!deleteImpact"
    title="Chưa thể xóa gian hàng còn sản phẩm"
    tone="amber"
    :footer-actions="false"
    @update:is-open="deleteImpact = null"
  >
    <template #body>
      <p v-if="deleteImpact" class="pos-confirm-desc">
        Gian hàng <strong>“{{ deleteImpact.name }}”</strong> đang gắn với
        <strong>{{ deleteImpact.count }} sản phẩm liên kết</strong> (bao gồm cả SKU đang bán hoặc đã ngừng bán).
        Để bảo toàn lịch sử đơn và đối soát, hãy gỡ liên kết các SKU này trước khi xóa hoặc chuyển gian hàng sang
        <strong>Tạm nghỉ</strong>.
      </p>
    </template>
    <template #footer>
      <button type="button" class="pos-btn" @click="deleteImpact = null">Đóng</button>
      <button
        v-if="deleteImpact && deleteImpact.status === 'ACTIVE'"
        type="button"
        class="pos-btn pos-btn--amber"
        @click="pauseFromDeleteModal"
      >
        Chuyển sang Tạm nghỉ
      </button>
      <button
        v-if="deleteImpact"
        type="button"
        class="pos-btn pos-btn--primary"
        @click="goToStoreProducts(deleteImpact.id)"
      >
        Xem {{ deleteImpact.count }} SKU liên kết
      </button>
    </template>
  </PosModalSheet>

  <Teleport to="body">
    <PosModalSheet
      :is-open="confirmOpen"
      :title="confirmTitle"
      :tone="confirmTone"
      @update:is-open="finishConfirm(false)"
      @confirm="finishConfirm(true)"
    >
      <template #body>
        <p class="pos-confirm-desc">{{ confirmMessage }}</p>
      </template>
    </PosModalSheet>
  </Teleport>
</template>

<style scoped>
.partner-kpis {
  margin-bottom: 14px;
}

.partner-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 0 14px;
}

.partner-row {
  cursor: pointer;
}

.partner-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.partner-identity-text {
  min-width: 0;
}

.partner-name-btn {
  background: none;
  border: 0;
  padding: 0;
  color: var(--text-ink);
  font: inherit;
  font-weight: 800;
  text-align: left;
  cursor: pointer;
}

.partner-name-btn:hover {
  color: var(--neon);
}

.partner-sub-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: 2px;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-slug {
  color: var(--sky);
}

.partner-tagline {
  color: var(--text-sub);
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 34ch;
  white-space: nowrap;
}

.tone-swatch {
  width: 14px;
  height: 32px;
  border-radius: 6px;
  flex-shrink: 0;
  border: 1px solid var(--line-bright);
}

.tone-swatch--orange {
  background: #e56a2c;
}
.tone-swatch--green {
  background: #1f7a4c;
}
.tone-swatch--navy {
  background: #1b365d;
}
.tone-swatch--purple {
  background: #5b3a70;
}
.tone-swatch--community {
  background: #6b4423;
}

.partner-contact,
.partner-hours-cell,
.partner-sku-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.partner-contact strong {
  font-size: var(--fs-sm);
  color: var(--text-ink);
}

.partner-contact small,
.partner-hours-cell small {
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-sku-link {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
}

.partner-stock-warn {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs, 11px);
  font-weight: 700;
}

.partner-stock-warn--coral {
  color: var(--coral);
}

.partner-stock-warn--amber {
  color: var(--amber);
}

.partner-mobile-tagline {
  margin: 6px 0 10px;
  color: var(--text-sub);
  font-size: var(--fs-xs);
}

.partner-detail-view {
  display: grid;
  gap: 18px;
}

.partner-detail-hero {
  display: grid;
  gap: 12px;
  padding: 14px;
  border-radius: var(--radius-md, 10px);
  background: var(--surface-elev);
  border: 1px solid var(--line-crisp);
}

.partner-detail-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.partner-tone-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--surface-panel);
  border: 1px solid var(--line-bright);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-sub);
}

.partner-tone-chip .tone-swatch {
  width: 10px;
  height: 10px;
  border-radius: 999px;
}

.partner-detail-id {
  margin-left: auto;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-detail-tagline {
  margin: 0;
  font-size: var(--fs-md, 15px);
  font-weight: 700;
  color: var(--text-ink);
}

.partner-detail-desc {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--text-sub);
  line-height: 1.5;
  white-space: pre-line;
}

.partner-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  margin: 4px 0 0;
  padding-top: 10px;
  border-top: 1px dashed var(--line-crisp);
}

.partner-detail-grid dt {
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-detail-grid dd {
  margin: 2px 0 0;
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-ink);
}

.partner-detail-skus {
  display: grid;
  gap: 12px;
}

.partner-detail-skus-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.partner-detail-skus-head h3 {
  margin: 0;
  font-size: var(--fs-md, 15px);
  color: var(--text-ink);
}

.partner-detail-skus-head p {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-empty-skus {
  padding: 16px;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--line-bright);
  color: var(--text-sub);
  font-size: var(--fs-sm);
}

.partner-sku-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.partner-sku-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: var(--radius-sm);
  background: var(--surface-elev);
  border: 1px solid var(--line-crisp);
}

.partner-sku-thumb {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: var(--surface-panel);
  border: 1px solid var(--line-bright);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.partner-sku-thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.partner-sku-thumb span {
  font-size: var(--fs-2xs, 11px);
  color: var(--text-dim);
}

.partner-sku-info {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.partner-sku-info strong {
  font-size: var(--fs-sm);
  color: var(--text-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.partner-sku-info small {
  font-size: var(--fs-xs);
  color: var(--text-dim);
}

.partner-sku-stock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  font-size: var(--fs-xs);
  color: var(--text-sub);
}

.partner-form {
  display: grid;
  gap: 14px;
}

.partner-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.partner-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  color: var(--text-sub);
  font-size: var(--fs-xs);
  font-weight: 700;
}

.partner-field input,
.partner-field select,
.partner-field textarea {
  width: 100%;
  min-height: 42px;
  padding: 8px 11px;
  background: var(--surface-elev);
  color: var(--text-ink);
  border: 1px solid var(--line-bright);
  border-radius: var(--radius-sm);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: 500;
}

.partner-field textarea {
  min-height: 84px;
  resize: vertical;
}

.partner-field input:read-only {
  color: var(--text-dim);
}

.partner-field input[aria-invalid="true"] {
  border-color: var(--coral);
}

.field-error {
  color: var(--coral);
  font-weight: 700;
  font-size: var(--fs-xs);
}

.field-hint {
  color: var(--text-dim);
  font-weight: 500;
  font-size: var(--fs-xs);
}

@media (max-width: 640px) {
  .partner-form-grid,
  .partner-detail-grid {
    grid-template-columns: 1fr;
  }

  .partner-field input,
  .partner-field select,
  .partner-field textarea {
    min-height: 44px;
    font-size: 16px;
  }

  .partner-mobile-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .partner-mobile-actions .act-btn {
    min-height: 44px;
    justify-content: center;
  }
}
</style>
