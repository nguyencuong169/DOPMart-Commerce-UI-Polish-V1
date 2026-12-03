import { onMounted, onUnmounted } from 'vue';

interface ShortcutHandlers {
  onFocusSearch?: () => void;
  onEscape?: () => void;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  function onKeyDown(e: KeyboardEvent) {
    const active = document.activeElement as HTMLElement | null;
    const isTypingTarget =
      !!active &&
      (['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName) || active.isContentEditable);

    if (e.key === '/' && !isTypingTarget && handlers.onFocusSearch) {
      e.preventDefault();
      handlers.onFocusSearch();
    } else if (e.key === 'Escape' && handlers.onEscape) {
      handlers.onEscape();
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeyDown));
  onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
}
