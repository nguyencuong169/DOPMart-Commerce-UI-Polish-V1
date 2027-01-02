<script setup lang="ts">
import PosButton from "../components/common/PosButton.vue";
import OrderItemThumb from "../components/common/OrderItemThumb.vue";
import PosModalSheet from '../components/common/PosModalSheet.vue';
import {useConfirmDialog} from '../composables/useConfirmDialog';
const {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm}=useConfirmDialog();

import { ref, nextTick, onMounted, onUnmounted, computed, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import { isPeriodKey, vietnamPeriod, type PeriodKey } from '../composables/periodFilter';
import { useDialogFocus } from '../composables/useDialogFocus';
import { adminRequest, AdminRequestError, staff } from "../auth";
import PosError from "../components/common/PosError.vue";
import PosAlertBar from "../components/common/PosAlertBar.vue";
import PosSkeleton from "../components/common/PosSkeleton.vue";
import PosStatusTag from "../components/common/PosStatusTag.vue";
import PosPagination from "../components/common/PosPagination.vue";
import { provideHeaderActions } from "../composables/useHeaderActions";
import { useAdminHeaderSearch } from "../composables/useAdminHeaderSearch";
import { useAdminEvents } from "../composables/useAdminEvents";
import { orderChannel, orderItemName, orderItemNames, orderDateTime, orderTime, receiptUnit } from "../utils/orderDisplay";
import { printOrderReceiptPaper } from "../utils/orderReceiptPrint";
import { receiptFootStatusText, receiptDiscountReconciliation, receiptTender } from "../utils/orderReceiptPresentation";

type StatusEvent = {id:string;status:string;staffId:string|null;staffName:string|null;createdAt:string};
type PackingLine = { productName: string; unitName: string | null; quantity: number };
type Order = {
  groupOrder?: {
    id: string; name: string; memberCount: number;
    allocationSource: 'snapshot' | 'unavailable';
    memberAllocations: { customerName: string; items: (PackingLine & { components?: PackingLine[] })[] }[] | null;
  } | null;
  statusHistory?: StatusEvent[];
  partialFulfillment?: boolean;
  guestFulfillment?: "pickup" | "delivery" | null;
  id: string;
  status: string;
  subtotal?: number;
  shippingFee?: number;
  discount?: number;
  merchandiseDiscount?: number;
  shippingDiscount?: number;
  promotionCode?: string | null;
  total: number;
  prepaidAmount?: number | null;
  amountDue?: number | null;
  recipient: string;
  customer?: { name?: string | null } | null;
  address: string;
  phone: string;
  payment?: string | null;
  channel?: string | null;
  createdAt: string;
  combos?: {comboId:string;name:string;quantity:number;unitPrice:number}[];
  items: {
    id: string;
    productId: string;
    productNameAtSale?: string | null;
    imagePath?: string | null;
    unitName?: string | null;
    unitMultiplier?: number;
    sourceComboId?: string | null;
    partnerStore?: { id: string; name: string } | null;
    quantity: number;
    unitPrice: number;
  }[];
};
type Worklist = {
  rows: Order[];
  counts: Record<string, number>;
  scopeTotal: number;
  backlogCount: number;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filteredTotal: string;
};
const route = useRoute();
const router = useRouter();
type WorklistSnapshot = {
  key: string;
  scopeKey: string;
  list: Worklist;
  receivedAt: string;
  stale: boolean;
};
const snapshot = ref<WorklistSnapshot | null>(null);
const failure = ref<{ key: string; message: string } | null>(null);
const mutationError = ref("");
const conflictNotice = ref("");
const mutationFeedback = ref<HTMLElement | null>(null);
const actionNotice = ref<{ id: string; text: string } | null>(null);
const loading = ref(true);
const mutating = ref(false);
const busy = computed(() => loading.value || mutating.value);
const isRefreshing = ref(false);
const selectedDataStale = ref(false);
const currentPage = ref(1);
const panelOpen = ref(false);
const selectedOrder = ref<Order | null>(null);
const selectedTender = computed(() => selectedOrder.value ? receiptTender(selectedOrder.value) : null);
function collectionLabel(order: Order) {
  const tender = receiptTender(order);
  if (tender && order.status !== 'cancelled' && order.status !== 'completed') {
    return tender.due === null ? 'Chưa đối soát số tiền cần thu' : tender.due === 0 ? 'Không cần thu thêm' : 'Còn thu ' + tender.due.toLocaleString('vi-VN') + 'đ';
  }
  return '';
}
const selectedDiscount = computed(() => selectedOrder.value ? receiptDiscountReconciliation(selectedOrder.value) : null);
const selectedOrderPartnerGroups = computed(() => {
  const order = selectedOrder.value;
  if (!order?.items?.length) return [];
  const groups = new Map<string, { id: string; name: string; lines: { id: string; name: string; unit: string }[] }>();
  for (const item of order.items) {
    if (!item.partnerStore?.id || !item.partnerStore?.name) continue;
    const group = groups.get(item.partnerStore.id) ?? {
      id: item.partnerStore.id,
      name: item.partnerStore.name,
      lines: [],
    };
    group.lines.push({
      id: item.id,
      name: orderItemName(item),
      unit: receiptUnit(item),
    });
    groups.set(item.partnerStore.id, group);
  }
  return [...groups.values()];
});
const receiptPanel = ref<HTMLElement | null>(null);
const receiptPaper = ref<HTMLElement | null>(null);
const receiptPrintError = ref("");
const listHeading = ref<HTMLElement | null>(null);
const { rememberTrigger } = useDialogFocus(panelOpen, receiptPanel, {
  onClose: closePanel,
  suspended: () => confirmOpen.value,
  fallbackFocus: () => listHeading.value,
});
const activeStatus = ref("all");
const searchQuery = useAdminHeaderSearch();
const channelFilter = ref("all");
const linkedOrderId = computed(() => typeof route.query.order === "string"
  && route.query.order.length <= 200 ? route.query.order : "");
const linkedOrderLoading = ref(false);
const linkedOrderError = ref("");
let linkedOrderRequest = 0;


const activePeriod = computed<PeriodKey>(() => isPeriodKey(route.query.period) ? route.query.period : "today");
const isBacklog = computed(() => route.query.scope === "backlog");
const showOrderDate = computed(() => isBacklog.value || activePeriod.value !== "today");
const displayOrderTime = (createdAt: string) => showOrderDate.value ? orderDateTime(createdAt) : orderTime(createdAt);
const queueStatuses = ["pending", "confirmed", "shipping"];
watch(isBacklog, () => { activeStatus.value = "all"; }, { flush: "sync" });

function setOrderScope(backlog: boolean) {
  if (backlog === isBacklog.value) return;
  void router.replace({ query: { ...route.query, scope: backlog ? "backlog" : undefined } });
}
const periodLabels = ref<Record<PeriodKey, string>>({
  today: "Hôm nay",
  week: "7 ngày",
  month: "Tháng này",
});
const periods: PeriodKey[] = ["today", "week", "month"];

function setPeriod(period: string): void {
  if (isPeriodKey(period) && period !== activePeriod.value) {
    void router.replace({ query: { ...route.query, period: period === "today" ? undefined : period } });
  }
}

// Provide header actions for AdminShell
const shellActions=provideHeaderActions();
watchEffect(()=>shellActions.setActions([
  ...(!isBacklog.value ? [{
    type: 'period-group' as const,
    periods: periods.map(p => ({ label: periodLabels.value[p], value: p })),
    activeValue: activePeriod.value,
    onChange: setPeriod
  }] : []),
  { type: 'button', label: '↻ Làm mới', class: 'orders-refresh-action', variant: 'filter',
    disabled: busy.value || isRefreshing.value || linkedOrderLoading.value || confirmOpen.value, onClick: () => { void refreshManually(); } }
]));

const next: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipping", "cancelled"],
  shipping: ["completed"],
};
const transitionLabels: Record<string, string> = {
  confirmed: "Xác nhận đơn",
  shipping: "Chuyển sang đang giao",
  completed: "Xác nhận đã giao",
  cancelled: "Hủy đơn",
};
function availableActions(order: Order): string[] {
  if (order.guestFulfillment === "pickup" && order.status === "confirmed") {
    return ["completed", "cancelled"];
  }
  return next[order.status] || [];
}
function orderTransitionLabel(order: Order, status: string) {
  return order.guestFulfillment === "pickup" && status === "completed"
    ? "Xác nhận khách đã lấy" : transitionLabels[status];
}
const statusLabels: Record<string, { label: string; variant: string }> = {
  pending: { label: "Chờ duyệt", variant: "amber" },
  confirmed: { label: "Đã xác nhận", variant: "sky" },
  shipping: { label: "Đang giao", variant: "sky" },
  cancelled: { label: "Đã hủy", variant: "coral" },
  completed: { label: "Đã giao", variant: "neon" },
};

