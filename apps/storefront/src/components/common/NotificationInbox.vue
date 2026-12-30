<script setup lang="ts">
import { actionLock } from "../../utils/actionLock";
import { ArrowRight, Bell, Check, CheckCheck, LoaderCircle, CreditCard, Newspaper, Package, Settings, Tag, UsersRound, X } from '@lucide/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useHeaderPopover } from '../../../../use-header-popover';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { connected, request, subscribeCustomerNotifications } from '../../services/customer';
import { isPrepaidFinancialNotice, prepaidNoticeLines, prepaidNoticeParts } from '../../../../prepaid-commerce';
import { classifiedDestination, notificationDestination, prepaidDestination, sellerOrderNotificationId, voucherWalletDestination } from '../../utils/notificationDestination';

const props = defineProps<{ expandedPage?: boolean }>();
const v2 = __STOREFRONT_DESIGN__ !== 'v1';
const supportsSellerOrders = __STOREFRONT_DESIGN__ !== 'v2';
// V2 is being retired and keeps its previous popup chrome; V1 and V3 get the tabbed inbox.
const smartPopup = __STOREFRONT_DESIGN__ !== 'v2';
const filters = [
  { key:'all', title:'Tất cả' }, { key:'unread', title:'Chưa đọc' },
  { key:'order', title:'Đơn hàng' }, { key:'group', title:'Đặt nhóm' },
  { key:'promotions', title:'Khuyến mãi' }, { key:'news', title:'Tin DOP Mart' },
] as const;
type Filter = typeof filters[number]['key'];
const pageCursors = ref<string[]>([]);
const pageNumber = computed(() => pageCursors.value.length + 1);
const pageTitle = ref<HTMLElement | null>(null);
const receiptEvent = 'dop:notification-receipt';

type Notice = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
};
type Inbox = { items: Notice[]; unreadCount: number; nextCursor?: string | null };

const refreshInterval = 30_000;
const route = useRoute();
const router = useRouter();
function filterFromRoute(): Filter {
  if (!v2 || !props.expandedPage) return 'all';
  return filters.find(option => option.key === route.query.topic)?.key ?? 'all';
}
const filter = ref<Filter>(filterFromRoute());
const panelId = useId(), titleId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const opened = ref(false);
const { anchored, place } = useHeaderPopover(
  () => trigger.value, dialog, () => opened.value, 768, close,
);
const snapshot = ref<Inbox | null>(null);
const loading = ref(false);
const loadError = ref(false);
const readError = ref(false);
const saving = ref(false);
const receiptTarget=ref<string|null>(null);
const unread = computed(() => snapshot.value?.unreadCount ?? 0);
const triggerLabel = computed(() => unread.value ? `Thông báo, ${unread.value} chưa đọc` : 'Thông báo');
const notices = computed(() => {
  const recent = (snapshot.value?.items ?? []).map(notice => {
    const destination = notificationDestination(notice.href, supportsSellerOrders);
    const seller = supportsSellerOrders && (sellerOrderNotificationId(destination) !== null || notice.kind === 'seller_order_placed');
    const group = destination?.startsWith('/group-order/') ?? false;
    const order = group || seller || destination?.startsWith('/orders?') || notice.kind.startsWith('order_');
    const prepaidTarget = prepaidDestination(destination);
    const prepaid = destination === '/prepaid' || prepaidTarget !== null;
    const wallet = voucherWalletDestination(destination);
    const typeLabel = wallet ? 'Voucher' : notice.kind === 'announcement_promotions' ? 'Khuyến mãi'
      : notice.kind === 'announcement_news' ? 'Tin DOP Mart'
      : notice.kind.startsWith('classified_') ? 'Rao vặt'
      : prepaid ? 'Thẻ trả trước'
      : seller ? 'Gian hàng' : group ? 'Đơn nhóm' : order ? 'Đơn hàng' : '';
    const actionLabel = wallet ? 'Mở ví voucher' : prepaidTarget?.kind === 'purchase' ? 'Xem yêu cầu mua' : prepaidTarget?.kind === 'card' ? 'Xem thẻ' : prepaid ? 'Mở thẻ trả trước'
      : seller ? 'Xem đơn của quầy' : group ? 'Vào nhóm' : destination === '/deals' ? 'Xem ưu đãi'
      : classifiedDestination(destination)?.commentId ? 'Xem bình luận'
      : classifiedDestination(destination) ? 'Xem tin' : destination === '/rao-vat' ? 'Xem bảng tin' : 'Xem đơn hàng';
    const tone = notice.kind === 'announcement_promotions' ? 'promotions'
      : notice.kind === 'announcement_news' ? 'news'
      : prepaid ? 'wallet'
      : group ? 'group' : order ? 'order' : 'other';
    const icon = tone === 'promotions' ? Tag : tone === 'news' ? Newspaper : tone === 'wallet' ? CreditCard
      : tone === 'group' ? UsersRound : tone === 'order' ? Package : Bell;
    const lines = prepaidNoticeLines(notice.body, notice.kind);
    return { ...notice, destination, typeLabel, actionLabel, tone, icon, lines, financial:isPrepaidFinancialNotice(notice.body, notice.kind), priority: notice.readAt ? 2 : order ? 0 : 1 };
  });
  // Prioritize unread order activity without changing the server's recent window
  // or the relative order of notices inside either bucket.
  return props.expandedPage ? recent : recent.sort((a, b) => a.priority - b.priority);
});
// The bell popup has its own two-way switch; the full page keeps the server-side topic filters.
const popupTab = ref<'all' | 'unread'>('all');
const visibleNotices = computed(() => (props.expandedPage ? filter.value === 'unread' : smartPopup && popupTab.value === 'unread')
  ? notices.value.filter(notice => !notice.readAt) : notices.value);
