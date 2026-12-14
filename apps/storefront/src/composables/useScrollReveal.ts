import { onBeforeUnmount, onMounted, type Ref } from 'vue';

/**
 * Progressive, GPU-composited scroll reveal for `[data-reveal]` elements.
 * - Elements already in or above the viewport stay visible immediately (zero FOIC).
 * - Respects `prefers-reduced-motion: reduce` both initially and on live changes.
 * - Watches DOM additions so async-loaded shelves and conditional banners reveal reliably.
 */
export function useScrollReveal(container: Ref<HTMLElement | null>) {
  let intersectionObserver: IntersectionObserver | undefined;
  let mutationObserver: MutationObserver | undefined;
  let reduceMotionQuery: MediaQueryList | undefined;
  const tracked = new WeakSet<HTMLElement>();

  function revealAll() {
    const root = container.value;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
      el.dataset.revealState = 'visible';
    });
  }

  function registerElement(el: HTMLElement) {
    if (tracked.has(el) || el.dataset.revealState === 'visible') return;
    tracked.add(el);

    if (reduceMotionQuery?.matches || !intersectionObserver) {
      el.dataset.revealState = 'visible';
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.top <= window.innerHeight * 0.96) {
      el.dataset.revealState = 'visible';
      return;
    }

    el.dataset.revealState = 'hidden';
    intersectionObserver.observe(el);
  }

  function scan() {
    const root = container.value;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('[data-reveal]').forEach(registerElement);
  }

  function handleMotionPreferenceChange(event: MediaQueryListEvent) {
    if (event.matches) {
      intersectionObserver?.disconnect();
      intersectionObserver = undefined;
      revealAll();
    }
  }

  onMounted(() => {
    const root = container.value;
    if (!root) return;

    reduceMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    reduceMotionQuery?.addEventListener?.('change', handleMotionPreferenceChange);

    if (reduceMotionQuery?.matches || typeof IntersectionObserver === 'undefined') {
      revealAll();
      return;
    }

    intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          target.dataset.revealState = 'visible';
          intersectionObserver?.unobserve(target);
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.04 },
    );

    scan();

    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => scan());
      mutationObserver.observe(root, { childList: true, subtree: true });
    }
  });

  onBeforeUnmount(() => {
    intersectionObserver?.disconnect();
    mutationObserver?.disconnect();
    reduceMotionQuery?.removeEventListener?.('change', handleMotionPreferenceChange);
  });
}
