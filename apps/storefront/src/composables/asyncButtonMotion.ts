import type { gsap } from 'gsap';

type MotionEngine = typeof gsap;
type Subscriber = (engine: MotionEngine | undefined) => void;
const query = '(prefers-reduced-motion: no-preference)';
const subscribers = new Set<Subscriber>();
let engine: MotionEngine | undefined;
let activeEngine: MotionEngine | undefined;
let loading: Promise<void> | undefined;
let requested = false;
let media: gsap.MatchMedia | undefined;
let initialPreference: MediaQueryList | undefined;

function notify(next: MotionEngine | undefined) {
  if (activeEngine === next) return;
  activeEngine = next;
  subscribers.forEach(subscriber => subscriber(next));
}
function stopInitialPreference() {
  initialPreference?.removeEventListener('change', loadIfAllowed);
  initialPreference = undefined;
}
function startSharedMedia() {
  if (!engine || media || !subscribers.size) return;
  // The native gate is only needed before the runtime is available. There is
  // never one matchMedia listener per button.
  stopInitialPreference();
  media = engine.matchMedia();
  media.add(query, () => {
    notify(engine);
    return () => notify(undefined);
  });
}
function loadIfAllowed() {
  if (!requested || !subscribers.size || !initialPreference?.matches || loading) return;
  if (engine) { startSharedMedia(); return; }
  loading = import('gsap').then(module => {
    engine = module.gsap;
    startSharedMedia();
  }, () => {
    // Optional animation is not an availability dependency for any control.
  }).finally(() => { loading = undefined; });
}

/** One shared preference subscription and one lazy runtime for all V1 controls. */
export function subscribeAsyncButtonMotion(subscriber: Subscriber, eager = true): () => void {
  subscribers.add(subscriber);
  if (subscribers.size === 1) {
    if (engine) startSharedMedia();
    else if (typeof window.matchMedia === 'function') {
      initialPreference = window.matchMedia(query);
      initialPreference.addEventListener('change', loadIfAllowed);
    }
  } else if (activeEngine) subscriber(activeEngine);
  if (eager) warmAsyncButtonMotion();
  return () => {
    if (!subscribers.delete(subscriber)) return;
    subscriber(undefined);
    if (!subscribers.size) {
      stopInitialPreference();
      media?.revert();
      media = undefined;
      activeEngine = undefined;
      requested = false;
    }
  };
}

/** Warm on actual motion intent, without delaying the native control or its API. */
export function warmAsyncButtonMotion() {
  requested = true;
  loadIfAllowed();
}

// One shared readiness value; no per-card promise or plugin registration.
let cartFlip: typeof import('gsap/Flip').Flip | undefined;
let loadingFlip: Promise<void> | undefined;
export function prepareCartFlip(core: MotionEngine) {
  if (cartFlip || loadingFlip) return;
  loadingFlip = import('gsap/Flip').then(({ Flip }) => {
    core.registerPlugin(Flip);
    cartFlip = Flip;
  }, () => {
    // The native state change remains available if the optional chunk fails.
  }).finally(() => { loadingFlip = undefined; });
}
export function readyCartFlip() { return cartFlip; }
