import { inject, provide, watch, type InjectionKey } from "vue";
import { subscribeNotificationEvents } from "../../../realtime-notifications";
import { connectAdminNotificationEvents } from "../auth";

type AdminEvent = "sync" | "dashboard-resync" | "dashboard-orders" | "dashboard-stock" | "dashboard-finance" | "dashboard-prepaid";
type Listener = (event: AdminEvent) => void;
const key: InjectionKey<(listener: Listener) => () => void> = Symbol("adminEvents");

export function provideAdminEvents(session: () => { id: string; role: string } | null) {
  const listeners = new Set<Listener>();
  const emit = (event: AdminEvent) => { for (const listen of listeners) listen(event); };
  provide(key, listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  // Profile checks often assign a new object for the same session. Compare primitives.
  watch([() => session()?.id, () => session()?.role], ([id], _, onCleanup) => {
    if (!id) return;
    const close = subscribeNotificationEvents(
      signal => connectAdminNotificationEvents(id, signal),
      () => emit("sync"),
      event => {
        if (event === "dashboard-resync" || event === "dashboard-orders" ||
          event === "dashboard-stock" || event === "dashboard-finance" || event === "dashboard-prepaid") emit(event);
      },
      { stopOnAuthError: true },
    );
    onCleanup(close);
  }, { immediate: true, flush: "sync" });
}

export function useAdminEvents() {
  return inject(key, () => () => {});
}
