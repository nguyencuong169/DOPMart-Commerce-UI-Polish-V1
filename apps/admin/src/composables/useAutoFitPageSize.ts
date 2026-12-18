import { ref, onMounted, onUnmounted, type Ref } from 'vue';

export function useAutoFitPageSize(
  containerRef: Ref<HTMLElement | null>,
  defaultSize = 5
) {
  const pageSize = ref<number>(defaultSize);
  const isAutoFit = ref<boolean>(true);

  function computeFitSize(): number {
    const el = containerRef.value;
    if (!el || typeof window === 'undefined') return defaultSize;

    const mobile = window.innerWidth <= 860;
    const rowHeight = mobile ? 168 : 69;
    const bottomReserve = mobile ? 84 : 28;
    const rect = el.getBoundingClientRect();
    const usableHeight = Math.max(
      rowHeight,
      window.innerHeight - rect.top - bottomReserve - 135
    );
    return Math.max(mobile ? 3 : 5, Math.min(20, Math.floor(usableHeight / rowHeight)));
  }

  function recalculate() {
    if (!isAutoFit.value) return;
    pageSize.value = computeFitSize();
  }

  function setManualPageSize(size: number) {
    isAutoFit.value = false;
    pageSize.value = Math.max(1, size);
  }

  function enableAutoFit() {
    isAutoFit.value = true;
    recalculate();
  }

  onMounted(() => {
    recalculate();
    window.addEventListener('resize', recalculate);
  });

  onUnmounted(() => {
    window.removeEventListener('resize', recalculate);
  });

  return { pageSize, isAutoFit, recalculate, setManualPageSize, enableAutoFit };
}
