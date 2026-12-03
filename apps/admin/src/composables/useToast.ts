import { ref } from 'vue';
import type { ToastMessageItem, TicketTone } from '../types/admin';

const toastState = ref<ToastMessageItem | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let seq = 1;

export function useToast() {
  function showToast(text: string, tone: TicketTone = 'neon', durationMs = 2200) {
    toastState.value = { id: seq++, text, tone };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastState.value = null;
    }, durationMs);
  }

  return { toastState, showToast };
}