function actorName(event?:StatusEvent){return event?.staffName || (event?.staffId ? 'Nhân viên ('+event.staffId+')' : 'Chưa ghi nhận người xử lý');}
function latestActor(order:Order){const events=order.statusHistory?.filter(e=>e.status===order.status)??[];return actorName(events[events.length-1]);}
function historyTime(value:string){return new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});}
const channels: Record<string, string> = {
  all: "all", "DOP App": "app", "Chưa xác định": "unknown",
};
const requestClock = ref(Date.now());
const normalizedSearch = computed(() => searchQuery.value.trim().slice(0, 200));
const scopeQuery = computed(() => {
  const { from, to } = vietnamPeriod(activePeriod.value, new Date(requestClock.value));
  return new URLSearchParams({
    ...(isBacklog.value ? { scope: "backlog" } : { from, to }),
    channel: channels[channelFilter.value] ?? "all",
    q: normalizedSearch.value,
  }).toString();
});
const requestKey = computed(() => {
  const params = new URLSearchParams(scopeQuery.value);
  params.set("status", activeStatus.value);
  params.set("page", String(currentPage.value));
  return params.toString();
});
const results = computed(() => snapshot.value?.key === requestKey.value ? snapshot.value.list : null);
const error = computed(() => failure.value?.key === requestKey.value ? failure.value.message : "");
const scopeResults = computed(() =>
  snapshot.value?.scopeKey === scopeQuery.value &&
    (!snapshot.value.stale || results.value) &&
    (!error.value || results.value)
    ? snapshot.value.list : null
);
const isStale = computed(() => !!results.value && !!snapshot.value?.stale);
const isReceiptStale = computed(() => panelOpen.value && (isStale.value || selectedDataStale.value));
const canMutate = computed(() => !!results.value && !busy.value && !isRefreshing.value && !isStale.value && !isReceiptStale.value);
const lastUpdate = computed(() => results.value ? (snapshot.value?.receivedAt ?? "") : "");

let generation = 0;
let searchTimer: number | undefined;
let kpiFocusRequest: { status: string; trigger: HTMLElement } | null = null;
function selectKpiStatus(status: string, event: MouseEvent) {
  if (activeStatus.value === status) return;
  const trigger = event.currentTarget;
  if (trigger instanceof HTMLElement && document.activeElement === trigger) {
    kpiFocusRequest = { status, trigger };
  }
  activeStatus.value = status;
}
async function restoreKpiFocus() {
  const request = kpiFocusRequest;
  if (!request) return;
  kpiFocusRequest = null;
  await nextTick();
  if (document.activeElement !== document.body && document.activeElement !== request.trigger) return;
  if (request.trigger.isConnected && request.trigger.getClientRects().length) {
    request.trigger.focus({ preventScroll: true });
    return;
  }
  const statusSelect = document.getElementById("ordersStatusFilter");
  const statusTabs = document.getElementById("statusTabs");
  const tab = Array.from(statusTabs?.querySelectorAll("button") ?? [])
    .find(button => button.dataset.status === request.status);
  const target = [statusSelect, tab, listHeading.value].find(element => element?.getClientRects().length);
  target?.focus({ preventScroll: true });
}
function accessDenied(err: unknown) {
  return !staff.value || (err instanceof AdminRequestError && (err.status === 401 || err.status === 403));
}
async function load(silent = false): Promise<boolean> {
  if (silent && (busy.value || isRefreshing.value || confirmOpen.value)) return false;
  const request = ++generation;
  window.clearTimeout(searchTimer);
  requestClock.value = Date.now();
  const key = requestKey.value;
  const scopeKey = scopeQuery.value;
  isRefreshing.value = true;
  // Silent refreshes keep a known matching snapshot steady. A rollover to a new day still needs loading feedback.
  if (!silent || !results.value) loading.value = true;
  try {
    const next = await adminRequest<Worklist>("/orders/worklist?" + key);
    if (request !== generation || key !== requestKey.value) return false;
    if (!Array.isArray(next.rows) || !Number.isSafeInteger(next.page)) throw new Error("Invalid worklist");
    // The server can clamp a page if a mutation or refresh reduces the number of rows.
    currentPage.value = next.page;
    snapshot.value = { key: requestKey.value, scopeKey, list: next, receivedAt: new Date().toISOString(), stale: false };
    failure.value = null;
    const selected = selectedOrder.value;
    if (selected) {
      const visible = next.rows.find(order => order.id === selected.id);
      if (visible) {
        selectedOrder.value = visible;
        selectedDataStale.value = false;
      } else {
        // The open order can move outside the current filtered page after a mutation.
        try {
          const latest = await adminRequest<Order>("/orders/" + encodeURIComponent(selected.id));
          if (request === generation && selectedOrder.value?.id === selected.id) {
            selectedOrder.value = latest;
            selectedDataStale.value = false;
          }
        } catch (err) {
          if (request === generation && selectedOrder.value?.id === selected.id) {
            if (accessDenied(err) || (err instanceof AdminRequestError && err.status === 404)) closePanel();
            else selectedDataStale.value = true;
          }
        }
      }
    }
    return request === generation && !isReceiptStale.value;
  } catch (err) {
    if (request === generation && key === requestKey.value) {
      if (accessDenied(err)) {
        snapshot.value = null;
        if (panelOpen.value) closePanel();
        failure.value = { key, message: "Không có quyền xem danh sách đơn hàng hoặc phiên đăng nhập đã hết hạn." };
      } else {
        if (snapshot.value?.key === key) snapshot.value.stale = true;
        if (panelOpen.value) selectedDataStale.value = true;
        failure.value = { key, message: "Không tải được danh sách đơn hàng. Kiểm tra kết nối và nhấn Làm mới." };
      }
    }
    return false;
  } finally {
    if (request === generation) {
      isRefreshing.value = false;
      loading.value = false;
      void restoreKpiFocus();
    }
  }
}
async function refreshManually() {
  if (busy.value || isRefreshing.value || confirmOpen.value) return;
  const trigger = document.activeElement;
  await load();
  if (linkedOrderId.value && !panelOpen.value) await openLinkedOrder(linkedOrderId.value);
  await nextTick();
  if (!(trigger instanceof HTMLElement) || !trigger.classList.contains("orders-refresh-action")) return;
  if (document.activeElement === document.body || document.activeElement === trigger) {
    const button = trigger.isConnected ? trigger : document.querySelector<HTMLElement>(".orders-refresh-action");
    button?.focus({ preventScroll: true });
  }
}
watch([activePeriod, activeStatus, channelFilter, normalizedSearch, isBacklog], (next, prev) => {
  currentPage.value = 1;
  mutationError.value = "";
  conflictNotice.value = "";
  actionNotice.value = null;
  if (next[3] !== prev[3]) {
    generation++;
    loading.value = true;
    isRefreshing.value = false;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { void load(); }, 180);
  } else void load();
});
async function changePage(page: number) {
  if (busy.value || page === currentPage.value) return;
  currentPage.value = page;
  await load();
  await nextTick();
  listHeading.value?.focus();
}
const stepConfirmations = {
  shipping: {
    title: "Chuyển đơn sang đang giao?",
    detail: "Sau bước này, không thể hủy đơn trên màn Đơn hàng. Tồn kho chưa bị trừ.",
    tone: "amber",
  },
  completed: {
    title: "Xác nhận đã giao đơn?",
    detail: "Xác nhận sẽ ghi nhận ngày giao, trừ tồn và đưa đơn vào doanh thu đã giao. Không thể hoàn tác tại đây.",
    tone: "amber",
  },
  cancelled: {
    title: "Xác nhận hủy đơn",
    detail: "Số lượng đang giữ của đơn sẽ được giải phóng. Đơn không còn phải thanh toán.",
    tone: "coral",
  },
} as const;
type ConfirmableStep = keyof typeof stepConfirmations;
const reviewedStep = ref<{ order: Order; status: ConfirmableStep } | null>(null);
function stepNeedsConfirmation(status: string): status is ConfirmableStep {
  return Object.hasOwn(stepConfirmations, status);
}
function mayHaveWritten(err: unknown) {
  return !(err instanceof AdminRequestError) || err.status === 408 || err.status >= 500;
}
function orderScope(order: Order) {
  return order.partialFulfillment ? "phần DOP Mart của đơn" : "đơn";
}
async function reconcileOrderWrite(id: string, targetStatus: string) {
  // A timeout can occur after the transaction commits. Read state; never send PATCH again.
  conflictNotice.value = "Mất phản hồi từ máy chủ. Đang đối chiếu lại trạng thái đơn…";
  const refreshed = await load();
  let actual = refreshed ? results.value?.rows.find(item => item.id === id) : undefined;
  if (refreshed && !actual && selectedOrder.value?.id === id && !isReceiptStale.value) {
    actual = selectedOrder.value;
  }
  if (refreshed && !actual) {
    try {
      // Completed/cancelled orders may have left a backlog or status filter.
      actual = await adminRequest<Order>("/orders/" + encodeURIComponent(id));
    } catch (err) {
      if (accessDenied(err)) await load();
    }
  }
  if (!actual) {
    conflictNotice.value = "Chưa xác minh được kết quả. Chọn Làm mới trước khi thao tác tiếp; hệ thống không gửi lại lệnh.";
  } else if (actual.status === targetStatus) {
    conflictNotice.value = "";
    actionNotice.value = { id, text: `Đã đối chiếu: ${orderScope(actual)} ${id} đang ở trạng thái ${statusLabels[actual.status]?.label || actual.status}.` };
  } else {
    conflictNotice.value = `Đã tải lại ${orderScope(actual)} ${id}: ${statusLabels[actual.status]?.label || actual.status}. Trạng thái chưa khớp thao tác vừa chọn; hãy kiểm tra trước khi thử lại.`;
  }
}
async function change(order: Order, status: string, event: MouseEvent) {
  if (!canMutate.value || confirmOpen.value) return;
  const triggeredWithFocus = document.activeElement === event.currentTarget;
  const id = order.id;
  const expectedStatus = order.status;
  if (stepNeedsConfirmation(status)) {
    const step = order.guestFulfillment === "pickup" && status === "completed"
      ? { ...stepConfirmations.completed, title: "Xác nhận khách đã lấy hàng?",
          detail: "Chỉ xác nhận khi đã bàn giao hàng và thu tiền. Tồn kho và doanh thu sẽ được ghi nhận." }
      : stepConfirmations[status];
    reviewedStep.value = { order, status };
    const scoped = order.partialFulfillment ? {
      shipping: { title: "Chuyển phần DOP Mart sang đang giao?", detail: "Sau bước này, không thể hủy phần DOP Mart trên màn Đơn hàng. Tồn chưa bị trừ." },
      completed: { title: "Xác nhận đã giao phần DOP Mart?", detail: "Chỉ ghi nhận giao hàng, trừ tồn và tính doanh thu cho phần DOP Mart. Không thể hoàn tác tại đây." },
      cancelled: { title: "Hủy phần đơn DOP Mart?", detail: "Chỉ giải phóng hàng giữ và hủy thanh toán cho phần DOP Mart. Các phần tự giao không thay đổi." },
    }[status] : step;
    const accepted = await askConfirm(scoped.title, scoped.detail, step.tone);
    reviewedStep.value = null;
    if (!accepted) return;
  }
  if (!canMutate.value) return;
  mutating.value = true;
  mutationError.value = "";
  conflictNotice.value = "";
  actionNotice.value = null;
  let reconciled = false;
  try {
    await adminRequest("/orders/" + encodeURIComponent(id), "PATCH", { status, expectedStatus });
    await load();
    actionNotice.value = { id, text: `Đã cập nhật ${orderScope(order)} ${id}: ${statusLabels[status].label}.` };
  } catch (err) {
    if (err instanceof AdminRequestError && err.status === 409 && err.code === "ORDER_STATE_CHANGED") {
      const refreshed = await load();
      conflictNotice.value = refreshed
        ? "Đơn vừa được cập nhật đồng thời. Danh sách đã tải lại; hãy kiểm tra trạng thái mới."
        : "Đơn vừa được cập nhật đồng thời. Chọn Làm mới trước khi thao tác tiếp.";
    } else if (accessDenied(err)) {
      await load();
      mutationError.value = "Không thể cập nhật vì tài khoản không có quyền hoặc phiên đăng nhập đã hết hạn.";
    } else if (mayHaveWritten(err)) {
      reconciled = true;
      await reconcileOrderWrite(id, status);
    } else {
      mutationError.value = "Cập nhật trạng thái đơn hàng thất bại. Kiểm tra lại trước khi thử lại.";
    }
  } finally {
    mutating.value = false;
    await nextTick();
    if (triggeredWithFocus && document.activeElement === document.body) {
      (panelOpen.value ? receiptPanel.value : listHeading.value)?.focus({ preventScroll: true });
    }
    if (reconciled && !panelOpen.value) mutationFeedback.value?.scrollIntoView({ block: "nearest" });
  }
}
async function openLinkedOrder(id: string) {
  const request = ++linkedOrderRequest;
  linkedOrderError.value = "";
  linkedOrderLoading.value = !!id;
  if (!id) return;
  try {
    const order = await adminRequest<Order>("/orders/" + encodeURIComponent(id));
    if (request !== linkedOrderRequest || linkedOrderId.value !== id || !staff.value) return;
    rememberTrigger(null);
    selectedOrder.value = order;
    selectedDataStale.value = false;
    panelOpen.value = true;
  } catch (err) {
    if (request !== linkedOrderRequest) return;
    linkedOrderError.value = err instanceof AdminRequestError && err.status === 404
      ? "Không tìm thấy đơn đã chọn."
      : accessDenied(err) ? "Không có quyền xem đơn đã chọn hoặc phiên đã hết hạn."
      : "Không tải được đơn đã chọn. Chọn Làm mới để thử lại.";
  } finally {
    if (request === linkedOrderRequest) linkedOrderLoading.value = false;
  }
}
watch(linkedOrderId, id => {
  if (panelOpen.value && id && selectedOrder.value?.id !== id) {
    panelOpen.value = false;
    selectedOrder.value = null;
  }
  void openLinkedOrder(id);
}, { immediate: true });

