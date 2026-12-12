import { onBeforeUnmount, onMounted, ref, watch, type WatchSource } from 'vue';

const targets = [
  '.commerce-shelf .section-head', '.commerce28-shelf-head',
  '.product-grid > .commerce-product-card:not(.commerce27-card-skeleton)',
  '.commerce-promo-grid', '.about-message', '.about-benefits > div',
].join(',');

export function useHomeReveal(sources: WatchSource[]) {
  const home = ref<HTMLElement>();
  const seen = new WeakSet<Element>();
  let observer: IntersectionObserver | undefined;

  function register() {
    home.value?.querySelectorAll<HTMLElement>(targets).forEach(element => {
      if (seen.has(element)) return;
      seen.add(element);
      // Keep the initial viewport and restored scroll positions immediately readable.
      if (element.getBoundingClientRect().top >= window.innerHeight) {
        observer?.observe(element);
      }
    });
  }

  onMounted(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (!window.IntersectionObserver || reduced.matches) return;
    observer = new IntersectionObserver(entries => {
      const counts = new Map<Element, number>();
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer?.unobserve(target);
        const group = target.parentElement;
        if (reduced.matches || !group || target.matches(':focus-within')) continue;
        const index = counts.get(group) ?? 0;
        counts.set(group, index + 1);
        (target as HTMLElement).style.setProperty('--reveal-index', String(Math.min(index, 4)));
        target.classList.add('home-reveal');
        function finish(event: Event) {
          if (event.target !== target) return;
          target.classList.remove('home-reveal');
          target.removeEventListener('animationend', finish);
          target.removeEventListener('animationcancel', finish);
        }
        target.addEventListener('animationend', finish);
        target.addEventListener('animationcancel', finish);
      }
    });
    register();
    watch(sources, register, { flush: 'post' });
  });
  onBeforeUnmount(() => observer?.disconnect());
  return home;
}
