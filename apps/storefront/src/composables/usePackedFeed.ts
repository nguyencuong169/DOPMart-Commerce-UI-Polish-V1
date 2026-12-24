import { nextTick, onMounted, onUnmounted, watch, type Ref, type WatchSource } from 'vue';

/**
 * Packs a two-column feed so a short card never stretches to match a tall neighbour.
 * The list stays in reading order in the DOM; each card only gets the number of 1px grid rows it needs.
 * The stylesheet opts in through `[data-packed]`, so without measurements the feed is an ordinary grid.
 */
export function usePackedFeed(feed: Ref<HTMLElement | null>, items: WatchSource<unknown>, enabled: boolean, gap = 16) {
  if (!enabled) return;
  let observer: ResizeObserver | undefined;

  function pack() {
    const list = feed.value;
    if (!list) return;
    const cards = Array.from(list.children) as HTMLElement[];
    const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
    if (columns < 2 || cards.length < 2) {
      delete list.dataset.packed;
      for (const card of cards) card.style.gridRowEnd = '';
      return;
    }
    list.dataset.packed = 'true';
    const heights = cards.map(card => card.getBoundingClientRect().height);
    cards.forEach((card, i) => { card.style.gridRowEnd = `span ${Math.ceil(heights[i]! + gap)}`; });
  }

  function observe() {
    observer?.disconnect();
    if (!feed.value) return;
    pack();
    observer?.observe(feed.value);
    for (const card of Array.from(feed.value.children)) observer?.observe(card);
  }

  onMounted(() => { observer = new ResizeObserver(pack); observe(); });
  onUnmounted(() => observer?.disconnect());
  watch([feed, items], () => { void nextTick(observe); }, { flush: 'post' });
}