function clearLinkedOrder() {
  linkedOrderRequest++;
  linkedOrderError.value = "";
  linkedOrderLoading.value = false;
  if (linkedOrderId.value) void router.replace({ query: { ...route.query, order: undefined } });
}
function openOrder(order: Order, event: MouseEvent) {
  clearLinkedOrder();
  const target = event.currentTarget as HTMLElement | null;
  rememberTrigger(target instanceof HTMLButtonElement
    ? target
    : target?.querySelector<HTMLButtonElement>('[data-order-receipt]') ?? null);
  selectedOrder.value = order;
  selectedDataStale.value = false;
  panelOpen.value = true;
}
function closePanel() {
  clearLinkedOrder();
  panelOpen.value = false;
  selectedOrder.value = null;
  selectedDataStale.value = false;
}
const printTrigger = ref<HTMLButtonElement | null>(null);
async function refreshReceipt() {
  if (!panelOpen.value || isRefreshing.value || mutating.value || confirmOpen.value) return;
  await load();
  await nextTick();
  if (panelOpen.value && !isReceiptStale.value && document.activeElement === document.body) {
    printTrigger.value?.focus({ preventScroll: true });
  }
}
function printOrderReceipt() {
  if (!selectedOrder.value || !panelOpen.value || !receiptPaper.value || isReceiptStale.value || mutating.value) return;
  receiptPrintError.value = "";
  try {
    printOrderReceiptPaper(receiptPaper.value);
  } catch {
    receiptPrintError.value = "Không mở được hộp thoại in. Hãy thử lại hoặc dùng trình duyệt hỗ trợ in.";
  }
}
watch(() => selectedOrder.value?.id, () => { receiptPrintError.value = ""; });
const scopedCount = computed(() => scopeResults.value?.scopeTotal ?? 0);
const statusTabs = computed(() => [
  { value: "all", label: "Tất cả", count: scopedCount.value },
  ...Object.entries(statusLabels)
    .filter(([value]) => !isBacklog.value || queueStatuses.includes(value))
    .map(([value, { label }]) => ({ value, label, count: scopeResults.value?.counts[value] ?? 0 })),
]);
const queueTabs = computed(() => statusTabs.value.filter(({ value }) => queueStatuses.includes(value)));
const queueCount = computed(() => queueTabs.value.reduce((total, tab) => total + tab.count, 0));
const filteredTotal = computed(() => BigInt(results.value?.filteredTotal ?? "0").toLocaleString("vi-VN"));
const visibleOrders = computed(() => (results.value?.rows ?? []).map((order) => {
  const buyer = order.customer?.name?.trim();
  const recipient = order.recipient?.trim();
  return {
    order,
    itemNames: orderItemNames(order),
    buyer: buyer && buyer.localeCompare(recipient ?? "", "vi", { sensitivity: "accent" }) !== 0 ? buyer : "",
  };
}));
const shownRange = computed(() => {
  const result = results.value;
  if (!result?.rows.length) return "0 đơn";
  const offset = (result.page - 1) * result.pageSize;
  return `${offset + 1}–${offset + result.rows.length} / ${result.total} đơn`;
});
const hasQueryOrChannel = computed(() => !!searchQuery.value.trim() || channelFilter.value !== "all");
function clearSearchAndChannel() {
  searchQuery.value = "";
  channelFilter.value = "all";
}
const ORDER_REFRESH_INTERVAL = 15_000;
const ORDER_EVENT_BATCH_MS = 180;
const subscribeEvents = useAdminEvents();
let unsubscribeOrders: (() => void) | undefined;
let orderRefreshTimer: number | undefined;
let eventTimer: number | undefined;
let refreshPending = false;

function canRefreshOrders() {
  return document.visibilityState === "visible" && !busy.value && !isRefreshing.value &&
    !confirmOpen.value && !linkedOrderLoading.value;
}

function scheduleOrderRefresh() {
  if (!refreshPending || eventTimer !== undefined || !canRefreshOrders()) return;
  eventTimer = window.setTimeout(() => {
    eventTimer = undefined;
    if (!canRefreshOrders()) return; // The next idle/visible state will retry the read.
    refreshPending = false;
    void load(true); // A signal during this read queues a follow-up; no writes are retried.
  }, ORDER_EVENT_BATCH_MS);
}

