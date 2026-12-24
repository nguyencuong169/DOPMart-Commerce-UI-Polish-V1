<script setup lang="ts">
import { Bell, CheckCheck, ChevronRight } from '@lucide/vue';
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useAdminEvents } from '../../composables/useAdminEvents';
import { AdminRequestError, adminRequest, staff } from '../../auth';
import { canVisit } from '../../router';
import { orderDateTime } from '../../utils/orderDisplay';
import { isPrepaidFinancialNotice, prepaidNoticeLines, prepaidNoticeParts } from '../../../../prepaid-commerce';
import { notificationOrderRoute, notificationPrepaidRoute } from '../../utils/notificationLink';
import PosButton from './PosButton.vue';
import PosError from './PosError.vue';
import PosRightPanel from './PosRightPanel.vue';
import PosSkeleton from './PosSkeleton.vue';
import PosStatusTag from './PosStatusTag.vue';

interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  readAt: string | null;
}

interface NotificationFeed {
  items: NotificationItem[];
  unreadCount: number;
}

const props = defineProps<{ staffId: string }>();
const route = useRoute();
const open = ref(false);
const bell = ref<HTMLButtonElement | null>(null);
const panelId = useId();
const items = ref<NotificationItem[]>([]);
const unreadCount = ref(0);
const loading = ref(false);
const summary = ref<HTMLElement | null>(null);
const loadError = ref('');
const mutationError = ref('');
const mutation = ref<string | symbol | null>(null);
const markAll = Symbol('mark-all');
const bellLabel = computed(() => unreadCount.value
  ? `Thông báo, ${unreadCount.value} chưa đọc`
  : 'Thông báo');
const entries = computed(() => items.value.map(item => ({
  item,
  lines: prepaidNoticeLines(item.body, item.kind),
  financial: isPrepaidFinancialNotice(item.body,item.kind),
  to: (canVisit('/prepaid') ? notificationPrepaidRoute(item.href) : null) ?? notificationOrderRoute(item.href),
})));

let active = false;
let timer: ReturnType<typeof setInterval> | undefined;
let refreshTask: Promise<void> | null = null;
let refreshQueued = false;
const subscribeEvents = useAdminEvents();
let stopEvents: (() => void) | undefined;
let version = 0;
let lastRefreshAt = 0;
const ownsSession = () => active && staff.value?.id === props.staffId && canVisit('/orders');

function refresh(afterMutation = false): Promise<void> {
  if (!ownsSession()) return Promise.resolve();
  if (refreshTask || (!afterMutation && mutation.value !== null)) {
    // An event after the server started reading this snapshot may not be in it.
    // Coalesce invalidations, but always fetch once more after the request/write.
    refreshQueued = true;
    return refreshTask ?? Promise.resolve();
  }

  refreshQueued = false;
  const startedAt = version;
  lastRefreshAt = Date.now();
  loading.value = true;
  refreshTask = adminRequest<NotificationFeed>('/notifications')
    .then(feed => {
      if (!ownsSession() || startedAt !== version) return;
      items.value = feed.items;
      unreadCount.value = feed.unreadCount;
      loadError.value = '';
    })
    .catch(error => {
      if (!ownsSession() || startedAt !== version) return;
      if (error instanceof AdminRequestError && [401, 403].includes(error.status)) {
        items.value = [];
        unreadCount.value = 0;
      }
      loadError.value = 'Không tải được thông báo. Vui lòng thử lại.';
    })
    .finally(() => {
      loading.value = false;
      refreshTask = null;
      flushQueuedRefresh();
    });
  return refreshTask;
}

function flushQueuedRefresh() {
  if (refreshQueued && mutation.value === null) void refresh();
}

function poll() {
  if (document.visibilityState === 'visible' && Date.now() - lastRefreshAt >= 15_000) {
    void refresh();
  }
}

function show() {
  open.value = !open.value;
  if (open.value) void refresh();
}

