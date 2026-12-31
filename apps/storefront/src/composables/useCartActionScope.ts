import { computed, reactive, watch, type ComputedRef } from 'vue';
import { personalCartSession } from '../runtime/storefront';
import { connected } from '../services/customer';

export type CartPendingSide = 'add' | 'dec' | 'inc' | 'remove' | null;

export interface CartLineActionState {
  busy: boolean;
  side: CartPendingSide;
  optimisticQty: number | null;
  error: string;
  uncertain: boolean;
}

export interface CartActionScope {
  pendingCount: ComputedRef<number>;
  getLineState(lineKey: string): CartLineActionState;
  displayQty(lineKey: string, confirmedQty: number): number;
  runLineMutation(
    lineKey: string,
    opts: {
      side: Exclude<CartPendingSide, null>;
      confirmedQty: number;
      nextQty?: number;
      work: () => Promise<boolean | void>;
      errorMessage?: string;
    },
  ): Promise<boolean>;
  clearLineError(lineKey: string): void;
  resetAll(): void;
}

const emptyState = (): CartLineActionState => ({ busy: false, side: null, optimisticQty: null, error: '', uncertain: false });
const isUncertainFailure = (err: unknown): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const status = typeof err === 'object' && err !== null && 'status' in err
    ? (err as { status?: unknown }).status
    : undefined;
  return typeof status === 'number' ? status === 408 || status >= 500 : true;
};
const states = reactive<Record<string, CartLineActionState>>(Object.create(null) as Record<string, CartLineActionState>);
let session = personalCartSession();

function resetAll() {
  session = personalCartSession();
  for (const lineKey of Object.keys(states)) {
    Object.assign(states[lineKey]!, emptyState());
    delete states[lineKey];
  }
}

// The runtime revision is a plain number. Its existing synchronous connected
// watcher advances it; track that reactive session boundary without editing
// the locked runtime contract. Also recheck at every mutation/read boundary.
watch([connected, personalCartSession], resetAll, { flush: 'sync' });

function checkSession() {
  if (personalCartSession() !== session) resetAll();
}

function getLineState(lineKey: string): CartLineActionState {
  checkSession();
  if (!states[lineKey]) {
    states[lineKey] = emptyState();
  }
  return states[lineKey]!;
}

function displayQty(lineKey: string, confirmedQty: number) {
  return getLineState(lineKey).optimisticQty ?? confirmedQty;
}

const pendingCount = computed(() => {
  checkSession();
  return Object.values(states).filter(state => state.busy).length;
});

async function runLineMutation(
  lineKey: string,
  opts: Parameters<CartActionScope['runLineMutation']>[1],
): Promise<boolean> {
  const state = getLineState(lineKey);
  if (state.busy) return false;
  const snapshot = session;
  const current = () => snapshot === personalCartSession() && states[lineKey] === state;
  Object.assign(state, { busy: true, side: opts.side, optimisticQty: opts.nextQty ?? null, error: '', uncertain: false });

  let success = false;
  let uncertain = false;
  try {
    success = (await opts.work()) !== false;
    if (!success && typeof navigator !== 'undefined' && navigator.onLine === false) uncertain = true;
  } catch (err) {
    success = false;
    uncertain = isUncertainFailure(err);
  }
  checkSession();
  if (!current()) return false;
  Object.assign(state, {
    busy: false,
    side: null,
    optimisticQty: null,
    uncertain,
    error: success
      ? ''
      : opts.errorMessage ?? (uncertain
        ? 'Kết nối chưa ổn định. Kiểm tra giỏ trước khi thử lại.'
        : 'Chưa cập nhật được số lượng.'),
  });
  return success;
}

function clearLineError(lineKey: string) {
  Object.assign(getLineState(lineKey), { error: '', uncertain: false });
}

export function useCartActionScope(): CartActionScope {
  return { pendingCount, getLineState, displayQty, runLineMutation, clearLineError, resetAll };
}
