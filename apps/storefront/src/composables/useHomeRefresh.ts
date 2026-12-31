import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from "vue";
import { useVisibleRefresh } from "./useVisibleRefresh";
import {
  categories,
  categoriesError,
  combosLoading,
  error,
  homeComboCartRevision,
  loadCategories,
  loadCombos,
  loadProducts,
  loading,
  refreshProducts,
} from "../stores/catalog";
import {
  homeGroupCatalogConflicts,
  refreshGroup,
  shoppingGroupCode,
} from "../stores/groupShopping";
import { personalCartStatus, queueCartRefresh } from "../runtime/storefront";

export type HomeRetryScope = "products" | "both" | null;

export interface UseHomeRefreshOptions {
  v1Home: boolean;
  homeRoot: Ref<HTMLElement | null>;
  hasCatalogItems: ComputedRef<boolean>;
}

const HOME_POLL_INTERVAL_MS = 25_000;

export function useHomeRefresh({
  v1Home,
  homeRoot,
  hasCatalogItems,
}: UseHomeRefreshOptions) {
  const retrying = ref<HomeRetryScope>(null);
  const bothUnavailable = computed(
    () =>
      !hasCatalogItems.value &&
      !categories.length &&
      Boolean(error.value && categoriesError.value),
  );

  let refreshTask: Promise<unknown> | undefined;
  let alive = true;
  let refreshQueued = false;
  let refreshScheduled = false;
  let groupReconcileQueued = false;

  function trackHomeRefresh(task: Promise<unknown>) {
    refreshTask = task.finally(() => {
      refreshTask = undefined;
      drainHomeRefresh();
    });
  }

  function drainHomeRefresh() {
    if (
      !alive ||
      document.hidden ||
      refreshTask ||
      retrying.value ||
      !refreshQueued ||
      refreshScheduled
    ) {
      return;
    }
    // Same-turn focus/online/visibility bursts are one request. An invalidation
    // arriving after that request starts must get one trailing authoritative read.
    refreshScheduled = true;
    queueMicrotask(() => {
      refreshScheduled = false;
      if (!alive || document.hidden || refreshTask || retrying.value || !refreshQueued) {
        return;
      }
      refreshQueued = false;
      const code = groupReconcileQueued ? shoppingGroupCode.value : "";
      groupReconcileQueued = false;
      trackHomeRefresh(
        Promise.all([
          refreshProducts(),
          loadCategories(true),
          loadCombos(true),
          ...(code ? [refreshGroup(code)] : []),
        ]),
      );
    });
  }

  function loadHome() {
    const task = Promise.all([loadProducts(), loadCategories(), loadCombos()]);
    if (v1Home) trackHomeRefresh(task);
  }

  function refreshVisibleHome() {
    if (!v1Home || !alive || document.hidden) return;
    if (personalCartStatus.value !== "loading") queueCartRefresh();
    refreshQueued = true;
    drainHomeRefresh();
  }

  function retryComboSnapshot() {
    if (combosLoading.value) return;
    const task = Promise.all([refreshProducts(), loadCombos(true)]);
    if (v1Home && !refreshTask) trackHomeRefresh(task);
  }

  async function retryHome() {
    if (retrying.value || loading.value) return;
    retrying.value = bothUnavailable.value ? "both" : "products";
    try {
      // A successful empty list can still be cached when the user requests a reload.
      await Promise.all([
        refreshProducts(),
        retrying.value === "both" && loadCategories(true),
      ]);
    } finally {
      retrying.value = null;
      drainHomeRefresh();
    }
    await nextTick();
    if (document.activeElement !== document.body) return;
    const target = homeRoot.value?.querySelector<HTMLElement>(
      ".commerce214-home-state button, #categories-bar .commerce27-state button, .commerce-shelf a[href]",
    );
    target?.focus();
  }

  // A cart SSE can already know a new combo price while Home still holds the
  // old definition. Lock purchases via homeComboPurchaseReason until the
  // independent snapshots agree. Queue a single read (also on a hidden tab's
  // next visibility event), without refreshing the cart again.
  if (v1Home) {
    watch(homeComboCartRevision, () => {
      refreshQueued = true;
      drainHomeRefresh();
    });
    // A changed observed group/catalog conflict triggers one coalesced read. An
    // unchanged conflict remains a safe lock, not a refresh loop.
    watch(
      homeGroupCatalogConflicts,
      (conflict) => {
        if (!conflict) return;
        groupReconcileQueued = true;
        refreshQueued = true;
        drainHomeRefresh();
      },
      { immediate: true },
    );
  }

  useVisibleRefresh(refreshVisibleHome, {
    enabled: v1Home,
    intervalMs: HOME_POLL_INTERVAL_MS,
  });

  onMounted(() => {
    loadHome();
  });

  onBeforeUnmount(() => {
    alive = false;
  });

  return {
    retrying,
    bothUnavailable,
    retryComboSnapshot,
    retryHome,
  };
}
