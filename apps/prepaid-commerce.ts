/** Shared storefront data contract for DOP's stored-value tender, never UI or CSS. */
export type PrepaidMode = 'self' | 'gift';
export type PrepaidSelection = { planId: string; mode: PrepaidMode };
export type PrepaidPlan = { id: string; name: string; faceValue: number; price: number; active: boolean };
export type PrepaidPurchase = Omit<PrepaidPlan, 'active'> & {
  planId: string; mode: PrepaidMode; status: 'PENDING' | 'CONFIRMED';
  createdAt: string; confirmedAt?: string | null; claimed: boolean; claimCode?: string;
};
export type PrepaidCard = {
  id: string; purchaseId: string; name: string; faceValue: number; balance: number;
  status: 'UNCLAIMED' | 'ACTIVE' | 'USED'; createdAt: string; claimedAt?: string | null;
};
export type PrepaidEntry = {
  id: string; cardId: string; orderId?: string | null; kind: 'ISSUE' | 'DEBIT' | 'REFUND'; amount: number; createdAt: string;
};
export type PrepaidWallet = { cards: PrepaidCard[]; purchases: PrepaidPurchase[]; entries: PrepaidEntry[] };
export type PrepaidQuote = { balance: number; eligible: number; applied: number; remaining: number };
type PrepaidTotals = { total?: unknown; amountDue?: unknown; prepaid?: unknown; prepaidAmount?: unknown };
const amount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** A changed or malformed quote cannot lower a payable total. */
export function readPrepaidQuote(value: PrepaidTotals | null | undefined): PrepaidQuote | null {
  if (!value?.prepaid || typeof value.prepaid !== 'object') return null;
  const { balance, eligible, applied, remaining } = value.prepaid as Record<string, unknown>;
  if (!amount(balance) || !amount(eligible) || !amount(applied) || !amount(remaining) ||
    !amount(value.total) || !amount(value.amountDue) || eligible > value.total ||
    applied > Math.min(balance, eligible) || balance - applied !== remaining ||
    value.total - applied !== value.amountDue) return null;
  return { balance, eligible, applied, remaining };
}

export function readPrepaidSettlement(value: PrepaidTotals | null | undefined) {
  if (!amount(value?.total) || !amount(value?.amountDue) || !amount(value?.prepaidAmount) ||
    !value.prepaidAmount || value.total - value.prepaidAmount !== value.amountDue) return null;
  return { applied: value.prepaidAmount, due: value.amountDue };
}

export function parsePrepaidCode(input: unknown) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  return /^[A-Za-z0-9_-]{1,100}\.[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}