async function markRead(item?: NotificationItem) {
  if (!ownsSession() || mutation.value !== null || item?.readAt) return;
  const startingFocus = document.activeElement;
  const fallbackFocus = startingFocus?.closest<HTMLElement>('.notification-item') ?? summary.value;
  if (open.value && startingFocus?.closest('.pos-right-panel')) {
    fallbackFocus?.focus({ preventScroll: true });
  }
  mutation.value = item?.id ?? markAll;
  mutationError.value = '';
  version++;

  try {
    await adminRequest<{ ok: true }>(item
      ? `/notifications/${encodeURIComponent(item.id)}/read`
      : '/notifications/read-all',
    item ? 'PATCH' : 'POST');

    if (!ownsSession()) return;
    // Reflect only a confirmed single write. The next server snapshot owns
    // the badge, especially if a new event arrives during mark-all.
    if (item && items.value.some(entry => entry.id === item.id && !entry.readAt)) {
      const readAt = new Date().toISOString();
      items.value = items.value.map(entry => entry.id === item.id ? { ...entry, readAt } : entry);
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    }
  } catch {
    if (ownsSession()) mutationError.value = 'Không đánh dấu được thông báo. Vui lòng thử lại.';
  } finally {
    await refreshTask;
    if (ownsSession()) await refresh(true);
    mutation.value = null;
    flushQueuedRefresh();
    await nextTick();
    if (open.value && (document.activeElement === document.body ||
        (document.activeElement === startingFocus && startingFocus?.matches(':disabled')))) {
      fallbackFocus?.focus();
    }
  }
}

function follow(item: NotificationItem, event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  open.value = false;
  if (!item.readAt) void markRead(item);
  const target = notificationPrepaidRoute(item.href);
  if (target && route.path === target.path && route.query.purchase === target.query.purchase)
    window.dispatchEvent(new Event('dop:admin-prepaid-notification-open'));
}

watch(() => route.fullPath, () => { open.value = false; });

onMounted(() => {
  active = true;
  poll();
  stopEvents = subscribeEvents(event => { if (event === "sync") void refresh(); });
  timer = setInterval(poll, 30_000);
  document.addEventListener('visibilitychange', poll);
  window.addEventListener('focus', poll);
});
onUnmounted(() => {
  active = false;
  stopEvents?.();
  refreshQueued = false;
  clearInterval(timer);
  document.removeEventListener('visibilitychange', poll);
  window.removeEventListener('focus', poll);
});
</script>

