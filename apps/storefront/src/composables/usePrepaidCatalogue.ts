import { onBeforeUnmount } from 'vue';
import { request } from '../services/customer';
import { readPrepaidPlans, type PrepaidPlan } from '../utils/prepaidCards';
import { useVisibleRefresh } from './useVisibleRefresh';

/** Every consumer receives a fresh, validated catalogue; overlapping reads
 * share that exact request. Cancellation cannot publish a stale snapshot. */
export function usePrepaidCatalogue(onRefresh: () => void, enabled = true) {
  let inflight: Promise<PrepaidPlan[]> | undefined;
  let controller: AbortController | undefined;
  function read() {
    if (inflight) return inflight;
    const active = new AbortController();
    controller = active;
    inflight = request<unknown>('/commerce/prepaid/plans', 'GET', undefined, active.signal)
      .then(rows => { active.signal.throwIfAborted(); return readPrepaidPlans(rows); })
      .finally(() => { if (controller === active) { controller=undefined; inflight=undefined; } });
    return inflight;
  }
  useVisibleRefresh(() => { if (!document.hidden) onRefresh(); }, { enabled, intervalMs: 25_000 });
  onBeforeUnmount(() => controller?.abort());
  return { read };
}
