<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useHeaderPopover } from '../../../../apps/use-header-popover'
import { notificationTarget } from '../domain/notificationTarget'
import { isPrepaidFinancialNotice, prepaidNoticeLines, prepaidNoticeParts } from '../../../../apps/prepaid-commerce'
import { liveSessionEvent, liveWalletEvent, type createLiveCommerce } from '../services/liveCommerce'
import { CUSTOMER_ACCESS_TOKEN_KEY } from '../../../../apps/storefront/src/utils/customerSession'
import AppIcon from './AppIcon.vue'
import NotificationPreferences from './NotificationPreferences.vue'

const props=defineProps<{commerce:ReturnType<typeof createLiveCommerce>;surface:string;blocked:boolean}>()
const identity=ref(props.commerce.token())
const connected=computed(()=>Boolean(identity.value))
const refreshIdentity=()=>{identity.value=props.commerce.token()}
const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===CUSTOMER_ACCESS_TOKEN_KEY)refreshIdentity()}
const onHistory=()=>{if(opened.value)close(false)}
const request=<T,>(path:string,method='GET')=>props.commerce.inboxRequest<T>(path,method)
const preferences=ref(false)

type Notice = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
};
type Inbox = { items: Notice[]; unreadCount: number };

const refreshInterval = 30_000;
const panelId = useId(), titleId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const opened = ref(false);
const { anchored, place } = useHeaderPopover(
  () => trigger.value, dialog, () => opened.value, 801, close,
);
const snapshot = ref<Inbox | null>(null);
const loading = ref(false);
const loadError = ref(false);
const readError = ref(false);
const saving = ref(false);
const unread = computed(() => snapshot.value?.unreadCount ?? 0);
const triggerLabel = computed(() => unread.value ? `Thông báo, ${unread.value} chưa đọc` : 'Thông báo');
const notices = computed(() => {
  const recent = (snapshot.value?.items ?? []).map(notice => {
    const destination = notificationTarget(notice.href);
    const group = destination?.type === 'group';
    const seller = destination?.type === 'seller' || notice.kind === 'seller_order_placed';
    const prepaid = destination?.type === 'prepaid';
    const order = group || seller || destination?.type === 'order' || notice.kind.startsWith('order_');
    const wallet = destination?.type === 'wallet';
    const typeLabel = wallet ? 'Voucher' : notice.kind === 'announcement_promotions' ? 'Khuyến mãi'
      : notice.kind === 'announcement_news' ? 'Tin DOP Mart'
      : notice.kind.startsWith('classified_') ? 'Rao vặt'
      : prepaid ? 'Thẻ trả trước' : seller ? 'Gian hàng' : group ? 'Đơn nhóm' : order ? 'Đơn hàng' : '';
    const actionLabel = wallet ? 'Mở ví voucher' : prepaid ? 'Xem thẻ trả trước' : seller ? 'Xem đơn của quầy' : group ? 'Vào nhóm' : destination?.type === 'offer' ? 'Xem ưu đãi' : destination?.type === 'ads' ? (destination.focus?.commentId ? 'Xem bình luận' : destination.focus ? 'Xem tin' : 'Xem bảng tin') : 'Xem đơn hàng';
    const financialLines = isPrepaidFinancialNotice(notice.body,notice.kind)?prepaidNoticeLines(notice.body,notice.kind).map(prepaidNoticeParts):null;
    return { ...notice, financialLines, destination, typeLabel, actionLabel, priority: !notice.readAt && order ? 0 : 1 };
  });
  // Prioritize unread order activity without changing the server's recent window
  // or the relative order of notices inside either bucket.
  return recent.sort((a, b) => a.priority - b.priority);
});
const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
let disposed = false, session = 0, requestVersion = 0, timer: number | undefined;
let refreshQueued = false;
let stopEvents: (() => void) | undefined;
const isActive = (owner: number) => !disposed && connected.value && session === owner;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? dateFormat.format(date) : '';
}