const now = ref(Date.now());
function formatAgo(value: string) {
  const time = new Date(value).valueOf();
  if (!Number.isFinite(time)) return '';
  const minutes = Math.floor((now.value - time) / 60_000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days} ngày trước` : dateFormat.format(time).split(' ').at(-1) ?? '';
}
const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const dayKeyFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const dayTitleFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'long' });
function formatDay(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return '';
  const key = dayKeyFormat.format(date);
  const now = Date.now();
  if (key === dayKeyFormat.format(now)) return 'Hôm nay';
  if (key === dayKeyFormat.format(now - 86_400_000)) return 'Hôm qua';
  return dayTitleFormat.format(date);
}
let disposed = false, session = 0, requestVersion = 0, timer: number | undefined;
let refreshQueued = false;
let stopEvents: (() => void) | undefined;
const isActive = (owner: number) => !disposed && connected.value && session === owner;

function tick() { now.value = Date.now(); }
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? dateFormat.format(date) : '';
}

async function refresh() {
  if (disposed || !connected.value || loading.value || saving.value) return;
  const owner = session, version = ++requestVersion;
  loading.value = true;
  try {
    const params = new URLSearchParams({ kind: filter.value });
    const before = pageCursors.value.at(-1);
    if (before) params.set('before', before);
    const result = await request<Inbox>(props.expandedPage
      ? '/commerce/notifications/history?' + params : '/commerce/notifications');
    if (!isActive(owner) || version !== requestVersion) return;
    if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.unreadCount) || result.unreadCount < 0) {
      throw Error('Invalid notification response');
    }
    if (props.expandedPage && result.nextCursor !== null && typeof result.nextCursor !== 'string') {
      throw Error('Invalid notification history response');
    }
    snapshot.value = result;
    loadError.value = false;
  } catch {
    if (isActive(owner) && version === requestVersion) loadError.value = true;
  } finally {
    if (isActive(owner) && version === requestVersion) {
      loading.value = false;
      drainRefresh();
    }
  }
}

function resetHistoryPage() {
  ++requestVersion;
  loading.value = false;
  snapshot.value = null;
  loadError.value = false;
  void refresh();
}

function applyFilter(key: Filter) {
  if (filter.value === key) return;
  filter.value = key;
  pageCursors.value = [];
  resetHistoryPage();
  if (saving.value) refreshQueued = true;
}

function pickFilter(key: Filter) {
  if (saving.value || filter.value === key) return;
  applyFilter(key);
  if (v2 && props.expandedPage) {
    void router.replace({ query: { ...route.query, topic: key === 'all' ? undefined : key }, hash: route.hash });
  }
}

async function stepPage(direction: -1 | 1) {
  if (saving.value || loading.value) return;
  const cursor = snapshot.value?.nextCursor;
  if (direction === 1) {
    if (!cursor) return;
    pageCursors.value = [...pageCursors.value, cursor];
  } else {
    if (pageNumber.value === 1) return;
    pageCursors.value = pageCursors.value.slice(0, -1);
  }
  resetHistoryPage();
  await nextTick();
  pageTitle.value?.focus();
  pageTitle.value?.scrollIntoView({ block: 'center', behavior: 'instant' });
}

// Events are invalidation signals, not inbox data. Keep one follow-up even
// when a burst arrives during a slow snapshot or a read receipt.
function drainRefresh() {
  if (!refreshQueued || loading.value || saving.value || !isActive(session)) return;
  refreshQueued = false;
  void refresh();
}

function requestLiveRefresh() {
  refreshQueued = true;
  drainRefresh();
}

function startEvents() {
  if (stopEvents || !isActive(session)) return;
  const owner = session;
  stopEvents = subscribeCustomerNotifications(() => {
    if (isActive(owner)) requestLiveRefresh();
  });
}

function removeEvents() {
  stopEvents?.();
  stopEvents = undefined;
  refreshQueued = false;
}

function refreshVisible() {
  if (document.visibilityState === 'visible') void refresh();
}

function close(restoreFocus = true) {
  if (opened.value && dialog.value?.hasAttribute('popover')) {
    dialog.value.hidePopover();
    if (restoreFocus && connected.value && !disposed) trigger.value?.focus({ preventScroll: true });
  }
  if (dialog.value?.open) dialog.value.close();
  opened.value = false;
}

// Sibling header disclosures dismiss the inbox without redirecting focus.
defineExpose({ dismiss: () => { if (anchored.value && opened.value) close(false); } });

function onClose() {
  opened.value = false;
  if (connected.value && !disposed) trigger.value?.focus({ preventScroll: true });
}

async function open() {
  if (!connected.value || !dialog.value) return;
  if (opened.value) { close(); return; }
  readError.value = false;
  if (anchored.value) {
    place();
    dialog.value.showPopover();
  } else {
    dialog.value.showModal();
  }
  opened.value = true;
  await nextTick();
  if (!opened.value) return;
  closeButton.value?.focus({ preventScroll: true });
  void refresh();
}

// Any previous GET may have started before the read receipt. Discard it,
// then fetch a new snapshot after the server confirms the mutation.
async function markRead(id?: string) {
  if (saving.value || !connected.value) return false;
  const owner = session;
  ++requestVersion;
  loading.value = false;
  readError.value = false;
  saving.value = true;
  receiptTarget.value=id??"*";
  let saved = false;
  try {
    const result = await (id
      ? request<{ ok: boolean }>(`/commerce/notifications/${encodeURIComponent(id)}/read`, 'PATCH')
      : request<{ ok: boolean }>('/commerce/notifications/read-all', 'POST'));
    if (!isActive(owner)) return false;
    if (result?.ok !== true) throw Error('Notification was not updated');
    if (snapshot.value) {
      const now = new Date().toISOString();
      const previouslyUnread = id && snapshot.value.items.some(item => item.id === id && !item.readAt);
      snapshot.value = {
        ...snapshot.value,
        items: snapshot.value.items.map(item => !item.readAt && (!id || item.id === id) ? { ...item, readAt: now } : item),
        unreadCount: id ? Math.max(0, snapshot.value.unreadCount - Number(Boolean(previouslyUnread))) : 0,
      };
    }
    saved = true;
    if (props.expandedPage) window.dispatchEvent(new Event(receiptEvent));
    return true;
  } catch {
    if (isActive(owner)) readError.value = true;
    return false;
  } finally {
    if (isActive(owner)) {
      saving.value = false;
  receiptTarget.value=null;
      if (saved) requestLiveRefresh();
      else if (!snapshot.value) requestLiveRefresh();
      else drainRefresh();
    }
  }
}

async function markWithFocus(event: MouseEvent, id?: string) {
  const control = event.currentTarget as HTMLButtonElement;
  if (!await markRead(id)) return;
  await nextTick();
  // A successful receipt can remove the focused control. Restore focus
  // inside the sheet unless the shopper already moved elsewhere.
  if ((opened.value || props.expandedPage) && !control.isConnected && document.activeElement === document.body) {
    (props.expandedPage ? pageTitle.value : closeButton.value)?.focus({ preventScroll: true });
  }
}

function visit(event: MouseEvent, notice: Notice, destination: string) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (!isActive(session) || (!opened.value && !props.expandedPage)) return;
  // A read receipt is ancillary. Never delay opening an order/group for it,
  // and leave unread state intact if the server cannot save it.
  if (!notice.readAt) void markRead(notice.id);
  close();
  if (sellerOrderNotificationId(destination) && router.resolve(destination).fullPath === route.fullPath) {
    window.dispatchEvent(new Event('dop:seller-order-open'));
  } else if ((destination === '/prepaid' || prepaidDestination(destination)) && router.resolve(destination).fullPath === route.fullPath) {
    window.dispatchEvent(new Event('dop:prepaid-notification-open'));
  } else if (voucherWalletDestination(destination) && router.resolve(destination).fullPath===route.fullPath) {
    window.dispatchEvent(new Event('dop:voucher-wallet-open'));
  } else if (classifiedDestination(destination) && route.fullPath === destination) {
    window.dispatchEvent(new Event('dop:classified-notification-open'));
  } else void router.push(destination);
}

watch(() => route.fullPath, () => close());
watch(() => route.query.topic, () => {
  if (v2 && props.expandedPage) applyFilter(filterFromRoute());
});
watch(connected, active => {
  ++session;
  ++requestVersion;
  removeEvents();
  snapshot.value = null;
  pageCursors.value = [];
  filter.value = filterFromRoute();
  loading.value = false;
  saving.value = false;
  receiptTarget.value=null;
  readError.value = false;
  loadError.value = false;
  close();
  if (active) {
    refreshVisible();
    startEvents();
  }
}, { flush: 'sync' });

onMounted(() => {
  refreshVisible();
  startEvents();
  timer = window.setInterval(() => { tick(); refreshVisible(); }, refreshInterval);
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('online', refreshVisible);
  if (v2 && !props.expandedPage) window.addEventListener(receiptEvent, requestLiveRefresh);
});
onBeforeUnmount(() => {
  disposed = true;
  removeEvents();
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', refreshVisible);
  window.removeEventListener('online', refreshVisible);
  if (v2 && !props.expandedPage) window.removeEventListener(receiptEvent, requestLiveRefresh);
  close();
});
</script>

<template>
  <button
    v-if="!expandedPage" ref="trigger" type="button" class="icon-btn commerce-notification-trigger"
    :aria-label="triggerLabel" :aria-controls="panelId" :aria-expanded="opened"
    aria-haspopup="dialog" data-action-label="Thông báo" @click="open"
  >
    <Bell :size="19" aria-hidden="true" />
    <span v-if="unread" class="notification-count" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
  </button>

  <Teleport to="body" :disabled="expandedPage">
    <component :is="expandedPage ? 'section' : 'dialog'" :id="panelId" ref="dialog"
      :class="expandedPage ? 'purchase-panel v2-notification-page' : ['storefront-notifications', v2 && 'v2-notification-popup']"
      :data-retail="!v2?'v1':undefined" :popover="!expandedPage && anchored ? 'manual' : undefined" :aria-labelledby="titleId"
      @close="onClose" @click.self="close()">
      <div class="notification-panel">
        <header class="notification-head">
          <div class="notification-heading">
            <h1 v-if="expandedPage" :id="titleId" ref="pageTitle" tabindex="-1">Tất cả thông báo</h1>
            <h2 v-else :id="titleId">Thông báo</h2>
            <p class="notification-subtitle" role="status">{{ unread ? `${unread} chưa đọc` : 'Đơn hàng và tin DOP Mart' }}</p>
          </div>
          <button v-if="!expandedPage" ref="closeButton" type="button" class="notification-close" aria-label="Đóng thông báo" @click="close()">
            <X :size="20" aria-hidden="true" />
          </button>
        </header>

        <div v-if="expandedPage" class="v2-notification-filters" role="group" aria-label="Lọc thông báo">
          <button v-for="option in filters" :key="option.key" type="button"
            :aria-pressed="filter===option.key" :disabled="saving" @click="pickFilter(option.key)">{{ option.title }}</button>
        </div>

        <div v-if="smartPopup && !expandedPage && snapshot?.items.length" class="notification-toolbar">
          <div class="notification-tabs" role="group" aria-label="Lọc thông báo">
            <button type="button" :aria-pressed="popupTab === 'all'" @click="popupTab = 'all'">Tất cả</button>
            <button type="button" :aria-pressed="popupTab === 'unread'" @click="popupTab = 'unread'">
              Chưa đọc<span v-if="unread" class="notification-tab-count" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
            </button>
          </div>
          <button v-if="unread" type="button" class="notification-action notification-read-all" :class="{'dop-inline-action':!v2}" :data-phase="!v2&&receiptTarget==='*'?'pending':undefined" :aria-label="v2 ? 'Đánh dấu tất cả đã đọc' : undefined" :data-action-lock="!v2 && saving ? '' : undefined" :aria-disabled="saving || undefined" :aria-busy="!v2&&receiptTarget==='*'||undefined" @click="markWithFocus($event)">
            <LoaderCircle class="dop-action-icon" v-if="!v2&&receiptTarget==='*'" :size="16" aria-hidden="true"/><CheckCheck v-else :size="16" aria-hidden="true" /><span class="notification-read-all-full">{{!v2&&receiptTarget==='*'?'Đang lưu…':'Đánh dấu tất cả đã đọc'}}</span><span class="notification-read-all-short" :aria-hidden="v2 ? true : undefined">{{!v2&&receiptTarget==='*'?'Đang lưu…':'Đọc hết'}}</span>
          </button>
        </div>
        <div v-else-if="unread" class="notification-toolbar">
          <button type="button" class="notification-action notification-read-all" :class="{'dop-inline-action':!v2}" :data-phase="!v2&&receiptTarget==='*'?'pending':undefined" :aria-label="v2 ? 'Đánh dấu tất cả đã đọc' : undefined" :data-action-lock="!v2 && saving ? '' : undefined" :aria-disabled="saving || undefined" :aria-busy="!v2&&receiptTarget==='*'||undefined" @click="markWithFocus($event)">
            <LoaderCircle class="dop-action-icon" v-if="!v2&&receiptTarget==='*'" :size="16" aria-hidden="true"/><CheckCheck v-else :size="16" aria-hidden="true" /><span class="notification-read-all-full">{{!v2&&receiptTarget==='*'?'Đang lưu…':'Đánh dấu tất cả đã đọc'}}</span><span class="notification-read-all-short" :aria-hidden="v2 ? true : undefined">{{!v2&&receiptTarget==='*'?'Đang lưu…':'Đọc hết'}}</span>
          </button>
        </div>

        <div v-if="readError || loadError" class="notification-feedback" role="status">
          <span>{{ readError ? 'Chưa đánh dấu được. Vui lòng thử lại.' : 'Chưa tải được thông báo.' }}</span>
          <button v-if="loadError" type="button" class="notification-action" :class="{'dop-inline-action':!v2}" :data-phase="!v2&&loading?'checking':undefined"
            :disabled="loading || saving" :aria-busy="!v2&&loading||undefined" @click="refresh">
            <LoaderCircle v-if="!v2&&loading" class="dop-action-icon" :size="16" aria-hidden="true"/>
            {{ !v2&&loading?'Đang tải…':'Thử lại' }}
          </button>
        </div>

        <div class="notification-scroll" :aria-busy="(loading && !snapshot) || saving || undefined">
          <div v-if="loading && !snapshot" class="notification-state" role="status">Đang tải thông báo…</div>
          <div v-else-if="snapshot && visibleNotices.length === 0" class="notification-state">
            <Bell :size="24" aria-hidden="true" />
            <strong>{{ !expandedPage && popupTab === 'unread' ? 'Bạn đã đọc hết thông báo' : expandedPage && pageNumber > 1 ? 'Không còn thông báo ở trang này' : expandedPage && filter === 'unread' ? 'Không còn thông báo chưa đọc' : expandedPage && filter !== 'all' ? 'Không có thông báo trong mục này' : 'Chưa có thông báo' }}</strong>
            <span v-if="expandedPage && filter === 'news' && pageNumber === 1">Tin DOP Mart đã gửi đến tài khoản của bạn sẽ xuất hiện ở đây.</span>
            <span v-else-if="!expandedPage ? popupTab === 'all' : (filter === 'all' && pageNumber === 1)">Cập nhật đơn hàng và tin bạn đăng ký sẽ xuất hiện ở đây.</span>
          </div>
          <ol v-else-if="visibleNotices.length" class="notification-list" :aria-label="expandedPage ? 'Lịch sử thông báo' : 'Thông báo gần đây'">
            <template v-for="(notice, index) in visibleNotices" :key="notice.id">
            <li v-if="v2 && expandedPage && formatDay(notice.createdAt) && (index === 0 || formatDay(visibleNotices[index-1].createdAt) !== formatDay(notice.createdAt))" class="v2-notice-day">
              <h3>{{ formatDay(notice.createdAt) }}</h3>
            </li>
            <li class="notification-row" :class="{ 'notification-row--unread': !notice.readAt }" :data-tone="notice.tone" :data-v2-tone="v2 ? notice.tone : undefined">
              <span class="notification-icon" :class="{ 'v2-notice-icon': v2 }" aria-hidden="true"><component :is="notice.icon" :size="20" /></span>
              <div class="notification-row-copy">
                <div class="notification-meta">
                  <span v-if="notice.typeLabel" class="notification-type">{{ notice.typeLabel }}</span>
                  <time v-if="formatDate(notice.createdAt)" :datetime="notice.createdAt" :title="formatDate(notice.createdAt)">{{ expandedPage || !smartPopup ? formatDate(notice.createdAt) : formatAgo(notice.createdAt) }}</time>
                  <span v-if="!notice.readAt" class="notification-unread-label">Chưa đọc</span>
                </div>
                <strong>{{ notice.title }}</strong>
                <p v-if="!notice.financial">{{ notice.body }}</p>
                <p v-else class="notification-money-lines"><span v-for="(line, index) in notice.lines" :key="index" class="notification-money-line"><template v-for="(part, partIndex) in prepaidNoticeParts(line)" :key="partIndex"><b v-if="part.money">{{ part.text }}</b><template v-else>{{ part.text }}</template></template></span></p>
                <RouterLink v-if="notice.destination" :to="notice.destination" custom v-slot="{ href }">
                  <a :href="href" class="notification-action" :aria-label="`${notice.actionLabel}: ${notice.title}`" @click="visit($event, notice, notice.destination)">
                    {{ notice.actionLabel }} <ArrowRight :size="15" aria-hidden="true" />
                  </a>
                </RouterLink>
              </div>
              <button
                v-if="!notice.readAt" type="button" class="notification-read" :class="{'dop-inline-action':!v2}" :data-phase="!v2&&receiptTarget===notice.id?'pending':undefined"
                :aria-label="`Đánh dấu đã đọc: ${notice.title}`" :data-action-lock="!v2 && saving ? '' : undefined" :aria-disabled="saving || undefined" :aria-busy="!v2&&receiptTarget===notice.id||undefined"
                @click="markWithFocus($event, notice.id)"
              ><LoaderCircle class="dop-action-icon" v-if="!v2&&receiptTarget===notice.id" :size="18" aria-hidden="true"/><Check v-else :size="18" aria-hidden="true" /></button>
            </li>
            </template>
          </ol>
        </div>
        <nav v-if="expandedPage && (pageNumber > 1 || snapshot?.nextCursor)" class="v2-notification-pages" aria-label="Trang thông báo">
          <button type="button" class="notification-action" v-bind="actionLock(saving, pageNumber === 1 || loading)" @click="stepPage(-1)">Trang trước</button>
          <span role="status">Trang {{ pageNumber }}</span>
          <button type="button" class="notification-action" v-bind="actionLock(saving, !snapshot?.nextCursor || loading)" @click="stepPage(1)">Trang sau</button>
        </nav>
        <footer v-if="!expandedPage" class="notification-footer">
          <RouterLink :to="{ name: 'account', query: { tab: 'notifications' } }" class="notification-action" @click="close()">
            <Settings :size="16" aria-hidden="true" /> {{ v2 ? 'Xem tất cả thông báo' : 'Cài đặt thông báo' }}
          </RouterLink>
        </footer>
      </div>
    </component>
  </Teleport>
</template>

<style scoped>
.commerce-notification-trigger {
  position: relative;
  width: 44px;
  min-width: 44px;
  height: 44px;
  min-height: 44px;
  padding: 0;
}
.notification-count {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
  min-width: 17px;
  padding: 1px 4px;
  border-radius: 999px;
  background: var(--commerce-action);
  color: var(--commerce-paper);
  font: 750 12px/1.5 var(--font-body);
  text-align: center;
}
.storefront-notifications {
  position: fixed;
  inset: 0;
  width: min(calc(100% - 32px), 456px);
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--commerce-line);
  border-radius: var(--commerce-panel-radius, 18px);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  box-shadow: 0 18px 64px color-mix(in srgb, var(--commerce-ink) 22%, transparent);
  font: 400 14px/1.45 var(--font-body);
}
.storefront-notifications[popover] {
  inset: var(--header-popover-top) auto auto max(var(--header-popover-gutter), calc(var(--header-popover-end) - 432px));
  width: min(432px, calc(var(--header-popover-end) - var(--header-popover-gutter)));
  margin: 0;
}
.storefront-notifications[popover] .notification-panel {
  max-height: min(570px, calc(100dvh - var(--header-popover-top) - var(--header-popover-gutter)));
}
.storefront-notifications::backdrop {
  background: color-mix(in srgb, var(--commerce-ink) 48%, transparent);
}
.storefront-notifications[popover]::backdrop {
  background: transparent;
  pointer-events: none;
}
.notification-panel {
  display: flex;
  flex-direction: column;
  max-height: min(calc(100dvh - 32px), 570px);
}
.notification-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 16px 10px 18px;
}
.notification-heading { min-width: 0; }
.notification-head h2 {
  margin: 0;
  font: 800 20px/1.25 var(--font-heading);
}
.notification-subtitle {
  margin: 1px 0 0;
  color: var(--commerce-muted);
  font-size: 13px;
}
.notification-close,
.notification-read {
  display: grid;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--commerce-control-radius);
  background: transparent;
  color: var(--commerce-ink);
  cursor: pointer;
}
.notification-read { border-color: var(--commerce-line); color: var(--commerce-muted); }
.notification-read-all-short { display: none; }
.notification-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px 8px;
  padding: 0 14px 10px 18px;
}
.notification-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-neutral);
}
.notification-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: calc(var(--commerce-control-radius) - 3px);
  background: transparent;
  color: var(--commerce-muted);
  font: 650 13px/1.2 var(--font-body);
  cursor: pointer;
}
.notification-tabs button[aria-pressed='true'] {
  border-color: var(--commerce-line);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
}
.notification-tabs button:focus-visible { outline: 2px solid var(--commerce-focus); outline-offset: 1px; }
.notification-tab-count {
  min-width: 18px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--commerce-action);
  color: var(--commerce-paper);
  font: 700 12px/1.3 var(--font-body);
  text-align: center;
}
.notification-footer {
  flex-shrink: 0;
  padding: 3px 12px;
  border-block-start: 1px solid var(--commerce-line);
}
.notification-action {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 8px;
  gap: 6px;
  border: 0;
  border-radius: var(--commerce-control-radius);
  background: transparent;
  color: var(--commerce-action);
  font: 650 13px/1.3 var(--font-body);
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.notification-footer .notification-action { width: 100%; justify-content: center; }
.notification-action:hover,
.notification-close:hover,
.notification-read:hover {
  background: var(--commerce-neutral);
  color: var(--commerce-action-hover);
}
.notification-action:disabled,
:is(.notification-action,.notification-read)[aria-disabled='true']:not([data-action-lock]) {
  cursor: wait;
  opacity: 0.65;
}
:is(.commerce-notification-trigger,.notification-action,.notification-close,.notification-read):focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .notification-close,
  .notification-read {
    width: 44px;
    height: 44px;
  }
  .notification-tabs button,
  .notification-action {
    min-height: 44px;
  }
}
.notification-feedback {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 8px 18px;
  color: var(--commerce-action-hover);
}
.notification-scroll {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-block-start: 1px solid var(--commerce-line);
}
.notification-state {
  display: grid;
  justify-items: center;
  gap: 5px;
  padding: 36px 16px;
  text-align: center;
  color: var(--commerce-muted);
}
.notification-state strong { color: var(--commerce-ink); }
.notification-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.notification-row {
  position: relative;
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) auto;
  align-items: start;
  gap: 12px;
  padding: 12px 14px 12px 18px;
  border-block-end: 1px solid var(--commerce-line);
}
.notification-row:last-child { border-block-end: 0; }
.notification-row--unread {
  background: color-mix(in srgb, var(--commerce-action) 5%, var(--commerce-paper));
}
.notification-row--unread::before {
  content: '';
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  width: 3px;
  background: var(--commerce-action);
}
.notification-icon {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: 50%;
  background: var(--commerce-neutral);
  color: var(--commerce-muted);
}
.notification-row--unread .notification-icon { color: var(--commerce-ink); }
.notification-row[data-tone='order'] .notification-icon,
.notification-row[data-tone='promotions'] .notification-icon {
  background: var(--commerce-action-soft);
  color: var(--commerce-action);
}
.notification-row[data-tone='group'] .notification-icon {
  background: var(--commerce-success-bg);
  color: var(--commerce-success);
}
.notification-row-copy { min-width: 0; overflow-wrap: anywhere; }
.notification-row-copy strong { display: block; font-weight: 650; line-height: 1.35; }
.notification-row--unread .notification-row-copy strong { font-weight: 800; }
.notification-row-copy p {
  display: -webkit-box;
  margin: 2px 0 0;
  overflow: hidden;
  color: var(--commerce-muted);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
/* Order and stored-value notices contain amounts that must stay readable. */
.notification-money-line { display:block; margin-block-start: .2rem; }
.notification-money-line b { color:var(--commerce-ink); font-weight:700; font-variant-numeric:tabular-nums; }
.notification-row:is([data-tone='order'],[data-tone='wallet']) .notification-row-copy p {
  display: block;
  overflow: visible;
  -webkit-line-clamp: unset;
  line-clamp: unset;
}
.notification-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
  margin-block-end: 1px;
  font-size: 12px;
}
.notification-type { color: var(--commerce-ink); font-weight: 650; }
.notification-meta time { color: var(--commerce-muted); }
.notification-unread-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.notification-row .notification-action { margin-block-start: 2px; margin-inline-start: -8px; }
.notification-row .notification-read { margin-block-start: -2px; }
@media (max-width: 767px) {
  .storefront-notifications {
    inset: auto 0 0;
    width: 100%;
    margin: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
  .notification-panel {
    max-height: min(calc(100dvh - 16px), 640px);
    padding-block-end: env(safe-area-inset-bottom, 0px);
  }
  .notification-close,
  .notification-read { width: 44px; height: 44px; }
  .notification-tabs button,
  .notification-action { min-height: 44px; }
  .notification-row { gap: 10px; padding-inline: 14px 8px; }
  .notification-toolbar { padding-inline: 14px 8px; }
}
[data-retail="v1"] .notification-head h2 { font:700 20px/1.3 var(--font-heading); }
[data-retail="v1"] :is(.notification-close,.notification-read) { width:44px; height:44px; }
[data-retail="v1"] :is(.notification-tabs button,.notification-action) { min-height:44px; font-size:14px; }
[data-retail="v1"] .notification-tabs button[aria-pressed='true'] {
  font-weight:700;
}
[data-retail="v1"] .notification-row--unread .notification-row-copy strong { font-weight:700; }
[data-retail="v1"] :is(.notification-action,.notification-read)[aria-busy='true'] { opacity:1;
}
@media (max-width:767px) {
  [data-retail="v1"] .notification-head h2 { font-size:18px; }
}
</style>
