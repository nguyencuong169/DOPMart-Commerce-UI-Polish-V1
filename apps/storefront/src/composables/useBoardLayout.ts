import { nextTick, onMounted, onUnmounted, reactive, watch, type Ref, type WatchSource } from 'vue';

/**
 * Layout facts CSS cannot know on the office board:
 * - which clamped post bodies really overflow, so "Xem thêm" only appears when there is more to read;
 * - how far the menu may scroll on phones before its channel row sticks under the store header.
 */
export function useBoardLayout(feed: Ref<HTMLElement | null>, bar: Ref<HTMLElement | null>, channels: Ref<HTMLElement | null>, items: WatchSource<unknown>, enabled: boolean) {
  const overflowing = reactive(new Set<string>());
  if (!enabled) return { overflowing };
  let observer: ResizeObserver | undefined;
  let width = 0;

  function measure() {
    for (const body of Array.from(feed.value?.querySelectorAll<HTMLElement>('.cf-body[data-post]') ?? [])) {
      if (body.dataset.open === 'true') continue;
      // Measure the text lines: scrollHeight would also count the invisible hit area around #tags.
      const text = document.createRange();
      text.selectNodeContents(body);
      if (text.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 6) overflowing.add(body.dataset.post!);
      else overflowing.delete(body.dataset.post!);
    }
  }
  function stick() {
    if (!bar.value || !channels.value) return;
    const header = document.querySelector<HTMLElement>('.commerce-header')?.offsetHeight ?? 0;
    const above = channels.value.getBoundingClientRect().top - bar.value.getBoundingClientRect().top;
    bar.value.style.setProperty('--cf-stick', `${Math.round(header - above)}px`);
    onScroll();
  }
  function onScroll() {
    if (!bar.value) return;
    const top = Number.parseFloat(bar.value.style.getPropertyValue('--cf-stick'));
    bar.value.dataset.stuck = String(window.scrollY > 0 && bar.value.getBoundingClientRect().top <= top + 1);
  }
  function relayout() {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    stick();
    measure();
  }

  onMounted(() => {
    observer = new ResizeObserver(relayout);
    observer.observe(document.documentElement);
    window.addEventListener('scroll', onScroll, { passive: true });
    void document.fonts?.ready.then(() => { stick(); measure(); });
  });
  onUnmounted(() => { observer?.disconnect(); window.removeEventListener('scroll', onScroll); });
  watch(items, () => { void nextTick(measure); }, { flush: 'post' });
  watch(bar, () => { void nextTick(stick); }, { flush: 'post' });
  return { overflowing };
}
