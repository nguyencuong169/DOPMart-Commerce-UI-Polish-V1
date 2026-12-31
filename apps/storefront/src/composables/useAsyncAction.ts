import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue';

export type AsyncActionPhase =
  | 'idle' | 'pending' | 'waiting' | 'checking' | 'success'
  | 'redirecting' | 'next' | 'retry' | 'recovery' | 'error';

export interface AsyncActionOptions<T> {
  mode?: 'pending' | 'checking' | 'waiting';
  successHoldMs?: number;
  redirectAfterSuccess?: boolean;
  isUncertain?: (err: unknown) => boolean;
  formatError?: (err: unknown) => string;
  onSuccess?: (result: T) => void | Promise<void>;
  onError?: (err: unknown, uncertain: boolean) => void;
  guard?: () => boolean;
  contextKey?: () => string | number;
  announce?: Partial<Record<AsyncActionPhase, string>>;
}

export interface AsyncActionController {
  phase: Ref<AsyncActionPhase>;
  busy: ComputedRef<boolean>;
  errorMessage: Ref<string>;
  uncertain: Ref<boolean>;
  announcement: ComputedRef<string>;
  run<T>(work: () => Promise<T>, options?: AsyncActionOptions<T>): Promise<T | undefined>;
  setPhase(next: AsyncActionPhase): void;
  reset(): void;
}

function defaultUncertain(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status === undefined || status === 408 || status >= 500;
}

function defaultError(error: unknown) {
  if (typeof error === 'string' && error.trim()) return error.trim();
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message ? message : 'Chưa thực hiện được. Vui lòng thử lại.';
}

const BUSY_PHASES: readonly AsyncActionPhase[] = ['pending', 'waiting', 'checking', 'redirecting'];

export function useAsyncAction(initialPhase: AsyncActionPhase = 'idle'): AsyncActionController {
  const phase = ref<AsyncActionPhase>(initialPhase);
  const errorMessage = ref('');
  const uncertain = ref(false);
  const labels = ref<Partial<Record<AsyncActionPhase, string>>>({});
  const busy = computed(() => BUSY_PHASES.includes(phase.value));
  const announcement = computed(() => labels.value[phase.value] ?? (
    ['retry', 'recovery', 'error'].includes(phase.value) ? errorMessage.value : ''
  ));

  let latched = false;
  let disposed = false;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = () => { clearTimeout(timer); timer = undefined; };

  function setPhase(next: AsyncActionPhase) {
    if (disposed) return;
    if (timer !== undefined) clearTimer();
    latched = BUSY_PHASES.includes(next);
    phase.value = next;
  }

  function reset() {
    if (disposed) return;
    generation++;
    clearTimer();
    latched = false;
    phase.value = initialPhase;
    errorMessage.value = '';
    uncertain.value = false;
    labels.value = {};
  }

  async function run<T>(work: () => Promise<T>, options: AsyncActionOptions<T> = {}): Promise<T | undefined> {
    if (disposed || latched || options.guard?.() === false) return undefined;
    // The latch is acquired before invoking work, including synchronous throws.
    latched = true;
    const invocation = ++generation;
    const snapshot = options.contextKey?.();
    const current = () => !disposed && invocation === generation && options.contextKey?.() === snapshot;
    let keepLatched = false;
    labels.value = options.announce ?? {};
    errorMessage.value = '';
    uncertain.value = false;
    phase.value = options.mode ?? 'pending';
    try {
      const result = await work();
      if (!current()) return undefined;
      phase.value = 'success';
      await options.onSuccess?.(result);
      if (!current()) return undefined;
      if (phase.value === 'success') {
        const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        const hold = options.successHoldMs ?? (reduced ? 200 : 800);
        const finish = () => {
          timer = undefined;
          if (current() && phase.value === 'success') phase.value = options.redirectAfterSuccess ? 'redirecting' : 'idle';
          keepLatched = phase.value === 'redirecting';
          if (invocation === generation) latched = keepLatched;
        };
        if (hold > 0) timer = setTimeout(finish, hold);
        else finish();
      }
      return result;
    } catch (error) {
      if (!current()) return undefined;
      uncertain.value = (options.isUncertain ?? defaultUncertain)(error);
      errorMessage.value = (options.formatError ?? defaultError)(error);
      phase.value = uncertain.value ? 'recovery' : 'retry';
      options.onError?.(error, uncertain.value);
      return undefined;
    } finally {
      if (invocation === generation && timer === undefined && !keepLatched) latched = false;
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      generation++;
      clearTimer();
      latched = false;
    });
  }

  return { phase, busy, errorMessage, uncertain, announcement, run, setPhase, reset };
}