function refreshOrdersWhenVisible() {
  refreshPending = true;
  scheduleOrderRefresh();
}

watch([busy, isRefreshing, confirmOpen, linkedOrderLoading], scheduleOrderRefresh);
onMounted(() => {
  unsubscribeOrders = subscribeEvents(event => {
    if (event === "dashboard-orders" || event === "dashboard-resync") refreshOrdersWhenVisible();
  });
  void load();
  orderRefreshTimer = window.setInterval(refreshOrdersWhenVisible, ORDER_REFRESH_INTERVAL);
  document.addEventListener("visibilitychange", refreshOrdersWhenVisible);
  window.addEventListener("focus", refreshOrdersWhenVisible);
  window.addEventListener("online", refreshOrdersWhenVisible);
});
onUnmounted(() => {
  linkedOrderRequest++;
  generation++;
  unsubscribeOrders?.();
  window.clearTimeout(searchTimer);
  window.clearTimeout(eventTimer);
  if (orderRefreshTimer !== undefined) window.clearInterval(orderRefreshTimer);
  document.removeEventListener("visibilitychange", refreshOrdersWhenVisible);
  window.removeEventListener("focus", refreshOrdersWhenVisible);
  window.removeEventListener("online", refreshOrdersWhenVisible);
});
</script>
<template>
  <div class="pos-orders-page">
    <PosAlertBar v-if="linkedOrderLoading" tone="sky" role="status">Đang tải đơn đã chọn…</PosAlertBar>
    <PosError v-else-if="linkedOrderError" :message="linkedOrderError" tone="coral" />

  <PosSkeleton v-if="loading && !results" :lines="3" :blocks="2" />
  <PosAlertBar v-if="isStale" tone="amber" role="status" data-testid="orders-stale">
    <span><b>Dữ liệu cũ · Chỉ xem.</b> Lần cập nhật gần nhất: <time :datetime="lastUpdate">{{ orderDateTime(lastUpdate) }}</time> (VN).
      Bấm «Làm mới» trước khi xử lý đơn.</span>
  </PosAlertBar>
  <PosError v-else-if="error && !isRefreshing" :message="error" tone="coral" />
  <div v-if="!panelOpen && (mutationError || conflictNotice || actionNotice)" ref="mutationFeedback" class="order-mutation-feedback">
    <PosError v-if="mutationError" :message="mutationError" tone="coral" />
    <PosAlertBar v-if="conflictNotice" tone="sky" role="status">{{ conflictNotice }}</PosAlertBar>
    <PosAlertBar v-if="actionNotice" tone="neon" role="status">{{ actionNotice.text }}</PosAlertBar>
  </div>

    <section v-if="scopeResults" class="pos-kpis orders-kpis"
      :class="{ 'orders-kpis--backlog': isBacklog }" aria-label="Chỉ số đơn hàng">
      <div v-if="!isBacklog" class="receipt-ticket">
        <div class="kpi-title">Tổng đơn trong kỳ và bộ lọc</div>
        <div class="kpi-num">{{ scopedCount }} đơn</div>
        <div class="kpi-foot">{{ periodLabels[activePeriod] }}</div>
      </div>

      <div class="receipt-ticket" :class="{ 'receipt-ticket--amber': queueCount > 0 }">
        <div class="kpi-title">Đơn cần xử lý</div>
        <div class="kpi-num">{{ queueCount }} đơn</div>
        <div v-if="queueCount" class="kpi-foot order-lanes">
          <button
            v-for="tab in queueTabs.filter(t => t.count > 0)"
            :key="tab.value"
            type="button"
            class="act-btn"
            :class="{ 'act-btn--amber': tab.value === 'pending' }"
            :aria-pressed="activeStatus === tab.value"
            @click="selectKpiStatus(tab.value, $event)"
          >{{ tab.label }} · {{ tab.count }}</button>
        </div>
        <div v-else class="kpi-foot">Không có đơn cần xử lý</div>
      </div>

      <div class="receipt-ticket">
        <div class="kpi-title">Giá trị đơn chưa hủy</div>
        <div class="kpi-num">{{ results ? filteredTotal + 'đ' : '—' }}</div>
        <div class="kpi-foot">Theo bộ lọc hiện tại · khác doanh thu đã giao</div>
      </div>
    </section>

    <section
      class="receipt-ticket receipt-ticket--full-height"
      id="ordersSection"
      :aria-busy="busy"
    >
      <div class="panel-head">
        <div>
          <h2 ref="listHeading" tabindex="-1">Danh sách đơn</h2>
          <p>{{ isBacklog ? "Mọi ngày đặt · Đơn cũ nhất lên trước" : periodLabels[activePeriod] + " · Chọn đơn để xem chi tiết" }}</p>
        </div>
        <span class="tag-pos" :class="isStale ? 'tag-pos--amber' : 'tag-pos--neon'" role="status">
          {{ loading ? "Đang cập nhật…" : isStale ? shownRange + " · Dữ liệu cũ" : error ? "Chưa có dữ liệu" : shownRange }}
        </span>
      </div>

      <div class="filter-toolbar">
        <div class="order-scopes" role="group" aria-label="Phạm vi danh sách đơn">
          <button type="button" class="pos-btn pos-btn--ghost" :aria-pressed="!isBacklog"
            @click="setOrderScope(false)">Theo kỳ</button>
          <button type="button" class="pos-btn pos-btn--ghost" :aria-pressed="isBacklog"
            @click="setOrderScope(true)">Cần xử lý · mọi ngày<template v-if="scopeResults"> ({{ scopeResults.backlogCount }})</template></button>
        </div>
        <div v-if="scopeResults && !isBacklog && queueCount" class="orders-mobile-queue" role="group" aria-label="Đơn cần xử lý">
          <template v-if="queueCount">
            <button v-for="tab in queueTabs.filter(t => t.count > 0)" :key="tab.value"
              type="button" class="act-btn" :aria-pressed="activeStatus === tab.value"
              @click="selectKpiStatus(tab.value, $event)">{{ tab.label }} · {{ tab.count }}</button>
          </template>
          <span v-else>Không có đơn cần xử lý</span>
        </div>
        <select id="ordersStatusFilter" v-model="activeStatus" class="pos-filter-select orders-status-select" aria-label="Lọc trạng thái đơn hàng">
          <option v-for="tab in statusTabs" :key="tab.value" :value="tab.value">{{ tab.label }}{{ scopeResults ? ` (${tab.count})` : "" }}</option>
        </select>
        <div class="pos-mini-tabs" id="statusTabs" role="group" aria-label="Lọc trạng thái đơn hàng">
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            type="button"
            class="pos-mini-tab"
            :class="{ active: activeStatus === tab.value }"
            :aria-pressed="activeStatus === tab.value"
            :data-status="tab.value"
            @click="activeStatus = tab.value"
          >
            {{ tab.label }}{{ scopeResults ? ` (${tab.count})` : "" }}
          </button>
        </div>

        <select
          id="channelFilter"
          class="pos-filter-select"
          v-model="channelFilter"
          aria-label="Lọc kênh bán"
        >
          <option value="all">Mọi kênh</option>
          <option value="DOP App">DOP App</option>
          <option value="Chưa xác định">Chưa rõ kênh</option>
        </select>
        <div v-if="results && results.totalPages > 1" class="orders-top-pagination">
          <PosPagination :page="results.page" :total-pages="results.totalPages"
            label="Phân trang đầu danh sách" @update:page="changePage" />
        </div>
      </div>

      <div v-if="results && !isStale && !isRefreshing && !visibleOrders.length" class="orders-empty" data-testid="orders-empty">
        <p role="status">
          <strong>Không có đơn phù hợp</strong>
          <span>{{ scopedCount ? "Không có đơn ở trạng thái đã chọn." : isBacklog ? "Không tìm thấy đơn cần xử lý với bộ lọc hiện tại." : `Không tìm thấy đơn trong kỳ «${periodLabels[activePeriod]}» với bộ lọc hiện tại.` }}</span>
        </p>
        <div class="orders-empty-actions">
          <button v-if="activeStatus !== 'all'" type="button" class="pos-btn" @click="activeStatus = 'all'">Bỏ lọc trạng thái</button>
          <button v-if="hasQueryOrChannel" type="button" class="pos-btn" @click="clearSearchAndChannel">Xóa tìm kiếm và lọc kênh</button>
          <button v-if="!isBacklog && !scopedCount && activePeriod === 'today'" type="button" class="pos-btn" @click="setPeriod('week')">Xem 7 ngày</button>
          <button v-if="!isBacklog && !scopedCount && activePeriod !== 'month'" type="button" class="pos-btn" @click="setPeriod('month')">Xem tháng này</button>
        </div>
      </div>

      <div v-if="visibleOrders.length" class="pos-table-wrap">
        <table class="pos-table">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>{{ showOrderDate ? "Ngày / giờ đặt" : "Giờ đặt" }}</th>
              <th>Người nhận</th>
              <th>Sản phẩm</th>
              <th>Kênh</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody id="ordersBody">
            <tr
              v-for="{ order: o, itemNames, buyer } in visibleOrders"
              :key="o.id"
              :data-order-id="o.id"
              @click="openOrder(o, $event)"
              class="receipt-ticket--clickable"
            >
              <td class="mono" style="font-weight: 800; color: var(--text-ink)">
                {{ o.id }}
              </td>
              <td class="mono" style="font-size: var(--fs-xs); color: var(--text-dim)">
                <time :datetime="o.createdAt">{{ displayOrderTime(o.createdAt) }}</time>
              </td>
              <td style="font-weight: 700; color: var(--text-ink)">
                {{ o.recipient?.trim() || "Chưa có thông tin" }}
                <small v-if="buyer" class="order-actor">Tài khoản đặt: {{ buyer }}</small>
              </td>
              <td class="order-items-cell">
                <span class="order-items-name" :title="itemNames.join(', ')">{{ itemNames[0] || "Chưa có sản phẩm" }}</span>
                <small v-if="itemNames.length > 1" class="order-actor">+{{ itemNames.length - 1 }} mục</small>
              </td>
              <td>
                {{ orderChannel(o.channel) }}
                <div v-if="o.groupOrder" class="order-actor">
                  <PosStatusTag label="Đơn nhóm" tone="sky" size="sm" />
                  <small class="order-actor">{{ o.groupOrder.name }}</small>
                </div>
              </td>
              <td class="mono" style="font-weight: 800; color: var(--text-ink)">
                {{ o.total.toLocaleString("vi-VN") }}₫
                <small v-if="o.partialFulfillment" class="order-actor">Phần DOP Mart</small>
                <small v-if="collectionLabel(o)" class="order-actor">{{ collectionLabel(o) }}</small>
              </td>
              <td>
                <PosStatusTag
                  :label="
                    statusLabels[o.status]?.label || o.status
                  "
                  :tone="
                    statusLabels[o.status]?.variant as
                      'neon' | 'amber' | 'coral' | 'sky'
                  "
                />
                <small v-if="o.status!=='pending'" class="order-actor">{{ latestActor(o) }}</small>
              </td>
              <td @click.stop>
                <div class="act-group">
                  <button
                    v-for="status in availableActions(o)"
                    :key="status"
                    type="button"
                    class="act-btn"
                    :class="{ 'act-btn--go': status !== 'cancelled', 'act-btn--danger': status === 'cancelled' }"
                    :disabled="!canMutate"
                    @click="change(o, status, $event)"
                  >
                    {{ orderTransitionLabel(o, status) }}
                  </button>
                  <button
                    type="button"
                    class="act-btn"
                    data-order-receipt
                    :data-admin-row-focus="`order:receipt:${o.id}`"
                    @click="openOrder(o, $event)"
                  >
                    Xem đơn &amp; biên lai
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="visibleOrders.length" class="mobile-cards-list" id="mobileOrdersList">
        <div
          v-for="{ order: o, itemNames, buyer } in visibleOrders"
          :key="o.id"
          :data-order-id="o.id"
          class="m-order-card"
          @click="openOrder(o, $event)"
        >
          <div class="m-order-top">
            <div class="m-order-identity">
              <span class="mono">{{ o.id }}</span>
              <small>{{ o.recipient?.trim() || "Chưa có tên người nhận" }}</small>
            </div>
            <PosStatusTag size="sm"
              :label="statusLabels[o.status]?.label || o.status"
              :tone="
                statusLabels[o.status]?.variant as
                  'neon' | 'amber' | 'coral' | 'sky'
              "
            />
          </div>
          <small v-if="buyer" class="order-actor">Tài khoản đặt: {{ buyer }}</small>
          <small v-if="o.status!=='pending'" class="order-actor">{{ latestActor(o) }}</small>
          <small class="order-actor">{{ orderChannel(o.channel) }} · <time :datetime="o.createdAt">{{ displayOrderTime(o.createdAt) }}</time><template v-if="o.partialFulfillment"> · Phần DOP Mart</template></small>
          <div v-if="o.groupOrder" class="order-actor">
            <PosStatusTag label="Đơn nhóm" tone="sky" size="sm" />
            <small class="order-actor">{{ o.groupOrder.name }}</small>
          </div>
          <div class="mobile-order-items">
            <span>{{ itemNames[0] || "Chưa có sản phẩm" }}</span>
            <small v-if="itemNames.length > 1" class="order-actor">+{{ itemNames.length - 1 }} mục</small>
          </div>
          <div class="m-order-foot">
            <span class="mono" style="font-weight: 800; color: var(--neon)">
              {{ o.total.toLocaleString("vi-VN") }}₫
              <small v-if="collectionLabel(o)" class="order-actor">{{ collectionLabel(o) }}</small>
            </span>
            <div class="m-order-actions" @click.stop>
              <button
                v-for="status in availableActions(o)"
                :key="status"
                type="button"
                class="act-btn"
                :class="{ 'act-btn--go': status !== 'cancelled', 'act-btn--danger': status === 'cancelled' }"
                :disabled="!canMutate"
                @click="change(o, status, $event)"
              >
                {{ orderTransitionLabel(o, status) }}
              </button>
              <button type="button" class="act-btn" data-order-receipt :data-admin-row-focus="`order:receipt:${o.id}`" @click="openOrder(o, $event)">Xem đơn &amp; biên lai</button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="results" class="table-foot-summary">
        <span>Hiển thị {{ shownRange }}</span>
        <span style="color: var(--neon)">
          Giá trị đơn chưa hủy:
          <b>{{ filteredTotal }}đ</b>
        </span>
        <PosPagination v-if="results.totalPages > 1" :page="results.page" :total-pages="results.totalPages"
          label="Phân trang đơn hàng" @update:page="changePage" />
      </div>
    </section>

  <Teleport to="body">
  <div
    v-if="panelOpen"
    class="pos-drawer-backdrop open"
    id="posDrawer"
    @click.self="closePanel"
  >
    <aside
      ref="receiptPanel"
      class="pos-right-panel"
      role="dialog"
      :aria-modal="!confirmOpen"
      :inert="confirmOpen"
      aria-labelledby="panelTitle"
      tabindex="-1"
    >
      <div class="pos-panel-head">
        <h3 id="panelTitle">
          {{ selectedOrder ? "Đơn " + selectedOrder.id : "Chi tiết đơn" }}
        </h3>
        <button type="button" class="act-btn" aria-label="Đóng chi tiết đơn" @click="closePanel">
          ✕
        </button>
      </div>
      <div v-if="selectedOrder" class="pos-panel-body" tabindex="0" role="region" aria-label="Nội dung đơn và biên lai">
        <PosError v-if="mutationError" :message="mutationError" tone="coral" />
        <PosAlertBar v-if="conflictNotice" tone="sky" role="status">{{ conflictNotice }}</PosAlertBar>
        <PosAlertBar v-if="actionNotice?.id === selectedOrder.id" tone="neon" role="status">{{ actionNotice.text }}</PosAlertBar>
        <PosAlertBar v-if="isReceiptStale" tone="amber" role="status" data-testid="order-receipt-stale">
          <span>Đang xem biên lai từ lần tải trước. Cần kiểm tra trạng thái hiện tại trước khi in hoặc đổi trạng thái.</span>
          <template #actions>
            <PosButton tone="ghost" :loading="isRefreshing" :disabled="mutating" @click="refreshReceipt">Làm mới chi tiết</PosButton>
          </template>
        </PosAlertBar>
        <PosAlertBar v-if="selectedOrder.partialFulfillment" tone="sky" data-testid="dop-order-partial">
          <strong>Phần DOP Mart xử lý</strong>
          <span>Trạng thái, sản phẩm và thanh toán bên dưới chỉ thuộc phần DOP Mart. Thao tác tại đây không đổi phần tự giao.</span>
        </PosAlertBar>
        <section class="order-history" aria-label="Lịch sử xử lý đơn hàng">
          <h3>Lịch sử xử lý đơn hàng</h3>
          <p v-if="!selectedOrder.statusHistory?.length" class="order-actor">Chưa có lịch sử xử lý được ghi nhận.</p>
          <ol v-else class="order-history-list">
            <li v-for="event in selectedOrder.statusHistory" :key="event.id">
              <PosStatusTag :label="statusLabels[event.status]?.label || event.status" :tone="(statusLabels[event.status]?.variant || 'sky') as 'neon'|'amber'|'coral'|'sky'" />
              <strong>{{ actorName(event) }}</strong>
              <time :datetime="event.createdAt">{{ historyTime(event.createdAt) }}</time>
            </li>
          </ol>
        </section>
        <section
          v-if="selectedOrderPartnerGroups.length"
          class="order-partner-routing"
          aria-label="Món từ gian hàng liên kết"
        >
          <h3>Phối hợp gian hàng liên kết ({{ selectedOrderPartnerGroups.length }} quầy)</h3>
          <div v-for="group in selectedOrderPartnerGroups" :key="group.id" class="order-partner-group">
            <div class="order-partner-group-head">
              <strong>{{ group.name }}</strong>
              <PosStatusTag :label="`${group.lines.length} món`" tone="sky" size="sm" />
            </div>
            <ul>
              <li v-for="line in group.lines" :key="line.id">
                <span>{{ line.name }}</span>
                <small class="mono">{{ line.unit }}</small>
              </li>
            </ul>
          </div>
        </section>
        <PosError v-if="receiptPrintError" :message="receiptPrintError" tone="coral" />
        <div ref="receiptPaper" class="receipt-80mm">
          <div class="r80-store-head">
            <div class="r80-logo-badge">DOP&nbsp;MART&nbsp;SYSTEM</div>
            <div class="r80-channel">
              {{ orderChannel(selectedOrder.channel) }}
            </div>
          </div>
          <div class="r80-title">{{ selectedOrder.partialFulfillment ? "PHIẾU THANH TOÁN PHẦN DOP MART" : "PHIẾU THANH TOÁN BÁN LẺ" }}</div>
          <div
            class="r80-status-stamp"
            :class="
              'r80-status-stamp--' +
              (statusLabels[selectedOrder.status]?.variant || 'coral')
            "
          >
            <span>TRẠNG THÁI BILL</span>
            <span>
              {{
                statusLabels[selectedOrder.status]?.label ||
                  selectedOrder.status
              }}
            </span>
          </div>
          <div class="r80-meta-grid">
            <div class="r80-meta-row">
              <span>Số hóa đơn:</span
              ><b>{{ selectedOrder.id }}</b>
            </div>
            <template v-if="selectedOrder.groupOrder">
              <div class="r80-meta-row"><span>Đơn nhóm:</span><b>{{ selectedOrder.groupOrder.name }}</b></div>
              <div v-if="selectedOrder.groupOrder.memberCount > 0" class="r80-meta-row">
                <span>Quy mô nhóm:</span><b>{{ selectedOrder.groupOrder.memberCount }} thành viên</b>
              </div>
            </template>
            <div class="r80-meta-row">
              <span>Khách hàng:</span
              ><b>{{ selectedOrder.recipient?.trim() || "Chưa có thông tin" }}</b>
            </div>
            <div class="r80-meta-row">
              <span>Ngày / giờ đặt (VN):</span><time :datetime="selectedOrder.createdAt">{{ orderDateTime(selectedOrder.createdAt) }}</time>
            </div>
            <div class="r80-meta-row">
              <span>{{ selectedOrder.status === "cancelled" ? "Giá trị trước khi hủy:" : "Tổng tiền:" }}</span>
              <b>{{ selectedOrder.total.toLocaleString("vi-VN") }}đ</b>
            </div>
          </div>
          <div class="r80-meta-grid r80-delivery-info">
            <strong>THÔNG TIN GIAO HÀNG</strong>
            <div class="r80-meta-row">
              <span>Người nhận:</span>
              <b>{{ selectedOrder.recipient?.trim() || "Chưa có thông tin" }}</b>
            </div>
            <div class="r80-meta-row">
              <span>Điện thoại:</span>
              <b>{{ selectedOrder.phone?.trim() || "Chưa có thông tin" }}</b>
            </div>
            <div class="r80-meta-row r80-meta-row--address">
              <span>Địa chỉ:</span>
              <b>{{ selectedOrder.address?.trim() || "Chưa có địa chỉ giao hàng" }}</b>
            </div>
          </div>
          <div v-if="selectedOrder.combos?.length" class="r80-meta-grid">
            <strong>Combo đã mua (đã tính trong tổng đơn)</strong>
            <div v-for="c in selectedOrder.combos" :key="c.comboId" class="r80-meta-row"><span>{{ c.name }} × {{ c.quantity }}</span><b>{{ (c.unitPrice*c.quantity).toLocaleString("vi-VN") }}đ</b></div>
            <small v-if="selectedOrder.items?.length">Chi tiết thành phần và sản phẩm lẻ bên dưới.</small>
          </div>
          <div v-if="!selectedOrder.items?.length" class="r80-item r80-empty-items">
            {{ selectedOrder.combos?.length ? "Chưa có chi tiết thành phần được lưu." : "Chưa có dòng hàng được lưu." }}
          </div>
          <div
            v-for="i in selectedOrder.items"
            class="r80-item"
            :key="i.id"
          >
            <span class="r80-item-product">
              <OrderItemThumb :image-path="i.imagePath" on-receipt />
              <span>{{ orderItemName(i) }}<br /><small>{{ receiptUnit(i) }}</small></span>
            </span>
            <small v-if="selectedOrder.combos?.some(c => c.comboId === i.sourceComboId)">Trong combo</small>
            <b v-else>{{ (i.unitPrice * i.quantity).toLocaleString("vi-VN") }}đ</b>
          </div>
          <div v-if="selectedOrder.subtotal != null" class="r80-item" style="border-bottom: none; padding-bottom: 2px">
            <span>Tạm tính:</span>
            <span>{{ selectedOrder.subtotal.toLocaleString("vi-VN") }}đ</span>
          </div>
          <div v-if="(selectedOrder.merchandiseDiscount ?? 0) > 0" class="r80-item" style="border-bottom: none; padding-block: 2px">
            <span>Giảm tiền hàng{{ selectedOrder.promotionCode ? ` (${selectedOrder.promotionCode})` : "" }}:</span>
            <b>-{{ (selectedOrder.merchandiseDiscount ?? 0).toLocaleString("vi-VN") }}đ</b>
          </div>
          <div v-if="selectedOrder.shippingFee != null" class="r80-item" style="padding-top: 2px">
            <span>Phí giao hàng:</span>
            <span>{{ (selectedOrder.shippingFee ?? 0) === 0 ? "Miễn phí" : (selectedOrder.shippingFee ?? 0).toLocaleString("vi-VN") + "đ" }}</span>
          </div>
          <div v-if="(selectedOrder.shippingDiscount ?? 0) > 0" class="r80-item" style="border-bottom: none; padding-block: 2px">
            <span>Giảm phí giao{{ selectedOrder.promotionCode ? ` (${selectedOrder.promotionCode})` : "" }}:</span>
            <b>-{{ (selectedOrder.shippingDiscount ?? 0).toLocaleString("vi-VN") }}đ</b>
          </div>
          <div v-if="selectedDiscount && selectedDiscount.unclassifiedDiscount > 0" class="r80-item">
            <span>Ưu đãi chưa phân loại{{ selectedOrder.promotionCode ? ` (${selectedOrder.promotionCode})` : "" }}:</span>
            <b>-{{ selectedDiscount.unclassifiedDiscount.toLocaleString("vi-VN") }}đ</b>
          </div>
          <div v-if="selectedTender && selectedTender.prepaid !== null && selectedTender.prepaid > 0" class="r80-item">
            <span>{{ selectedOrder.status === "cancelled" ? "Đã dùng thẻ trước khi hủy:" : "Đã trả bằng thẻ:" }}</span>
            <b>{{ selectedTender.prepaid.toLocaleString("vi-VN") }}đ</b>
          </div>
          <div v-if="selectedTender && selectedOrder.status !== 'cancelled'" class="r80-grand-total">
            <span>{{ selectedOrder.status === 'completed' ? 'PHẦN THANH TOÁN NGOÀI THẺ' : 'CÒN THU' }}</span>
            <span>{{ selectedTender.due === null ? "Chưa đối soát" : selectedTender.due.toLocaleString("vi-VN") + "đ" }}</span>
          </div>
          <div v-else class="r80-grand-total">
            <span>{{ selectedOrder.status === "cancelled" ? "GIÁ TRỊ TRƯỚC KHI HỦY" : "TỔNG CỘNG" }}</span>
            <span>{{ selectedOrder.total.toLocaleString("vi-VN") }}đ</span>
          </div>
          <section v-if="selectedOrder.groupOrder" class="r80-meta-grid" aria-label="Chia món theo thành viên">
            <strong>Chia món theo thành viên</strong>
            <small>Theo đơn đã đặt{{ selectedOrder.partialFulfillment ? ' · Chỉ phần DOP Mart' : '' }}. Không tách thanh toán.</small>
            <template v-if="selectedOrder.groupOrder.memberAllocations?.length">
              <div v-for="(member, memberIndex) in selectedOrder.groupOrder.memberAllocations" :key="memberIndex" class="r80-packing-member">
                <strong>{{ member.customerName }}</strong>
                <template v-for="(item, itemIndex) in member.items" :key="itemIndex">
                  <div class="r80-meta-row"><span>{{ item.productName }}</span><b>{{ item.quantity }} {{ item.unitName || 'đơn vị' }}</b></div>
                  <small v-for="(component, componentIndex) in item.components" :key="componentIndex" class="r80-meta-row">
                    <span>↳ {{ component.productName }}</span><span>{{ component.quantity }} {{ component.unitName || 'đơn vị' }}</span>
                  </small>
                </template>
              </div>
            </template>
            <small v-else>Chưa có dữ liệu chia món đã lưu.</small>
          </section>
          <div class="r80-foot-note">
            <span v-if="selectedDiscount?.needsReconciliation">Cần đối chiếu chi tiết tiền hàng và phí giao. Tổng tiền theo đơn đã lưu.</span>
            <span class="r80-foot-status">
              {{ receiptFootStatusText(selectedOrder.status, selectedOrder.payment, selectedTender ? selectedTender.due : undefined) }}
            </span>
            <span>★ SMALL MONEY - BIG HAPPINESS ★</span>
          </div>
        </div>
      </div>
      <div class="pos-panel-foot" v-if="selectedOrder">
        <div class="order-panel-actions">
          <button
            v-for="status in availableActions(selectedOrder)"
            :key="status"
            type="button"
            class="act-btn"
            :class="{ 'act-btn--go': status !== 'cancelled', 'act-btn--danger': status === 'cancelled' }"
            :disabled="!canMutate"
            @click="change(selectedOrder, status, $event)"
          >
            {{ orderTransitionLabel(selectedOrder, status) }}
          </button>
        </div>
        <button type="button" class="pos-btn" @click="closePanel">
          Đóng
        </button>
        <button
          ref="printTrigger"
          type="button"
          class="pos-btn pos-btn--neon"
          :disabled="isReceiptStale || mutating"
          @click="printOrderReceipt"
        >
          In biên lai 80mm
        </button>
      </div>
    </aside>
  </div>
  </Teleport>

  
  </div>
  <PosModalSheet :is-open="confirmOpen" :title="confirmTitle" :tone="confirmTone"
    @update:is-open="finishConfirm(false)">
    <template #body>
      <dl v-if="reviewedStep" class="order-confirm-summary">
        <div><dt>Mã đơn</dt><dd>{{ reviewedStep.order.id }}</dd></div>
        <div v-if="reviewedStep.order.partialFulfillment"><dt>Phạm vi</dt><dd>Phần DOP Mart xử lý</dd></div>
        <div><dt>Người nhận</dt><dd>{{ reviewedStep.order.recipient?.trim() || "Chưa có thông tin" }}</dd></div>
        <div>
          <dt>{{ !receiptTender(reviewedStep.order) && reviewedStep.status !== "cancelled" && reviewedStep.order.payment === "cod" ? "Tiền COD" : "Giá trị đơn" }}</dt>
          <dd>{{ reviewedStep.order.total.toLocaleString("vi-VN") }}đ</dd>
        </div>
        <div v-if="reviewedStep.status !== 'cancelled' && collectionLabel(reviewedStep.order)">
          <dt>Thanh toán</dt><dd>{{ collectionLabel(reviewedStep.order) }}</dd>
        </div>
      </dl>
      <p class="pos-confirm-desc">{{ confirmMessage }}</p>
    </template>
    <template #footer>
      <PosButton tone="ghost" @click="finishConfirm(false)">
        {{ reviewedStep?.status === "cancelled" ? "Giữ đơn" : "Quay lại" }}
      </PosButton>
      <PosButton :tone="reviewedStep?.status === 'cancelled' ? 'coral' : 'amber'" @click="finishConfirm(true)">
        {{ reviewedStep ? orderTransitionLabel(reviewedStep.order, reviewedStep.status) : "Xác nhận" }}
      </PosButton>
    </template>
  </PosModalSheet>
