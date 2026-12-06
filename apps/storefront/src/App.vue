<script setup lang="ts">
import { onMounted, onBeforeUnmount } from "vue";
import { router, routePending } from "./router";
import {
  actions,
  initializeStorefront,
  installHandlers,
  setNavigation,
} from "./runtime/storefront";
import { loadCombos } from "./stores/catalog";
import DefaultLayout from "./layouts/DefaultLayout.vue";
let syncing = false;
let removeHook: (() => void) | undefined;
function sync() {
  const route = router.currentRoute.value;
  if (!route.name) return;
  syncing = true;
  try {
    if (route.name === "pdp")
      actions.openDetail(
        typeof route.query.id === "string" ? route.query.id : "",
      );
    else
      actions.switchView(
        String(route.name),
        String(route.query.tab || "overview"),
      );
  } finally {
    syncing = false;
  }
}
onMounted(() => {
  installHandlers();
  initializeStorefront();
  void loadCombos();
  setNavigation((view, tab, productId) => {
    if (syncing) return;
    const query =
      view === "account" ? { tab } : view === "pdp" ? { id: productId } : {};
    const target = { name: view, query };
    if (router.resolve(target).fullPath !== router.currentRoute.value.fullPath)
      void router.push(target);
  });
  removeHook = router.afterEach((to, from, failure) => {
    if (!failure && to.fullPath !== from.fullPath) {
      sync();
    }
  });
  sync();
});
onBeforeUnmount(() => {
  removeHook?.();
  setNavigation(undefined);
});
</script>
<template>
  <div
    v-if="routePending"
    class="commerce214-route-progress"
    role="status"
    aria-label="Đang chuyển trang"
  >
    <span></span>
  </div>
  <DefaultLayout />
</template>