async function refresh() {
  if (disposed || !connected.value || loading.value || saving.value) return;
  const owner = session, version = ++requestVersion;
  loading.value = true;
  try {
    const result = await request<Inbox>('/notifications');
    if (!isActive(owner) || version !== requestVersion) return;
    if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.unreadCount) || result.unreadCount < 0) {
      throw Error('Invalid notification response');
    }
    snapshot.value = result;
    loadError.value = false;
  } catch {
    if (isActive(owner) && version === requestVersion) loadError.value = true;
  } finally {
    if (isActive(owner)) {
      loading.value = false;
      drainRefresh();
    }
  }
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
  stopEvents = props.commerce.inboxEvents(() => {
    if (isActive(owner)) {
      requestLiveRefresh();
      // Wallet data comes from its own authorized snapshot, never from an SSE frame.
      window.dispatchEvent(new Event(liveWalletEvent));
    }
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

function onClose() {
  if (dialog.value?.open || dialog.value?.matches(':popover-open')) return;
  opened.value = false;
  if (connected.value && !disposed) trigger.value?.focus({ preventScroll: true });
}

async function open() {
  if (!connected.value || props.blocked || !dialog.value) return;
  if (opened.value) { close(); return; }
  readError.value = false;
  preferences.value = false;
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
  readError.value = false;
  saving.value = true;
  let saved = false;
  try {
    const result = await (id
      ? request<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, 'PATCH')
      : request<{ ok: boolean }>('/notifications/read-all', 'POST'));
    if (!isActive(owner)) return false;
    if (result?.ok !== true) throw Error('Notification was not updated');
    if (snapshot.value) {
      const now = new Date().toISOString();
      const previouslyUnread = id && snapshot.value.items.some(item => item.id === id && !item.readAt);
      snapshot.value = {
        items: snapshot.value.items.map(item => !item.readAt && (!id || item.id === id) ? { ...item, readAt: now } : item),
        unreadCount: id ? Math.max(0, snapshot.value.unreadCount - Number(Boolean(previouslyUnread))) : 0,
      };
    }
    saved = true;
    return true;
  } catch {
    if (isActive(owner)) readError.value = true;
    return false;
  } finally {
    if (isActive(owner)) {
      saving.value = false;
      if (saved) requestLiveRefresh();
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
  if (opened.value && !control.isConnected && document.activeElement === document.body) {
    closeButton.value?.focus({ preventScroll: true });
  }
}

function visit(event: MouseEvent, notice: Notice, destination: NonNullable<ReturnType<typeof notificationTarget>>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (!isActive(session) || !opened.value) return;
  // A read receipt is ancillary. Never delay opening an order/group for it,
  // and leave unread state intact if the server cannot save it.
  if (!notice.readAt) void markRead(notice.id);
  close();
  window.dispatchEvent(new CustomEvent('dop-v43-notification-open',{detail:destination}));
}

watch(() => props.surface, () => { if (opened.value) close(false) });
watch(identity, active => {
  ++session;
  ++requestVersion;
  removeEvents();
  snapshot.value = null;
  loading.value = false;
  saving.value = false;
  readError.value = false;
  loadError.value = false;
  close();
  if (active) {
    refreshVisible();
    startEvents();
  }
}, { flush: 'sync' });

onMounted(() => {
  window.addEventListener(liveSessionEvent,refreshIdentity)
  window.addEventListener('storage',onStorage)
  window.addEventListener('popstate',onHistory)
  refreshIdentity()
  refreshVisible();
  startEvents();
  timer = window.setInterval(refreshVisible, refreshInterval);
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('online', refreshVisible);
});
onBeforeUnmount(() => {
  window.removeEventListener(liveSessionEvent,refreshIdentity)
  window.removeEventListener('storage',onStorage)
  window.removeEventListener('popstate',onHistory)
  disposed = true;
  removeEvents();
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', refreshVisible);
  window.removeEventListener('online', refreshVisible);
  close();
});
</script>

<template>
  <button
    v-if="connected" ref="trigger" type="button" class="icon-btn v43-inbox-trigger"
    :aria-label="triggerLabel" :aria-controls="panelId" :aria-expanded="opened"
    aria-haspopup="dialog" data-action-label="Thông báo" @click="open"
  >
    <AppIcon name="bell" />
    <span v-if="unread" class="notification-count" aria-hidden="true">{{ unread > 99 ? '99+' : unread }}</span>
  </button>

  <Teleport to="body">
    <dialog :id="panelId" ref="dialog" class="v43-inbox" :data-open="opened"
      :popover="anchored ? 'manual' : undefined" :aria-labelledby="titleId"
      @close="onClose" @keydown.esc.stop @click.self="close()">
      <div class="notification-panel">
        <header class="notification-head">
          <div class="notification-heading">
            <h2 :id="titleId">{{ preferences ? 'Cài đặt thông báo' : 'Thông báo' }}</h2>
            <p v-if="!preferences" class="notification-subtitle" role="status">{{ unread ? `${unread} chưa đọc` : 'Đã đọc tất cả' }}</p>
          </div>
          <button ref="closeButton" type="button" class="notification-close" aria-label="Đóng thông báo" @click="close()">
            <AppIcon name="close" />
          </button>
        </header>

        <NotificationPreferences v-if="preferences" :commerce="commerce" />
        <template v-else>
        <div v-if="unread" class="notification-toolbar">
          <button type="button" class="notification-action" :aria-disabled="saving || undefined" @click="markWithFocus($event)">
            Đánh dấu tất cả đã đọc
          </button>
        </div>

        <div v-if="readError || loadError" class="notification-feedback" role="status">
          <span>{{ readError ? 'Chưa đánh dấu được. Vui lòng thử lại.' : 'Chưa tải được thông báo.' }}</span>
          <button v-if="loadError" type="button" class="notification-action" :disabled="loading || saving" @click="refresh">Thử lại</button>
        </div>

        <div class="notification-scroll" :aria-busy="(loading && !snapshot) || saving || undefined">
          <div v-if="loading && !snapshot" class="notification-state" role="status">Đang tải thông báo…</div>
          <div v-else-if="snapshot && notices.length === 0" class="notification-state">
            <AppIcon name="bell" />
            <strong>Chưa có thông báo</strong>
            <span>Cập nhật đơn hàng và tin bạn đăng ký sẽ xuất hiện ở đây.</span>
          </div>
          <ol v-else-if="notices.length" class="notification-list" aria-label="Thông báo gần đây">
            <li v-for="notice in notices" :key="notice.id" class="notification-row" :class="{ 'notification-row--unread': !notice.readAt }">
              <div class="notification-row-copy">
                <div class="notification-meta">
                  <span v-if="notice.typeLabel" class="notification-type">{{ notice.typeLabel }}</span>
                  <span v-if="!notice.readAt" class="notification-unread-label sr">Chưa đọc</span>
                  <time v-if="formatDate(notice.createdAt)" :datetime="notice.createdAt">{{ formatDate(notice.createdAt) }}</time>
                </div>
                <strong>{{ notice.title }}</strong>
                <div v-if="notice.financialLines" class="notification-financial-lines">
                  <p v-for="(line,index) in notice.financialLines" :key="index"><template v-for="(part,partIndex) in line" :key="partIndex"><b v-if="part.money">{{ part.text }}</b><span v-else>{{ part.text }}</span></template></p>
                </div>
                <p v-else>{{ notice.body }}</p>
                <a v-if="notice.destination" :href="notice.destination.href" class="notification-action"
                  :aria-label="`${notice.actionLabel}: ${notice.title}`" @click="visit($event, notice, notice.destination)">
                  {{ notice.actionLabel }} <span aria-hidden="true">→</span>
                </a>
              </div>
              <button
                v-if="!notice.readAt" type="button" class="notification-read"
                :aria-label="`Đánh dấu đã đọc: ${notice.title}`" :aria-disabled="saving || undefined"
                @click="markWithFocus($event, notice.id)"
              ><span aria-hidden="true">✓</span></button>
            </li>
          </ol>
        </div>
        </template>
        <footer class="notification-footer">
          <button type="button" class="notification-action" @click="preferences=!preferences">
            {{ preferences ? '← Về thông báo' : 'Cài đặt thông báo' }}
          </button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style src="../styles/notifications.css"></style>
