import { onMounted, onUnmounted, ref } from 'vue';

/** V1 transaction controls react to browser connectivity without replaying writes. */
export function useCheckoutConnectivity(enabled: boolean) {
  const online = ref(!enabled || navigator.onLine);
  const sync = () => { online.value = !enabled || navigator.onLine; };
  onMounted(() => {
    if (!enabled) return;
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
  });
  onUnmounted(() => {
    window.removeEventListener('online', sync);
    window.removeEventListener('offline', sync);
  });
  return online;
}
