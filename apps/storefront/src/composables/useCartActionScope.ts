import { computed, reactive, watch, type ComputedRef } from 'vue';
import * as customer from '../services/customer';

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

const IDLE_LINE_STATE: Readonly<CartLineActionState> = Object.freeze({
  busy: false,
  side: null,
  optimisticQty: null,
  error: '',
});

const lineStates = reactive<Record<string, CartLineActionState>>({});
const lineTokens = new Map<string, number>();
let scopeEpoch = 0;

function ensureLineState(lineKey: string): CartLineActionState {
  if (!lineStates[lineKey]) {
    lineStates[lineKey] = {
      busy: false,
      side: null,
      optimisticQty: null,
      error: '',
    };
  }
  return lineStates[lineKey];
}

function resetAll(): void {
  ++scopeEpoch;
  lineTokens.clear();
  for (const key of Object.keys(lineStates)) {
    delete lineStates[key];
  }
}

watch(
  [customer.connected, customer.checkoutOwner, customer.expiredSession],
  () => {
    resetAll();
  },
  { flush: 'sync' },
);

const pendingCount = computed(() =>
  Object.values(lineStates).reduce((count, st) => (st.busy ? count + 1 : count), 0),
);

function getLineState(lineKey: string): CartLineActionState {
  if (!lineKey) return IDLE_LINE_STATE;
  return lineStates[lineKey] ?? IDLE_LINE_STATE;
}

function displayQty(lineKey: string, confirmedQty: number): number {
  if (!lineKey) return confirmedQty;
  const state = lineStates[lineKey];
  return state && state.optimisticQty !== null ? state.optimisticQty : confirmedQty;
}

async function runLineMutation(
  lineKey: string,
  opts: {
    side: Exclude<CartPendingSide, null>;
    confirmedQty: number;
    nextQty?: number;
    work: () => Promise<boolean | void>;
    errorMessage?: string;
  },
): Promise<boolean> {
  if (!lineKey) return false;
  const state = ensureLineState(lineKey);
  if (state.busy) return false;

  const epochSnapshot = scopeEpoch;
  const nextToken = (lineTokens.get(lineKey) ?? 0) + 1;
  lineTokens.set(lineKey, nextToken);
  const sessionSnapshot = customer.sessionRevision();
  const connectedSnapshot = customer.connected.value;
  const ownerSnapshot = customer.checkoutOwner.value;

  state.busy = true;
  state.side = opts.side;
  state.optimisticQty =
    opts.nextQty !== undefined ? Math.max(0, opts.nextQty) : null;
  state.error = '';

  const isSameContext = (): boolean =>
    scopeEpoch === epochSnapshot &&
    lineTokens.get(lineKey) === nextToken &&
    customer.sessionRevision() === sessionSnapshot &&
    customer.connected.value === connectedSnapshot &&
    customer.checkoutOwner.value === ownerSnapshot;

  try {
    const outcome = await opts.work();
    if (!isSameContext()) return false;

    if (outcome === false) {
      state.optimisticQty = null;
      state.busy = false;
      state.side = null;
      state.error = opts.errorMessage ?? 'Chưa cập nhật được số lượng.';
      return false;
    }

    state.optimisticQty = null;
    state.busy = false;
    state.side = null;
    state.error = '';
    return true;
  } catch {
    if (!isSameContext()) return false;
    state.optimisticQty = null;
    state.busy = false;
    state.side = null;
    state.error = opts.errorMessage ?? 'Chưa cập nhật được số lượng.';
    return false;
  }
}

function clearLineError(lineKey: string): void {
  const state = lineStates[lineKey];
  if (state) state.error = '';
}

const singletonScope: CartActionScope = {
  pendingCount,
  getLineState,
  displayQty,
  runLineMutation,
  clearLineError,
  resetAll,
};

export function useCartActionScope(): CartActionScope {
  return singletonScope;
}
