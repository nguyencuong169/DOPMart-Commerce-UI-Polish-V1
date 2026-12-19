import { nextTick, onMounted, onUnmounted, ref, type Ref } from 'vue';

export function useAutoFitPageSize(
  containerRef: Ref<HTMLElement | null>,
  defaultSize = 5,
) {
  const pageSize = ref(defaultSize);
  const isAutoFit = ref(true);
  let observer: ResizeObserver | undefined;
  let frame: number | undefined;
  let measuredBox = "";
  let rejectedSize = Number.POSITIVE_INFINITY;

  function recalculate() {
    if (!isAutoFit.value || !containerRef.value) return;
    const wrap = containerRef.value.querySelector<HTMLElement>('.table-wrap');
    if (window.matchMedia('(max-width: 860px)').matches) {
      pageSize.value = 3;
      return;
    }
    const header = wrap?.querySelector('thead');
    if (!wrap?.clientHeight || !header) return;
    // Measure complete rows under the sticky title. If an extra row was
    // measured and clipped, do not attempt it repeatedly at the same size.
    const box = `${wrap.clientWidth}:${wrap.clientHeight}`;
    if (box !== measuredBox) {
      measuredBox = box;
      rejectedSize = Number.POSITIVE_INFINITY;
    }
    const usableHeight = wrap.clientHeight - header.getBoundingClientRect().height;
    const rows = Array.from(wrap.querySelectorAll('tbody .catalog-product-row'));
    let used = 0;
    let fit = 0;
    for (const row of rows) {
      const height = row.getBoundingClientRect().height;
      if (used + height > usableHeight + 0.05) break;
      used += height;
      fit++;
    }
    if (fit < rows.length) {
      rejectedSize = Math.min(rejectedSize, fit + 1);
      pageSize.value = Math.max(1, fit);
    } else if (rows.length === pageSize.value) {
      const estimate = used / Math.max(1, fit);
      const extra = Math.floor((usableHeight - used + 0.05) / Math.max(66, estimate));
      pageSize.value = Math.max(1, Math.min(20, rejectedSize - 1, fit + extra));
    }

  }

  function schedule() {
    if (frame !== undefined) return;
    frame = window.requestAnimationFrame(() => {
      frame = undefined;
      recalculate();
    });
  }

  function setManualPageSize(size: number) {
    isAutoFit.value = false;
    pageSize.value = Math.max(1, size);
  }

  function enableAutoFit() {
    isAutoFit.value = true;
    schedule();
  }

  onMounted(async () => {
    await nextTick();
    const wrap = containerRef.value?.querySelector('.table-wrap');
    const table = wrap?.querySelector('table');
    if (wrap && table && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule);
      observer.observe(wrap);
      observer.observe(table);
    }
    schedule();
    window.addEventListener('resize', schedule);
  });

  onUnmounted(() => {
    observer?.disconnect();
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    window.removeEventListener('resize', schedule);
  });

  return { pageSize, isAutoFit, recalculate, setManualPageSize, enableAutoFit };
}
