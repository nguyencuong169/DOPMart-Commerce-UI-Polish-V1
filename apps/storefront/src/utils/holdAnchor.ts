/**
 * Scroll an anchor to `top` px below the viewport edge and keep it there while the content above it
 * is still loading (shop lists, images). Stops after `ms`, or as soon as the person scrolls or taps.
 */
export function holdAnchor(id: string, top: number, host: HTMLElement | null, ms = 4000): () => void {
  const place = () => {
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - top), behavior: 'instant' });
  };
  place();
  if (!host || typeof ResizeObserver === 'undefined') return () => {};
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const observer = new ResizeObserver(place);
  let timer = 0;
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    for (const name of events) window.removeEventListener(name, stop);
  };
  observer.observe(host);
  timer = window.setTimeout(stop, ms);
  for (const name of events) window.addEventListener(name, stop, { passive: true });
  return stop;
}