<template>
  <button
    ref="bell"
    type="button"
    class="pos-btn pos-btn--ghost notification-trigger"
    :aria-controls="open ? panelId : undefined"
    :aria-label="bellLabel"
    aria-haspopup="dialog"
    :aria-expanded="open"
    @click="show"
  >
    <Bell :size="17" aria-hidden="true" />
    <span v-if="unreadCount" class="notification-badge mono" aria-hidden="true">
      {{ unreadCount > 99 ? '99+' : unreadCount }}
    </span>
  </button>
  <Teleport to="body">
    <PosRightPanel v-model:is-open="open" title="Thông báo" tone="sky" width="440px"
      :panel-id="panelId" :header-anchor="bell">
      <template #body>
        <p ref="summary" class="notification-summary" role="status" tabindex="-1">
          {{ loading && !items.length ? 'Đang tải thông báo…' : loadError ? 'Thông báo gần đây' : `${unreadCount} chưa đọc` }}
        </p>
        <PosError :message="mutationError || loadError" />
        <PosButton v-if="loadError" class="notification-retry" :loading="loading" @click="refresh()">
          Thử lại
        </PosButton>
        <PosSkeleton v-if="loading && !items.length && !loadError" :lines="0" :blocks="2" aria-hidden="true" />
        <div v-else-if="!items.length && !loadError" class="notification-empty">
          <Bell :size="24" aria-hidden="true" />
          <strong>Chưa có thông báo</strong>
          <span>Thông báo công việc cần xử lý sẽ hiện tại đây.</span>
        </div>
        <ul v-if="entries.length" class="notification-list" aria-label="Thông báo gần đây">
          <li v-for="{ item, to, lines, financial } in entries" :key="item.id" class="notification-item" tabindex="-1" :class="{ 'notification-item--new': !item.readAt }">
            <div class="notification-meta">
              <PosStatusTag v-if="!item.readAt" size="sm" tone="sky" label="Chưa đọc" />
              <time :datetime="item.createdAt">{{ orderDateTime(item.createdAt) }}</time>
            </div>
            <strong>{{ item.title }}</strong>
            <p v-if="!financial">{{ item.body }}</p>
            <p v-else class="notification-money-lines"><span v-for="(line, index) in lines" :key="index" class="notification-money-line"><template v-for="(part, partIndex) in prepaidNoticeParts(line)" :key="partIndex"><b v-if="part.money" class="mono">{{ part.text }}</b><template v-else>{{ part.text }}</template></template></span></p>
            <div v-if="to || !item.readAt" class="notification-actions">
              <RouterLink v-if="to" :to="to" class="pos-btn pos-btn--sky" @click="follow(item, $event)">
                {{ to.path === '/prepaid' ? 'Xem yêu cầu mua' : 'Xem đơn' }} <ChevronRight :size="15" aria-hidden="true" />
              </RouterLink>
              <PosButton
                v-if="!item.readAt"
                :disabled="mutation !== null"
                :loading="mutation === item.id"
                :aria-label="`Đánh dấu đã đọc: ${item.title}`"
                @click="markRead(item)"
              >
                Đánh dấu đã đọc
              </PosButton>
            </div>
          </li>
        </ul>
      </template>
      <template #foot>
        <PosButton
          :disabled="mutation !== null || unreadCount === 0"
          :loading="mutation === markAll"
          @click="markRead()"
        >
          <CheckCheck :size="16" aria-hidden="true" /> Đánh dấu tất cả đã đọc
        </PosButton>
      </template>
    </PosRightPanel>
  </Teleport>
</template>

<style scoped>
.notification-trigger {
  position: relative;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  padding: 0;
  inline-size: 40px;
  min-block-size: 40px;
}
.notification-badge {
  position: absolute;
  inset-block-start: -5px;
  inset-inline-end: -6px;
  display: grid;
  place-items: center;
  min-inline-size: 18px;
  min-block-size: 18px;
  padding-inline: 3px;
  border: 1px solid var(--bg-pos);
  border-radius: 999px;
  background: var(--sky);
  color: var(--bg-pos);
  font-size: var(--fs-2xs);
  line-height: 1;
  font-weight: 800;
  pointer-events: none;
}
.notification-summary {
  margin: 0;
  color: var(--text-sub);
  font-size: var(--fs-sm);
}
.notification-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.notification-item {
  display: grid;
  gap: 6px;
  padding: 12px;
  border: 1px dashed var(--line-bright);
  border-inline-start: 3px solid var(--line-bright);
  border-radius: 8px;
  background: var(--surface-elev);
  overflow-wrap: anywhere;
}
.notification-item--new {
  border-inline-start-color: var(--sky);
}
.notification-item strong {
  font-size: var(--fs-md);
  color: var(--text-ink);
}
.notification-item p {
  margin: 0;
  color: var(--text-sub);
  font-size: var(--fs-sm);
}
.notification-meta, .notification-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.notification-meta {
  justify-content: space-between;
  color: var(--text-dim);
  font-size: var(--fs-xs);
}
.notification-actions {
  margin-block-start: 4px;
}
.notification-actions a {
  text-decoration: none;
}
.notification-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 8px;
  padding: 30px 12px;
  color: var(--text-dim);
  font-size: var(--fs-sm);
}
.notification-empty strong {
  color: var(--text-ink);
}
.notification-retry {
  align-self: flex-start;
}
@media (max-width: 860px) {
  .notification-trigger {
    order: 1;
    inline-size: 44px;
    min-block-size: 44px;
  }
  .notification-actions > .pos-btn,
  .notification-retry {
    min-block-size: 44px;
  }
}
.notification-money-line { display:block; margin-block-start:4px; }
.notification-money-line b { color:var(--text-ink); font-weight:700; }
</style>
