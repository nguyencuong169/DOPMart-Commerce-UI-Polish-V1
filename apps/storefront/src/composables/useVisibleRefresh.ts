import { onBeforeUnmount, onMounted } from "vue";

export interface VisibleRefreshOptions {
  /** Guard to disable all subscriptions (e.g. V1-only polling). Defaults to true. */
  enabled?: boolean;
  /** Subscribe to window `focus` events. Defaults to true. */
  focus?: boolean;
  /** Subscribe to window `online` events. Defaults to true. */
  online?: boolean;
  /** Optional callback for `online` events when distinct from `onVisible`. */
  onOnline?: (event: Event) => void;
  /** Optional polling interval in milliseconds. */
  intervalMs?: number;
  /** Optional callback for interval ticks when distinct from `onVisible`. */
  onInterval?: () => void;
}

/**
 * Registers visibilitychange, focus, online listeners and an optional polling
 * timer on mount, and cleans them up automatically on unmount.
 */
export function useVisibleRefresh(
  onVisible: (event?: Event) => void,
  options: VisibleRefreshOptions = {},
): void {
  const {
    enabled = true,
    focus = true,
    online = true,
    onOnline,
    intervalMs,
    onInterval,
  } = options;
  if (!enabled) return;

  const onlineHandler = onOnline ?? onVisible;
  let timer: ReturnType<typeof setInterval> | undefined;

  onMounted(() => {
    document.addEventListener("visibilitychange", onVisible);
    if (focus) window.addEventListener("focus", onVisible);
    if (online) window.addEventListener("online", onlineHandler);
    if (intervalMs && intervalMs > 0) {
      timer = setInterval(onInterval ?? onVisible, intervalMs);
    }
  });

  onBeforeUnmount(() => {
    if (timer !== undefined) clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    if (focus) window.removeEventListener("focus", onVisible);
    if (online) window.removeEventListener("online", onlineHandler);
  });
}
