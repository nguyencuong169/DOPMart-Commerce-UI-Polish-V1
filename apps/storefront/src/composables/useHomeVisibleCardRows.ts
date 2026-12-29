import { onBeforeUnmount, onMounted, type Ref } from 'vue';

const RAILS = '.group-picks--v1, .community-offers';
const CARDS = ':scope > .commerce-product-card:not(.commerce-combo-card)';
const PARTS = ':scope > :is(.commerce-card-visual, .commerce-card-copy, .product-bottom)';
const RAIL_HEIGHT = '--home-visible-rail-height';
const CARD_HEIGHT = '--home-visible-card-height';

const pixels = (value: string) => Number.parseFloat(value) || 0;

function verticalSpace(style: CSSStyleDeclaration) {
  return pixels(style.paddingTop) + pixels(style.paddingBottom) +
    pixels(style.borderTopWidth) + pixels(style.borderBottomWidth);
}

/** Measure the intrinsic three rows, never the card height we previously set. */
function naturalCardHeight(card: HTMLElement, parts: HTMLElement[]) {
  const style = getComputedStyle(card);
  return verticalSpace(style) + Math.max(0, parts.length - 1) * pixels(style.rowGap) +
    parts.reduce((height, part) => {
      const css = getComputedStyle(part);
      return height + part.getBoundingClientRect().height + pixels(css.marginTop) + pixels(css.marginBottom);
    }, 0);
}

function setHeight(node: HTMLElement, property: string, value?: number) {
  if (value === undefined) {
    node.style.removeProperty(property);
    return;
  }
  const next = Math.ceil(value) + 'px';
  if (node.style.getPropertyValue(property) !== next) node.style.setProperty(property, next);
}

/**
 * V1 mobile horizontal product rails show two visible cards and may have
 * further cards off-screen. Equalize only the cards intersecting the rail; a lengthy
 * off-screen card must not increase their height. Recompute after scrolling,
 * layout changes and asynchronous shelf/cart updates. Grid shelves use CSS.
 */
export function useHomeVisibleCardRows(root: Ref<HTMLElement | null>, railSelector = RAILS) {
  let query: MediaQueryList | undefined;
  let resize: ResizeObserver | undefined;
  let mutation: MutationObserver | undefined;
  let frame = 0;
  let observed = new Set<HTMLElement>();
  let appliedRails = new Set<HTMLElement>();
  let appliedCards = new Set<HTMLElement>();
  let home: HTMLElement | null = null;

  function cleanupHeights() {
    for (const rail of appliedRails) setHeight(rail, RAIL_HEIGHT);
    for (const card of appliedCards) setHeight(card, CARD_HEIGHT);
    appliedRails.clear();
    appliedCards.clear();
  }

  function layout() {
    frame = 0;
    if (!home || !query?.matches) {
      cleanupHeights();
      resize?.disconnect();
      observed.clear();
      return;
    }
    const targets = new Set<HTMLElement>();
    const rails = new Map<HTMLElement, number>();
    const cards = new Map<HTMLElement, number>();

    // Read all layouts before writing any sizes so adjacent shelves cannot
    // change coordinates part-way through this frame.
    for (const rail of home.querySelectorAll<HTMLElement>(railSelector)) {
      targets.add(rail);
      const track = rail.getBoundingClientRect();
      const left = track.left + rail.clientLeft;
      const right = left + rail.clientWidth;
      const visible: { card: HTMLElement; height: number }[] = [];
      for (const card of rail.querySelectorAll<HTMLElement>(CARDS)) {
        const parts = [...card.querySelectorAll<HTMLElement>(PARTS)];
        parts.forEach(part => targets.add(part));
        const rect = card.getBoundingClientRect();
        if (parts.length !== 3 || rect.width <= 0 ||
            Math.min(rect.right, right) - Math.max(rect.left, left) <= 1) continue;
        visible.push({card, height: naturalCardHeight(card, parts)});
      }
      if (!visible.length || rail.clientWidth <= 0) continue;
      const height = Math.max(...visible.map(card => card.height));
      if (visible.length > 1) {
        for (const card of visible) cards.set(card.card, height);
      }
      const style = getComputedStyle(rail);
      // offsetHeight - clientHeight includes both borders and the horizontal
      // scrollbar (if any). The content's intrinsic height excludes padding.
      rails.set(rail, Math.ceil(height) + pixels(style.paddingTop) +
        pixels(style.paddingBottom) + rail.offsetHeight - rail.clientHeight);
    }
    for (const node of observed) if (!targets.has(node)) resize?.unobserve(node);
    for (const node of targets) if (!observed.has(node)) resize?.observe(node);
    observed = targets;

    for (const rail of appliedRails) if (!rails.has(rail)) setHeight(rail, RAIL_HEIGHT);
    for (const card of appliedCards) if (!cards.has(card)) setHeight(card, CARD_HEIGHT);
    for (const [rail, height] of rails) setHeight(rail, RAIL_HEIGHT, height);
    for (const [card, height] of cards) setHeight(card, CARD_HEIGHT, height);
    appliedRails = new Set(rails.keys());
    appliedCards = new Set(cards.keys());
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(layout);
  }

  function onScroll(event: Event) {
    if (event.target instanceof HTMLElement && event.target.matches(railSelector)) schedule();
  }

  onMounted(() => {
    home = root.value;
    if (!home) return;
    query = window.matchMedia('(max-width: 767px)');
    query.addEventListener('change', schedule);
    if (typeof ResizeObserver !== 'undefined') resize = new ResizeObserver(schedule);
    if (typeof MutationObserver !== 'undefined') {
      mutation = new MutationObserver(schedule);
      mutation.observe(home, { childList: true, subtree: true, characterData: true });
    }
    home.addEventListener('scroll', onScroll, {capture: true, passive: true});
    window.addEventListener('resize', schedule, {passive: true});
    schedule();
  });

  onBeforeUnmount(() => {
    if (frame) cancelAnimationFrame(frame);
    home?.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', schedule);
    query?.removeEventListener('change', schedule);
    resize?.disconnect();
    mutation?.disconnect();
    cleanupHeights();
    observed.clear();
    home = null;
  });
}
