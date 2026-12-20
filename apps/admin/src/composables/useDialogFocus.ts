import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue';
import { captureAdminFocusFallback, restoreAdminFocus } from './useHeaderActions';

const tabbableSelector = [
  'a[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea',
  'summary', '[contenteditable="true"]', '[tabindex]',
].join(',');

function isVisible(target: HTMLElement): boolean {
  return target.isConnected
    && !target.closest('[inert], [hidden]')
    && target.getClientRects().length > 0
    && getComputedStyle(target).visibility === 'visible';
}

/** Keyboard and focus behavior for a teleported dialog with its own layout. */
export function useDialogFocus(
  isOpen: Readonly<Ref<boolean>>,
  panel: Readonly<Ref<HTMLElement | null>>,
  options: {
    onClose: () => void;
    suspended?: () => boolean;
    fallbackFocus?: () => HTMLElement | null | undefined;
  },
) {
  let previous: HTMLElement | null = null;
  let trigger: HTMLElement | null = null;
  let actionFallback: ReturnType<typeof captureAdminFocusFallback>;
  let focusGeneration = 0;

  function rememberTrigger(node: HTMLElement | null) {
    trigger = node;
  }

  function activePanel() {
    return isOpen.value && !options.suspended?.() ? panel.value : null;
  }

  function onFocusIn(event: FocusEvent) {
    const dialog = activePanel();
    if (dialog && !dialog.contains(event.target as Node)) dialog.focus({ preventScroll: true });
  }

  function onKeydown(event: KeyboardEvent) {
    const dialog = activePanel();
    if (!dialog) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      options.onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const targets = Array.from(dialog.querySelectorAll<HTMLElement>(tabbableSelector))
      .filter((node) => node.tabIndex >= 0 && !node.matches(':disabled') && isVisible(node));
    const first = targets[0];
    const last = targets[targets.length - 1];
    const focused = document.activeElement;
    if (!first) {
      event.preventDefault();
      dialog.focus({ preventScroll: true });
    } else if (!dialog.contains(focused) || focused === dialog
      || (event.shiftKey ? focused === first : focused === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  function stopTrapping() {
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('keydown', onKeydown, true);
  }

  watch(isOpen, async (open) => {
    if (typeof document === 'undefined') return;
    const myGeneration = ++focusGeneration;
    if (open) {
      previous = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      actionFallback = captureAdminFocusFallback(previous, options.fallbackFocus);
      trigger = null;
      await nextTick();
      if (myGeneration !== focusGeneration || !isOpen.value) return;
      document.addEventListener('focusin', onFocusIn, true);
      document.addEventListener('keydown', onKeydown, true);
      activePanel()?.focus({ preventScroll: true });
    } else {
      stopTrapping();
      const destination = previous;
      previous = null;
      const fallback = actionFallback ?? options.fallbackFocus;
      actionFallback = undefined;
      await nextTick();
      if (myGeneration !== focusGeneration || isOpen.value) return;
      restoreAdminFocus(destination, fallback);
    }
  });

  watch(() => options.suspended?.() ?? false, async (suspended) => {
    if (!suspended && isOpen.value) {
      await nextTick();
      const dialog = activePanel();
      if (dialog && !dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });
    }
  });

  onBeforeUnmount(() => {
    ++focusGeneration;
    stopTrapping();
  });

  return { rememberTrigger };
}