</template>

<style scoped>
.order-mutation-feedback { scroll-margin-top: 12px; }
.order-confirm-summary {
  display: grid; gap: 5px; margin: 0 0 12px; padding: 8px 10px;
  border: 1px dashed var(--line-bright); border-radius: 8px;
}
.order-confirm-summary > div { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; align-items: baseline; }
.order-confirm-summary dt { color: var(--text-sub); }
.order-confirm-summary dd { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
/* Compact worklist on touch layouts; monetary summary stays in the list footer. */
.orders-kpis--backlog { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.order-lanes { display: flex; flex-wrap: wrap; gap: 6px; }
.orders-mobile-queue, .orders-status-select, .orders-top-pagination { display: none; }
.order-scopes { display: flex; gap: 6px; flex-wrap: wrap; flex-basis: 100%; }
.order-scopes .pos-btn[aria-pressed="true"] {
  color: var(--neon);
  border-color: var(--line-neon);
}
.filter-toolbar .pos-filter-select:focus-visible {
  outline: 2px solid var(--sky);
  outline-offset: 2px;
  border-color: var(--sky);
}
.filter-toolbar [aria-pressed="true"], .order-lanes [aria-pressed="true"] {
  color: var(--neon);
  border-color: var(--line-neon);
}
@media (max-width: 860px) {
  .orders-kpis, #statusTabs { display: none; }
  .orders-status-select { display: block; }
  .order-scopes, .orders-top-pagination { grid-column: 1 / -1; }
  .order-scopes .pos-btn { min-height: 44px; }
  .orders-top-pagination { display: block; }
  .filter-toolbar {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: center;
    gap: 6px;
  }
  .filter-toolbar > select { min-width: 0; width: 100%; font-size: var(--fs-xs); }
  .orders-mobile-queue {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    color: var(--text-sub);
    font-size: var(--fs-xs);
  }
  .orders-mobile-queue .act-btn { min-height: 44px; }
  .orders-mobile-queue > span { padding: 4px 0; }
}

@media (max-width: 360px) {
  .filter-toolbar > .pos-filter-select {
    grid-column: 1 / -1;
    font-size: 16px;
  }
}

/* Empty results are actionable and shared by both table and mobile cards. */
.orders-empty {
  flex: 1 1 auto;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 14px;
  min-height: 150px;
  padding: 18px 12px;
  color: var(--text-sub);
  text-align: center;
}
.orders-empty p { display: grid; gap: 4px; margin: 0; font-size: var(--fs-sm); }
.orders-empty strong { color: var(--text-ink); }
.orders-empty-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.order-items-cell { max-width: 20ch; white-space: normal; }
.order-items-name, .mobile-order-items { overflow-wrap: anywhere; }
.mobile-order-items { font-size: var(--fs-xs); color: var(--text-sub); }
.pos-right-panel:focus-visible, .pos-panel-body:focus-visible, .panel-head h2:focus-visible { outline-offset: -4px; }
@media (max-width: 860px) {
  .orders-empty { min-height: 132px; }
  .orders-empty .pos-btn { min-height: 44px; }
}

/* Orders row hover enhancement */
.receipt-ticket--clickable:hover,
.receipt-ticket--clickable:focus-visible {
  transform: translateY(-2px);
  border-top-color: var(--line-neon-hover);
  border-right-color: var(--line-neon-hover);
  border-bottom-color: var(--line-neon-hover);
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

.pos-alert-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 16px;
  border-radius: 10px;
  font-size: var(--fs-sm);
  font-weight: 600;
  line-height: 1.45;
  margin-bottom: 4px;
}
.pos-alert-bar--coral {
  background: rgba(255, 107, 87, 0.09);
  border-top: 1.5px dashed var(--line-coral);
  border-right: 1.5px dashed var(--line-coral);
  border-bottom: 1.5px dashed var(--line-coral);
  border-left: 4px solid var(--coral);
  color: var(--text-sub);
}
.pos-alert-bar--amber {
  background: rgba(255, 196, 68, 0.11);
  border-top: 1.5px dashed var(--line-amber);
  border-right: 1.5px dashed var(--line-amber);
  border-bottom: 1.5px dashed var(--line-amber);
  border-left: 4px solid var(--amber);
  color: var(--text-sub);
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.08s !important;
    animation-delay: 0s !important;
    transition-duration: 0.08s !important;
    transition-delay: 0s !important;
  }
}

.pos-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}

