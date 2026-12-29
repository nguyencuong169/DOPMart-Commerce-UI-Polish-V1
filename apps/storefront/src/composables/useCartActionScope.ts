import { computed, reactive, watch, type ComputedRef } from 'vue';
import { personalCartSession } from '../runtime/storefront';
import { connected } from '../services/customer';

export type CartPendingSide = 'add' | 'dec' | 'inc' | 'remove' | null;

export interface CartLineActionState {
  busy: boolean;
  side: CartPendingSide;
  optimisticQty: number | null;
  error: string;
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

const emptyState = (): CartLineActionState => ({ busy: false, side: null, optimisticQty: null, error: '' });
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
  return states[lineKey] ?? (states[lineKey] = reactive(emptyState()));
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
  Object.assign(state, { busy: true, side: opts.side, optimisticQty: opts.nextQty ?? null, error: '' });

  let success = false;
  try {
    success = (await opts.work()) !== false;
  } catch {
    success = false;
  }
  checkSession();
  if (!current()) return false;
  Object.assign(state, {
    busy: false,
    side: null,
    optimisticQty: null,
    error: success ? '' : opts.errorMessage ?? 'Chưa cập nhật được số lượng.',
  });
  return success;
}

function clearLineError(lineKey: string) {
  getLineState(lineKey).error = '';
}

export function useCartActionScope(): CartActionScope {
  return { pendingCount, getLineState, displayQty, runLineMutation, clearLineError, resetAll };
}
