import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import type { gsap } from 'gsap';
import { subscribeAsyncButtonMotion } from './asyncButtonMotion';

// These are flow containers. Never measure or tween the input or button itself.
const rows = ['.v1-name-row', '.v1-login-fields', '.v1-passkey-slot', '.login-description'];

function measure(root: HTMLElement) {
  return rows.map(selector => {
    const el = root.querySelector<HTMLElement>(selector);
    return {
      el,
      height: el?.getBoundingClientRect().height ?? 0,
      opacity: el ? Number(getComputedStyle(el).opacity) : 0,
    };
  });
}

/** Shared GSAP is optional. Neither routing nor submitting waits for it. */
export function useAuthMotion(register: Ref<boolean>) {
  const authMain = ref<HTMLElement>();
  const passkeyRow = ref<HTMLElement>();
  const entering = ref(false);
  const switching = ref(false);
  let engine: typeof gsap | undefined;
  let unsubscribe: (() => void) | undefined;
  let resize: ResizeObserver | undefined;
  let timeline: gsap.core.Timeline | undefined;
  let revision = 0;

  function finishMotion() {
    revision++;
    timeline?.revert();
    timeline = undefined;
    switching.value = false;
    entering.value = false;
  }

  function afterRender(current: number) {
    void nextTick(() => {
      if (current === revision) finishMotion();
    });
  }

  // Blur validation can move the tapped button before click. Keep the caret
  // on pointer down, including on the password eye. Tab still moves focus.
  function preserveTyping(event: PointerEvent) {
    if (event.target instanceof Element && event.target.closest('button')
      && authMain.value?.querySelector('input:focus')) event.preventDefault();
  }

  function revealField() {
    const root = authMain.value;
    if (!root?.closest('[data-keyboard-open="true"]')) return;
    root.querySelector('input:focus')?.closest('.v1-field-group')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }

  function onFocus(event: FocusEvent) {
    if (!(event.target instanceof HTMLInputElement)) return;
    finishMotion();
    void nextTick(revealField);
  }

  // Reveal inside the reserved slot. Only a mode change resizes the slot.
  function revealPasskey(row?: HTMLElement) {
    if (!row || !engine || switching.value || entering.value) return;
    const current = revision;
    timeline = engine.timeline({ onComplete: () => afterRender(current) });
    timeline.set(row, { overflow: 'clip' })
      .from(row, { height: 0, duration: 0.24, ease: 'power2.out', autoRound: false })
      .from(row, { opacity: 0, duration: 0.12, ease: 'power2.out' }, 0.12);
  }

  async function switchMode() {
    const root = authMain.value;
    const core = engine;
    if (!root || !core) return finishMotion();
    // Retarget a rapid reversal from its current painted size, not the old endpoint.
    const before = measure(root);
    finishMotion();
    const current = revision;
    switching.value = true;
    await nextTick();
    if (current !== revision) return;

    const after = measure(root);
    const motion = core.timeline({
      defaults: { duration: 0.26, ease: 'power2.out' },
      onComplete: () => {
        switching.value = false;
        // Remove outgoing inert rows before restoring the natural CSS sizes.
        afterRender(current);
      },
    });
    timeline = motion;
    after.forEach(({ el, height }, index) => {
      if (!el) return;
      const from = before[index];
      const to = el.inert ? 0 : height;
      if (from.height !== to) {
        motion.fromTo(el, { height: from.height }, { height: to, autoRound: false }, 0);
      }
      if (el.matches('.v1-name-row, .v1-passkey-slot')) {
        // Let the row clear the text before revealing it. A rapid reversal
        // keeps the current opacity instead of flashing back to transparent.
        const delay = el.inert || from.opacity > 0 ? 0 : 0.12;
        motion.fromTo(el, { opacity: from.opacity }, {
          opacity: el.inert ? 0 : 1, duration: el.inert ? 0.09 : 0.14,
        }, delay);
      }
    });
    motion.from(root.querySelectorAll('h1, .login-description, .register-callout-box'), {
      y: 3, opacity: 0.6, duration: 0.2,
    }, 0);
  }

  onMounted(() => {
    if (!authMain.value) return;
    // Start in the first render turn, even on a cold or unavailable GSAP chunk.
    entering.value = !!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
    unsubscribe = subscribeAsyncButtonMotion(core => {
      engine = core;
      if (!core) finishMotion();
    });
    // Includes the keyboard inset provided by DefaultLayout and inline errors.
    if (typeof ResizeObserver !== 'undefined') {
      resize = new ResizeObserver(revealField);
      resize.observe(authMain.value, { box: 'border-box' });
    }
    watch(register, switchMode);
    watch(passkeyRow, revealPasskey, { flush: 'post' });
  });
  onBeforeUnmount(() => {
    resize?.disconnect();
    unsubscribe?.();
  });

  return { authMain, passkeyRow, entering, switching, finishMotion, onFocus, preserveTyping };
}
