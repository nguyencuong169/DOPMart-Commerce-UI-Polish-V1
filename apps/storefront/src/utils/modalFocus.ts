// Focus helpers for modal bottom sheets. The page behind a sheet must neither
// receive Tab focus nor be read by assistive technology while the sheet is open.

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const NON_CONTENT_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'LINK']);

/** Visible, tabbable descendants of `container`, in DOM order. */
export function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.getClientRects().length > 0,
  );
}

/**
 * Keeps Tab and Shift+Tab inside `container`. Returns true when it handled the
 * event, so the caller can skip its own handling.
 */
export function trapTab(event: KeyboardEvent, container: HTMLElement): boolean {
  if (event.key !== 'Tab' || event.defaultPrevented) return false;
  const items = focusableWithin(container);
  if (!items.length) {
    event.preventDefault();
    container.focus({ preventScroll: true });
    return true;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  const inside = container.contains(active) && active !== container;
  if (!inside) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return true;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/**
 * Marks every element outside `keep` as inert, walking from `keep` up to <body>.
 * Elements that were already inert are left alone, and `exempt` can spare an
 * element that must stay clickable (such as the sheet backdrop). Returns a
 * function that lifts exactly what this call set.
 */
export function inertOutside(keep: HTMLElement, exempt: (element: Element) => boolean = () => false): () => void {
  const marked: Element[] = [];
  let node: HTMLElement | null = keep;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node || NON_CONTENT_TAGS.has(sibling.tagName) || sibling.hasAttribute('inert') || exempt(sibling)) continue;
      sibling.setAttribute('inert', '');
      marked.push(sibling);
    }
    node = parent;
  }
  return () => {
    for (const element of marked) element.removeAttribute('inert');
  };
}
