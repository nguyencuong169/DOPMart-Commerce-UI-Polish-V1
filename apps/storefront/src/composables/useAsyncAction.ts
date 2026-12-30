import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  type ComputedRef,
  type Ref,
} from 'vue';

export type AsyncActionPhase =
  | 'idle'
  | 'pending'
  | 'waiting'
  | 'checking'
  | 'success'
  | 'redirecting'
  | 'next'
  | 'retry'
  | 'recovery'
  | 'error';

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

const BUSY_PHASES: ReadonlySet<AsyncActionPhase> = new Set([
  'pending',
  'waiting',
  'checking',
  'redirecting',
]);

function defaultIsUncertain(err: unknown): boolean {
  const status = (err as { status?: number } | null | undefined)?.status;
  return status === undefined || status === 408 || status >= 500;
}

function defaultFormatError(err: unknown): string {
  if (typeof err === 'string' && err.trim()) return err.trim();
  const message = (err as { message?: unknown } | null | undefined)?.message;
  if (typeof message === 'string' && message.trim()) return message.trim();
  return 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function useAsyncAction(
  initialPhase: AsyncActionPhase = 'idle',
): AsyncActionController {
  const phase = ref<AsyncActionPhase>(initialPhase);
  const errorMessage = ref('');
  const uncertain = ref(false);
  const announceMap = ref<Partial<Record<AsyncActionPhase, string>>>({});

  let latched = false;
  let disposed = false;
  let runToken = 0;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  function clearHoldTimer(): void {
    if (holdTimer !== undefined) {
      clearTimeout(holdTimer);
      holdTimer = undefined;
    }
  }

  const busy = computed(() => BUSY_PHASES.has(phase.value));

  const announcement = computed(() => {
    const custom = announceMap.value[phase.value];
    if (custom !== undefined) return custom;
    if (
      phase.value === 'error' ||
      phase.value === 'retry' ||
      phase.value === 'recovery'
    ) {
      return errorMessage.value;
    }
    return '';
  });

  function setPhase(next: AsyncActionPhase): void {
    clearHoldTimer();
    ++runToken;
    latched = BUSY_PHASES.has(next) || next === 'success';
    if (next === 'idle' || next === 'next') {
      latched = false;
      errorMessage.value = '';
      uncertain.value = false;
    }
    phase.value = next;
  }

  function reset(): void {
    clearHoldTimer();
    ++runToken;
    latched = false;
    errorMessage.value = '';
    uncertain.value = false;
    announceMap.value = {};
    phase.value = initialPhase;
  }

  async function run<T>(
    work: () => Promise<T>,
    options: AsyncActionOptions<T> = {},
  ): Promise<T | undefined> {
    if (disposed || latched || busy.value) return undefined;
    if (options.guard && !options.guard()) return undefined;

    latched = true;
    clearHoldTimer();
    const token = ++runToken;
    const hasContext = typeof options.contextKey === 'function';
    const contextSnapshot = hasContext ? options.contextKey!() : undefined;

    announceMap.value = options.announce ?? {};
    errorMessage.value = '';
    uncertain.value = false;
    phase.value = options.mode ?? 'pending';

    const isStale = (): boolean =>
      disposed ||
      token !== runToken ||
      (hasContext && options.contextKey!() !== contextSnapshot);

    try {
      const result = await work();
      if (isStale()) {
        if (token === runToken) latched = false;
        return undefined;
      }

      phase.value = 'success';
      if (options.onSuccess) {
        await options.onSuccess(result);
      }
      if (isStale()) {
        if (token === runToken) latched = false;
        return result;
      }

      const defaultHold = prefersReducedMotion() ? 200 : 800;
      const holdMs = Math.max(0, options.successHoldMs ?? defaultHold);

      const finishHold = (): void => {
        holdTimer = undefined;
        if (isStale()) return;
        if (options.redirectAfterSuccess) {
          latched = true;
          phase.value = 'redirecting';
        } else {
          latched = false;
          if (phase.value === 'success') {
            phase.value = 'idle';
          }
        }
      };

      if (holdMs > 0) {
        holdTimer = setTimeout(finishHold, holdMs);
      } else {
        finishHold();
      }

      return result;
    } catch (err) {
      if (isStale()) {
        if (token === runToken) latched = false;
        return undefined;
      }
      const isUnc = (options.isUncertain ?? defaultIsUncertain)(err);
      const formatted = (options.formatError ?? defaultFormatError)(err);
      latched = false;
      uncertain.value = isUnc;
      errorMessage.value = formatted;
      phase.value = isUnc ? 'recovery' : 'retry';
      options.onError?.(err, isUnc);
      return undefined;
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      clearHoldTimer();
      latched = false;
      ++runToken;
    });
  }

  return {
    phase,
    busy,
    errorMessage,
    uncertain,
    announcement,
    run,
    setPhase,
    reset,
  };
}