.pos-toast {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

/* ---- Reference-aligned additions ---- */
.pos-header-search {
  position: relative;
  flex: 1 1 280px;
  min-width: 240px;
  max-width: 390px;
}
.pos-header-search svg {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 15px;
  height: 15px;
  color: var(--text-dim);
  pointer-events: none;
}
.pos-search {
  width: 100%;
  height: 36px;
  background: var(--surface-pos);
  border: 1.5px solid var(--line-crisp);
  border-radius: 9px;
  padding: 0 38px 0 35px;
  color: var(--text-ink);
  font-family: var(--font-sans);
  font-size: var(--fs-xs);
  font-weight: 600;
  outline: none;
  transition: border-color 0.15s ease;
}
.pos-search::placeholder {
  color: var(--text-dim);
  font-weight: 500;
}
.pos-search:focus {
  border-color: var(--neon);
}
.pos-kbd {
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--surface-pill);
  color: var(--text-sub);
  border: 1px dashed var(--line-bright);
  pointer-events: none;
}
.pos-head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.pos-period-group {
  display: inline-flex;
  background: var(--surface-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}
.pos-filter-select {
  height: 33px;
  background: var(--bg-pos);
  border: 1.5px dashed var(--line-bright);
  border-radius: 8px;
  padding: 0 10px;
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  outline: none;
}

.receipt-ticket--full-height {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.pos-table-wrap {
  min-height: 0;
}

.pos-workspace {
  flex: none;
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
.pos-table tbody tr:hover {
  background: rgba(74, 222, 128, 0.04);
}

.act-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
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
.m-order-card {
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
.m-order-top, .m-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.m-order-top { align-items: flex-start; }
.m-order-identity {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  gap: 2px;
  color: var(--text-ink);
  font-weight: 800;
  overflow-wrap: anywhere;
}
.m-order-identity > small { font-size: var(--fs-xs); font-weight: 600; }
.m-order-top > :deep(.tag-pos) { flex: 0 0 auto; max-width: 100%; }
.m-order-foot {
  padding-top: 8px;
  border-top: 1px dashed var(--line-crisp);
}

.pos-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: rgba(4, 6, 9, 0.78);
  display: none;
  justify-content: flex-end;
}
.pos-drawer-backdrop.open { display: flex; }
.pos-right-panel {
  width: 100%;
  max-width: 440px;
  height: 100%;
  background: var(--surface-pos);
  border-top: 1.5px dashed var(--line-neon);
  border-bottom: 1.5px dashed var(--line-neon);
  border-right: 1.5px dashed var(--line-neon);
  border-left: 4px solid var(--neon);
  padding: 20px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transform: translateX(100%);
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.pos-drawer-backdrop.open .pos-right-panel { transform: translateX(0); }

.pos-panel-head {
  flex: 0 0 auto;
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
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.receipt-80mm {
  position: relative;
  background: var(--surface-receipt-paper);
  color: #0F172A;
  padding: 22px 18px 24px;
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  line-height: 1.52;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55);
  border-left: 1px solid #CBD5E1;
  border-right: 1px solid #CBD5E1;
  margin-top: 10px;
  overflow-wrap: anywhere;
}
.r80-channel, .r80-foot-status { font-size: var(--fs-xs); color: #334155; font-weight: 700; }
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
  background-image: linear-gradient(135deg, transparent 50%, var(--surface-receipt-paper) 50%),
                    linear-gradient(225deg, transparent 50%, var(--surface-receipt-paper) 50%);
  background-position: 0 0, 6px 0;
}
.receipt-80mm::after {
  bottom: -7px;
  background-image: linear-gradient(45deg, transparent 50%, var(--surface-receipt-paper) 50%),
                    linear-gradient(315deg, transparent 50%, var(--surface-receipt-paper) 50%);
  background-position: 0 0, 6px 0;
}
.r80-store-head {
  text-align: center;
  padding-bottom: 12px;
  border-bottom: 1.5px dashed #64748B;
}
.r80-logo-badge {
  display: inline-block;
  background: #0F172A;
  color: #4ADE80;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.06em;
  padding: 3px 10px;
  border-radius: 4px;
  margin-bottom: 6px;
}
.r80-title {
  text-align: center;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #090C10;
  margin: 12px 0 8px;
}
.r80-delivery-info { overflow-wrap: anywhere; }
.r80-delivery-info > strong { display: block; margin-bottom: 6px; }
.r80-meta-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 0 10px;
  margin-bottom: 6px;
  border-bottom: 1px dashed #94A3B8;
  font-size: var(--fs-sm);
  color: #1E293B;
}
.r80-meta-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.r80-packing-member { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; }
.r80-meta-row > * { min-width: 0; }
.r80-meta-row > :last-child { flex: 0 1 auto; max-width: 66%; text-align: right; }
.r80-status-stamp {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 10px 0 8px;
  padding: 7px 10px;
  border-radius: 5px;
  font-size: var(--fs-xs);
  font-weight: 800;
  letter-spacing: 0.04em;
  border: 1.5px dashed currentColor;
}
.r80-status-stamp--amber {
  color: #92400E;
  background: rgba(251, 191, 36, 0.16);
}
.r80-status-stamp--sky {
  color: #075985;
  background: rgba(56, 189, 248, 0.16);
}
.r80-status-stamp--neon {
  color: #166534;
  background: rgba(74, 222, 128, 0.18);
}
.r80-status-stamp--coral {
  color: #991B1B;
  background: #FEE2E2;
}
.r80-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px dotted #CBD5E1;
}
.r80-item > :last-child { flex-shrink: 0; text-align: right; }
.r80-item-product small, .r80-item > small { font-size: var(--fs-xs); }
.r80-item-product { display: flex; align-items: center; gap: 8px; min-width: 0; }
.r80-item-product > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.r80-item-product :deep(.order-item-thumb) { width: 34px; height: 34px; }
.r80-grand-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 0;
  margin: 10px 0 12px;
  border-top: 1.5px solid #0F172A;
  border-bottom: 1.5px solid #0F172A;
  font-size: 16px;
  font-weight: 800;
}
.r80-grand-total > :last-child { flex-shrink: 0; }
.r80-foot-note {
  text-align: center;
  padding-top: 6px;
  font-size: var(--fs-xs);
  font-weight: 800;
  color: #0F172A;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pos-panel-foot {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1.5px dashed var(--line-crisp);
}

@media (max-width: 860px) {
  .pos-header-search { max-width: 100%; flex: 1 1 100%; }
  .pos-header-search .pos-kbd { display: none; }
  .pos-search { min-height: 44px; font-size: 16px; padding-right: 12px; }
  .receipt-ticket--full-height { min-height: 0; }
  .pos-table-wrap { display: none; }
  .mobile-cards-list { display: flex; }
  .pos-drawer-backdrop { align-items: flex-end; }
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
  .pos-panel-head .act-btn { min-width: 44px; min-height: 44px; }
  .pos-panel-foot > .pos-btn { flex: 1 1 auto; min-height: 44px; }
  .m-order-actions .act-btn,
  .order-panel-actions .act-btn { min-height: 44px; }
  .pos-drawer-backdrop.open .pos-right-panel { transform: translateY(0); }
  .pos-toast { left: 14px; right: 14px; bottom: calc(var(--bottom-nav-h, 66px) + env(safe-area-inset-bottom, 0px) + 12px); text-align: center; }
  .pos-filter-select { min-height: 44px; font-size: 16px; }
}
@media (max-width: 640px) {
  .pos-right-panel { padding-inline: 12px; }
  .receipt-80mm { padding-inline: 14px; }
  .pos-filter-select { width: 100%; }
  .pos-mini-tabs { width: 100%; }
}
.m-order-actions,.order-panel-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.m-order-actions{justify-content:flex-end}
.order-panel-actions{width:100%;padding:0 0 10px}
.m-order-actions .act-btn,.order-panel-actions .act-btn{white-space:normal}
@media(max-width:600px){.m-order-actions{width:100%;justify-content:stretch}.m-order-actions .act-btn{flex:1 1 auto}.m-order-foot{align-items:flex-start;flex-direction:column}}
.order-actor{display:block;color:var(--text-sub);font-size:var(--fs-xs);margin-top:4px;overflow-wrap:anywhere}
.order-history{padding:12px;margin-bottom:12px;border:1px dashed var(--line-bright);border-radius:8px;background:var(--surface-pos);color:var(--text-ink)}
.order-history h3{font-size:var(--fs-sm);margin:0 0 10px}
.order-history-list{list-style:none;padding:0;margin:0;display:grid;gap:8px}
.order-history-list li{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:8px 0;border-bottom:1px dashed var(--line-bright);overflow-wrap:anywhere}
.order-history-list li:last-child{border-bottom:0}
.order-history-list time{color:var(--text-sub);font-size:var(--fs-xs);flex-basis:100%}
.order-partner-routing{padding:12px;margin-bottom:12px;border:1px dashed var(--line-bright);border-radius:8px;background:var(--surface-pos);color:var(--text-ink)}
.order-partner-routing h3{font-size:var(--fs-sm);margin:0 0 8px}
.order-partner-group{padding-top:8px;margin-top:8px;border-top:1px dashed var(--line-crisp)}
.order-partner-group:first-of-type{padding-top:0;margin-top:0;border-top:0}
.order-partner-group-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;font-size:var(--fs-xs)}
.order-partner-group ul{list-style:none;margin:0;padding:0;display:grid;gap:4px;font-size:var(--fs-xs);color:var(--text-sub)}
.order-partner-group li{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
@media print{.order-partner-routing{display:none!important}}
</style>
<style scoped>
/* Orders: cap the list panel on desktop and let its data region scroll independently. */
.receipt-ticket--full-height {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 260px;
  max-height: none;
  overflow: hidden;
  margin: 0;
}
.pos-table-wrap {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: auto;
}
.mobile-cards-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* Keep order KPIs and filters fixed while the order list uses remaining height on desktop. */
.pos-orders-page {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}
.pos-orders-page #ordersSection {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
}
.pos-orders-page #ordersSection > .pos-table-wrap,
.pos-orders-page #ordersSection > .mobile-cards-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow: auto;
  overscroll-behavior: contain;
}
@media (max-width: 860px) {
  .pos-orders-page,
  .pos-orders-page #ordersSection,
  .receipt-ticket--full-height,
  .pos-orders-page #ordersSection > .mobile-cards-list {
    overflow: visible;
    flex: 0 0 auto;
    min-height: 0;
    height: auto;
    max-height: none;
  }
}
</style>
