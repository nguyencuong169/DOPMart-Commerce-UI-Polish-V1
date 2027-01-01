import { onBeforeUnmount, onUnmounted } from 'vue';
import type { gsap } from 'gsap';

type Options = {
  enabled: boolean;
  celebrate?: boolean;
  opened: (dialog: HTMLDialogElement) => void;
  closed?: (dialog: HTMLDialogElement) => void;
};

/** One native top-layer dialog, one optional timeline. State and API writes
 * remain with the host; the transition owns only DOM lifetime and paint. */
export function useNativeDialogMotion(options: Options) {
  let active: HTMLDialogElement | undefined;
  let stop: ((preservePaint?: boolean) => void) | undefined;
  let disposed = false;

  function close(dialog: HTMLDialogElement) {
    if (dialog.open) dialog.close();
    if (active === dialog) active = undefined;
    options.closed?.(dialog);
  }

  function animate(dialog: HTMLDialogElement, entering: boolean, done: () => void) {
    let context: gsap.Context | undefined;
    let media: gsap.MatchMedia | undefined;
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = (preservePaint = false) => {
      if (timer !== undefined) clearTimeout(timer);
      if (preservePaint) {
        if (dialog.dataset.dialogPreparing) {
          dialog.style.opacity = '0';
          dialog.style.setProperty('--dop-dialog-backdrop-opacity','0');
        }
        media?.kill(false);
        context?.kill(false);
      } else {
        media?.revert();
        context?.revert();
        dialog.style.removeProperty('--dop-dialog-backdrop-opacity');
        // MatchMedia may revert its inner context before our completion
        // callback. Clear only the motion-owned properties on these hosts.
        const targets: HTMLElement[] = [dialog];
        if (options.celebrate) targets.push(...dialog.querySelectorAll<HTMLElement>('.grd-icon,.grd-total,.grd-warning'));
        for (const target of targets) {
          target.style.removeProperty('transform');
          target.style.removeProperty('opacity');
          target.style.removeProperty('visibility');
        }
      }
      delete dialog.dataset.dialogPreparing;
      delete dialog.dataset.dialogMotion;
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      cleanup();
      stop = undefined;
      if (!entering) close(dialog);
      done();
    };
    stop = (preservePaint = false) => {
      if (finished) return;
      finished = true;
      cleanup(preservePaint);
      stop = undefined;
    };
    // A cold/offline animation chunk must never block the native dialog.
    timer = setTimeout(finish, 80);
    void import('gsap').then(({ gsap: core }) => {
      if (finished || disposed) return;
      if (timer !== undefined) clearTimeout(timer);
      let started = false;
      context = core.context(() => {
        media = core.matchMedia();
        media.add({ normal: '(prefers-reduced-motion: no-preference)', reduce: '(prefers-reduced-motion: reduce)' }, ({ conditions }) => {
          if (finished) return;
          // A mid-animation preference change settles the current transition.
          if (started) { queueMicrotask(finish); return; }
          started = true;
          const reduced = !!conditions?.reduce;
          const duration = reduced ? .12 : entering ? .26 : .18;
          const ease = entering ? 'power3.out' : 'power2.in';
          // A native dialog can close or switch motion preferences mid-frame.
          // Do not let GSAP's deferred first render repaint reverted styles.
          const timeline = core.timeline({ defaults: { lazy: false }, onComplete: () => queueMicrotask(finish) });
          dialog.dataset.dialogMotion = entering ? 'enter' : 'leave';
          if (entering) {
            // Native modal focus must work even on the first frame; opacity
            // (not visibility:hidden / autoAlpha) keeps controls accessible.
            timeline.fromTo(dialog, reduced ? { opacity: 0 } : { scale: .94, y: 10, opacity: 0 },
              reduced ? { opacity: 1, duration, ease } : { scale: 1, y: 0, opacity: 1, duration, ease }, 0);
            timeline.fromTo(dialog, { '--dop-dialog-backdrop-opacity': 0 },
              { '--dop-dialog-backdrop-opacity': 1, duration: reduced ? .12 : .2, ease: 'power2.out' }, 0);
            if (options.celebrate && !reduced) {
              const icon = dialog.querySelector('.grd-icon');
              if (icon) timeline.fromTo(icon, { scale: .72 }, { scale: 1, duration: .3, ease: 'back.out(1.2)' }, .12);
              // Title and both actions enter with the panel, not with the
              // decorative sequence. Overlap only the supporting information.
              const parts = dialog.querySelectorAll('.grd-total,.grd-warning');
              timeline.fromTo(parts, { y: 4, opacity: .88 }, { y: 0, opacity: 1, duration: .16, stagger: .035, ease: 'power2.out' }, .14);
            }
            delete dialog.dataset.dialogPreparing;
          } else {
            timeline.to(dialog, reduced ? { opacity: 0, duration, ease } : { scale: .96, autoAlpha: 0, duration, ease }, 0);
            timeline.to(dialog, { '--dop-dialog-backdrop-opacity': 0, duration, ease }, 0);
          }
        });
      }, dialog);
    }, finish);
  }

  function beforeEnter(node: Element) {
    if (options.enabled) (node as HTMLElement).dataset.dialogPreparing = 'true';
  }
  function onEnter(node: Element, done: () => void) {
    const dialog = node as HTMLDialogElement;
    stop?.();
    active = dialog;
    dialog.inert = false;
    options.opened(dialog);
    if (!options.enabled) { done(); return; }
    animate(dialog, true, done);
  }
  function onLeave(node: Element, done: () => void) {
    const dialog = node as HTMLDialogElement;
    stop?.(true);
    if (!options.enabled || disposed || !dialog.open) { close(dialog); done(); return; }
    dialog.inert = true;
    animate(dialog, false, done);
  }
  function cancelEnter() { stop?.(true); }
  function afterLeave(node: Element) {
    // Vue may force-complete a previous leave when reopening immediately.
    if (active !== node) return;
    stop?.();
    close(node as HTMLDialogElement);
  }
  function dispose() {
    disposed = true;
    stop?.();
    if (active) close(active);
  }
  onBeforeUnmount(dispose);
  onUnmounted(dispose);
  return { beforeEnter, onEnter, onLeave, cancelEnter, afterLeave };
}
