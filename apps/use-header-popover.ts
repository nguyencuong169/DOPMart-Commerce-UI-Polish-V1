import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';

const viewportGutter = 12;
const anchorGap = 8;

/** Geometry and dismissal for a nonmodal popover anchored to a header button. */
export function useHeaderPopover(
  anchor: () => HTMLElement | null | undefined,
  panel: Ref<HTMLElement | null>,
  opened: () => boolean | undefined,
  minWidth: number,
  dismiss: (restoreFocus: boolean) => void,
) {
  const wide = ref(false);
  const anchored = computed(() => wide.value && Boolean(anchor()));
  let media: MediaQueryList | undefined;
  let frame = 0;
  function updateMode() {
    const next = Boolean(media?.matches && typeof HTMLElement.prototype.showPopover === 'function');
    if (wide.value !== next && opened()) dismiss(true);
    wide.value = next;
  }

  function place() {
    const button = anchor(), box = panel.value;
    if (!button || !box) return;
    const rect = button.getBoundingClientRect();
    const bottom = Math.ceil(Math.max(0, rect.bottom) + anchorGap);
    const end = Math.min(rect.right, document.documentElement.clientWidth - viewportGutter);
    box.style.setProperty('--header-popover-top', `${bottom}px`);
    box.style.setProperty('--header-popover-end', `${end}px`);
    box.style.setProperty('--header-popover-gutter', `${viewportGutter}px`);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(); });
  }

  function onPointerDown(event: PointerEvent) {
    const path = event.composedPath();
    if (!path.includes(panel.value!) && !path.includes(anchor()!)) dismiss(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    dismiss(true);
  }

  watch(() => Boolean(anchored.value && opened()), (enabled, _, cleanup) => {
    if (!enabled) return;
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule);
    cleanup(() => {
      cancelAnimationFrame(frame);
      frame = 0;
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule);
    });
  });

  onMounted(() => {
    media = matchMedia(`(min-width: ${minWidth}px)`);
    updateMode();
    media.addEventListener('change', updateMode);
  });
  onBeforeUnmount(() => media?.removeEventListener('change', updateMode));

  return { anchored, place };
}
